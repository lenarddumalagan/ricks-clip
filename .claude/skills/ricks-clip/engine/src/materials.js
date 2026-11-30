// Shared look. Rule: simplified low-poly geometry. Flat toon colours, chunky clean
// shapes, ink outlines, no PBR / photoreal textures, no dense surface clutter, so the
// flat 2D characters stay the focal point.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

let gradient;
function gradientMap() {
  if (gradient) return gradient;
  const data = new Uint8Array([150, 150, 150, 255, 200, 200, 200, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const matCache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...opts });
  matCache.set(key, m);
  return m;
}
export function glow(color, intensity = 1) { return toon(color, { emissive: color, emissiveIntensity: intensity }); }
export function glass(color = '#bfe6ff', opacity = 0.22) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
}

export const INK = '#1b1820';
const inkCache = new Map();
export function inkMaterial(thickness = 0.016) {
  if (inkCache.has(thickness)) return inkCache.get(thickness);
  // inverted hull: push along normals, draw back faces in ink. Works for instanced meshes too.
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { t: { value: thickness }, c: { value: new THREE.Color(INK) } },
    vertexShader: `uniform float t; void main(){ vec3 p = position + normal * t; vec4 w = vec4(p,1.0);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * w; }`,
    fragmentShader: `uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.0); }`,
  });
  inkCache.set(thickness, m);
  return m;
}

function wrap(geo, mat, o) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true;
  g.add(m);
  if (o.ink !== false) g.add(new THREE.Mesh(geo, inkMaterial(o.inkWidth ?? 0.016)));
  g.userData.mesh = m;
  return g;
}

// Low-poly rounded box (2 bevel segments) with outline. pos = bottom-centre.
export function block(size, color, pos = [0, 0, 0], o = {}) {
  const [w, h, d] = size;
  const r = Math.min(o.radius ?? 0.03, w / 2.01, h / 2.01, d / 2.01);
  const g = wrap(new RoundedBoxGeometry(w, h, d, 2, r), o.material || toon(color, o.matOpts), o);
  g.position.set(pos[0], pos[1] + h / 2, pos[2]);
  if (o.rotY) g.rotation.y = o.rotY;
  return g;
}
export function cylinder(rTop, rBot, h, color, pos, o = {}) {
  const g = wrap(new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 16), o.material || toon(color, o.matOpts), o);
  g.position.set(pos[0], pos[1] + h / 2, pos[2]);
  return g;
}
export function sphere(r, color, pos, o = {}) {
  const g = wrap(new THREE.IcosahedronGeometry(r, o.detail ?? 2), o.material || toon(color, o.matOpts), o);
  g.position.set(...pos);
  if (o.scale) g.scale.set(...o.scale);
  return g;
}
export function cone(r, h, color, pos, o = {}) {
  const g = wrap(new THREE.ConeGeometry(r, h, o.seg ?? 7), o.material || toon(color, o.matOpts), o);
  g.position.set(pos[0], pos[1] + h / 2, pos[2]);
  return g;
}

// Flat wall with rectangular openings (real holes the camera can dolly through).
// holes: [{x, y, w, h}] in wall-local coords, x from wall centre, y from floor.
export function wall(w, h, color, holes = [], o = {}) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  for (const ho of holes) {
    const p = new THREE.Path();
    p.moveTo(ho.x - ho.w / 2, ho.y); p.lineTo(ho.x + ho.w / 2, ho.y); p.lineTo(ho.x + ho.w / 2, ho.y + ho.h); p.lineTo(ho.x - ho.w / 2, ho.y + ho.h); p.closePath();
    s.holes.push(p);
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), o.material || toon(color, { side: THREE.DoubleSide }));
  m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m);
  // ink frames around each opening
  for (const ho of holes) {
    const t = o.frame ?? 0.07, fc = o.frameColor || '#f7f3ea';
    g.add(block([ho.w + 2 * t, t, 0.12], fc, [ho.x, ho.y - t, 0]), block([ho.w + 2 * t, t, 0.12], fc, [ho.x, ho.y + ho.h, 0]));
    g.add(block([t, ho.h, 0.12], fc, [ho.x - ho.w / 2 - t / 2, ho.y, 0]), block([t, ho.h, 0.12], fc, [ho.x + ho.w / 2 + t / 2, ho.y, 0]));
  }
  return g;
}

export function canvasTex(w, h, paint, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
export function panel(w, h, mat, pos, rot = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(...pos); m.rotation.set(...rot); m.receiveShadow = true;
  return m;
}

// Label painted onto a physical surface (a sign board, a button face): still diegetic.
export function labelTex(text, { w = 512, h = 256, bg = '#ffffff', fg = INK, font = 'Cap', weight = 900, size = 0.6 } = {}) {
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    let fs = h * size; c.font = `${weight} ${fs}px ${font}, sans-serif`;
    while (c.measureText(text).width > w * 0.9 && fs > 8) { fs -= 2; c.font = `${weight} ${fs}px ${font}, sans-serif`; }
    c.fillText(text, w / 2, h / 2 + fs * 0.05);
  });
}

// Extruded 3D text (numbers, prices, floor counts) standing in the scene.
let font;
export async function loadFont() {
  font = await new FontLoader().loadAsync('node_modules/three/examples/fonts/helvetiker_bold.typeface.json');
}
const textCache = new Map();
export function textGeo(str, size = 0.5, depth = 0.12) {
  const k = str + '|' + size + '|' + depth;
  if (textCache.has(k)) return textCache.get(k);
  const g = new TextGeometry(str, { font, size, depth, curveSegments: 3, bevelEnabled: true, bevelThickness: depth * 0.15, bevelSize: size * 0.03, bevelSegments: 1 });
  g.computeBoundingBox(); const bb = g.boundingBox;
  g.translate(-(bb.max.x + bb.min.x) / 2, -bb.min.y, -depth / 2);
  g.computeVertexNormals();
  if (textCache.size > 400) textCache.clear();
  textCache.set(k, g);
  return g;
}
