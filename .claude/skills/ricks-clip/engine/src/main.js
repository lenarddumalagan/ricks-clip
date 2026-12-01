// Frame-exact renderer: the page exposes init(plan), renderFrame(n) and cameraAt(n);
// render.mjs drives it from Playwright and screenshots every frame.
//
// ONE CONTINUOUS TAKE. There are no cuts, fades or blur transitions. Each shot is a
// framing ("beat") the camera holds and drifts on; between beats the camera GLIDES:
// a speed-limited move with soft acceleration and deceleration, from the live framing
// of the previous beat to the live framing of the next, optionally through `glide.via`
// waypoints (e.g. a window). Characters persist between beats; light blends.
import * as THREE from 'three';
import { World } from './world.js';
import { Character } from './character.js';
import { loadFont } from './materials.js';

let plan, renderer, scene, camera, world, env, fps, glides;
const cast = new Map();
const $ = (id) => document.getElementById(id);
const V = (a) => new THREE.Vector3(...a);

const SIZE = { // vertical frame height (m) the shot shows, and what it centres on
  ecu: { h: 0.55, focus: 'head' }, cu: { h: 0.95, focus: 'head' }, mcu: { h: 1.35, focus: 'chest' },
  medium: { h: 2.0, focus: 'body' }, wide: { h: 3.4, focus: 'body' }, establish: { h: 5.5, focus: 'room' },
  aerial: { h: 14, focus: 'room' }, skyline: { h: 26, focus: 'room' },
};
const LENS = { normal: 50, wide: 68, tele: 32, fisheye: 100 };
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const EASE = {
  inout: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  linear: (x) => x,
  sine: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x),
};
// Glide profile: velocity ramps up with a cosine over the first 30%, cruises, ramps down.
// Peak speed is only 1.43x the average, so nothing ever lurches or whips.
const RAMP = 0.3, VMAX = 1 / (1 - RAMP);
function glideEase(u) {
  u = clamp01(u);
  const up = (x) => VMAX * (x / 2 - (RAMP / (2 * Math.PI)) * Math.sin((Math.PI * x) / RAMP));
  if (u < RAMP) return up(u);
  if (u > 1 - RAMP) return 1 - up(1 - u);
  return VMAX * (RAMP / 2 + (u - RAMP));
}

// Speed limit = how fast the PICTURE moves (deg/s of on-screen motion: sideways travel
// relative to what we look at + view rotation + zoom), not metres per second. A 5 m/s
// move past a far tower looks slow; 2 m/s past a desk 1 m away looks fast.
let MOTION = { minGlide: 0.9, maxMotion: 55 };

// rad of on-screen motion between two camera states
function apparent(p0, t0, f0, p1, t1, f1) {
  const d1 = t1.clone().sub(p1), dist = Math.max(0.5, d1.length()); d1.normalize();
  const d0 = t0.clone().sub(p0).normalize();
  const dp = p1.clone().sub(p0); const perp = dp.sub(d1.clone().multiplyScalar(dp.dot(d1)));
  return perp.length() / dist + d0.angleTo(d1) + (Math.abs(f1 - f0) * Math.PI) / 180 * 0.6;
}
// seconds a glide needs so its fastest moment stays under maxMotion
function glideNeed(A, B, viaPts, lookAhead) {
  const N = 80;
  let M = 0, pv = null;
  for (let n = 0; n <= N; n++) {
    const c = glideAt(A, B, viaPts, glideEase(n / N), lookAhead);
    if (pv) M = Math.max(M, apparent(pv.pos, pv.tgt, pv.fov, c.pos, c.tgt, c.fov) * N);
    pv = c;
  }
  return M / ((MOTION.maxMotion * Math.PI) / 180);
}

window.init = async (p) => {
  plan = p; fps = plan.render.fps;
  const m = plan.motion || {};
  MOTION = { minGlide: m.minGlide ?? 0.9, maxMotion: m.maxMotion ?? 55 };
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
  glides = planGlides();
  const jumps = [];
  for (let i = 1; i < plan.shots.length; i++) {
    const t0 = plan.shots[i].start;
    world.update(t0);
    const prevA = actorsAt(i - 1, t0 - 1e-3), nowA = actorsAt(i, t0 + 1e-3);
    for (const a of nowA) { const p = prevA.find((x) => x.id === a.id); if (p && !a.st.teleport && p.pos.distanceTo(a.pos) > 0.15) jumps.push(`${a.id} jumps ${p.pos.distanceTo(a.pos).toFixed(1)} m at ${t0}s`); }
  }
  return { jumps, glides: glides.map((g, i) => g && { into: i, fx: g.fx, from: plan.shots[i - 1].set, to: plan.shots[i].set, start: +g.ws.toFixed(2), seconds: +g.T.toFixed(2), wanted: +g.want.toFixed(2), capped: g.capped }) };
};

