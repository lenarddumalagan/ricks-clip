// Sets ("rooms") in the reference style: cosy 1960s-pastel interiors, chunky rounded
// furniture, ink outlines, painted textures. Room footprint: x -3..3, z -3..3, back
// wall at z=-3, left wall at x=-3, ceiling 3m. Camera side (+z, +x) is open.
import * as THREE from 'three';
import { block, cylinder, sphere, toon, canvasTex, panel, INK } from './materials.js';

const W = 6, D = 6, H = 3;

function shell(g, { wall, wall2, floorMat, wallMat, wallMat2, ceiling = true }) {
  const back = panel(W, H, wallMat || toon(wall), [0, H / 2, -D / 2]);
  const left = panel(D, H, wallMat2 || wallMat || toon(wall2 || wall), [-W / 2, H / 2, 0], [0, Math.PI / 2, 0]);
  const floor = panel(W + 4, D + 4, floorMat, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  g.add(back, left, floor);
  // skirting + cornice strips (ink outlined) read as "3D render" edges
  g.add(block([W, 0.12, 0.05], '#f4efe4', [0, 0, -D / 2 + 0.03]));
  g.add(block([0.05, 0.12, D], '#f4efe4', [-W / 2 + 0.03, 0, 0]));
  g.add(block([W, 0.08, 0.06], '#f4efe4', [0, H - 0.08, -D / 2 + 0.03]));
  if (ceiling) g.add(panel(W + 4, D + 4, toon('#f6f1e6'), [0, H, 0], [Math.PI / 2, 0, 0]));
  // painted ambient occlusion: darker toward corners, floor line and ceiling (the reference's "rendered" depth)
  const ao = canvasTex(256, 128, (c, w, h) => {
    let gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(40,20,40,.28)'); gr.addColorStop(0.25, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,20,40,.22)');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(40,20,40,.3)'); gr.addColorStop(0.18, 'rgba(0,0,0,0)'); gr.addColorStop(0.82, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,20,40,.12)');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  const aoMat = new THREE.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false });
  g.add(panel(W, H, aoMat, [0, H / 2, -D / 2 + 0.005]), panel(D, H, aoMat, [-W / 2 + 0.005, H / 2, 0], [0, Math.PI / 2, 0]));
}

function windowOn(g, { x, y = 1.0, w = 1.6, h = 1.3, z = -D / 2 + 0.04, sky, curtains, rotY = 0 }) {
  const grp = new THREE.Group();
  const skyMat = new THREE.MeshBasicMaterial({ map: sky });
  grp.add(panel(w, h, skyMat, [0, y + h / 2, 0.01]));
  const f = '#f7f3ea', t = 0.07;
  grp.add(block([w + t * 2, t, 0.1], f, [0, y - t, 0]), block([w + t * 2, t, 0.1], f, [0, y + h, 0]));
  grp.add(block([t, h, 0.1], f, [-w / 2 - t / 2, y, 0]), block([t, h, 0.1], f, [w / 2 + t / 2, y, 0]));
  grp.add(block([t * 0.6, h, 0.06], f, [0, y, 0.02]), block([w, t * 0.6, 0.06], f, [0, y + h / 2 - 0.02, 0.02]));
  grp.add(block([w + 0.4, 0.06, 0.22], f, [0, y - 0.13, 0.08]));
  if (curtains) for (const s of [-1, 1]) {
    grp.add(block([0.38, h + 0.55, 0.12], curtains, [s * (w / 2 + 0.16), y - 0.25, 0.12], { radius: 0.05 }));
  }
  if (curtains) grp.add(block([w + 1.2, 0.05, 0.05], '#b88a3a', [0, y + h + 0.3, 0.18], { radius: 0.02 }));
  grp.position.set(x, 0, z); grp.rotation.y = rotY;
  g.add(grp);
}

