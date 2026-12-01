// Diegetic data props. Rule: numbers, charts and story beats are PHYSICAL objects in the
// 3D world (stacked check piles, a 19-floor button panel, lit window bands on a tower,
// a coin board), never flat 2D overlays. Every prop is keyable: world.js interpolates
// its state over time from `keys`, then calls apply(state).
//
// factory(spec) -> { group, apply(state, t), focus(state) -> local [x,y,z], ride?(state) -> y }
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, cylinder, sphere, toon, glow, glass, inkMaterial, labelTex, textGeo, INK } from './materials.js';
import { thickWall } from './zones.js';

const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------- pile
const PILE = {
  checks: { geo: () => new RoundedBoxGeometry(0.32, 0.012, 0.15, 1, 0.004), color: '#d6edd0', per: 40, ink: 0.004, jitter: 0.08 },
  cash: { geo: () => new RoundedBoxGeometry(0.3, 0.05, 0.14, 1, 0.008), color: '#6fbf73', per: 14, ink: 0.006, jitter: 0.04 },
  coins: { geo: () => new THREE.CylinderGeometry(0.06, 0.06, 0.018, 14), color: '#f2c230', per: 22, ink: 0.004, jitter: 0.02 },
  gold: { geo: () => new RoundedBoxGeometry(0.28, 0.09, 0.13, 1, 0.01), color: '#f2c230', per: 10, ink: 0.008, jitter: 0.0 },
  papers: { geo: () => new RoundedBoxGeometry(0.3, 0.01, 0.4, 1, 0.003), color: '#fbfbf6', per: 60, ink: 0.003, jitter: 0.1 },
  boxes: { geo: () => new RoundedBoxGeometry(0.5, 0.4, 0.4, 1, 0.02), color: '#c99a62', per: 5, ink: 0.012, jitter: 0.05 },
};
function pile(spec) {
  const k = PILE[spec.kind || 'cash'];
  const max = spec.max || Math.max(spec.count || 0, ...((spec.keys || []).map((x) => x.count || 0)), 1);
  const per = spec.perColumn || k.per;
  const geo = k.geo(); geo.computeBoundingBox();
  const ih = geo.boundingBox.max.y - geo.boundingBox.min.y;
  const mesh = new THREE.InstancedMesh(geo, toon(spec.color || k.color), max);
  const hull = new THREE.InstancedMesh(geo, inkMaterial(k.ink), max);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.frustumCulled = hull.frustumCulled = false; // bounds would be cached while count is 0
  const r = rnd(spec.seed || 7), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const cols = Math.ceil(max / per), gw = Math.ceil(Math.sqrt(cols)), sp = (spec.spacing || 0.42);
  for (let i = 0; i < max; i++) {
    const c = Math.floor(i / per), lvl = i % per;
    const x = ((c % gw) - (gw - 1) / 2) * sp + (r() - 0.5) * k.jitter * 0.3;
    const z = (Math.floor(c / gw)) * sp + (r() - 0.5) * k.jitter * 0.3;
    e.set(0, (r() - 0.5) * k.jitter * 4, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, ih / 2 + lvl * ih, z), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m); hull.setMatrixAt(i, m);
  }
  const g = new THREE.Group(); g.add(mesh, hull);
  const height = (n) => Math.min(n, per) * ih;
  return {
    group: g,
    apply(s) { const n = Math.max(0, Math.min(max, Math.round(s.count ?? max))); mesh.count = hull.count = n; },
    focus: (s) => [0, Math.max(0.1, height(Math.round(s.count ?? max)) / 2), 0],
  };
}