// ---------------------------------------------------------------- environment & light (blendable)
const MOODS = {
  day: { amb: ['#fff4e0', '#9c8466', 1.05], sun: ['#fff1d6', 2.6], dir: [3, 6, 4], sky: ['#7cc6f2', '#dff3ff'], ground: '#7fbf6a', prac: 0 },
  evening: { amb: ['#ffd2a6', '#7a5a7a', 1.0], sun: ['#ffb070', 2.3], dir: [5, 3, 3], sky: ['#f08a5d', '#ffd79a'], ground: '#8a9a5a', prac: 2 },
  night: { amb: ['#4f6cff', '#141a55', 1.1], sun: ['#7d95ff', 0.9], dir: [2, 6, 4], sky: ['#081236', '#26408f'], ground: '#23402f', prac: 6 },
};
function makeEnv() {
  const g = new THREE.Group();
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1); g.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 60 });
  g.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshToonMaterial({ color: '#7fbf6a' }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.07; ground.receiveShadow = true; g.add(ground);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float h;\nvoid main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(0.0, 0.6, h)), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  g.add(sky);
  const practicals = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight('#ffc070', 0, 7, 1.6); g.add(l); return l; });
  scene.add(g);
  return { hemi, sun, ground, sky, practicals, dir: V([3, 6, 4]) };
}
const C = (a, b, w) => new THREE.Color(a).lerp(new THREE.Color(b), w);
function setLight(moodA, moodB = moodA, w = 0) {
  const A = MOODS[moodA] || MOODS.day, B = MOODS[moodB] || MOODS.day;
  env.hemi.color.copy(C(A.amb[0], B.amb[0], w)); env.hemi.groundColor.copy(C(A.amb[1], B.amb[1], w)); env.hemi.intensity = lerp(A.amb[2], B.amb[2], w);
  env.sun.color.copy(C(A.sun[0], B.sun[0], w)); env.sun.intensity = lerp(A.sun[1], B.sun[1], w);
  env.dir.copy(V(A.dir).lerp(V(B.dir), w));
  env.ground.material.color.copy(C(A.ground, B.ground, w));
  env.sky.material.uniforms.top.value.copy(C(A.sky[0], B.sky[0], w));
  env.sky.material.uniforms.bottom.value.copy(C(A.sky[1], B.sky[1], w));
  scene.background = C(A.sky[1], B.sky[1], w);
  world.useMood(w < 0.5 ? moodA : moodB);                 // geometry (lamp glow) swaps at the midpoint
  const L = world.lights(), pi = lerp(A.prac, B.prac, w);
  env.practicals.forEach((l, i) => { l.intensity = L[i] ? pi : 0; if (L[i]) l.position.copy(L[i]); });
}
function aimSun(target) {
  env.sun.target.position.copy(target);
  env.sun.position.copy(target).add(env.dir.clone().multiplyScalar(2));
  env.sky.position.copy(camera.position);
}

// ---------------------------------------------------------------- actors (persistent)
// A character stays where they were last placed until a later beat places them again
// (use `to` to walk them there on camera) or `hide: true` removes them.
// What a character is doing in a beat: stand | sit | lie | walk | run | jump.
function actionOf(a) { return a.action || (a.sit ? 'sit' : a.lie ? 'lie' : a.to ? (a.run ? 'run' : 'walk') : 'stand'); }
function poseOf(a, zone) {
  const act = actionOf(a), seat = world.seatY(zone);
  const y = a.y ?? (act === 'lie' && a.on === 'seat' ? seat : 0);
  return { sit: act === 'sit' ? 1 : 0, lie: act === 'lie' ? 1 : 0, y, seat };
}
const STRIDE = { walk: 0.75, run: 1.7 };   // metres per full gait cycle (two steps)

