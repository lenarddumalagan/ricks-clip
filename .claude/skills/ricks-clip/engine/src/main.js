// Frame-exact renderer: the page exposes init(plan) and renderFrame(n); render.mjs
// drives it from Playwright and screenshots every frame.
import * as THREE from 'three';
import { World } from './world.js';
import { Character } from './character.js';
import { loadFont, canvasTex } from './materials.js';

let plan, renderer, scene, camera, world, env, fps;
const cast = new Map();
const $ = (id) => document.getElementById(id);
const V = (a) => new THREE.Vector3(...a);

const SIZE = { // vertical frame height (m) the shot shows, and what it centres on
  ecu: { h: 0.55, focus: 'head' }, cu: { h: 0.95, focus: 'head' }, mcu: { h: 1.35, focus: 'chest' },
  medium: { h: 2.0, focus: 'body' }, wide: { h: 3.4, focus: 'body' }, establish: { h: 5.5, focus: 'room' },
  aerial: { h: 14, focus: 'room' }, skyline: { h: 26, focus: 'room' },
};
const LENS = { normal: 50, wide: 68, tele: 32, fisheye: 100 };
const EASE = {
  inout: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  linear: (x) => x,
  whip: (x) => 0.5 + 0.5 * Math.tanh((x - 0.5) * 9) / Math.tanh(4.5), // slow-FAST-slow
};
const lerp = (a, b, k) => a + (b - a) * k;

window.init = async (p) => {
  plan = p; fps = plan.render.fps;
  const { width, height } = plan.render;
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, width / height, 0.05, 600);
  await loadFont();
  world = new World(scene, plan);
  for (const [id, spec] of Object.entries(plan.cast || {})) {
    const ch = new Character(spec); cast.set(id, ch); scene.add(ch.group); ch.group.visible = false;
  }
  env = makeEnv();
  document.documentElement.style.setProperty('--h', height + 'px');
  await document.fonts.ready;
  return true;
};