// ---------------------------------------------------------------- button panel
function buttonTex(n, lit) { const t = labelTex(String(n), { w: 128, h: 128, bg: lit ? '#ffd84a' : '#e9edf2', fg: INK, size: 0.55 }); t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; return t; }
function buttonPanel(spec) {
  const floors = spec.floors || 19, cols = spec.cols || 2, rows = Math.ceil(floors / cols);
  const bs = 0.11, gap = 0.035, pw = cols * (bs + gap) + 0.08, ph = rows * (bs + gap) + 0.12;
  const g = new THREE.Group();
  g.add(block([pw, ph, 0.04], spec.color || '#b9c3cf', [0, 0, 0]));
  const buttons = [];
  for (let i = 0; i < floors; i++) {
    const n = i + 1, row = Math.floor(i / cols), col = i % cols;
    const geo = new THREE.CylinderGeometry(bs / 2, bs / 2, 0.025, 20);
    const side = toon('#8e99a6');
    const faces = [buttonTex(n, false), buttonTex(n, true)].map((t) => toon('#ffffff', { map: t }));
    const b = new THREE.Mesh(geo, [side, faces[0], side]);
    b.rotation.x = Math.PI / 2;
    b.position.set((col - (cols - 1) / 2) * (bs + gap), 0.06 + bs / 2 + row * (bs + gap), 0.035);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(bs / 2 + 0.008, 0.008, 6, 20), toon('#55606e'));
    ring.position.copy(b.position); ring.position.z = 0.03;
    g.add(b, ring); buttons.push({ b, faces, ring });
  }
  const litMat = glow('#ffd84a', 1.0), ringMat = toon('#55606e');
  return {
    group: g, height: ph,
    apply(s) {
      const lit = [].concat(s.lit ?? []).map((x) => Math.round(x));
      buttons.forEach((o, i) => { const on = lit.includes(i + 1); o.b.material = [o.b.material[0], o.faces[on ? 1 : 0], o.b.material[2]]; o.ring.material = on ? litMat : ringMat; });
    },
    focus: (s) => [0, ph / 2, 0],
  };
}