function actorsAt(i, t) {
  const last = new Map(), before = new Map();
  for (let j = 0; j <= i; j++) for (const a of plan.shots[j].actors || []) {
    if (a.hide) { last.delete(a.cast); continue; }
    if (last.has(a.cast)) before.set(a.cast, last.get(a.cast));
    last.set(a.cast, { a, j });
  }
  const out = [...last.values()].map(({ a, j }) => {
    const shot = plan.shots[j], ch = cast.get(a.cast);
    if (!ch) throw new Error('actor ' + a.cast + ' not in cast');
    const tIn = j === i ? Math.max(0, t - shot.start) : shot.end - shot.start;
    const k = clamp01(tIn / (shot.end - shot.start));
    const zone = a.zone || shot.set, act = actionOf(a);
    const p0 = world.resolve(a.at, zone), p1 = a.to ? world.resolve(a.to, zone) : p0;
    const travel = p0.distanceTo(p1), e = a.to ? glideEase(k) : 0;   // gentle start, steady pace, gentle stop
    const pos = p0.clone().lerp(p1, e);
    const st = { ...a, teleport: !!(a.teleport || a.jump === true) };
    // pose (sit / lie / height) blends from the previous beat over 0.6 s: never a pop
    const pose = poseOf(a, zone), pb = before.get(a.cast);
    if (pb && pb.j < j) {
      const pz = pb.a.zone || plan.shots[pb.j].set;
      const pp = poseOf(pb.a, pz), w = glideEase(clamp01(tIn / 0.6));
      for (const key of ['sit', 'lie', 'y']) pose[key] = lerp(pp[key], pose[key], w);
      // a small shift that comes with a pose change (scooting along the couch) glides too
      if (!a.to) {
        const prevEnd = world.resolve(pb.a.to || pb.a.at, pz);
        if (prevEnd.distanceTo(pos) < 1.0) pos.copy(prevEnd.lerp(pos, w));
      }
    }
    Object.assign(st, { sit: pose.sit, lie: pose.lie, seat: pose.seat });
    // gait: legs cycle with the distance actually covered, so feet never slide
    const moving = !!a.to && k < 0.995 && travel > 0.05;
    const gait = act === 'run' ? 'run' : 'walk';
    st.gait = moving ? gait : null;
    st.phase = (travel * e) / STRIDE[gait];
    // jump(s): each 0.55 s, starting `delay` s into the beat
    st.jump = 0; st.air = 0;
    if (act === 'jump') {
      const n = a.jumps || 1, H = (a.height || 0.45) / (1.7 / 950) / ch.scale, d0 = a.delay ?? 0.15;
      for (let q = 0; q < n; q++) {
        const u = (tIn - d0 - q * 0.7) / 0.55;
        if (u > 0 && u < 1) { st.jump = H * 4 * u * (1 - u); st.air = Math.sin(Math.PI * u); }
      }
    }
    // facing: travel direction while moving; else `face` (deg, spot, cast id, "camera")
    st.yaw = null;
    if (moving) st.yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    else if (typeof a.face === 'number') st.yaw = (a.face * Math.PI) / 180 + ((world.zoneSpecs.get(zone)?.rotY || 0) * Math.PI) / 180;
    else if (a.face && a.face !== 'camera') st.faceAt = a.face;
    else if (a.to && a.face !== 'camera') st.yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);   // arrived: keep facing the way they walked
    pos.y += pose.y + (a.ride ? world.rideY(a.ride) : 0);
    return { id: a.cast, ch, pos, st, zone };
  });
  // "face": "<spot or cast id>" resolves after everyone is placed
  for (const s of out) if (s.st.faceAt) {
    const other = out.find((o) => o.id === s.st.faceAt);
    const pr = world.props.get(s.st.faceAt);
    const tp = other ? other.pos : pr ? pr.inst.group.position : world.resolve(s.st.faceAt, s.zone);
    s.st.yaw = Math.atan2(tp.x - s.pos.x, tp.z - s.pos.z);
  }
  return out;
}
// Which drawing (front / side / back) a character shows to a given camera.
function viewFor(s, cam) {
  if (s.st.yaw == null) return { view: 'front', dir: 1 };
  const f = new THREE.Vector3(Math.sin(s.st.yaw), 0, Math.cos(s.st.yaw));
  const toCam = cam.position.clone().sub(s.pos).setY(0).normalize();
  const d = f.dot(toCam);
  if (d > 0.62) return { view: 'front', dir: 1 };
  if (d < -0.62) return { view: 'back', dir: 1 };
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  return { view: 'side', dir: f.dot(right) >= 0 ? 1 : -1 };
}
function placeActors(actors, cam, t) {
  for (const ch of cast.values()) ch.group.visible = false;
  for (const s of actors) {
    s.ch.group.visible = true; s.ch.group.position.copy(s.pos);
    s.ch.draw({ ...s.st, ...viewFor(s, cam) }, t);
    s.ch.face(cam);
  }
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
    f = world.resolve('center' in world.zoneData(shot.set).spots ? 'center' : [0, 0], shot.set); f.y = 1.2;
  }
  if (c.offset) f.add(V(c.offset));
  return f;
}
function solve(c, shot, actors, k) {
  if (c.pos) return { pos: world.resolve(c.pos, shot.set).setY(c.pos[2] ?? 1.5), tgt: world.resolve(c.target || [0, 0], shot.set).setY((c.target || [])[2] ?? 1.2), fov: c.fov || 50, roll: c.roll || 0, fish: 0 };
  const fov = c.fov || LENS[c.lens || 'normal'];
  const f = focusPoint(c, shot, actors);
  const sz = SIZE[c.size || 'medium'];
  let d = sz.h / (2 * Math.tan((fov * Math.PI) / 360));
  let az = c.az || 0, rise = 0;
  const amt = c.amount ?? 1, e = EASE.sine(k);           // in-beat moves are always gentle
  switch (c.move || 'drift') {
    case 'push': d *= lerp(1 + 0.2 * amt, 1, e); break;
    case 'pull': d *= lerp(1, 1 + 0.2 * amt, e); break;
    case 'pan': az += lerp(-5, 5, e) * amt; break;
    case 'orbit': az += lerp(-12, 12, e) * amt; break;
    case 'rise': rise = lerp(-0.25, 0.25, e) * amt * Math.max(1, d / 4); break;
    case 'static': break;
    default: d *= lerp(1.04, 1, e);
  }
  const el = { eye: 0, low: -0.32, high: 0.45, top: 1.45, bird: 0.9 }[c.angle || 'eye'];
  const lift = (c.size === 'wide' || c.size === 'establish') ? 0.35 : 0;
  const zr = ((world.zoneSpecs.get(shot.set)?.rotY || 0) * Math.PI) / 180;
  const a = (az * Math.PI) / 180 + zr, horiz = d * Math.cos(el);
  const pos = V([f.x + Math.sin(a) * horiz, Math.max(0.35, f.y + lift + d * Math.sin(el) + rise), f.z + Math.cos(a) * horiz + (c.angle === 'top' ? 0.001 : 0)]);
  // Filming someone inside a room? The camera stays inside that room (never outside a wall,
  // never above the ceiling), so walls never look cut open.
  // the beat's own location wins (stable while the subject steps through its doorway)
  // the beat's own location decides (fixed for the whole beat, even while the subject walks
  // out through a doorway); outdoor beats use whatever room the subject stands in
  const ar = arch(), own = ar.rooms.filter((r) => r.owner === shot.set || r.owner.startsWith(shot.set + '.'));
  const boxDist = (r) => Math.hypot(Math.max(r.min[0] - f.x, 0, f.x - r.max[0]), Math.max(r.min[1] - f.z, 0, f.z - r.max[1]));
  const R = own.length ? own.reduce((a, b) => (boxDist(b) < boxDist(a) ? b : a)) : world.roomAt(f, ar);
  if (R && c.inside !== false) {
    const mg = 0.3;
    pos.x = Math.min(R.max[0] - mg, Math.max(R.min[0] + mg, pos.x));
    pos.z = Math.min(R.max[1] - mg, Math.max(R.min[1] + mg, pos.z));
    pos.y = Math.min(R.y1 - 0.35, Math.max(R.y0 + 0.3, pos.y));
  }
  return { pos, tgt: f, fov, roll: c.roll || 0, fish: c.lens === 'fisheye' ? 1 : 0 };
}
const blendCam = (A, B, e, pos, tgt) => ({ pos: pos || A.pos.clone().lerp(B.pos, e), tgt: tgt || A.tgt.clone().lerp(B.tgt, e), fov: lerp(A.fov, B.fov, e), roll: lerp(A.roll, B.roll, e), fish: lerp(A.fish, B.fish, e) });
// Camera at glide progress e (0..1 after easing). Mid-glide the camera looks AHEAD along its
// path (like a real dolly) instead of staring back at the old subject, so it never spins.
function glideAt(A, B, viaPts, e, lookAhead) {
  const pts = [A.pos, ...viaPts, B.pos];
  const pos = pathPoint(pts, e);
  // rotate the VIEW DIRECTION smoothly (slerp) instead of blending look-at points, so flying
  // past or over the old subject never flips the camera
  const dA = A.tgt.clone().sub(A.pos), dB = B.tgt.clone().sub(B.pos);
  const lA = dA.length(), lB = dB.length(); dA.normalize(); dB.normalize();
  const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(dA, dB), e);
  let tgt = pos.clone().add(dA.clone().applyQuaternion(q).multiplyScalar(lerp(lA, lB, e)));
  const w = (lookAhead ?? (viaPts.length ? 0.85 : 0.35)) * Math.pow(Math.sin(Math.PI * e), 2);
  if (w > 0.001) {
    const ahead = pathPoint(pts, Math.min(1, e + 0.02)).sub(pathPoint(pts, Math.max(0, e - 0.02)));
    if (ahead.lengthSq() > 1e-8) {
      ahead.normalize();
      // only look along the path when it heads roughly where we already look (never turn around)
      const agree = ahead.dot(tgt.clone().sub(pos).normalize());
      if (agree <= 0.2) return blendCam(A, B, e, pos, tgt);
      const wa = w * Math.min(1, (agree - 0.2) / 0.5);
      const look = pos.clone().add(ahead.multiplyScalar(Math.max(2, tgt.distanceTo(pos))));
      look.y = lerp(look.y, tgt.y, 0.5);
      tgt = tgt.lerp(look, wa);
    }
  }
  return blendCam(A, B, e, pos, tgt);
}