// ---------------------------------------------------------------- environment & light
function makeEnv() {
  const g = new THREE.Group();
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1); g.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 60 });
  g.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshToonMaterial({ color: '#7fbf6a' }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.07; ground.receiveShadow = true; g.add(ground);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false }));
  g.add(sky);
  const practicals = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight('#ffc070', 0, 7, 1.6); g.add(l); return l; });
  scene.add(g);
  return { hemi, sun, ground, sky, practicals, mood: null, skies: {} };
}
const MOODS = {
  day: { amb: ['#fff4e0', '#9c8466', 1.05], sun: ['#fff1d6', 2.6], dir: [3, 6, 4], sky: ['#7cc6f2', '#dff3ff'], ground: '#7fbf6a', exp: 1 },
  evening: { amb: ['#ffd2a6', '#7a5a7a', 1.0], sun: ['#ffb070', 2.3], dir: [5, 3, 3], sky: ['#f08a5d', '#ffd79a'], ground: '#8a9a5a', exp: 1 },
  night: { amb: ['#4f6cff', '#141a55', 1.1], sun: ['#7d95ff', 0.9], dir: [2, 6, 4], sky: ['#081236', '#26408f'], ground: '#23402f', exp: 1.05 },
};
function setMood(mood) {
  if (env.mood === mood) return;
  const m = MOODS[mood] || MOODS.day;
  env.hemi.color.set(m.amb[0]); env.hemi.groundColor.set(m.amb[1]); env.hemi.intensity = m.amb[2];
  env.sun.color.set(m.sun[0]); env.sun.intensity = m.sun[1];
  env.ground.material.color.set(m.ground);
  if (!env.skies[mood]) env.skies[mood] = canvasTex(8, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, m.sky[0]); g.addColorStop(0.5, m.sky[1]); g.addColorStop(1, m.sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  env.sky.material.map = env.skies[mood]; env.sky.material.needsUpdate = true;
  scene.background = new THREE.Color(m.sky[1]);
  renderer.toneMappingExposure = m.exp;
  world.useMood(mood);
  const L = world.lights();
  env.practicals.forEach((l, i) => { l.intensity = mood === 'night' && L[i] ? 6 : 0; if (L[i]) l.position.copy(L[i]); });
  env.mood = mood;
}
function aimSun(target) { // shadows follow the action anywhere in the big world
  const m = MOODS[env.mood] || MOODS.day;
  env.sun.target.position.copy(target);
  env.sun.position.copy(target).add(V(m.dir).multiplyScalar(2));
  env.sky.position.copy(camera.position);
}

// ---------------------------------------------------------------- actors
function actorsAt(shot, t, k) {
  return (shot.actors || []).map((a) => {
    const ch = cast.get(a.cast);
    if (!ch) throw new Error('actor ' + a.cast + ' not in cast');
    const zone = a.zone || shot.set;
    const p0 = world.resolve(a.at, zone), p1 = a.to ? world.resolve(a.to, zone) : p0;
    const kk = a.to ? EASE.inout(k) : 0;
    const pos = p0.clone().lerp(p1, kk);
    const st = { ...a };
    if (a.sit) st.legScale = world.seatY(zone) / (500 * (1.7 / 950) * ch.scale);
    st.walk = !!a.to && k < 0.98;
    if (a.to && p1.x < p0.x) st.flip = true;
    let y = a.y || 0;
    if (a.ride) y += world.rideY(a.ride);
    pos.y += y;
    return { id: a.cast, ch, pos, st };
  });
}

// ---------------------------------------------------------------- camera
function focusPoint(c, shot, actors) {
  const sz = SIZE[c.size || 'medium'];
  let f;
  const subj = c.subject && actors.find((a) => a.id === c.subject);
  if (subj) {
    const head = subj.ch.headY(subj.st);
    const fy = sz.focus === 'head' ? head : sz.focus === 'chest' ? head - 0.18 : sz.focus === 'body' ? head * 0.6 : 1.2;
    f = subj.pos.clone(); f.y += c.focus === 'feet' ? 0.15 : c.focus === 'hands' ? head - 0.55 : fy;
  } else if (c.subject && world.propFocus(c.subject)) {
    f = world.propFocus(c.subject);
  } else if (c.look) {
    f = world.resolve(c.look, shot.set); f.y += c.lookY ?? 1.2;
  } else if (!c.subject && actors[0] && sz.focus !== 'room') {
    return focusPoint({ ...c, subject: actors[0].id }, shot, actors);
  } else {
    f = world.resolve('center' in (world.zoneData(shot.set).spots) ? 'center' : [0, 0], shot.set); f.y = 1.2;
  }
  if (c.offset) f.add(V(c.offset));
  return f;
}
// One camera solution for a preset spec at progress k of its own move.
function solve(c, shot, actors, k) {
  if (c.pos) return { pos: world.resolve(c.pos, shot.set).setY(c.pos[2] ?? 1.5), tgt: world.resolve(c.target || [0, 0], shot.set).setY((c.target || [])[2] ?? 1.2), fov: c.fov || 50, roll: c.roll || 0 };
  const fov = c.fov || LENS[c.lens || 'normal'];
  const f = focusPoint(c, shot, actors);
  const sz = SIZE[c.size || 'medium'];
  let d = sz.h / (2 * Math.tan((fov * Math.PI) / 360));
  let az = c.az || 0, rise = 0;
  const amt = c.amount ?? 1, e = EASE[c.move === 'push' || c.move === 'pull' ? 'out' : 'inout'](k);
  switch (c.move || 'drift') {
    case 'push': d *= lerp(1 + 0.35 * amt, 1, e); break;
    case 'pull': d *= lerp(1, 1 + 0.35 * amt, e); break;
    case 'pan': az += lerp(-7, 7, e) * amt; break;
    case 'orbit': az += lerp(-18, 18, e) * amt; break;
    case 'rise': rise = lerp(-0.35, 0.35, e) * amt * Math.max(1, d / 4); break;
    case 'static': break;
    default: d *= lerp(1.05, 1, e);
  }
  const el = { eye: 0, low: -0.32, high: 0.45, top: 1.45, bird: 0.9 }[c.angle || 'eye'];
  const lift = (c.size === 'wide' || c.size === 'establish') ? 0.35 : 0;
  const zr = ((world.zoneSpecs.get(shot.set)?.rotY || 0) * Math.PI) / 180;
  const a = (az * Math.PI) / 180 + zr, horiz = d * Math.cos(el);
  const pos = V([f.x + Math.sin(a) * horiz, Math.max(0.12, f.y + lift + d * Math.sin(el) + rise), f.z + Math.cos(a) * horiz + (c.angle === 'top' ? 0.001 : 0)]);
  return { pos, tgt: f, fov, roll: c.roll || 0 };
}
// Shot camera: preset, optionally travelling to a second preset (`to`) through `via`
// waypoints (e.g. the office window) — a continuous dolly across zones.
function shotCamera(shot, t) {
  const k = Math.min(1, Math.max(0, (t - shot.start) / (shot.end - shot.start)));
  const actors = actorsAt(shot, t, k);
  const c = shot.camera || {};
  if (!c.to) return { cam: solve(c, shot, actors, k), actors, k };
  const e = EASE[c.ease || 'inout'](k);
  const A = solve({ ...c, move: 'static' }, shot, actors, 0);
  const B = solve({ ...c, ...c.to, move: 'static' }, { ...shot, set: c.to.zone || shot.set }, actors, 1);
  const pts = [A.pos, ...(c.via || []).map((v) => { const p = world.resolve(v, shot.set); p.y = v[2] ?? lerp(A.pos.y, B.pos.y, 0.5); return p; }), B.pos];
  const pos = pts.length > 2 ? new THREE.CatmullRomCurve3(pts).getPoint(e) : A.pos.clone().lerp(B.pos, e);
  return { cam: { pos, tgt: A.tgt.clone().lerp(B.tgt, e), fov: lerp(A.fov, B.fov, e), roll: lerp(A.roll, B.roll, e) }, actors, k };
}

// ---------------------------------------------------------------- captions + 2D transitions
function caption(tSec) {
  const cap = (plan.captions || []).find((c) => tSec >= c.start && tSec < c.end);
  const el = $('cap');
  if (!cap) { el.style.opacity = 0; return; }
  el.textContent = cap.text;
  const k = Math.min(1, (tSec - cap.start) / 0.07);
  el.style.opacity = 1;
  el.style.transform = `translate(-50%, -50%) scale(${lerp(0.82, 1, EASE.out(k))})`;
}
function cssTransition(shot, f) {
  const c = $('c'), n = shot.transitionFrames || 5, kind = shot.transition;
  if (!['zoom', 'blur', 'smear'].includes(kind) || f >= n) { c.style.transform = ''; return ''; }
  const k = 1 - f / n;
  if (kind === 'smear') { c.style.transform = `translateX(${k * 9}%) scale(${1 + k * 0.08})`; return `blur(${k * 14}px)`; }
  if (kind === 'zoom') { c.style.transform = `scale(${1 + k * 0.3})`; return `blur(${k * 10}px)`; }
  c.style.transform = ''; return `blur(${k * 12}px)`;
}

let prev = null;
function apply(cam) {
  camera.fov = cam.fov; camera.updateProjectionMatrix();
  camera.position.copy(cam.pos); camera.up.set(0, 1, 0);
  if (Math.abs(cam.pos.x - cam.tgt.x) + Math.abs(cam.pos.z - cam.tgt.z) < 0.01) camera.up.set(0, 0, -1);
  camera.lookAt(cam.tgt);
  if (cam.roll) camera.rotateZ((cam.roll * Math.PI) / 180);
}

window.renderFrame = (n) => {
  const t = n / fps;
  const idx = Math.max(0, plan.shots.findIndex((s) => t >= s.start && t < s.end));
  const shot = t >= plan.shots[plan.shots.length - 1].end ? plan.shots[plan.shots.length - 1] : plan.shots[idx];
  setMood(shot.mood || 'day');
  world.update(t);
  for (const ch of cast.values()) ch.group.visible = false;
  let { cam, actors } = shotCamera(shot, t);

  // In-world transitions: the camera physically travels from the previous shot's last
  // framing to this one (whip = fast lateral with motion blur, travel = smooth dolly).
  const f = (t - shot.start) * fps, kind = shot.transition;
  const N = shot.transitionFrames || (kind === 'whip' ? 8 : kind === 'travel' ? 20 : 0);
  if ((kind === 'whip' || kind === 'travel') && idx > 0 && f < N) {
    const ps = plan.shots[idx - 1];
    const from = shotCamera(ps, ps.end - 1e-3).cam;
    const e = EASE[kind === 'whip' ? 'whip' : 'inout'](Math.min(1, f / N));
    cam = { pos: from.pos.clone().lerp(cam.pos, e), tgt: from.tgt.clone().lerp(cam.tgt, e), fov: lerp(from.fov, cam.fov, e), roll: lerp(from.roll, cam.roll, e) };
  }
  for (const s of actors) { s.ch.group.visible = true; s.ch.group.position.copy(s.pos); s.ch.draw(s.st, t); }
  apply(cam);
  for (const s of actors) s.ch.face(camera);
  aimSun(cam.tgt);

  // directional motion blur from real camera motion (screen-space)
  let blur = '';
  if (prev && prev.n === n - 1) {
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const dPos = cam.pos.clone().sub(prev.pos), dist = Math.max(0.5, cam.pos.distanceTo(cam.tgt));
    const fwd = cam.tgt.clone().sub(cam.pos).normalize(), pf = prev.tgt.clone().sub(prev.pos).normalize();
    const px = plan.render.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const bx = Math.abs(dPos.dot(right) / dist + fwd.clone().sub(pf).dot(right)) * px * 0.35;
    const by = Math.abs(dPos.dot(up) / dist + fwd.clone().sub(pf).dot(up)) * px * 0.35;
    if (bx + by > 1.2) { $('mb').setAttribute('stdDeviation', `${Math.min(60, bx).toFixed(1)} ${Math.min(60, by).toFixed(1)}`); blur = 'url(#motion)'; }
  }
  prev = { n, pos: cam.pos.clone(), tgt: cam.tgt.clone() };
  const cssBlur = cssTransition(shot, f);
  $('c').style.filter = [blur, cssBlur].filter(Boolean).join(' ');
  $('peephole').style.display = (shot.camera || {}).lens === 'fisheye' ? 'block' : 'none';
  caption(t);
  renderer.render(scene, camera);
  return shot.id || idx;
};
