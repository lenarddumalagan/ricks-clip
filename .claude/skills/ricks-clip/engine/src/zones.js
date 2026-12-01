// Zones = locations. All zones live in ONE continuous world (see world.js); each builder
// works in zone-local metres and returns { group, spots, seatY, lights, rooms, portals }.
// Interiors are REAL rooms: four thick walls, a ceiling, and real openings (doorways,
// windows). Default footprint x -3..3, z -3..4 (back wall z=-3). The camera stays inside a
// room while it films someone in it, and travels between rooms only through openings
// (`portals`, used by the automatic glide routing).
import * as THREE from 'three';
import { block, cylinder, sphere, cone, toon, wall, panel, glass, glow, labelTex, canvasTex, INK } from './materials.js';

const T = 0.15; // wall thickness

function aoWash() {
  // soft painted AO toward corners: lighting depth, not surface clutter
  const tex = canvasTex(256, 128, (c, W, Hh) => {
    let gr = c.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, 'rgba(40,20,40,.22)'); gr.addColorStop(0.25, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,20,40,.2)');
    c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
    gr = c.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(40,20,40,.25)'); gr.addColorStop(0.15, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,20,40,.25)');
    c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
  });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
}

// Thick wall (extruded) with openings. Local x runs along the wall, centred; y up.
export function thickWall(len, h, color, holes = [], o = {}) {
  const s = new THREE.Shape();
  s.moveTo(-len / 2, 0); s.lineTo(len / 2, 0); s.lineTo(len / 2, h); s.lineTo(-len / 2, h); s.closePath();
  for (const ho of holes) {
    const p = new THREE.Path();
    p.moveTo(ho.x - ho.w / 2, ho.y); p.lineTo(ho.x + ho.w / 2, ho.y); p.lineTo(ho.x + ho.w / 2, ho.y + ho.h); p.lineTo(ho.x - ho.w / 2, ho.y + ho.h); p.closePath();
    s.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: o.thickness ?? T, bevelEnabled: false });
  geo.translate(0, 0, -(o.thickness ?? T) / 2);
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = false; m.receiveShadow = true;   // architecture never darkens the interior
  const g = new THREE.Group(); g.add(m);
  const fc = o.frameColor || '#f7f3ea', t = 0.07, dz = (o.thickness ?? T) + 0.05;
  for (const ho of holes) {
    if (ho.y > 0.01) g.add(block([ho.w + 2 * t, t, dz], fc, [ho.x, ho.y - t, 0], { castShadow: false }));
    g.add(block([ho.w + 2 * t, t, dz], fc, [ho.x, ho.y + ho.h, 0], { castShadow: false }));
    g.add(block([t, ho.h, dz], fc, [ho.x - ho.w / 2 - t / 2, ho.y, 0], { castShadow: false }), block([t, ho.h, dz], fc, [ho.x + ho.w / 2 + t / 2, ho.y, 0], { castShadow: false }));
  }
  return g;
}