// Live framing of beat i at time t (tracks moving subjects; supports an in-beat `to` travel).
function beatCamera(i, t) {
  const shot = plan.shots[i];
  const k = clamp01((t - shot.start) / (shot.end - shot.start));
  const actors = actorsAt(i, t);
  const c = shot.camera || {};
  if (!c.to) return solve(c, shot, actors, k);
  const A = solve({ ...c, move: 'static' }, shot, actors, 0);
  const B = solve({ ...c, ...c.to, move: 'static' }, { ...shot, set: c.to.zone || shot.set }, actors, 1);
  return glideAt(A, B, vias(c.via, c.viaZone || shot.set, A, B), glideEase(k), c.lookAhead);
}
const archCache = {};
function arch() { const k = world.mood || 'day'; return archCache[k] || (archCache[k] = world.architecture()); }

// Automatic routing: when a glide goes from one room to another (or in/out of a building),
// pass through the real openings (doorway, window, entrance) instead of through walls.
function autoRoute(A, B) {
  const ar = arch(), ra = world.roomAt(A.pos, ar), rb = world.roomAt(B.pos, ar);
  if (ra === rb) return [];
  const inRoom = (R) => (p) => R && p.owner === R.owner && p.c.x > R.min[0] - 0.4 && p.c.x < R.max[0] + 0.4 && p.c.z > R.min[1] - 0.4 && p.c.z < R.max[1] + 0.4;
  const exits = ra ? ar.portals.filter(inRoom(ra)) : [null], entries = rb ? ar.portals.filter(inRoom(rb)) : [null];
  const ymid = (A.pos.y + B.pos.y) / 2;
  const pass = (p, side) => { const y = Math.min(p.y1 - 0.35, Math.max(p.y0 + 0.55, ymid)); return p.c.clone().setY(y).add(p.n.clone().multiplyScalar(side * 0.9)); };
  let best = null;
  for (const ex of exits) for (const en of entries) {
    if (!ex && !en) continue;
    let pts;
    if (ex && en && ex.c.distanceTo(en.c) < 0.8) pts = [pass(ex, -1), pass(en, -1)];          // shared doorway
    else pts = [...(ex ? [pass(ex, -1), pass(ex, 1)] : []), ...(en ? [pass(en, 1), pass(en, -1)] : [])];
    let L = 0, prev = A.pos; for (const q of [...pts, B.pos]) { L += prev.distanceTo(q); prev = q; }
    if (!best || L < best.L) best = { L, pts };
  }
  return best ? best.pts : [];
}