// ---------------------------------------------------------------- tower with window bands
function tower(spec) {
  const floors = spec.floors || 19, fh = spec.floorHeight || 1.0, w = spec.width || 6, d = spec.depth || 6;
  const Ht = floors * fh + 0.6, hollow = !!spec.hollow, col = spec.color || '#9fb4c8';
  const g = new THREE.Group();
  let rooms = [], portals = [], outer = d / 2;
  if (!hollow) {
    g.add(block([w, Ht, d], col, [0, 0, 0], { radius: 0.05 }));
  } else {
    // A REAL building: thick shell, entrance, lobby, open atrium with a balcony per floor.
    const t = 0.3, door = { w: 3.2, h: 2.8 };
    const add = (o, x, z, r = 0) => { o.position.set(x, 0, z); o.rotation.y = r; g.add(o); };
    add(thickWall(w, Ht, col, [{ x: 0, y: 0, ...door }], { thickness: t }), 0, d / 2 - t / 2);
    add(thickWall(w, Ht, col, [], { thickness: t }), 0, -d / 2 + t / 2);
    add(thickWall(d - 2 * t, Ht, col, [], { thickness: t }), -w / 2 + t / 2, 0, -Math.PI / 2);
    add(thickWall(d - 2 * t, Ht, col, [], { thickness: t }), w / 2 - t / 2, 0, -Math.PI / 2);
    g.add(block([w, 0.3, d], spec.roofColor || '#7d8fa3', [0, Ht, 0], { castShadow: false, radius: 0.02 }));
    g.add(block([w - 2 * t, 0.06, d - 2 * t], '#e2ddd5', [0, -0.05, 0], { ink: false, castShadow: false, radius: 0.01 }));
    for (let f = 1; f < floors; f++) {
      const y = f * fh;
      for (const sx of [-1, 1]) {
        g.add(block([2.0, 0.25, d - 2 * t], '#f4f1ec', [sx * (w / 2 - t - 1.0), y - 0.25, 0], { castShadow: false, radius: 0.02 }));
        g.add(block([0.06, 0.95, d - 2 * t], '#9fd8ff', [sx * (w / 2 - t - 2.0), y, 0], { material: glass('#9fd8ff', 0.35), castShadow: false, inkWidth: 0.01 }));
      }
      g.add(block([w - 2 * t - 4.0, 0.08, 0.06], '#d9dee6', [0, y - 0.1, -d / 2 + t + 0.03], { ink: false, castShadow: false }));
    }
    // lobby: reception desk + plants (kept sparse: rule 1)
    g.add(block([2.4, 1.0, 0.8], '#b07a4a', [-3, 0, 2]));
    for (const sx of [-1, 1]) { g.add(cylinder(0.3, 0.25, 0.5, '#c86b3c', [sx * 4.2, 0, 4.4])); g.add(sphere(0.5, '#3f9a5a', [sx * 4.2, 1.0, 4.4], { detail: 1 })); }
    outer = d / 2 + 0.01;
    rooms = [{ min: [-w / 2 + t, -d / 2 + t], max: [w / 2 - t, d / 2 - t], h: Ht }];
    portals = [{ p: [0, d / 2 - t / 2], y0: 0, y1: door.h, w: door.w, n: [0, 1], door: true }];
  }
  g.add(block([w * 0.7, 0.5, d * 0.7], spec.roofColor || '#7d8fa3', [0, Ht + (hollow ? 0.3 : 0), 0]));
  const dark = toon(spec.windowColor || '#33476b'), lit = glow(spec.highlightColor || '#ffd84a', 0.85);
  const bands = [];
  for (let f = 0; f < floors; f++) {
    const y = 0.3 + f * fh + fh * 0.28;
    const front = block([w * 0.86, fh * 0.44, 0.06], '#33476b', [0, y, outer], { ink: false, castShadow: false, radius: 0.01, material: dark });
    const side = block([0.06, fh * 0.44, d * 0.86], '#33476b', [w / 2 + (hollow ? 0.01 : 0), y, 0], { ink: false, castShadow: false, radius: 0.01, material: dark });
    if (hollow && f === 0) front.visible = false;            // the entrance is on the ground floor
    g.add(front, side); bands.push([front.userData.mesh, side.userData.mesh]);
  }
  // highlight frame on the facade (outside only), wrapping the highlighted floors
  const hl = block([w + 0.12, 1, 0.22], '#ffd84a', [0, 0, 0], { material: glass('#ffd84a', 0.3), inkWidth: 0.03, castShadow: false });
  hl.position.z = outer; hl.visible = false; g.add(hl);
  return {
    group: g, rooms, portals,
    apply(s) {
      const h = s.highlight;
      const [a, b] = h == null ? [0, -1] : Array.isArray(h) ? [Math.round(h[0]), Math.round(h[1] ?? h[0])] : [Math.round(h), Math.round(h)];
      bands.forEach((pair, i) => { const on = i + 1 >= a && i + 1 <= b; pair[0].material = pair[1].material = on ? lit : dark; });
      if (b >= a && s.frame !== false) {
        hl.visible = true; const y0 = 0.3 + (a - 1) * fh, y1 = 0.3 + b * fh;
        hl.scale.set(1, (y1 - y0), 1); hl.position.y = y0 + (y1 - y0) / 2;
      } else hl.visible = false;
    },
    focus: (s) => { const h = s.highlight; const f = h == null ? floors / 2 : Array.isArray(h) ? (h[0] + (h[1] ?? h[0])) / 2 : h; return [0, 0.3 + (f - 0.5) * fh, outer]; },
    lobbyFocus: () => [0, 1.4, 0],
    entranceFocus: () => [0, 1.4, d / 2],
  };
}