// A closed room. Openings per wall: back/front hole.x = world x; left/right hole.x = world z.
// Returns the room box and its portals (one per opening, with the outward normal).
function room(g, { x0 = -3, x1 = 3, z0 = -3, z1 = 4, h = 3.2, wallColor, leftColor, rightColor, frontColor,
  floorColor = '#c99a62', floorMap = null, back = [], front = [], left = [], right = [], trim = '#f4efe4', ceiling = '#f6f1e6' }) {
  const W = x1 - x0, D = z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  const sides = [
    { holes: back, len: W, color: wallColor, pos: [xm, z0 - T / 2], rot: 0, n: [0, -1], along: (hx) => hx - xm, inner: [0, 1] },
    { holes: front, len: W, color: frontColor || wallColor, pos: [xm, z1 + T / 2], rot: 0, n: [0, 1], along: (hx) => hx - xm, inner: [0, -1] },
    { holes: left, len: D, color: leftColor || wallColor, pos: [x0 - T / 2, zm], rot: -Math.PI / 2, n: [-1, 0], along: (hz) => hz - zm, inner: [1, 0] },
    { holes: right, len: D, color: rightColor || wallColor, pos: [x1 + T / 2, zm], rot: -Math.PI / 2, n: [1, 0], along: (hz) => hz - zm, inner: [-1, 0] },
  ];
  const portals = [];
  const ao = aoWash();
  for (const sd of sides) {
    const holes = sd.holes.map((ho) => ({ ...ho, x: sd.along(ho.x) }));
    const w = thickWall(sd.len + 2 * T, h, sd.color, holes);
    w.position.set(sd.pos[0], 0, sd.pos[1]); w.rotation.y = sd.rot; g.add(w);
    const a = panel(sd.len, h, ao, [sd.pos[0] + sd.inner[0] * (T / 2 + 0.005), h / 2, sd.pos[1] + sd.inner[1] * (T / 2 + 0.005)], [0, sd.rot === 0 ? (sd.inner[1] > 0 ? 0 : Math.PI) : (sd.inner[0] > 0 ? Math.PI / 2 : -Math.PI / 2), 0]);
    g.add(a);
    // skirting
    const sk = sd.rot === 0 ? [sd.len, 0.12, 0.04] : [0.04, 0.12, sd.len];
    g.add(block(sk, trim, [sd.pos[0] + sd.inner[0] * (T / 2 + 0.02), 0, sd.pos[1] + sd.inner[1] * (T / 2 + 0.02)], { castShadow: false }));
    for (const ho of sd.holes) {
      const c = sd.rot === 0 ? [ho.x, sd.pos[1]] : [sd.pos[0], ho.x];
      portals.push({ p: c, y0: ho.y, y1: ho.y + ho.h, w: ho.w, n: sd.n, door: ho.y < 0.05 });
    }
  }
  const floor = floorMap ? panel(W, D, toon('#ffffff', { map: floorMap }), [xm, 0.001, zm], [-Math.PI / 2, 0, 0])
    : block([W + 2 * T, 0.06, D + 2 * T], floorColor, [xm, -0.06, zm], { ink: false, castShadow: false, radius: 0.01 });
  g.add(floor);
  if (ceiling) { const c = block([W + 2 * T, 0.1, D + 2 * T], ceiling, [xm, h, zm], { ink: false, castShadow: false, radius: 0.01 }); g.add(c); }
  return { rooms: [{ min: [x0, z0], max: [x1, z1], h }], portals };
}
function checkerTex(a, b, n) {
  const tex = canvasTex(128, 128, (c) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? b : a; c.fillRect(x * 64, y * 64, 64, 64); } }, [n[0] / 2, n[1] / 2]);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
function curtains(g, x, y, w, h, color) {
  for (const s of [-1, 1]) g.add(block([0.36, h + 0.5, 0.1], color, [x + s * (w / 2 + 0.18), y - 0.25, -2.88], { radius: 0.05 }));
  g.add(block([w + 1.1, 0.05, 0.05], '#b88a3a', [x, y + h + 0.28, -2.86], { radius: 0.02 }));
}
function plant(g, x, z, s = 1) {
  g.add(cylinder(0.2 * s, 0.15 * s, 0.35 * s, '#c86b3c', [x, 0, z]));
  g.add(sphere(0.32 * s, '#3f9a5a', [x, 0.75 * s, z], { detail: 1 }));
}
function couch(g, x, z, color = '#c8332b') {
  const c = new THREE.Group();
  c.add(block([2.3, 0.42, 0.95], color, [0, 0.1, 0], { radius: 0.08 }));
  c.add(block([2.3, 0.7, 0.28], color, [0, 0.45, -0.36], { radius: 0.1 }));
  for (const s of [-1, 1]) c.add(block([0.26, 0.62, 0.95], color, [s * 1.15, 0.1, 0], { radius: 0.08 }));
  for (const s of [-1, 1]) c.add(block([1.0, 0.14, 0.7], color, [s * 0.52, 0.5, 0.06], { radius: 0.06 }));
  c.position.set(x, 0, z); g.add(c);
}
function door(g, x, z, color = '#fbfbf6', rotY = 0) {
  const d = new THREE.Group();
  d.add(block([0.95, 2.1, 0.08], color, [0, 0, 0]));
  d.add(sphere(0.04, '#c9a43a', [-0.36, 1.0, 0.07], { detail: 1 }));
  d.position.set(x, 0, z); d.rotation.y = rotY; g.add(d);
}