// waypoints are [x, z, height] in `zone` (glides: default = the zone the camera LEAVES)
function vias(list, zone, A, B) {
  return (list || []).map((v) => { const p = world.resolve(v, zone); p.y = v[2] ?? lerp(A.pos.y, B.pos.y, 0.5); return p; });
}
function pathPoint(pts, e) {
  // arc-length parameterised: even speed along the whole path, however the waypoints are spaced
  return pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPointAt(Math.min(1, Math.max(0, e))) : pts[0].clone().lerp(pts[1], e);
}

// Work out every glide once: how long it must take to respect the speed limits, and
// where it sits (straddling the beat boundary, borrowing time from both beats).
function planGlides() {
  const out = [null];
  for (let i = 1; i < plan.shots.length; i++) {
    const s = plan.shots[i], p = plan.shots[i - 1];
    world.update(s.start); setLight(s.mood || 'day');
    const A = beatCamera(i - 1, s.start), B = beatCamera(i, s.start);
    const fx = s.reveal ? { fx: 'reveal', ...s.reveal } : s.enter ? { fx: 'enter', ...s.enter } : null;
    if (fx) {
      // Screen transition: the camera pulls back from (reveal) or pushes into (enter) a
      // screen that shows the other location's live view — no cut, no fade.
      const Sx = screenPose(fx.screen, fx.fx === 'reveal' ? B.fov : A.fov);
      const want = Math.max(2.0, 1.12 * (fx.fx === 'reveal' ? glideNeed(Sx, B, [], 0) : glideNeed(A, Sx, [], 0)));
      const T0 = fx.seconds ?? want;
      const room = 0.95 * (fx.fx === 'reveal' ? s.end - s.start : p.end - p.start);
      const T = Math.min(T0, room), ws = fx.fx === 'reveal' ? s.start : s.start - T;
      out.push({ ...fx, j: i, ws, we: ws + T, T, want, capped: T < Math.min(T0, want) - 0.05 });
      continue;
    }
    const gz = (s.glide || {}).zone || p.set;
    const route = (s.glide || {}).via ? null : autoRoute(A, B);
    const viaPts = route || vias((s.glide || {}).via, gz, A, B);
    const la = (s.glide || {}).lookAhead ?? (route ? 0 : undefined);   // auto routes: plain smooth turn
    const want = Math.max(MOTION.minGlide, 1.12 * glideNeed(A, B, viaPts, la));   // +12%: subjects keep moving during the glide
    const T0 = (s.glide || {}).seconds ?? want;
    const avail = 0.95 * ((p.end - p.start) + (s.end - s.start)) - 0.2;  // leave a little hold on each side
    const T = Math.min(T0, avail);
    // centre on the boundary, but never start before the previous beat starts / end after this beat ends
    const before = Math.min(T * 0.5, (p.end - p.start) * 0.95);
    let ws = s.start - before; if (ws + T > s.end) ws = s.end - T;
    ws = Math.max(ws, p.start);
    out.push({ ws, we: ws + T, T, want, capped: T < Math.min(T0, want) - 0.05, via: (s.glide || {}).via, auto: !!route, zone: gz, lookAhead: la });
  }
  // neighbouring glides must not overlap: trim the later one's start
  // neighbouring glides must not overlap: slide the later one forward (keeping its length)
  // into its own beat; only shorten it when the beat has no room left
  for (let i = 2; i < out.length; i++) {
    const g = out[i], end = plan.shots[i].end;
    if (g.ws >= out[i - 1].we) continue;
    if (g.fx === 'enter') { g.ws = out[i - 1].we; g.T = Math.max(0.3, g.we - g.ws); g.capped = g.T < g.want - 0.05; continue; }
    g.ws = out[i - 1].we;
    g.T = Math.max(0.3, Math.min(g.T, end - 0.1 - g.ws));
    g.we = g.ws + g.T; g.capped = g.T < g.want - 0.05;
  }
  return out;
}

