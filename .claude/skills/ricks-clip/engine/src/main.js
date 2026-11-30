// Frame-exact renderer: the page exposes init(plan) and renderFrame(n); render.mjs
// drives it from Playwright and screenshots every frame.
import * as THREE from 'three';
import { SETS, light } from './sets.js';
import { Character } from './character.js';

let plan, renderer, scene, camera, lightGroup, curSetKey, curMood;
const sets = new Map(), cast = new Map();
const $ = (id) => document.getElementById(id);

const SIZE = { // vertical frame height in metres the shot should show, and focus height
  ecu: { h: 0.55, focus: 'head' }, cu: { h: 0.95, focus: 'head' }, mcu: { h: 1.35, focus: 'chest' },
  medium: { h: 2.0, focus: 'body' }, wide: { h: 3.2, focus: 'body' }, establish: { h: 4.6, focus: 'room' },
};
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const lerp = (a, b, k) => a + (b - a) * k;

window.init = async (p) => {
  plan = p;
  const { width, height } = plan.render;
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, width / height, 0.05, 100);
  for (const [id, spec] of Object.entries(plan.cast || {})) {
    const ch = new Character(spec); cast.set(id, ch); scene.add(ch.group); ch.group.visible = false;
  }
  document.documentElement.style.setProperty('--h', height + 'px');
  await document.fonts.ready;
  return true;
};

function useSet(key, mood) {
  const k = key + ':' + mood;
  if (curSetKey !== k) {
    for (const s of sets.values()) s.group.visible = false;
    if (!sets.has(k)) {
      if (!SETS[key]) throw new Error('unknown set ' + key + ' (have: ' + Object.keys(SETS).join(', ') + ')');
      const s = SETS[key](mood); sets.set(k, s); scene.add(s.group);
    }
    sets.get(k).group.visible = true;
    curSetKey = k;
  }
  if (curMood !== mood) { if (lightGroup) scene.remove(lightGroup); lightGroup = light(scene, mood, renderer); curMood = mood; }
  return sets.get(k);
}

function spot(set, v, fallback = [0, 0]) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && set.spots[v]) return set.spots[v];
  return fallback;
}

function actorState(a, set, k, t) {
  const ch = cast.get(a.cast);
  if (!ch) throw new Error('actor ' + a.cast + ' not in cast');
  const p0 = spot(set, a.at), p1 = a.to ? spot(set, a.to) : p0;
  const kk = a.to ? ease(k) : 0;
  const x = lerp(p0[0], p1[0], kk), z = lerp(p0[1], p1[1], kk);
  const st = { ...a };
  if (a.sit) st.legScale = set.seatY / (500 * (1.7 / 950) * ch.scale);
  st.walk = !!a.to && k < 0.98;
  if (a.to && p1[0] < p0[0]) st.flip = true;
  return { ch, x, z, st };
}

