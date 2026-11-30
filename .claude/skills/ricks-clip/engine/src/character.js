// 2D ink characters (white ball head, bean torso, stick limbs) painted on a canvas
// and shown as a camera-facing billboard inside the 3D set. This is what gives the
// "flat cartoon people in a rendered 3D room" look of the reference.
import * as THREE from 'three';
import { INK } from './materials.js';

const CW = 600, CH = 1150, FOOT = 1120; // canvas size; feet line (canvas y)
export const CHAR_HEIGHT = 1.7;          // world metres, top of head (no hat)
const S = CHAR_HEIGHT / 950;             // world metres per canvas unit (head top at -950)

const darken = (hex, k = 0.75) => {
  const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString();
};

function line(ctx, pts, w, col = INK) {
  ctx.beginPath(); ctx.moveTo(...pts[0]);
  for (const p of pts.slice(1)) ctx.lineTo(...p);
  ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function circle(ctx, x, y, r, fill, stroke = INK, w = 12) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = w; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

// ---------- body parts (origin = feet centre, y up is negative) ----------
const HEAD_Y = -830, HEAD_R = 120;

function legs(ctx, p, t) {
  const hipY = -500 * p.legScale - 0;
  const swing = p.walk ? Math.sin(t * Math.PI * 2 * 1.8) * 60 : 0;
  const lw = 10;
  for (const s of [-1, 1]) {
    const hx = s * 38, fx = s * 48 + swing * s;
    const footY = p.walk ? -Math.max(0, Math.sin(t * Math.PI * 2 * 1.8 * s) * 20) : 0;
    line(ctx, [[hx, hipY], [fx, footY - 16]], lw);
    // shoe
    ctx.beginPath(); ctx.ellipse(fx + s * 14, footY - 12, 36, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.shoes; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
  }
  return hipY;
}

function torso(ctx, p, hipY) {
  const top = hipY - 260, w = p.build === 'big' ? 250 : 190;
  const col = p.outfit;
  rrect(ctx, -w / 2, top, w, hipY - top + 14, [70, 70, 34, 34]);
  ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save(); rrect(ctx, -w / 2, top, w, hipY - top + 14, [70, 70, 34, 34]); ctx.clip();
  // soft shade on one side, like the reference's painted bodies
  ctx.fillStyle = darken(col, 0.82); ctx.fillRect(w / 2 - 46, top, 60, 400);
  if (p.type === 'uniform') {
    ctx.fillStyle = INK; ctx.fillRect(-w / 2, hipY - 40, w, 30);           // belt
    ctx.fillStyle = '#f3c623'; ctx.fillRect(-22, hipY - 40, 44, 30);        // buckle
    star(ctx, 46, top + 90, 22, '#f3c623');                                   // badge
    line(ctx, [[-50, top + 60], [-50, top + 120], [-10, top + 120]], 6, darken(col, 0.6));
  } else if (p.type === 'sweater') {
    line(ctx, [[-w / 2 + 12, hipY - 28], [w / 2 - 12, hipY - 28]], 6, darken(col, 0.65)); // hem
    line(ctx, [[-28, top + 12], [0, top + 34], [28, top + 12]], 6, darken(col, 0.65));     // collar
  } else if (p.type === 'vest') {
    ctx.fillStyle = '#f0b429'; ctx.fillRect(-w / 2, top + 30, 52, 400); ctx.fillRect(w / 2 - 52, top + 30, 52, 400);
    line(ctx, [[-w / 2 + 52, top + 30], [-w / 2 + 52, hipY]], 6); line(ctx, [[w / 2 - 52, top + 30], [w / 2 - 52, hipY]], 6);
  } else if (p.type === 'dress') {
    ctx.fillStyle = darken(col, 0.9); ctx.fillRect(-w / 2, hipY - 90, w, 100);
  }
  ctx.restore();
  return { top, w };
}

function star(ctx, x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
}

function arms(ctx, p, tor, t) {
  const sy = tor.top + 40, sx = tor.w / 2 - 18;
  const poses = {
    down: [[-sx - 30, sy + 200], [sx + 30, sy + 200]],
    hips: [[-sx - 70, sy + 110, -sx - 8, sy + 190], [sx + 70, sy + 110, sx + 8, sy + 190]],
    wave: [[-sx - 30, sy + 200], [sx + 90, sy - 120 + Math.sin(t * 18) * 20]],
    point: [[-sx - 30, sy + 200], [sx + 190, sy - 10]],
    up: [[-sx - 80, sy - 170], [sx + 80, sy - 170]],
    hold: [[-sx + 40, sy + 120], [sx - 40, sy + 120]],
    phone: [[-sx - 30, sy + 200], [sx + 60, sy + 60, sx + 95, sy - 150]],
  };
  const P = poses[p.arms] || poses.down;
  for (const a of P) {
    const side = Math.sign(a[0]);
    const pts = a.length === 4 ? [[side * sx, sy], [a[0], a[1]], [a[2], a[3]]] : [[side * sx, sy], [a[0], a[1]]];
    line(ctx, pts, 9);
    const h = pts[pts.length - 1];
    circle(ctx, h[0], h[1], 13, '#ffffff', INK, 7);
  }
}

function head(ctx, p, t, hipY) {
  const dy = (-500 * p.legScale) - (-500);   // sitting lowers the whole upper body
  const hy = HEAD_Y + dy + (p.bob ? Math.sin(t * 4) * 4 : 0);
  ctx.save(); ctx.translate(0, hy);
  if (p.tilt) ctx.rotate(p.tilt);
  // hair behind head
  if (p.hair === 'bun') { circle(ctx, 0, -HEAD_R - 10, 42, p.hairColor, INK, 10); }
  circle(ctx, 0, 0, HEAD_R, '#ffffff', INK, 13);
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, HEAD_R - 6, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#e7e4ee'; ctx.beginPath(); ctx.arc(26, 22, HEAD_R, 0, Math.PI * 2); ctx.arc(0, 0, HEAD_R + 40, 0, Math.PI * 2, true); ctx.fill(); // rim shade
  if (p.hair === 'messy' || p.hair === 'bun' || p.hair === 'short') {
    ctx.fillStyle = p.hairColor; ctx.beginPath(); ctx.moveTo(-HEAD_R, -10);
    const n = 9; for (let i = 0; i <= n; i++) { const x = -HEAD_R + (2 * HEAD_R * i) / n; ctx.lineTo(x, -55 + (i % 2 ? 22 : 0) - (i < 3 ? 10 : 0)); }
    ctx.lineTo(HEAD_R, -10); ctx.lineTo(HEAD_R, -HEAD_R); ctx.lineTo(-HEAD_R, -HEAD_R); ctx.fill();
  }
  if (p.beard) {
    ctx.fillStyle = p.beardColor; ctx.beginPath(); ctx.ellipse(0, 70, 112, 92, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (p.hair === 'messy') for (const [x, y, a] of [[-40, -112, -0.5], [-8, -122, 0], [26, -116, 0.5]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(0, -26); ctx.lineTo(14, 10); ctx.fillStyle = p.hairColor; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, HEAD_R, 0, Math.PI * 2); ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke();
  face(ctx, p, t);
  hat(ctx, p);
  ctx.restore();
  return hy;
}

function face(ctx, p, t) {
  const ex = 40, ey = -6, e = p.expr;
  const blink = p.blink || ((t * 30) % 97 < 4);
  const closed = blink || e === 'sleepy' || e === 'happy';
  for (const s of [-1, 1]) {
    const x = s * ex + (p.look || 0) * 8;
    if (e === 'happy') { ctx.beginPath(); ctx.arc(x, ey + 6, 14, Math.PI * 1.1, Math.PI * 1.9); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke(); }
    else if (closed) line(ctx, [[x - 13, ey], [x + 13, ey]], 7);
    else if (e === 'shock') circle(ctx, x, ey, 13, '#fff', INK, 6), circle(ctx, x, ey, 6, INK, null);
    else if (e === 'smug' || e === 'bored') { line(ctx, [[x - 16, ey], [x + 16, ey]], 7); circle(ctx, x + 4, ey + 6, 7, INK, null); }
    else circle(ctx, x, ey, 9.5, INK, null);
    if (p.glasses) circle(ctx, s * ex, ey, 28, null, INK, 7);
    // brows
    const b = { angry: 0.45, smug: -0.15, worried: -0.4, shock: 0, sad: -0.4, bored: 0 }[e];
    if (b !== undefined) {
      ctx.save(); ctx.translate(s * ex, ey - 46 - (e === 'shock' ? 12 : 0)); ctx.rotate(b * s);
      line(ctx, [[-20, 0], [20, 0]], 9); ctx.restore();
    }
  }
  if (p.glasses) line(ctx, [[-12, ey], [12, ey]], 6);
  if (p.beard) return;
  const my = 52, talk = p.talk ? Math.abs(Math.sin(t * 22)) : 0;
  ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.lineCap = 'round';
  if (talk > 0.3 || e === 'shock') { ctx.beginPath(); ctx.ellipse(0, my, 16, 8 + talk * 14 + (e === 'shock' ? 12 : 0), 0, 0, Math.PI * 2); ctx.fillStyle = '#5a1f2b'; ctx.fill(); ctx.stroke(); }
  else if (e === 'happy') { ctx.beginPath(); ctx.arc(0, my - 18, 26, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
  else if (e === 'smug') { ctx.beginPath(); ctx.moveTo(-22, my); ctx.quadraticCurveTo(10, my + 4, 26, my - 10); ctx.stroke(); }
  else if (e === 'sad' || e === 'worried') { ctx.beginPath(); ctx.arc(0, my + 16, 18, 1.2 * Math.PI, 1.8 * Math.PI); ctx.stroke(); }
  else line(ctx, [[-16, my], [16, my]], 7);
}

function hat(ctx, p) {
  if (p.hat === 'police') {
    ctx.fillStyle = p.hatColor || '#2d4fb8';
    ctx.beginPath(); ctx.moveTo(-128, -78); ctx.lineTo(-138, -170); ctx.quadraticCurveTo(0, -215, 138, -170); ctx.lineTo(128, -78); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(10, -74, 150, 22, 0, 0, Math.PI * 2); ctx.fillStyle = '#16245c'; ctx.fill(); ctx.stroke();
    star(ctx, 0, -135, 24, '#f3c623');
  } else if (p.hat === 'beanie') {
    ctx.fillStyle = p.hatColor || '#4a4f63';
    ctx.beginPath(); ctx.moveTo(-124, -40); ctx.quadraticCurveTo(-120, -175, 0, -178); ctx.quadraticCurveTo(120, -175, 124, -40); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    rrect(ctx, -130, -70, 260, 44, 18); ctx.fillStyle = darken(p.hatColor || '#4a4f63', 0.8); ctx.fill(); ctx.stroke();
  } else if (p.hat === 'cap') {
    ctx.fillStyle = p.hatColor || '#2d6fd8';
    ctx.beginPath(); ctx.moveTo(-120, -60); ctx.quadraticCurveTo(0, -190, 120, -60); ctx.closePath(); ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(70, -58, 90, 18, 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (p.headlamp) { circle(ctx, 0, -105, 22, '#fffbe0', INK, 7); }
  }
}

// ---------- public ----------
export const DEFAULTS = {
  outfit: '#2a9d8f', type: 'sweater', shoes: '#2b3a67', build: 'normal',
  hair: 'none', hairColor: '#8a5a2b', hat: null, hatColor: null, glasses: false,
  beard: false, beardColor: '#3b2a20', expr: 'neutral', arms: 'down', legScale: 1,
  walk: false, talk: false, bob: true, tilt: 0, look: 0, kind: 'person',
};

function drawCat(ctx, p, t) {
  const c = p.outfit || '#f29b38';
  ctx.save(); ctx.translate(0, 0);
  // tail
  ctx.beginPath(); ctx.moveTo(60, -40); ctx.quadraticCurveTo(170, -60 + Math.sin(t * 5) * 20, 150, -190); ctx.lineWidth = 34; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineWidth = 20; ctx.strokeStyle = c; ctx.stroke();
  rrect(ctx, -80, -230, 160, 230, 70); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
  rrect(ctx, -46, -160, 92, 160, 40); ctx.fillStyle = '#fff6ea'; ctx.fill();
  ctx.translate(0, -320);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 40, -70); ctx.lineTo(s * 95, -140); ctx.lineTo(s * 105, -40); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0, 0, 120, 100, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 40, 70, 50, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff6ea'; ctx.fill();
  for (const s of [-1, 1]) { circle(ctx, s * 42, -6, 26, '#f6d86b', INK, 7); line(ctx, [[s * 42, -24], [s * 42, 12]], 9); }
  ctx.beginPath(); ctx.moveTo(-10, 26); ctx.lineTo(10, 26); ctx.lineTo(0, 38); ctx.closePath(); ctx.fillStyle = '#e46a7a'; ctx.fill();
  ctx.restore();
}

export class Character {
  constructor(spec) {
    this.p = { ...DEFAULTS, ...spec };
    this.canvas = document.createElement('canvas');
    this.canvas.width = CW; this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    const scale = this.p.kind === 'cat' ? 0.55 : (this.p.height || 1);
    this.scale = scale;
    const geo = new THREE.PlaneGeometry(CW * S * scale, CH * S * scale);
    geo.translate(0, (CH / 2 - (CH - FOOT)) * S * scale, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, alphaTest: 0.05, depthWrite: true, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 2;
    // contact shadow blob
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.32 * scale, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.006; sh.scale.set(1, 0.45, 1);
    this.group = new THREE.Group();
    this.group.add(this.mesh, sh);
    this.shadow = sh;
  }
  // world-space head centre height (for camera framing)
  headY(state = {}) {
    if (this.p.kind === 'cat') return 0.55 * 0.55 * 1.7 * 1.0;
    const ls = state.legScale ?? this.p.legScale;
    return (830 + 500 * (ls - 1)) * S * this.scale;
  }
  draw(state, t) {
    const p = { ...this.p, ...state };
    const ctx = this.canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    ctx.translate(CW / 2, FOOT);
    if (p.flip) ctx.scale(-1, 1);
    if (p.kind === 'cat') drawCat(ctx, p, t);
    else {
      const hipY = legs(ctx, p, t);
      const tor = torso(ctx, p, hipY);
      arms(ctx, p, tor, t);
      head(ctx, p, t, hipY);
    }
    this.tex.needsUpdate = true;
  }
  place(x, z, y = 0) { this.group.position.set(x, y, z); }
  face(camera) {
    // cylindrical billboard: turn around Y to face the camera
    const g = this.group.position, c = camera.position;
    this.mesh.rotation.y = Math.atan2(c.x - g.x, c.z - g.z);
  }
}