function cameraNow(t) {
  const last = plan.shots.length - 1;
  let i = plan.shots.findIndex((s) => t >= s.start && t < s.end);
  if (i < 0) i = t < plan.shots[0].start ? 0 : last;
  for (let j = 1; j < glides.length; j++) {
    const g = glides[j];
    if (g.fx) {
      if (!(t >= g.ws && t < g.we)) continue;
      const e = glideEase((t - g.ws) / g.T), s = plan.shots[j], p = plan.shots[j - 1];
      if (g.fx === 'reveal') {
        const B = beatCamera(j, t), Sx = screenPose(g.screen, B.fov);
        return { glide: true, fx: g, cam: glideAt(Sx, B, [], e, 0), i: j, moodA: s.mood || 'day', moodB: s.mood || 'day', w: 0 };
      }
      const A = beatCamera(j - 1, t), Sx = screenPose(g.screen, A.fov);
      return { glide: true, fx: g, cam: glideAt(A, Sx, [], e, 0), i: j - 1, moodA: p.mood || 'day', moodB: p.mood || 'day', w: 0 };
    }
    if (t >= g.ws && t < g.we) {
      const e = glideEase((t - g.ws) / g.T);
      const A = beatCamera(j - 1, t), B = beatCamera(j, t), s = plan.shots[j];
      const cam = glideAt(A, B, g.auto ? autoRoute(A, B) : vias(g.via, g.zone, A, B), e, g.lookAhead);
      return { glide: true, cam, i: t < s.start ? j - 1 : j, moodA: plan.shots[j - 1].mood || 'day', moodB: s.mood || 'day', w: e };
    }
  }
  const m = plan.shots[i].mood || 'day';
  return { cam: beatCamera(i, t), i, moodA: m, moodB: m, w: 0 };
}