// ---------------------------------------------------------------- glass elevator (shaft + moving cab + panel)
function elevator(spec) {
  const floors = spec.floors || 19, fh = spec.floorHeight || 1.6, W = 2.2, D = 2.0;
  const Hs = floors * fh + 1.2;
  const g = new THREE.Group();
  const gl = glass('#bfe6ff', 0.2);
  for (const [w, d, x, z] of [[W, 0.02, 0, D / 2], [0.02, D, -W / 2, 0], [0.02, D, W / 2, 0]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, Hs, d), gl); p.position.set(x, Hs / 2, z); g.add(p);
  }
  for (const [x, z] of [[-W / 2, D / 2], [W / 2, D / 2], [-W / 2, -D / 2], [W / 2, -D / 2]]) g.add(block([0.09, Hs, 0.09], '#e9eef4', [x, 0, z]));
  for (let f = 0; f <= floors; f += 4) for (const x of [-W / 2, W / 2]) g.add(block([0.08, 0.06, D], '#e9eef4', [x, f * fh, 0], { castShadow: false }));
  const cab = new THREE.Group();
  cab.add(block([W - 0.2, 0.12, D - 0.2], '#c7d0da', [0, 0, 0]));
  cab.add(block([W - 0.2, 0.1, D - 0.2], '#c7d0da', [0, 2.3, 0]));
  cab.add(block([W - 0.2, 2.3, 0.06], '#8fa3b8', [0, 0.12, -D / 2 + 0.13]));
  const panel = buttonPanel({ floors, cols: 2 });
  panel.group.position.set(W / 2 - 0.45, 0.85, -D / 2 + 0.17); cab.add(panel.group);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.2), toon('#ffffff'));
  disp.position.set(0, 2.05, -D / 2 + 0.17); cab.add(disp);
  let lastFloor = null;
  g.add(cab);
  const cabY = (s) => (Math.max(1, Math.min(floors, s.floor ?? 1)) - 1) * fh;
  return {
    group: g,
    apply(s) {
      cab.position.y = cabY(s);
      panel.apply({ lit: s.lit ?? [] });
      const fl = Math.round(s.floor ?? 1);
      if (fl !== lastFloor) { disp.material = toon('#ffffff', { map: labelTex(String(fl), { w: 160, h: 96, bg: '#1d2430', fg: '#ffd84a' }) }); lastFloor = fl; }
    },
    ride: (s) => cabY(s) + 0.12,
    focus: (s) => [0, cabY(s) + 1.2, 0],
    panelFocus: (s) => [W / 2 - 0.45, cabY(s) + 0.85 + panel.height / 2, -D / 2 + 0.2],
  };
}

// ---------------------------------------------------------------- coin board
function coinBoard(spec) {
  const rows = spec.rows || 5, cols = spec.cols || 8, n = rows * cols, cs = 0.14, gap = 0.05;
  const bw = cols * (cs + gap) + 0.16, bh = rows * (cs + gap) + 0.3;
  const g = new THREE.Group();
  g.add(block([bw, bh, 0.06], spec.color || '#7a5236', [0, 0, 0]));
  if (spec.title) { const t = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.8, 0.14), toon('#ffffff', { map: labelTex(spec.title, { w: 512, h: 90, bg: '#f4efe4' }) })); t.position.set(0, bh - 0.11, 0.035); g.add(t); }
  const slot = new THREE.CircleGeometry(cs / 2 + 0.008, 16), slotMat = toon('#3b2a20');
  const coinGeo = new THREE.CylinderGeometry(cs / 2, cs / 2, 0.025, 18); coinGeo.rotateX(Math.PI / 2);
  const coins = new THREE.InstancedMesh(coinGeo, toon('#f2c230'), n), hull = new THREE.InstancedMesh(coinGeo, inkMaterial(0.006), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const x = (c - (cols - 1) / 2) * (cs + gap), y = bh - 0.3 - r * (cs + gap) - cs / 2 + 0.05;
    const s = new THREE.Mesh(slot, slotMat); s.position.set(x, y, 0.032); g.add(s);
    m.makeTranslation(x, y, 0.05); coins.setMatrixAt(i, m); hull.setMatrixAt(i, m);
  }
  coins.frustumCulled = hull.frustumCulled = false;
  g.add(coins, hull);
  return { group: g, apply(s) { coins.count = hull.count = Math.max(0, Math.min(n, Math.round(s.filled ?? 0))); }, focus: () => [0, bh / 2, 0] };
}

// ---------------------------------------------------------------- bar chart (physical bars)
function barChart(spec) {
  const vals = spec.values || [1, 2, 3], bw = spec.barWidth || 0.35, gap = 0.12, maxH = spec.height || 1.6;
  const max = spec.max || Math.max(...vals, ...((spec.keys || []).flatMap((k) => k.values || [])));
  const colors = spec.colors || ['#e0402f', '#f2b632', '#2a9d8f', '#2d4fb8', '#f28ab2'];
  const g = new THREE.Group();
  const W = vals.length * (bw + gap) + 0.2;
  g.add(block([W, 0.08, bw + 0.3], '#e9eef4', [0, 0, 0]));
  const bars = vals.map((v, i) => {
    const geo = new THREE.BoxGeometry(bw, 1, bw); geo.translate(0, 0.5, 0);
    const b = new THREE.Group(); const mm = new THREE.Mesh(geo, toon(colors[i % colors.length])); mm.castShadow = true;
    b.add(mm, new THREE.Mesh(geo, inkMaterial(0.012)));
    b.position.set((i - (vals.length - 1) / 2) * (bw + gap), 0.08, 0); g.add(b); return b;
  });
  return {
    group: g,
    apply(s) { (s.values || vals).forEach((v, i) => { if (bars[i]) bars[i].scale.y = Math.max(0.001, (v / max) * maxH); }); },
    focus: () => [0, maxH / 2, 0],
  };
}