export const ZONES = {
  living_room(mood) {
    const g = new THREE.Group();
    const shell = room(g, { wallColor: '#efe6d2', floorColor: '#c99a62', back: [{ x: 1.4, y: 0.95, w: 1.7, h: 1.4 }], right: [{ x: -0.2, y: 0, w: 1.2, h: 2.3 }] });
    g.add(block([3.6, 0.02, 3.0], '#b8402f', [0.2, 0, -0.3], { ink: false, castShadow: false, radius: 0.005 }));
    g.add(block([3.3, 0.025, 2.7], '#efe7dc', [0.2, 0, -0.3], { ink: false, castShadow: false, radius: 0.005 }));
    curtains(g, 1.4, 0.95, 1.7, 1.4, '#f2b632');
    couch(g, 0.1, -2.35);
    for (const [x, y, w, h, c] of [[-2.2, 1.7, 0.42, 0.52, '#7fc8e8'], [-1.6, 1.95, 0.34, 0.34, '#f28b3c'], [-1.05, 1.6, 0.36, 0.44, '#ff8fa3']]) {
      g.add(block([w + 0.06, h + 0.06, 0.04], '#2b2b35', [x, y, -2.97])); g.add(block([w, h, 0.02], c, [x, y + 0.03, -2.94], { ink: false }));
    }
    g.add(block([0.55, 0.6, 0.45], '#7a5236', [-1.55, 0, -2.6]));
    g.add(cylinder(0.12, 0.16, 0.3, '#2f8a9e', [-1.55, 0.6, -2.62]));
    g.add(cylinder(0.12, 0.22, 0.26, '#d9dde3', [-1.55, 0.95, -2.62], { matOpts: mood === 'night' ? { emissive: '#ffcf7a', emissiveIntensity: 0.6 } : {} }));
    g.add(cylinder(0.18, 0.2, 0.04, '#2d2f3a', [1.75, 0, -2.5]), cylinder(0.02, 0.02, 1.45, '#2d2f3a', [1.75, 0.04, -2.5]));
    g.add(cylinder(0.17, 0.3, 0.32, '#e8e4dc', [1.75, 1.45, -2.5], { matOpts: mood === 'night' ? { emissive: '#ffcf7a', emissiveIntensity: 0.5 } : {} }));
    plant(g, -2.55, -2.45, 1.2);
    return { group: g, seatY: 0.62, lights: mood === 'night' ? [[1.75, 1.6, -2.2]] : [], ...shell,
      spots: { couch: [0.1, -1.82], couch_left: [-0.5, -1.82], couch_right: [0.7, -1.82], center: [0, -0.4], front: [0.2, -0.6], window: [1.4, -2.0], lamp: [1.6, -2.0], plant: [-2.2, -2.0], doorway: [2.85, -0.2] } };
  },

  kitchen(mood) {
    const g = new THREE.Group();
    const shell = room(g, { wallColor: '#f6d24a', floorMap: checkerTex('#25a6a6', '#f5f7f2', [8, 9]), back: [{ x: -1.4, y: 1.25, w: 1.0, h: 0.9 }], left: [{ x: -0.2, y: 0, w: 1.2, h: 2.3 }] });
    for (let i = 0; i < 4; i++) g.add(block([0.62, 0.86, 0.6], '#62c5c0', [-2.5 + i * 0.64, 0, -2.66]));
    g.add(block([2.7, 0.07, 0.68], '#fbfbf6', [-1.54, 0.86, -2.64]));
    for (let i = 0; i < 2; i++) g.add(block([0.62, 0.62, 0.36], '#62c5c0', [-2.5 + i * 0.64, 1.85, -2.8]));
    const fr = new THREE.Group();
    fr.add(block([0.85, 1.85, 0.72], '#bfe3ea', [0, 0, 0], { radius: 0.1 }));
    fr.add(block([0.05, 0.4, 0.05], '#e8eef0', [-0.34, 1.1, 0.38]));
    fr.add(block([0.18, 0.2, 0.02], '#ff6b6b', [0.1, 1.45, 0.37], { radius: 0.01 }));
    fr.position.set(0.6, 0, -2.6); g.add(fr);
    door(g, 1.8, -2.95);
    g.add(block([0.16, 0.3, 0.08], '#d8382f', [-0.05, 1.45, -2.9]));
    g.add(cylinder(0.008, 0.008, 0.6, INK, [-0.4, 2.6, -1.3], { ink: false, castShadow: false }));
    g.add(cylinder(0.08, 0.42, 0.3, '#3fb3b0', [-0.4, 2.35, -1.3], { castShadow: false, matOpts: { emissive: '#ffe8a8', emissiveIntensity: mood === 'night' ? 0.4 : 0.05 } }));
    return { group: g, seatY: 0.6, lights: mood === 'night' ? [[-0.4, 2.0, -1.3]] : [], ...shell,
      spots: { counter: [-1.6, -1.9], counter_top: [-1.6, -2.6, 0.93], fridge: [0.6, -1.7], door: [1.8, -2.2], center: [0, -0.5], phone: [-0.05, -2.45], doorway: [-2.85, -0.2], window: [-1.4, -2.0] } };
  },

  office(mood) {
    const g = new THREE.Group();
    const shell = room(g, { wallColor: '#dfe6ee', leftColor: '#c9d6e4', floorColor: '#8193ab', back: [{ x: 0.3, y: 0.8, w: 3.6, h: 1.9 }], trim: '#e9eef4' });
    door(g, -2.9, 1.6, '#fbfbf6', Math.PI / 2);
    // desk faces the camera: character sits BEHIND it (spot 'desk'), window behind them
    g.add(block([1.8, 0.06, 0.8], '#b07a4a', [-0.2, 0.74, -1.0]));
    g.add(block([1.8, 0.62, 0.05], '#9a6a40', [-0.2, 0.12, -0.62]));                  // modesty panel
    for (const s of [-1, 1]) g.add(block([0.06, 0.74, 0.72], '#8b5e38', [-0.2 + s * 0.84, 0, -1.0]));
    g.add(block([0.6, 0.38, 0.05], '#2b2f3a', [-0.75, 0.92, -0.85], { rotY: 0.35 }));  // monitor back faces camera
    g.add(block([0.08, 0.14, 0.08], '#2b2f3a', [-0.75, 0.78, -0.9]));
    g.add(cylinder(0.25, 0.25, 0.05, '#2b2f3a', [-0.2, 0.05, -2.05]), cylinder(0.03, 0.03, 0.38, '#2b2f3a', [-0.2, 0.08, -2.05]));
    g.add(block([0.5, 0.08, 0.48], '#3c4a64', [-0.2, 0.46, -2.0]), block([0.55, 0.75, 0.08], '#3c4a64', [-0.2, 0.52, -2.25]));
    // filing cabinet + water cooler + wall clock + plant
    g.add(block([0.5, 1.3, 0.6], '#9aa7b6', [-2.55, 0, -2.5]));
    for (let i = 0; i < 3; i++) g.add(block([0.2, 0.03, 0.02], '#2b2f3a', [-2.55, 0.3 + i * 0.4, -2.19], { ink: false }));
    g.add(cylinder(0.18, 0.18, 1.0, '#e9eef4', [2.4, 0, -2.4]), cylinder(0.16, 0.16, 0.45, '#7fc8f8', [2.4, 1.0, -2.4], { material: glass('#7fc8f8', 0.7) }));
    const clock = cylinder(0.25, 0.25, 0.05, '#ffffff', [-1.6, 2.1, -2.97]); clock.rotation.x = Math.PI / 2; g.add(clock);
    plant(g, 2.5, -1.2, 1.1);
    return { group: g, seatY: 0.5, lights: [], ...shell,
      spots: { desk: [-0.2, -1.75], desk_side: [1.0, -1.2], desk_top: [0.25, -0.9, 0.8], desk_left: [-0.65, -0.95, 0.8], front: [-0.2, -0.1], window: [0.6, -2.4], cabinet: [-2.2, -2.0], cooler: [2.1, -2.0], center: [0.2, 0.2], door: [-2.4, 1.0] } };
  },

  street(mood, ctx) {
    // Road along x (z -3.5..3.5), back sidewalk to z=-6, tower fronts from z=-6.
    const g = new THREE.Group();
    g.add(block([40, 0.05, 7], '#4a4f5c', [0, -0.05, 0], { ink: false, castShadow: false, radius: 0.005 }));
    for (let x = -18; x <= 18; x += 3) g.add(block([1.4, 0.01, 0.15], '#f5e6a8', [x, 0, 0], { ink: false, castShadow: false, radius: 0.002 }));
    for (const z of [-4.75, 4.5]) g.add(block([40, 0.15, z < 0 ? 2.5 : 2], '#cfd3d8', [0, -0.03, z], { castShadow: false, radius: 0.01 }));
    for (let i = 0; i < 5; i++) g.add(block([0.5, 0.01, 2.6], '#f2f2f2', [6 + i * 0.8, 0, 0], { ink: false, castShadow: false, radius: 0.002 }));
    // background towers (low-poly blocks with window bands); story towers come in as props
    const cols = ['#9fb4c8', '#c7b39a', '#8fa7a0', '#b3a0b8', '#a9b8c9'];
    (ctx.spec.backdrop ?? [[-16, 10, 5], [-10, 14, 5], [10, 11, 5], [16, 16, 5]]).forEach(([x, floors, w], i) => {
      ctx.addProp({ id: (ctx.zoneId + '.bg' + i), type: 'tower', at: [x, -6 - w / 2], floors, width: w, depth: w, color: cols[i % cols.length], bg: true });
    });
    for (const x of [-10, -3, 4, 11]) {
      g.add(cylinder(0.05, 0.06, 3.2, '#3a3f4c', [x, 0, -3.8]));
      g.add(block([0.5, 0.12, 0.25], '#3a3f4c', [x + 0.2, 3.2, -3.8]));
      g.add(sphere(0.12, '#fff3c4', [x + 0.35, 3.15, -3.8], { matOpts: mood === 'night' ? { emissive: '#ffd98a', emissiveIntensity: 1 } : {}, ink: false, detail: 0 }));
    }
    for (const x of [-16, -5.5, 2, 13]) { g.add(cylinder(0.08, 0.1, 1.0, '#7a5236', [x, 0, 4.7])); g.add(cone(0.6, 1.4, '#3f9a5a', [x, 0.9, 4.7])); }
    return { group: g, seatY: 0.45, lights: mood === 'night' ? [[-3, 3, -3.6], [4, 3, -3.6]] : [],
      spots: { curb: [0, -3.8], sidewalk: [0, -4.6], sidewalk_front: [0, 4.4], road: [0, 0], crosswalk: [7.6, 0], lane_left: [-6, -1.5], lane_right: [6, 1.5], tower: [0, -6.5] } };
  },

  glass_elevator(mood, ctx) {
    // Plaza in front of a hollow office tower; the glass lift rides up INSIDE its atrium.
    // Props made: <zone>.tower (hollow tower, keyable highlight) and <zone>.lift (elevator).
    const g = new THREE.Group();
    if (ctx.spec.plaza !== false) g.add(block([24, 0.1, 20], '#d8dde3', [0, -0.08, 2], { castShadow: false, radius: 0.01 }));
    const floors = ctx.spec.floors || 19, fh = 3, W = 12, D = 12;
    ctx.addProp({ id: ctx.zoneId + '.tower', type: 'tower', hollow: true, at: [0, -D / 2], floors, floorHeight: fh, width: W, depth: D, color: ctx.spec.color || '#c9d3de' });
    ctx.addProp({ id: ctx.zoneId + '.lift', type: 'elevator', at: [0, -D + 2.0], floors, floorHeight: fh, floor: ctx.spec.startFloor || 1 });
    plant(g, -3.5, 2.5, 1.4); plant(g, 3.5, 2.5, 1.4);
    return { group: g, seatY: 0.45, lights: [],
      spots: { plaza: [0, 4], entrance: [0, 0.8], lobby: [0, -3.5], desk: [-3, -4], lift: [0, -D + 2.0], lift_door: [0, -D + 3.6], left: [-3, 3], right: [3, 3] } };
  },

  house_front(mood) {
    const g = new THREE.Group();
    g.add(block([16, 0.06, 10], '#5cb85c', [0, -0.06, 2], { ink: false, castShadow: false, radius: 0.005 }));
    g.add(block([1.2, 0.02, 4.5], '#d9cbb2', [0, 0, 0.8], { ink: false, castShadow: false, radius: 0.005 }));
    const f = wall(8, 3.4, '#8fd3cf', [{ x: 0, y: 0, w: 1.0, h: 2.1 }, { x: -2.4, y: 1.0, w: 1.4, h: 1.2 }, { x: 2.4, y: 1.0, w: 1.4, h: 1.2 }]);
    f.position.set(0, 0, -1.5); g.add(f);
    g.add(block([8.2, 3.4, 4], '#7cc4bf', [0, 0, -3.6], { ink: false }));
    const roof = cone(5.9, 2.0, '#5b4a6e', [0, 3.4, -3.5], { seg: 4 }); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.75); g.add(roof);
    door(g, 0, -1.45, '#e0402f');
    for (const x of [-2.4, 2.4]) for (const s of [-1, 1]) g.add(block([0.35, 1.3, 0.06], '#2b3a67', [x + s * 0.95, 0.95, -1.42]));
    for (const x of [-2.4, 2.4]) g.add(block([1.4, 1.2, 0.02], '#2a3550', [x, 1.0, -1.55], { ink: false }));
    g.add(sphere(0.6, '#3f9a5a', [-3.6, 0.45, -0.8], { detail: 1 }), sphere(0.5, '#3f9a5a', [3.6, 0.4, -0.8], { detail: 1 }));
    return { group: g, seatY: 0.45, lights: [],
      spots: { door: [0, -0.9], path: [0, 1.0], lawn_left: [-2.5, 0.8], lawn_right: [2.5, 0.8], sign: [3.0, 1.6], street: [0, 4] } };
  },
};