// ---------------------------------------------------------------- screen transitions
function screenInfo(id) {
  const p = world.props.get(id);
  if (!p || !p.inst.screen) throw new Error(`"${id}" is not a screen prop (use tv, laptop, phone, poster, frame or billboard)`);
  const sc = p.inst.screen; p.inst.group.updateMatrixWorld(true);
  const m = sc.mesh.matrixWorld, k = new THREE.Vector3().setFromMatrixScale(m);
  return { mesh: sc.mesh, c: new THREE.Vector3().setFromMatrixPosition(m), n: new THREE.Vector3(0, 0, 1).transformDirection(m), w: sc.w * k.x, h: sc.h * k.y };
}
// camera pose at which the screen exactly fills the frame (fit height, or width for tall screens)
function screenPose(id, fov) {
  const si = screenInfo(id), av = plan.render.width / plan.render.height, as = si.w / si.h;
  const visH = as >= av ? si.h : si.w / av, dist = visH / 2 / Math.tan((fov * Math.PI) / 360);
  return { pos: si.c.clone().add(si.n.clone().multiplyScalar(dist)), tgt: si.c.clone(), fov, roll: 0, fish: 0 };
}
const innerCam = new THREE.PerspectiveCamera(50, 1, 0.05, 600);
const screenRT = new Map();
// Paint the other location's view onto the screen: same framing, same light, same people.
function renderScreen(g, t) {
  const si = screenInfo(g.screen), av = plan.render.width / plan.render.height, as = si.w / si.h;
  const inner = g.fx === 'reveal' ? g.j - 1 : g.j;
  const tCam = g.fx === 'reveal' ? plan.shots[g.j - 1].end - 1e-3 : plan.shots[g.j].start;
  const C = beatCamera(inner, tCam);
  const visH = as >= av ? si.h : si.w / av, r = visH / si.h;
  innerCam.fov = (2 * Math.atan(Math.tan((C.fov * Math.PI) / 360) / r) * 180) / Math.PI;
  innerCam.aspect = as; innerCam.updateProjectionMatrix();
  innerCam.position.copy(C.pos); innerCam.up.set(0, 1, 0); innerCam.lookAt(C.tgt);
  if (C.roll) innerCam.rotateZ((C.roll * Math.PI) / 180);
  innerCam.updateMatrixWorld();
  const H = Math.min(4096, Math.round(plan.render.height / r)), W = Math.min(4096, Math.round(H * as));
  let rt = screenRT.get(g.screen);
  if (!rt || rt.height !== H || rt.width !== W) {
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace; screenRT.set(g.screen, rt);
  }
  setLight(plan.shots[inner].mood || 'day');
  placeActors(actorsAt(inner, g.fx === 'reveal' ? t : plan.shots[g.j].start), innerCam, t);
  aimSun(C.tgt);
  si.mesh.visible = false;
  renderer.setRenderTarget(rt); renderer.render(scene, innerCam); renderer.setRenderTarget(null);
  si.mesh.visible = true;
  if (!si.mesh.userData.live) si.mesh.userData.live = new THREE.MeshBasicMaterial({ toneMapped: false });
  si.mesh.userData.live.map = rt.texture; si.mesh.material = si.mesh.userData.live;
}