function skyTex(mood) {
  return canvasTex(256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    if (mood === 'night') { gr.addColorStop(0, '#0b1a4a'); gr.addColorStop(1, '#2a4fa8'); }
    else if (mood === 'evening') { gr.addColorStop(0, '#f39a5b'); gr.addColorStop(1, '#ffd79a'); }
    else { gr.addColorStop(0, '#8fd0f5'); gr.addColorStop(1, '#d9f1ff'); }
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    if (mood === 'night') { c.fillStyle = '#f6f2d8'; c.beginPath(); c.arc(w * 0.3, h * 0.55, 34, 0, 7); c.fill(); for (let i = 0; i < 30; i++) { c.fillRect(Math.random() * w, Math.random() * h * 0.6, 2, 2); } }
    else { c.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of [[60, 90, 26], [90, 80, 32], [120, 92, 24], [190, 150, 20], [214, 142, 26]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } c.fillStyle = '#7fbf6a'; c.fillRect(0, h * 0.82, w, h); }
  });
}

function poster(g, x, y, z, w, h, paint, rotY = 0) {
  const tex = canvasTex(128, Math.round(128 * h / w), paint);
  const grp = new THREE.Group();
  grp.add(block([w + 0.06, h + 0.06, 0.04], '#2b2b35', [0, 0, 0]));
  grp.add(panel(w, h, new THREE.MeshBasicMaterial({ map: tex }), [0, h / 2 + 0.03, 0.025]));
  grp.position.set(x, y, z); grp.rotation.y = rotY;
  g.add(grp);
}
const doodle = (bg, fg) => (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.beginPath(); c.arc(w / 2, h / 2, w / 4, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#222'; c.fillRect(w / 2 - 10, h / 2 - 6, 6, 6); c.fillRect(w / 2 + 6, h / 2 - 6, 6, 6); };

function plant(g, x, z, s = 1) {
  g.add(cylinder(0.2 * s, 0.15 * s, 0.35 * s, '#c86b3c', [x, 0, z]));
  for (const [dx, dy, dz, r] of [[0, 0.65, 0, 0.17], [-0.15, 0.85, 0.05, 0.13], [0.16, 0.9, -0.03, 0.14], [0.02, 1.08, 0.02, 0.12], [-0.12, 0.5, 0.1, 0.12]])
    g.add(sphere(r * s, '#3f9a5a', [x + dx * s, dy * s, z + dz * s], { scale: [1, 0.8, 0.5] }));
  g.add(cylinder(0.015, 0.015, 0.7 * s, '#2f6b3a', [x, 0.3 * s, z], { ink: false }));
}

function floorLamp(g, x, z, on) {
  g.add(cylinder(0.18, 0.2, 0.04, '#2d2f3a', [x, 0, z]));
  g.add(cylinder(0.02, 0.02, 1.45, '#2d2f3a', [x, 0.04, z]));
  g.add(cylinder(0.17, 0.3, 0.32, '#e8e4dc', [x, 1.45, z], { matOpts: on ? { emissive: '#ffcf7a', emissiveIntensity: 0.5 } : {} }));
}

function couch(g, x, z, color = '#c8332b', rotY = 0) {
  const c = new THREE.Group();
  c.add(block([2.3, 0.42, 0.95], color, [0, 0.1, 0], { radius: 0.1 }));
  c.add(block([2.3, 0.62, 0.28], color, [0, 0.45, -0.36], { radius: 0.12 }));
  for (const s of [-1, 1]) c.add(block([0.26, 0.62, 0.95], color, [s * 1.15, 0.1, 0], { radius: 0.1 }));
  for (const s of [-1, 1]) c.add(block([1.0, 0.16, 0.7], color, [s * 0.52, 0.5, 0.06], { radius: 0.07 }));
  for (const s of [-1, 1]) c.add(cylinder(0.04, 0.03, 0.1, '#3a2a20', [s * 1.05, 0, 0.35]));
  c.position.set(x, 0, z); c.rotation.y = rotY; g.add(c);
  return { seatY: 0.62 };
}

// ---------------------------------------------------------------- sets
export const SETS = {
  living_room(mood) {
    const g = new THREE.Group();
    const wallpaper = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#efe6d2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e3d6bb'; for (let i = 0; i < w; i += 32) c.fillRect(i, 0, 10, h); }, [6, 3]);
    const wood = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c99a62'; c.fillRect(0, 0, w, h); c.strokeStyle = '#a97b47'; c.lineWidth = 3; for (let i = 0; i < h; i += 32) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } for (let i = 0; i < 12; i++) { const y = Math.floor(Math.random() * 8) * 32; c.beginPath(); c.moveTo(Math.random() * w, y); c.lineTo(Math.random() * w, y + 32); c.stroke(); } }, [4, 4]);
    shell(g, { floorMat: toon('#ffffff', { map: wood }), wallMat: toon('#ffffff', { map: wallpaper }) });
    // rug: cream with red border
    const rug = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#b8402f'; c.fillRect(0, 0, w, h); c.fillStyle = '#efe7dc'; c.fillRect(14, 14, w - 28, h - 28); });
    g.add(panel(3.6, 3.0, toon('#ffffff', { map: rug }), [0.2, 0.005, -0.3], [-Math.PI / 2, 0, 0]));
    windowOn(g, { x: 1.4, y: 1.0, w: 1.7, h: 1.4, sky: skyTex(mood), curtains: '#f2b632' });
    const seat = couch(g, 0.1, -2.35);
    poster(g, -2.2, 1.7, -2.97, 0.42, 0.52, doodle('#7fc8e8', '#ffffff'));
    poster(g, -1.6, 1.95, -2.97, 0.34, 0.34, doodle('#f3c6a0', '#f28b3c'));
    poster(g, -1.65, 1.35, -2.97, 0.4, 0.3, doodle('#ffffff', '#ffd24a'));
    poster(g, -1.05, 1.65, -2.97, 0.36, 0.44, doodle('#ffe3e8', '#ff8fa3'));
    // side table + table lamp + tablet frame
    g.add(block([0.55, 0.6, 0.45], '#7a5236', [-1.55, 0, -2.6]));
    g.add(cylinder(0.12, 0.16, 0.3, '#2f8a9e', [-1.55, 0.6, -2.62]));
    g.add(cylinder(0.12, 0.22, 0.26, '#d9dde3', [-1.55, 0.95, -2.62], { matOpts: mood === 'night' ? { emissive: '#ffcf7a', emissiveIntensity: 0.6 } : {} }));
    floorLamp(g, 1.75, -2.5, mood === 'night');
    plant(g, -2.55, -2.45, 1.2);
    return { group: g, spots: { couch: [0.1, -1.82], couch_left: [-0.5, -1.82], couch_right: [0.7, -1.82], center: [0, -0.4], front: [0.2, -0.6], window: [1.4, -2.0], lamp: [1.6, -2.0], plant: [-2.2, -2.0], door: [-2.4, 0.5] }, seatY: seat.seatY };
  },

  kitchen(mood) {
    const g = new THREE.Group();
    const checker = canvasTex(128, 128, (c, w, h) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? '#f5f7f2' : '#25a6a6'; c.fillRect(x * 64, y * 64, 64, 64); } }, [7, 7]);
    shell(g, { wall: '#f6d24a', floorMat: toon('#ffffff', { map: checker }) });
    windowOn(g, { x: -1.4, y: 1.25, w: 1.0, h: 0.9, sky: skyTex(mood) });
    // lower cabinets + counter along back wall (left part)
    for (let i = 0; i < 4; i++) g.add(block([0.62, 0.86, 0.6], '#62c5c0', [-2.5 + i * 0.64, 0, -2.66], { radius: 0.03 }));
    g.add(block([2.7, 0.07, 0.68], '#fbfbf6', [-1.54, 0.86, -2.64]));
    for (let i = 0; i < 4; i++) g.add(block([0.12, 0.03, 0.02], '#2b2b35', [-2.5 + i * 0.64, 0.7, -2.34]));
    // upper cabinets
    for (let i = 0; i < 2; i++) g.add(block([0.62, 0.62, 0.36], '#62c5c0', [-2.5 + i * 0.64, 1.85, -2.8]));
    // fridge
    const fridge = new THREE.Group();
    fridge.add(block([0.85, 1.85, 0.72], '#bfe3ea', [0, 0, 0], { radius: 0.12 }));
    fridge.add(block([0.05, 0.4, 0.05], '#e8eef0', [-0.34, 1.1, 0.38]));
    fridge.add(block([0.05, 0.3, 0.05], '#e8eef0', [-0.34, 0.6, 0.38]));
    fridge.add(block([0.8, 0.02, 0.02], '#8fb8c2', [0, 1.0, 0.37], { ink: false }));
    for (const [x, y, c] of [[0.1, 1.45, '#ff6b6b'], [0.2, 1.2, '#ffd24a'], [-0.05, 0.75, '#7bd389']]) fridge.add(block([0.18, 0.2, 0.02], c, [x, y, 0.37], { radius: 0.01 }));
    fridge.position.set(0.6, 0, -2.6); g.add(fridge);
    // door with window
    const door = new THREE.Group();
    door.add(block([0.95, 2.1, 0.08], '#fbfbf6', [0, 0, 0]));
    door.add(panel(0.6, 0.7, new THREE.MeshBasicMaterial({ map: skyTex(mood) }), [0, 1.6, 0.05]));
    door.add(sphere(0.04, '#c9a43a', [-0.36, 1.0, 0.07]));
    door.position.set(1.8, 0, -2.95); g.add(door);
    // wall phone + pendant lamp
    g.add(block([0.08, 0.3, 0.16], '#d8382f', [-2.95, 1.45, -1.0]));
    g.add(cylinder(0.008, 0.008, 0.5, INK, [-0.4, 2.5, -1.3], { ink: false, castShadow: false }));
    g.add(cylinder(0.08, 0.42, 0.3, '#3fb3b0', [-0.4, 2.22, -1.3], { castShadow: false, matOpts: { emissive: '#ffe8a8', emissiveIntensity: mood === 'night' ? 0.4 : 0.05 } }));
    g.add(block([0.12, 0.25, 0.12], '#ffffff', [-1.0, 0.93, -2.6]));             // mug/tin
    g.add(sphere(0.1, '#f0a33b', [-2.2, 1.02, -2.6]));                            // pumpkin
    return { group: g, spots: { counter: [-1.6, -1.9], fridge: [0.6, -1.7], door: [1.8, -2.2], center: [0, -0.5], phone: [-2.55, -1.0], window: [-1.4, -2.0] }, seatY: 0.6 };
  },
};

