#!/usr/bin/env node
// Render a plan.json to MP4.
//   node render.mjs plan.json out.mp4 [--scale 0.5] [--from 0] [--to N] [--frames-only] [--stills 0.5]
// --scale 0.5 renders 540x960 for fast previews; --stills S writes one JPG every S seconds
// instead of a video (for contact-sheet checks).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const [planPath, outPath] = args;
if (!planPath || !outPath) { console.error('usage: node render.mjs plan.json out.mp4 [--scale 0.5] [--stills 0.5]'); process.exit(1); }

const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const planDir = path.dirname(path.resolve(planPath));
const scale = Number(flag('scale', 1));
const fps = plan.fps || 30;
const W = Math.round((plan.width || 1080) * scale / 2) * 2, H = Math.round((plan.height || 1920) * scale / 2) * 2;
const duration = plan.duration || Math.max(...plan.shots.map((s) => s.end));
const total = Math.round(duration * fps);
const from = Number(flag('from', 0)), to = Math.min(total, Number(flag('to', total)));
const stills = flag('stills', null);
plan.render = { width: W, height: H, fps };

// tiny static server (ES modules don't load from file://)
const types = { '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(HERE, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(HERE) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => { console.error('PAGE ERROR', e.message); process.exitCode = 2; });
page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
await page.goto(`http://127.0.0.1:${port}/page.html`);
await page.waitForFunction(() => window.__ready && window.init);
await page.evaluate((p) => window.init(p), plan);

const work = path.resolve(flag('work', outPath + '.frames'));
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });

const list = [];
if (stills) { for (let t = 0; t < duration; t += Number(stills)) list.push(Math.round(t * fps)); }
else for (let f = from; f < to; f++) list.push(f);

const t0 = Date.now();
for (let i = 0; i < list.length; i++) {
  const f = list[i];
  await page.evaluate((n) => window.renderFrame(n), f);
  await page.screenshot({ path: path.join(work, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
  if (i % 30 === 0) {
    const el = (Date.now() - t0) / 1000, per = el / (i + 1);
    console.log(`frame ${i + 1}/${list.length}  ${per.toFixed(2)}s/frame  eta ${Math.round(per * (list.length - i - 1))}s`);
  }
}
await browser.close(); server.close();

if (stills) {
  // label stills with their time and write a contact sheet next to outPath
  const sheet = outPath.replace(/\.[^.]+$/, '') + '_sheet.jpg';
  const cols = Math.min(8, list.length), w = Math.round(W * 240 / W);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', '1', '-i', path.join(work, 'f%05d.jpg'),
    '-vf', `scale=${w}:-2,tile=${cols}x${Math.ceil(list.length / cols)}:padding=4:color=0x121216`, '-frames:v', '1', sheet], { stdio: 'inherit' });
  console.log(r.status === 0 ? 'sheet: ' + sheet : 'sheet failed');
  process.exit(0);
}
if (flag('frames-only', false)) { console.log('frames in', work); process.exit(0); }

// assemble: grade (slight saturation + soft vignette + fine grain like the reference) + audio
const audio = plan.audio ? path.resolve(planDir, plan.audio) : null;
const vf = 'eq=saturation=1.08:contrast=1.03,vignette=angle=PI/5:mode=forward,noise=alls=5:allf=t,format=yuv420p';
const ff = ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps), '-i', path.join(work, 'f%05d.jpg')];
if (audio && fs.existsSync(audio) && !flag('mute', false)) ff.push('-ss', String(from / fps), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-shortest');
ff.push('-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', outPath);
const r = spawnSync('ffmpeg', ff, { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status);
if (!flag('keep-frames', false)) fs.rmSync(work, { recursive: true, force: true });
console.log(`wrote ${outPath}  (${list.length} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
