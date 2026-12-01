// 2D ink characters (white ball head, bean torso, stick limbs) painted on a canvas and
// shown as a camera-facing cutout inside the 3D world — the reference's look.
// Characters are NOT locked to facing the camera: each has a facing direction in the world,
// and the painter draws the matching view (front / side profile / back). Poses: stand, sit,
// lie, walk, run, jump, with smooth blends between them.
import * as THREE from 'three';
import { INK } from './materials.js';

const CW = 1200, CH = 1250, FOOT = 1180;  // canvas; feet line (canvas y); wide enough for lying
export const CHAR_HEIGHT = 1.7;           // world metres, top of head (no hat)
export const S = CHAR_HEIGHT / 950;       // world metres per canvas unit (head top at -950)
const HEAD_R = 120, HIP = 500;            // standing hip height (canvas units)

const darken = (hex, k = 0.75) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
const lerp = (a, b, k) => a + (b - a) * k;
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
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function star(ctx, x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
}
function shoe(ctx, x, y, col, side = 0) {
  ctx.beginPath(); ctx.ellipse(x + side * 18, y - 12, side ? 42 : 36, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
}

// --------------------------------------------------------------- pose helpers
// p.sit 0..1, p.air 0..1 (tuck while jumping), p.gait 'walk'|'run'|null, p.phase (cycles)
function hipHeight(p) { return lerp(HIP, Math.max(150, (p.seat ?? 0.6) / S / (p.scale || 1)), p.sit || 0); }
function gaitAmp(p) { return p.gait === 'run' ? 1 : p.gait === 'walk' ? 0.55 : 0; }

// ---------------- legs
function legsFront(ctx, p) {
  const hy = -hipHeight(p), amp = gaitAmp(p), run = p.gait === 'run';
  for (const s of [-1, 1]) {
    const ph = Math.sin(2 * Math.PI * p.phase + (s > 0 ? 0 : Math.PI));
    const lift = Math.max(0, ph) * amp * (run ? 70 : 30) + (p.air || 0) * 80;
    const hx = s * 38, fx = s * 48;
    // knee: straight when standing; forward-and-out when sitting / tucking / lifting
    const bend = Math.max(p.sit || 0, (p.air || 0) * 0.8, lift / 160);
    const kx = lerp((hx + fx) / 2, s * 78, bend), ky = lerp(hy / 2, hy + 30, p.sit || 0) - lift * 0.5;
    line(ctx, [[hx, hy], [kx, ky], [fx, -lift - 16]], 10);
    shoe(ctx, fx + s * 14, -lift, p.shoes);
  }
  return hy;
}
function legsSide(ctx, p) {
  const hy = -hipHeight(p), amp = gaitAmp(p), run = p.gait === 'run';
  const L1 = HIP / 2, sit = p.sit || 0, air = p.air || 0;
  for (const s of [1, -1]) {                       // far leg first (s=-1 drawn last = near)
    const ph = 2 * Math.PI * p.phase + (s > 0 ? Math.PI : 0);
    const swing = Math.sin(ph) * amp * (run ? 0.85 : 0.45);
    const back = Math.max(0, -Math.sin(ph)) * amp * (run ? 1.4 : 0.35);  // knee bends on the back swing
    let ta = lerp(swing, Math.PI / 2, sit); ta = lerp(ta, 1.0, air);      // thigh angle from straight down (+ = forward)
    const knee = [Math.sin(ta) * L1, hy + Math.cos(ta) * L1];
    let sa = lerp(swing - back, 0, sit); sa = lerp(sa, -0.9, air);         // shin angle
    const shinL = lerp(L1, Math.max(60, -hy - 0), sit);
    const foot = [knee[0] + Math.sin(sa) * shinL, Math.min(0, knee[1] + Math.cos(sa) * shinL)];
    if (sit > 0.5) foot[1] = 0;
    line(ctx, [[0, hy], knee, [foot[0], foot[1] - 16]], 10, s > 0 ? '#3a3540' : INK);
    shoe(ctx, foot[0], foot[1], s > 0 ? darken(p.shoes, 0.8) : p.shoes, 1);
  }
  return hy;
}

// ---------------- torso
function torso(ctx, p, hy, view) {
  const full = p.build === 'big' ? 250 : 190, w = view === 'side' ? full * 0.62 : full;
  const top = hy - 260, h = 274, col = p.outfit;
  rrect(ctx, -w / 2, top, w, h, [70, 70, 34, 34]);
  ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save(); rrect(ctx, -w / 2, top, w, h, [70, 70, 34, 34]); ctx.clip();
  ctx.fillStyle = darken(col, 0.82);
  if (view === 'side') ctx.fillRect(-w / 2 - 10, top, 40, 400); else ctx.fillRect(w / 2 - 46, top, 60, 400);
  const bottom = top + h - 14;
  if (p.type === 'uniform') {
    ctx.fillStyle = INK; ctx.fillRect(-w / 2, bottom - 40, w, 30);
    if (view !== 'back') { ctx.fillStyle = '#f3c623'; ctx.fillRect(view === 'side' ? w / 2 - 30 : -22, bottom - 40, view === 'side' ? 30 : 44, 30); }
    if (view === 'front') { star(ctx, 46, top + 90, 22, '#f3c623'); line(ctx, [[-50, top + 60], [-50, top + 120], [-10, top + 120]], 6, darken(col, 0.6)); }
    if (view === 'side') star(ctx, w / 2 - 22, top + 90, 16, '#f3c623');
  } else if (p.type === 'sweater') {
    line(ctx, [[-w / 2 + 12, bottom - 28], [w / 2 - 12, bottom - 28]], 6, darken(col, 0.65));
    if (view === 'front') line(ctx, [[-28, top + 12], [0, top + 34], [28, top + 12]], 6, darken(col, 0.65));
  } else if (p.type === 'vest' && view !== 'back') {
    ctx.fillStyle = '#f0b429';
    if (view === 'side') ctx.fillRect(-w / 2, top + 30, w, 400);
    else { ctx.fillRect(-w / 2, top + 30, 52, 400); ctx.fillRect(w / 2 - 52, top + 30, 52, 400); }
  } else if (p.type === 'dress') {
    ctx.fillStyle = darken(col, 0.9); ctx.fillRect(-w / 2, bottom - 90, w, 100);
  }
  ctx.restore();
  return { top, w };
}

// ---------------- arms
function hand(ctx, x, y) { circle(ctx, x, y, 13, '#ffffff', INK, 7); }
function armsFront(ctx, p, tor, t) {
  const sy = tor.top + 40, sx = tor.w / 2 - 18, amp = gaitAmp(p), run = p.gait === 'run';
  const sw = (s) => Math.sin(2 * Math.PI * p.phase + (s > 0 ? Math.PI : 0)) * amp;
  const poses = {
    down: [[-sx - 30, sy + 200 - sw(-1) * 30], [sx + 30, sy + 200 - sw(1) * 30]],
    hips: [[-sx - 70, sy + 110, -sx - 8, sy + 190], [sx + 70, sy + 110, sx + 8, sy + 190]],
    wave: [[-sx - 30, sy + 200], [sx + 90, sy - 120 + Math.sin(t * 18) * 20]],
    point: [[-sx - 30, sy + 200], [sx + 190, sy - 10]],
    up: [[-sx - 80, sy - 170], [sx + 80, sy - 170]],
    hold: [[-sx + 40, sy + 120], [sx - 40, sy + 120]],
    phone: [[-sx - 30, sy + 200], [sx + 60, sy + 60, sx + 95, sy - 150]],
  };
  let P = poses[p.arms] || poses.down;
  if (run && (!p.arms || p.arms === 'down')) P = [[-sx - 60, sy + 90, -sx - 10, sy + 40 - sw(-1) * 60], [sx + 60, sy + 90, sx + 10, sy + 40 - sw(1) * 60]];
  if (p.air > 0.3 && (!p.arms || p.arms === 'down')) P = poses.up;
  for (const a of P) {
    const side = Math.sign(a[0]);
    const pts = a.length === 4 ? [[side * sx, sy], [a[0], a[1]], [a[2], a[3]]] : [[side * sx, sy], [a[0], a[1]]];
    line(ctx, pts, 9); hand(ctx, ...pts[pts.length - 1]);
  }
}
function armSide(ctx, p, tor, t, near) {
  const sy = tor.top + 45, amp = gaitAmp(p), run = p.gait === 'run';
  const ph = 2 * Math.PI * p.phase + (near ? 0 : Math.PI);
  const sw = Math.sin(ph) * amp * (run ? 0.9 : 0.5);
  let pts;
  const a = p.arms;
  if (near && a === 'point') pts = [[0, sy], [220, sy - 10]];
  else if (near && a === 'wave') pts = [[0, sy], [60, sy - 110], [90 + Math.sin(t * 18) * 15, sy - 220]];
  else if (near && a === 'phone') pts = [[0, sy], [70, sy + 70], [70, sy - 150]];
  else if (near && a === 'hold') pts = [[0, sy], [90, sy + 110], [150, sy + 90]];
  else if (a === 'up' || p.air > 0.3) pts = [[0, sy], [40, sy - 230]];
  else if (run) pts = [[0, sy], [Math.sin(sw) * 110, sy + 110], [Math.sin(sw) * 110 + 90, sy + 40]];
  else pts = [[0, sy], [Math.sin(sw) * 200, sy + Math.cos(sw) * 200]];
  line(ctx, pts, 9, near ? INK : '#3a3540'); hand(ctx, ...pts[pts.length - 1]);
}

// ---------------- head (front / back / side)
function hairCap(ctx, p) {
  if (!(p.hair === 'messy' || p.hair === 'bun' || p.hair === 'short')) return;
  ctx.fillStyle = p.hairColor; ctx.beginPath(); ctx.moveTo(-HEAD_R, -10);
  const n = 9; for (let i = 0; i <= n; i++) { const x = -HEAD_R + (2 * HEAD_R * i) / n; ctx.lineTo(x, -55 + (i % 2 ? 22 : 0) - (i < 3 ? 10 : 0)); }
  ctx.lineTo(HEAD_R, -10); ctx.lineTo(HEAD_R, -HEAD_R); ctx.lineTo(-HEAD_R, -HEAD_R); ctx.fill();
}
function tufts(ctx, p, list) {
  if (p.hair !== 'messy') return;
  for (const [x, y, a] of list) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(0, -26); ctx.lineTo(14, 10);
    ctx.fillStyle = p.hairColor; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
  }
}
function headBase(ctx, p, clipFill) {
  if (p.hair === 'bun') circle(ctx, 0, -HEAD_R - 10, 42, p.hairColor, INK, 10);
  circle(ctx, 0, 0, HEAD_R, '#ffffff', INK, 13);
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, HEAD_R - 6, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#e7e4ee'; ctx.beginPath(); ctx.arc(26, 22, HEAD_R, 0, Math.PI * 2); ctx.arc(0, 0, HEAD_R + 40, 0, Math.PI * 2, true); ctx.fill();
  clipFill();
  ctx.restore();
}
function head(ctx, p, t, hy, view) {
  const y = hy - 330 + (p.bob && !p.gait ? Math.sin(t * 4) * 4 : 0) + (p.gait === 'run' ? Math.abs(Math.sin(2 * Math.PI * p.phase)) * -12 : 0);
  ctx.save(); ctx.translate(0, y);
  if (p.tilt) ctx.rotate(p.tilt);
  if (view === 'front') {
    headBase(ctx, p, () => { hairCap(ctx, p); if (p.beard) { ctx.fillStyle = p.beardColor; ctx.beginPath(); ctx.ellipse(0, 70, 112, 92, 0, 0, Math.PI * 2); ctx.fill(); } });
    tufts(ctx, p, [[-40, -112, -0.5], [-8, -122, 0], [26, -116, 0.5]]);
    ctx.beginPath(); ctx.arc(0, 0, HEAD_R, 0, Math.PI * 2); ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke();
    faceFront(ctx, p, t); hatFront(ctx, p);
  } else if (view === 'back') {
    headBase(ctx, p, () => {
      if (p.hair && p.hair !== 'none') { ctx.fillStyle = p.hairColor; ctx.beginPath(); ctx.ellipse(0, -30, HEAD_R + 10, HEAD_R * 0.9, 0, 0, Math.PI * 2); ctx.fill(); }
    });
    tufts(ctx, p, [[-40, -112, -0.5], [-8, -122, 0], [26, -116, 0.5]]);
    ctx.beginPath(); ctx.arc(0, 0, HEAD_R, 0, Math.PI * 2); ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke();
    hatFront(ctx, { ...p, back: true });
  } else {
    // side profile, facing +x
    headBase(ctx, p, () => {
      if (p.hair && p.hair !== 'none') { ctx.fillStyle = p.hairColor; ctx.beginPath(); ctx.moveTo(30, -HEAD_R); ctx.quadraticCurveTo(10, -50, -HEAD_R, 10); ctx.lineTo(-HEAD_R, -HEAD_R); ctx.closePath(); ctx.fill(); }
      if (p.beard) { ctx.fillStyle = p.beardColor; ctx.beginPath(); ctx.ellipse(50, 70, 90, 80, 0, 0, Math.PI * 2); ctx.fill(); }
    });
    tufts(ctx, p, [[-60, -100, -0.8], [-25, -118, -0.3], [8, -122, 0.1]]);
    ctx.beginPath(); ctx.arc(0, 0, HEAD_R, 0, Math.PI * 2); ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke();
    faceSide(ctx, p, t); hatSide(ctx, p);
  }
  ctx.restore();
}
function brows(ctx, e, x, y, s = 1) {
  const b = { angry: 0.45, smug: -0.15, worried: -0.4, shock: 0, sad: -0.4, bored: 0 }[e];
  if (b === undefined) return;
  ctx.save(); ctx.translate(x, y - (e === 'shock' ? 12 : 0)); ctx.rotate(b * s); line(ctx, [[-20, 0], [20, 0]], 9); ctx.restore();
}
function eye(ctx, p, t, x, ey) {
  const e = p.expr, blink = p.blink || ((t * 30) % 97 < 4);
  if (e === 'happy') { ctx.beginPath(); ctx.arc(x, ey + 6, 14, Math.PI * 1.1, Math.PI * 1.9); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke(); }
  else if (blink || e === 'sleepy') line(ctx, [[x - 13, ey], [x + 13, ey]], 7);
  else if (e === 'shock') { circle(ctx, x, ey, 13, '#fff', INK, 6); circle(ctx, x, ey, 6, INK, null); }
  else if (e === 'smug' || e === 'bored') { line(ctx, [[x - 16, ey], [x + 16, ey]], 7); circle(ctx, x + 4, ey + 6, 7, INK, null); }
  else circle(ctx, x, ey, 9.5, INK, null);
}
function mouth(ctx, p, t, x, my, w = 1) {
  const e = p.expr, talk = p.talk ? Math.abs(Math.sin(t * 22)) : 0;
  ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.lineCap = 'round';
  if (talk > 0.3 || e === 'shock') { ctx.beginPath(); ctx.ellipse(x, my, 16 * w, 8 + talk * 14 + (e === 'shock' ? 12 : 0), 0, 0, Math.PI * 2); ctx.fillStyle = '#5a1f2b'; ctx.fill(); ctx.stroke(); }
  else if (e === 'happy') { ctx.beginPath(); ctx.arc(x, my - 18, 26 * w, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
  else if (e === 'smug') { ctx.beginPath(); ctx.moveTo(x - 22 * w, my); ctx.quadraticCurveTo(x + 10 * w, my + 4, x + 26 * w, my - 10); ctx.stroke(); }
  else if (e === 'sad' || e === 'worried') { ctx.beginPath(); ctx.arc(x, my + 16, 18 * w, 1.2 * Math.PI, 1.8 * Math.PI); ctx.stroke(); }
  else line(ctx, [[x - 16 * w, my], [x + 16 * w, my]], 7);
}
function faceFront(ctx, p, t) {
  const ex = 40, ey = -6;
  for (const s of [-1, 1]) {
    eye(ctx, p, t, s * ex + (p.look || 0) * 8, ey);
    if (p.glasses) circle(ctx, s * ex, ey, 28, null, INK, 7);
    brows(ctx, p.expr, s * ex, ey - 46, s);
  }
  if (p.glasses) line(ctx, [[-12, ey], [12, ey]], 6);
  if (!p.beard) mouth(ctx, p, t, 0, 52);
}
function faceSide(ctx, p, t) {
  const ex = 62, ey = -6;
  eye(ctx, p, t, ex, ey);
  if (p.glasses) { circle(ctx, ex, ey, 27, null, INK, 7); line(ctx, [[ex - 27, ey - 2], [-35, -14]], 6); }
  brows(ctx, p.expr, ex, ey - 46, 1);
  if (!p.beard) mouth(ctx, p, t, 86, 54, 0.6);
}
function hatFront(ctx, p) {
  const col = p.hatColor;
  if (p.hat === 'police') {
    ctx.fillStyle = col || '#2d4fb8';
    ctx.beginPath(); ctx.moveTo(-128, -78); ctx.lineTo(-138, -170); ctx.quadraticCurveTo(0, -215, 138, -170); ctx.lineTo(128, -78); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    if (!p.back) { ctx.beginPath(); ctx.ellipse(10, -74, 150, 22, 0, 0, Math.PI * 2); ctx.fillStyle = '#16245c'; ctx.fill(); ctx.stroke(); star(ctx, 0, -135, 24, '#f3c623'); }
  } else if (p.hat === 'beanie') {
    ctx.fillStyle = col || '#4a4f63';
    ctx.beginPath(); ctx.moveTo(-124, -40); ctx.quadraticCurveTo(-120, -175, 0, -178); ctx.quadraticCurveTo(120, -175, 124, -40); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    rrect(ctx, -130, -70, 260, 44, 18); ctx.fillStyle = darken(col || '#4a4f63', 0.8); ctx.fill(); ctx.stroke();
  } else if (p.hat === 'cap') {
    ctx.fillStyle = col || '#2d6fd8';
    ctx.beginPath(); ctx.moveTo(-120, -60); ctx.quadraticCurveTo(0, -190, 120, -60); ctx.closePath(); ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    if (!p.back) { ctx.beginPath(); ctx.ellipse(70, -58, 90, 18, 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); if (p.headlamp) circle(ctx, 0, -105, 22, '#fffbe0', INK, 7); }
  }
}
function hatSide(ctx, p) {
  const col = p.hatColor;
  if (p.hat === 'police') {
    ctx.fillStyle = col || '#2d4fb8';
    ctx.beginPath(); ctx.moveTo(-120, -70); ctx.lineTo(-130, -165); ctx.quadraticCurveTo(10, -205, 125, -150); ctx.lineTo(110, -78); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(60, -80); ctx.quadraticCurveTo(150, -85, 175, -60); ctx.lineTo(80, -62); ctx.closePath(); ctx.fillStyle = '#16245c'; ctx.fill(); ctx.stroke();
    star(ctx, 70, -130, 18, '#f3c623');
  } else if (p.hat === 'beanie') {
    ctx.fillStyle = col || '#4a4f63';
    ctx.beginPath(); ctx.moveTo(-124, -30); ctx.quadraticCurveTo(-110, -178, 20, -178); ctx.quadraticCurveTo(120, -170, 110, -60); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
  } else if (p.hat === 'cap') {
    ctx.fillStyle = col || '#2d6fd8';
    ctx.beginPath(); ctx.moveTo(-118, -50); ctx.quadraticCurveTo(-10, -190, 115, -70); ctx.closePath(); ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(90, -75); ctx.quadraticCurveTo(170, -80, 200, -60); ctx.lineTo(100, -55); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

// ---------------- cat
function drawCat(ctx, p, t, view) {
  const c = p.outfit || '#f29b38', stripe = darken(c, 0.72);
  if (view === 'side') {
    const amp = gaitAmp(p);
    for (const [x, o] of [[-70, 0], [70, Math.PI]]) for (const s of [1, -1]) {
      const sw = Math.sin(2 * Math.PI * p.phase + o + (s > 0 ? Math.PI : 0)) * amp * 40;
      line(ctx, [[x + s * 8, -90], [x + s * 8 + sw, -6]], 16, s > 0 ? '#3a3540' : INK);
    }
    ctx.beginPath(); ctx.moveTo(-120, -130); ctx.quadraticCurveTo(-230, -150 + Math.sin(t * 5) * 20, -210, -290); ctx.lineWidth = 30; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineWidth = 18; ctx.strokeStyle = c; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -140, 140, 75, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.save(); ctx.clip(); for (const x of [-80, -30, 20]) line(ctx, [[x, -215], [x + 10, -150]], 12, stripe); ctx.restore();
    ctx.save(); ctx.translate(130, -240);
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 30 - 10, -60); ctx.lineTo(s * 55 - 5, -125); ctx.lineTo(s * 70 + 10, -40); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(0, 0, 95, 82, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(40, 30, 50, 36, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff6ea'; ctx.fill();
    circle(ctx, 40, -8, 22, '#f6d86b', INK, 7); line(ctx, [[46, -24], [46, 8]], 8);
    ctx.restore();
    return;
  }
  ctx.beginPath(); ctx.moveTo(60, -40); ctx.quadraticCurveTo(170, -60 + Math.sin(t * 5) * 20, 150, -190); ctx.lineWidth = 34; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineWidth = 20; ctx.strokeStyle = c; ctx.stroke();
  rrect(ctx, -80, -230, 160, 230, 70); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save(); rrect(ctx, -80, -230, 160, 230, 70); ctx.clip(); for (const y of [-190, -140, -90]) { line(ctx, [[-80, y], [-50, y + 10]], 12, stripe); line(ctx, [[80, y], [50, y + 10]], 12, stripe); } ctx.restore();
  if (view === 'front') { rrect(ctx, -46, -160, 92, 160, 40); ctx.fillStyle = '#fff6ea'; ctx.fill(); }
  ctx.translate(0, -320);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 40, -70); ctx.lineTo(s * 95, -140); ctx.lineTo(s * 105, -40); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0, 0, 120, 100, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 114, 94, 0, 0, Math.PI * 2); ctx.clip(); for (const x of [-30, 0, 30]) line(ctx, [[x, -100], [x, -55]], 12, stripe); ctx.restore();
  if (view === 'front') {
    ctx.beginPath(); ctx.ellipse(0, 40, 70, 50, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff6ea'; ctx.fill();
    for (const s of [-1, 1]) { circle(ctx, s * 42, -6, 26, '#f6d86b', INK, 7); line(ctx, [[s * 42, -24], [s * 42, 12]], 9); }
    ctx.beginPath(); ctx.moveTo(-10, 26); ctx.lineTo(10, 26); ctx.lineTo(0, 38); ctx.closePath(); ctx.fillStyle = '#e46a7a'; ctx.fill();
  }
}

// --------------------------------------------------------------- public
export const DEFAULTS = {
  outfit: '#2a9d8f', type: 'sweater', shoes: '#2b3a67', build: 'normal',
  hair: 'none', hairColor: '#8a5a2b', hat: null, hatColor: null, glasses: false,
  beard: false, beardColor: '#3b2a20', expr: 'neutral', arms: 'down',
  bob: true, tilt: 0, look: 0, kind: 'person',
};

export class Character {
  constructor(spec) {
    this.p = { ...DEFAULTS, ...spec };
    this.canvas = document.createElement('canvas');
    this.canvas.width = CW; this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.scale = this.p.kind === 'cat' ? 0.55 : (this.p.height || 1);
    const geo = new THREE.PlaneGeometry(CW * S * this.scale, CH * S * this.scale);
    geo.translate(0, (CH / 2 - (CH - FOOT)) * S * this.scale, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, alphaTest: 0.05, depthWrite: true, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 2;
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.32 * this.scale, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.006; sh.scale.set(1, 0.45, 1);
    this.group = new THREE.Group(); this.group.add(this.mesh, sh); this.shadow = sh;
  }
  // world height of the head centre above the character's base (for camera framing)
  headY(st = {}) {
    const lie = st.lie || 0, jump = (st.jump || 0) * S * this.scale;
    if (this.p.kind === 'cat') return lerp(0.55 * 0.55 * 1.7, 0.25, lie) + jump;
    const p = { ...this.p, ...st, scale: this.scale };
    const up = (hipHeight(p) + 330) * S * this.scale;
    return lerp(up, 0.22, lie) + jump;
  }
  // view: 'front' | 'back' | 'side'; dir: +1 faces screen-right, -1 screen-left
  draw(st, t) {
    const p = { ...this.p, ...st, scale: this.scale };
    const view = p.view || 'front', dir = p.dir || 1;
    const ctx = this.canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    ctx.translate(CW / 2, FOOT);
    const lie = p.lie || 0;
    if (lie > 0) { ctx.translate(lerp(0, 470, lie) * (view === 'side' ? -dir : 1), -lie * 120); ctx.rotate(-lie * Math.PI / 2 * (view === 'side' ? -dir : 1)); }
    if (p.jump) ctx.translate(0, -p.jump);
    if (view === 'side' && dir < 0) ctx.scale(-1, 1);
    if (view !== 'side' && p.flip) ctx.scale(-1, 1);
    if (p.gait === 'run' && view === 'side') ctx.rotate(0.12);
    if (p.kind === 'cat') drawCat(ctx, p, t, view);
    else if (view === 'side') {
      const hy = -hipHeight(p), tor0 = { top: hy - 260, w: (p.build === 'big' ? 250 : 190) * 0.62 };
      armSide(ctx, p, tor0, t, false);
      legsSide(ctx, p);
      const tor = torso(ctx, p, hy, 'side');
      head(ctx, p, t, hy, 'side');
      armSide(ctx, p, tor, t, true);
    } else {
      const hy = legsFront(ctx, p);
      const tor = torso(ctx, p, hy, view);
      if (view === 'back') { armsFront(ctx, p, tor, t); head(ctx, p, t, hy, 'back'); }
      else { armsFront(ctx, p, tor, t); head(ctx, p, t, hy, 'front'); }
    }
    this.tex.needsUpdate = true;
  }
  face(camera) {
    const g = this.group.position, c = camera.position;
    this.mesh.rotation.y = Math.atan2(c.x - g.x, c.z - g.z);
  }
}
