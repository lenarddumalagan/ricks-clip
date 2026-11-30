// Shared look: cel-shaded toon materials + inverted-hull ink outlines.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let gradient;
function gradientMap() {
  if (gradient) return gradient;
  // 4 tone steps: shadow side never goes black, keeps the soft "painted" look of the reference
  const data = new Uint8Array([150, 150, 150, 255, 200, 200, 200, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const matCache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!opts.map && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...opts });
  if (!opts.map) matCache.set(key, m);
  return m;
}

export const INK = '#1b1820';
let inkMat;
export function inkMaterial(thickness = 0.018) {
  // Push vertices out along normals and draw back faces black = cartoon outline.
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { t: { value: thickness }, c: { value: new THREE.Color(INK) } },
    vertexShader: `uniform float t; void main(){ vec3 p = position + normal * t; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
    fragmentShader: `uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.0); }`,
  });
}

// A rounded box with outline. size=[w,h,d], pos = bottom-center [x,y,z]
export function block(size, color, pos = [0, 0, 0], o = {}) {
  const [w, h, d] = size;
  const r = Math.min(o.radius ?? 0.04, w / 2.01, h / 2.01, d / 2.01);
  const geo = new RoundedBoxGeometry(w, h, d, 3, r);
  const mat = o.material || toon(color, o.matOpts);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = o.castShadow ?? true;
  mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  if (o.ink !== false) {
    const hull = new THREE.Mesh(geo, inkMaterial(o.inkWidth ?? 0.016));
    g.add(hull);
  }
  g.position.set(pos[0], pos[1] + h / 2, pos[2]);
  if (o.rotY) g.rotation.y = o.rotY;
  return g;
}

export function cylinder(rTop, rBot, h, color, pos, o = {}) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 32);
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, o.material || toon(color, o.matOpts));
  m.castShadow = o.castShadow ?? true; m.receiveShadow = true;
  g.add(m);
  if (o.ink !== false) g.add(new THREE.Mesh(geo, inkMaterial(o.inkWidth ?? 0.014)));
  g.position.set(pos[0], pos[1] + h / 2, pos[2]);
  return g;
}

export function sphere(r, color, pos, o = {}) {
  const geo = new THREE.SphereGeometry(r, 32, 16);
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, o.material || toon(color, o.matOpts));
  m.castShadow = o.castShadow ?? true;
  g.add(m);
  if (o.ink !== false) g.add(new THREE.Mesh(geo, inkMaterial(o.inkWidth ?? 0.014)));
  g.position.set(...pos);
  if (o.scale) g.scale.set(...o.scale);
  return g;
}

// Canvas-painted texture helper (wallpaper, checker floor, posters...)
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

// Flat textured panel (wall/floor/poster) with optional ink frame
export function panel(w, h, mat, pos, rot = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.receiveShadow = true;
  return m;
}