// ---------------------------------------------------------------- 3D number / text
function fmt(s) {
  if (s.value === undefined) return String(s.text ?? '');
  const d = s.decimals ?? 0;
  let v = Number(s.value).toFixed(d);
  if (s.commas !== false) v = v.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (s.prefix || '') + v + (s.suffix || '');
}
function number(spec) {
  const g = new THREE.Group();
  const mat = toon(spec.color || '#f2c230');
  const mesh = new THREE.Mesh(textGeo(' ', spec.size || 0.5), mat); mesh.castShadow = true;
  const hull = new THREE.Mesh(mesh.geometry, inkMaterial(0.012));
  g.add(mesh, hull);
  let cur = null;
  return {
    group: g,
    apply(s) { const str = fmt(s); if (str !== cur) { mesh.geometry = hull.geometry = textGeo(str || ' ', s.size || spec.size || 0.5, (s.size || 0.5) * 0.25); cur = str; } },
    focus: (s) => [0, (s.size || 0.5) / 2, 0],
  };
}

// ---------------------------------------------------------------- sign board
function sign(spec) {
  const w = spec.w || 1.2, h = spec.h || 0.6, g = new THREE.Group();
  if (spec.post !== false) for (const s of [-1, 1]) g.add(block([0.06, 1.1, 0.06], '#ffffff', [s * (w / 2 - 0.08), 0, 0]));
  const by = spec.post !== false ? 0.9 : 0;
  g.add(block([w, h, 0.05], spec.bg || '#ffffff', [0, by, 0]));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.88), toon('#ffffff'));
  face.position.set(0, by + h / 2, 0.03); g.add(face);
  let cur = null;
  return {
    group: g,
    apply(s) { if (s.text !== cur) { face.material = toon('#ffffff', { map: labelTex(s.text || '', { w: 512, h: Math.round(512 * h / w), bg: s.bg || '#ffffff', fg: s.fg || '#d8382f' }) }); cur = s.text; } },
    focus: () => [0, by + h / 2, 0],
  };
}

// ---------------------------------------------------------------- car (faces +x)
function car(spec) {
  const c = spec.color || '#e0402f', g = new THREE.Group();
  g.add(block([2.1, 0.5, 1.0], c, [0, 0.25, 0], { radius: 0.12 }));
  g.add(block([1.15, 0.45, 0.9], spec.top || '#f4efe4', [-0.15, 0.72, 0], { radius: 0.1 }));
  for (const z of [-0.46, 0.46]) g.add(block([0.95, 0.3, 0.02], '#33476b', [-0.15, 0.8, z], { ink: false, radius: 0.005 }));
  for (const x of [-0.7, 0.7]) for (const z of [-0.5, 0.5]) { const w = cylinder(0.22, 0.22, 0.16, '#24262e', [x, 0, z]); w.rotation.x = Math.PI / 2; w.position.y = 0.22; g.add(w); }
  for (const z of [-0.3, 0.3]) g.add(sphere(0.07, '#fff3c4', [1.05, 0.55, z], { ink: false, detail: 0 }));
  if (spec.police) { g.add(block([0.4, 0.1, 0.2], '#2d4fb8', [-0.15, 0.95, 0])); g.add(block([0.18, 0.1, 0.2], '#e0402f', [0.05, 0.95, 0], { ink: false })); }
  return { group: g, apply() {}, focus: () => [0, 0.6, 0] };
}

// ---------------------------------------------------------------- generic block
function box(spec) {
  const g = new THREE.Group(); g.add(block(spec.size || [1, 1, 1], spec.color || '#c99a62', [0, 0, 0]));
  return { group: g, apply() {}, focus: () => [0, (spec.size || [1, 1, 1])[1] / 2, 0] };
}