// ---------------------------------------------------------------- captions
function caption(tSec) {
  const cap = (plan.captions || []).find((c) => tSec >= c.start && tSec < c.end);
  const el = $('cap');
  if (!cap) { el.style.opacity = 0; return; }
  el.textContent = cap.text;
  const k = Math.min(1, (tSec - cap.start) / 0.07);
  el.style.opacity = 1;
  el.style.transform = `translate(-50%, -50%) scale(${lerp(0.82, 1, EASE.out(k))})`;
}

function applyCam(cam) {
  camera.fov = cam.fov; camera.updateProjectionMatrix();
  camera.position.copy(cam.pos); camera.up.set(0, 1, 0);
  const flat = Math.hypot(cam.pos.x - cam.tgt.x, cam.pos.z - cam.tgt.z);
  if (flat < 0.05) camera.up.set(0, 0, -1);
  camera.lookAt(cam.tgt);
  if (cam.roll) camera.rotateZ((cam.roll * Math.PI) / 180);
}

// camera only (no drawing): used by the motion check before rendering
window.archInfo = () => { const a = arch(); return { rooms: a.rooms, portals: a.portals.map((p) => ({ owner: p.owner, c: p.c.toArray().map((x) => +x.toFixed(2)), n: p.n.toArray().map((x) => +x.toFixed(2)), y: [p.y0, p.y1] })) }; };
window.cameraAt = (n) => {
  const t = n / fps;
  world.update(t);
  const { cam, glide, fx } = cameraNow(t);
  const ar = arch(), rt = world.roomAt(cam.tgt, ar);
  const out = !glide && rt && !world.roomAt(cam.pos, ar);
  return { p: cam.pos.toArray(), t: cam.tgt.toArray(), f: cam.fov, out, fx: fx ? fx.fx + fx.j : null };
};

let prev = null;
window.renderFrame = (n) => {
  const t = n / fps;
  world.update(t);
  const { cam, i, moodA, moodB, w, fx } = cameraNow(t);
  if (fx) renderScreen(fx, t);
  else for (const g of glides) if (g && g.fx && g.live && i === g.j && t >= g.we) renderScreen(g, t);   // keep a TV playing
  setLight(moodA, moodB, w);
  const actors = actorsAt(i, t);
  applyCam(cam);
  camera.updateMatrixWorld();
  placeActors(actors, camera, t);
  aimSun(cam.tgt);

  // optional gentle motion blur from real camera motion (plan.motionBlur: true)
  let blur = '';
  if (plan.motionBlur && prev && prev.n === n - 1) {   // off by default: every frame stays crisp
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const dPos = cam.pos.clone().sub(prev.pos), dist = Math.max(0.5, cam.pos.distanceTo(cam.tgt));
    const fwd = cam.tgt.clone().sub(cam.pos).normalize(), pf = prev.tgt.clone().sub(prev.pos).normalize();
    const px = plan.render.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const bx = Math.abs(dPos.dot(right) / dist + fwd.clone().sub(pf).dot(right)) * px * 0.3;
    const by = Math.abs(dPos.dot(up) / dist + fwd.clone().sub(pf).dot(up)) * px * 0.3;
    if (bx + by > 2) { $('mb').setAttribute('stdDeviation', `${Math.min(12, bx).toFixed(1)} ${Math.min(12, by).toFixed(1)}`); blur = 'url(#motion)'; }
  }
  prev = { n, pos: cam.pos.clone(), tgt: cam.tgt.clone() };
  $('c').style.filter = blur;
  $('c').style.transform = '';
  $('peephole').style.display = cam.fish > 0.01 ? 'block' : 'none';
  $('peephole').style.opacity = cam.fish;
  caption(t);
  renderer.render(scene, camera);
  return i;
};