function cameraFor(shot, set, actors, k) {
  const c = shot.camera || {};
  if (c.from) { // explicit camera
    const A = c.from, B = c.to || c.from, e = ease(k);
    const pos = A.pos.map((v, i) => lerp(v, B.pos[i], e)), tgt = A.target.map((v, i) => lerp(v, B.target[i], e));
    return { pos, tgt, fov: lerp(A.fov || 50, B.fov || A.fov || 50, e), roll: c.roll || 0 };
  }
  const sz = SIZE[c.size || 'medium'];
  const subj = actors.find((a) => a.id === c.subject) || actors[0];
  let fx = 0, fz = -1.2, fy = 1.2;
  if (subj && sz.focus !== 'room') {
    fx = subj.x; fz = subj.z;
    const head = subj.ch.headY(subj.st);
    fy = { head: head, chest: head - 0.18, body: head * 0.6 }[sz.focus];
    if (c.focus === 'feet') fy = 0.15;
    if (c.focus === 'hands') fy = head - 0.55;
  }
  if (c.offset) { fx += c.offset[0]; fy += c.offset[1]; fz += c.offset[2] || 0; }
  const fov = c.lens === 'fisheye' ? 100 : c.lens === 'wide' ? 70 : c.lens === 'tele' ? 32 : 50;
  let d = sz.h / (2 * Math.tan((fov * Math.PI) / 360));
  let az = (c.az || 0), rise = 0;
  const amt = c.amount ?? 1, e = c.move === 'push' || c.move === 'pull' ? easeOut(k) : ease(k);
  switch (c.move || 'drift') {
    case 'push': d *= lerp(1 + 0.35 * amt, 1, e); break;
    case 'pull': d *= lerp(1, 1 + 0.35 * amt, e); break;
    case 'pan': az += lerp(-7, 7, e) * amt; break;
    case 'orbit': az += lerp(-18, 18, e) * amt; break;
    case 'rise': rise = lerp(-0.35, 0.35, e) * amt; break;
    case 'static': break;
    default: d *= lerp(1.05, 1, e); // reference never sits still: tiny drift-in
  }
  const angle = c.angle || 'eye';
  let camY = fy + (c.size === 'wide' || c.size === 'establish' ? 0.35 : 0), el = 0;
  if (angle === 'low') el = -0.32; if (angle === 'high') el = 0.45; if (angle === 'top') el = 1.45;
  const a = (az * Math.PI) / 180;
  const horiz = d * Math.cos(el), up = d * Math.sin(el);
  const pos = [fx + Math.sin(a) * horiz, Math.max(0.12, camY + up + rise), fz + Math.cos(a) * horiz + (angle === 'top' ? 0.001 : 0)];
  return { pos, tgt: [fx, fy, fz], fov, roll: c.roll || 0 };
}

function caption(tSec) {
  const cap = (plan.captions || []).find((c) => tSec >= c.start && tSec < c.end);
  const el = $('cap');
  if (!cap) { el.style.opacity = 0; return; }
  el.textContent = cap.text;
  const age = tSec - cap.start, k = Math.min(1, age / 0.07);
  el.style.opacity = 1;
  el.style.transform = `translate(-50%, -50%) scale(${lerp(0.82, 1, easeOut(k))})`;
}

function transition(shot, tIn, fps) {
  const c = $('c'), f = tIn * fps, n = shot.transitionFrames || 5;
  const kind = shot.transition || 'cut';
  if (kind === 'cut' || f >= n) { c.style.filter = ''; c.style.transform = ''; return; }
  const k = 1 - f / n; // 1 → 0
  if (kind === 'whip') { c.style.filter = `blur(${k * 14}px)`; c.style.transform = `translateX(${k * 9}%) scale(${1 + k * 0.08})`; }
  if (kind === 'zoom') { c.style.filter = `blur(${k * 10}px)`; c.style.transform = `scale(${1 + k * 0.3})`; }
  if (kind === 'blur') { c.style.filter = `blur(${k * 12}px)`; c.style.transform = ''; }
}

window.renderFrame = (n) => {
  const fps = plan.render.fps, t = n / fps;
  const shot = plan.shots.find((s) => t >= s.start && t < s.end) || plan.shots[plan.shots.length - 1];
  const k = Math.min(1, Math.max(0, (t - shot.start) / (shot.end - shot.start)));
  const set = useSet(shot.set, shot.mood || 'day');
  for (const ch of cast.values()) ch.group.visible = false;
  const actors = (shot.actors || []).map((a) => {
    const s = actorState(a, set, k, t); s.id = a.cast;
    s.ch.group.visible = true; s.ch.place(s.x, s.z, a.y || 0); s.ch.draw(s.st, t);
    return s;
  });
  const cam = cameraFor(shot, set, actors, k);
  camera.fov = cam.fov; camera.updateProjectionMatrix();
  camera.position.set(...cam.pos); camera.up.set(0, 1, 0);
  if ((shot.camera || {}).angle === 'top') camera.up.set(0, 0, -1);
  camera.lookAt(...cam.tgt);
  if (cam.roll) camera.rotateZ((cam.roll * Math.PI) / 180);
  for (const s of actors) s.ch.face(camera);
  $('peephole').style.display = (shot.camera || {}).lens === 'fisheye' ? 'block' : 'none';
  transition(shot, t - shot.start, fps);
  caption(t);
  renderer.render(scene, camera);
  return shot.id || null;
};