// ---------------------------------------------------------------- screens (for screen-reveal transitions)
// Every screen prop exposes `screen: { mesh, w, h }`: a flat, unlit surface facing local +z.
// During a reveal/enter transition the renderer paints another location's live view on it.
function screenSurface(w, h, idle) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: idle, toneMapped: false }));
  m.userData.idle = m.material;
  return m;
}
function tv(spec) {
  const g = new THREE.Group(), w = spec.w || 1.6, h = w * 9 / 16, y0 = spec.stand === false ? 0 : 0.55;
  if (spec.stand !== false) g.add(block([w * 1.05, 0.5, 0.45], spec.cabinet || '#7a5236', [0, 0, 0]));
  g.add(block([w + 0.1, h + 0.1, 0.08], '#1d2129', [0, y0 + 0.1, 0]));
  g.add(block([0.08, 0.1, 0.2], '#1d2129', [0, y0, 0]));
  const scr = screenSurface(w, h, '#1b2230'); scr.position.set(0, y0 + 0.15 + h / 2, 0.045); g.add(scr);
  return { group: g, apply() {}, focus: () => [0, y0 + 0.15 + h / 2, 0], screen: { mesh: scr, w, h } };
}
function laptop(spec) {
  const g = new THREE.Group(), w = spec.w || 0.5, h = w * 0.62, tilt = 0.25;
  g.add(block([w + 0.04, 0.025, h * 0.95], '#b9c3cf', [0, 0, 0]));
  const lid = new THREE.Group(); lid.position.set(0, 0.025, -h * 0.47); lid.rotation.x = -tilt;
  lid.add(block([w + 0.04, h + 0.04, 0.02], '#b9c3cf', [0, 0, 0]));
  const scr = screenSurface(w, h, '#1b2230'); scr.position.set(0, h / 2 + 0.02, 0.012); lid.add(scr);
  g.add(lid);
  return { group: g, apply() {}, focus: () => [0, h / 2, -h * 0.4], screen: { mesh: scr, w, h } };
}
function phone(spec) {
  const g = new THREE.Group(), w = spec.w || 0.11, h = w * 2.0;
  if (spec.stand !== false) g.add(block([w * 0.8, 0.03, 0.08], '#3a3f4c', [0, 0, 0]));
  g.add(block([w + 0.012, h + 0.012, 0.012], '#22252d', [0, 0.02, 0], { radius: 0.006, inkWidth: 0.004 }));
  const scr = screenSurface(w, h, '#1b2230'); scr.position.set(0, 0.026 + h / 2, 0.007); g.add(scr);
  return { group: g, apply() {}, focus: () => [0, 0.026 + h / 2, 0], screen: { mesh: scr, w, h } };
}
function framed(spec, defW, defH, idle) {
  const g = new THREE.Group(), w = spec.w || defW, h = spec.h || defH, y = spec.wallY ?? 0;
  g.add(block([w + 0.08, h + 0.08, 0.035], spec.frameColor || '#2b2b35', [0, y - 0.04, 0]));
  const scr = screenSurface(w, h, spec.idle || idle); scr.position.set(0, y + h / 2, 0.02); g.add(scr);
  return { group: g, apply() {}, focus: () => [0, y + h / 2, 0], screen: { mesh: scr, w, h } };
}
function billboard(spec) {
  const g = new THREE.Group(), w = spec.w || 4, h = spec.h || w * 9 / 16, y0 = spec.height ?? 3;
  for (const sx of [-1, 1]) g.add(block([0.18, y0, 0.18], '#5b6170', [sx * w * 0.35, 0, -0.1]));
  g.add(block([w + 0.2, h + 0.2, 0.15], '#e9eef4', [0, y0 - 0.1, -0.05]));
  const scr = screenSurface(w, h, spec.idle || '#cfe8f5'); scr.position.set(0, y0 + h / 2, 0.03); g.add(scr);
  return { group: g, apply() {}, focus: () => [0, y0 + h / 2, 0], screen: { mesh: scr, w, h } };
}

export const PROPS = {
  tv, laptop, phone, billboard,
  poster: (s) => framed(s, 0.6, 0.9, '#cfe8f5'),
  frame: (s) => framed(s, 0.3, 0.4, '#cfe8f5'), pile, button_panel: buttonPanel, tower, elevator, coin_board: coinBoard, bar_chart: barChart, number, sign, car, box };