// Lighting moods matched by eye to the reference: warm day, deep-blue night, orange evening.
export function light(scene, mood, renderer) {
  const L = new THREE.Group();
  const cfg = {
    day: { amb: ['#fff4e0', '#9c8466', 1.05], sun: ['#fff1d6', 2.6, [3, 5, 4]], bg: '#d9f1ff', exp: 1.0 },
    evening: { amb: ['#ffd2a6', '#7a5a7a', 1.3], sun: ['#ffb070', 2.2, [4, 3, 3]], bg: '#ffd79a', exp: 1.0 },
    night: { amb: ['#4f6cff', '#141a55', 1.1], sun: ['#7d95ff', 0.9, [2, 5, 4]], bg: '#0b1a4a', exp: 1.05 },
  }[mood] || {};
  L.add(new THREE.HemisphereLight(cfg.amb[0], cfg.amb[1], cfg.amb[2]));
  const d = new THREE.DirectionalLight(cfg.sun[0], cfg.sun[1]);
  d.position.set(...cfg.sun[2]); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048); d.shadow.camera.left = -5; d.shadow.camera.right = 5; d.shadow.camera.top = 5; d.shadow.camera.bottom = -5; d.shadow.bias = -0.0005; d.shadow.radius = 4;
  L.add(d);
  if (mood === 'night') { const p = new THREE.PointLight('#ffc070', 6, 6, 1.6); p.position.set(1.75, 1.6, -2.2); L.add(p); }
  scene.background = new THREE.Color(cfg.bg);
  renderer.toneMappingExposure = cfg.exp;
  scene.add(L);
  return L;
}
