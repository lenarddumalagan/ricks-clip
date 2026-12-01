// One continuous world. Rule: connected multi-zone staging. Zones sit on shared X-axis
// lanes and Z-depth corridors in a single coordinate space, all present at once, so the
// camera can dolly from one location into another (through a window) or whip-pan
// laterally between lanes instead of hard-cutting.
//
// plan.world = {
//   zones: [ { id: "office", type: "office", at: [x, z], rotY: 0, ...builderOptions } ],
//   props: [ { id, type, zone, at, y, rotY, scale, ...state, keys: [ { t, ...state } ] },
//            { ref: "lift.lift", keys: [...] } ]          // add keys to a zone-made prop
// }
// No plan.world -> each distinct shot `set` becomes a zone, laid out on lanes 16 m apart.
import * as THREE from 'three';
import { ZONES } from './zones.js';
import { PROPS } from './props.js';

export const LANE = 16, DEPTH = 14;

const ease = (x) => x * x * (3 - 2 * x);
function lerpVal(a, b, k) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v) => typeof v === 'number')) return a.map((v, i) => v + (b[i] - v) * k);
  return k >= 1 ? b : a;
}
// value at time t: base holds until the first key, linear-eased between keys, holds after.
export function keyed(base, keys, t) {
  const st = { ...base };
  if (!keys || !keys.length) return st;
  const ks = [...keys].sort((a, b) => a.t - b.t);
  const fields = new Set(ks.flatMap((k) => Object.keys(k).filter((f) => f !== 't' && f !== 'ease')));
  for (const f of fields) {
    const pts = ks.filter((k) => f in k);
    if (t <= pts[0].t) { if (!(f in base)) st[f] = pts[0][f]; continue; }
    if (t >= pts[pts.length - 1].t) { st[f] = pts[pts.length - 1][f]; continue; }
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      if (t >= A.t && t < B.t) {
        const raw = (t - A.t) / (B.t - A.t);
        const e = B.ease === 'linear' ? raw : B.ease === 'step' ? 0 : ease(raw);
        st[f] = lerpVal(A[f], B[f], e);
      }
    }
  }
  return st;
}

export class World {
  constructor(scene, plan) {
    this.scene = scene; this.plan = plan;
    this.zoneSpecs = new Map(); this.built = new Map(); this.props = new Map(); this.pendingKeys = [];
    const w = plan.world || {};
    let zones = w.zones;
    if (!zones) {
      const ids = [...new Set(plan.shots.map((s) => s.set))];
      zones = ids.map((id, i) => ({ id, type: id, at: [i * LANE, 0] }));
    }
    for (const z of zones) this.zoneSpecs.set(z.id, { type: z.id, at: [0, 0], rotY: 0, ...z });
    for (const p of w.props || plan.props || []) {
      if (p.ref) this.pendingKeys.push(p); else this.addProp(p);
    }
  }
  zoneMatrix(id) {
    const z = this.zoneSpecs.get(id);
    if (!z) throw new Error(`unknown zone "${id}" (have: ${[...this.zoneSpecs.keys()].join(', ')})`);
    const m = new THREE.Matrix4().makeRotationY(((z.rotY || 0) * Math.PI) / 180);
    m.setPosition(z.at[0], 0, z.at[1]);
    return m;
  }
  // Build every zone for this mood (all zones exist at once: one continuous world).
  useMood(mood) {
    if (this.mood === mood) return;
    for (const [k, b] of this.built) b.group.visible = k.endsWith(':' + mood);
    for (const [id, z] of this.zoneSpecs) {
      const key = id + ':' + mood;
      if (this.built.has(key)) continue;
      const builder = ZONES[z.type];
      if (!builder) throw new Error(`unknown zone type "${z.type}" (have: ${Object.keys(ZONES).join(', ')})`);
      const ctx = { zoneId: id, spec: z, addProp: (p) => { if (!this.props.has(p.id)) this.addProp({ zone: id, ...p }); } };
      const b = builder(mood, ctx);
      b.group.applyMatrix4(this.zoneMatrix(id));
      b.lightsWorld = (b.lights || []).map((p) => new THREE.Vector3(...p).applyMatrix4(this.zoneMatrix(id)));
      this.scene.add(b.group); this.built.set(key, b);
    }
    for (const pk of this.pendingKeys.splice(0)) {
      const p = this.props.get(pk.ref);
      if (!p) throw new Error(`prop ref "${pk.ref}" not found (have: ${[...this.props.keys()].join(', ')})`);
      p.spec.keys = [...(p.spec.keys || []), ...(pk.keys || [])];
      Object.assign(p.spec, Object.fromEntries(Object.entries(pk).filter(([k]) => !['ref', 'keys'].includes(k))));
    }
    this.mood = mood;
  }
  // ---- architecture: rooms (interior boxes) and portals (openings), in world coordinates
  _xfRooms(list, m, owner) {
    return (list || []).map((r) => {
      const a = new THREE.Vector3(r.min[0], 0, r.min[1]).applyMatrix4(m), b = new THREE.Vector3(r.max[0], 0, r.max[1]).applyMatrix4(m);
      const y0 = new THREE.Vector3().setFromMatrixPosition(m).y;
      return { owner, min: [Math.min(a.x, b.x), Math.min(a.z, b.z)], max: [Math.max(a.x, b.x), Math.max(a.z, b.z)], y0, y1: y0 + r.h };
    });
  }
  _xfPortals(list, m, owner) {
    const rot = new THREE.Matrix4().extractRotation(m);
    return (list || []).map((p) => {
      const c = new THREE.Vector3(p.p[0], 0, p.p[1]).applyMatrix4(m);
      return { owner, c, y0: c.y + p.y0, y1: c.y + p.y1, w: p.w, door: p.door, n: new THREE.Vector3(p.n[0], 0, p.n[1]).applyMatrix4(rot).normalize() };
    });
  }
  architecture() {
    const rooms = [], portals = [];
    for (const [key, b] of this.built) {
      if (!key.endsWith(':' + this.mood)) continue;
      const id = key.split(':')[0], m = this.zoneMatrix(id);
      rooms.push(...this._xfRooms(b.rooms, m, id)); portals.push(...this._xfPortals(b.portals, m, id));
    }
    for (const [id, p] of this.props) {
      if (!p.inst.rooms && !p.inst.portals) continue;
      p.inst.group.updateMatrixWorld(true);
      rooms.push(...this._xfRooms(p.inst.rooms, p.inst.group.matrixWorld, id));
      portals.push(...this._xfPortals(p.inst.portals, p.inst.group.matrixWorld, id));
    }
    return { rooms, portals };
  }
  roomAt(v, arch = this.architecture()) {
    return arch.rooms.find((r) => v.x > r.min[0] && v.x < r.max[0] && v.z > r.min[1] && v.z < r.max[1] && v.y > r.y0 - 0.2 && v.y < r.y1) || null;
  }
  zoneData(id) { this.useMood(this.mood || 'day'); return this.built.get(id + ':' + this.mood); }
  lights() { return [...this.built.entries()].filter(([k]) => k.endsWith(':' + this.mood)).flatMap(([, b]) => b.lightsWorld); }

  // "zone:spot" | "spot" | [x,z] | [x,z,y] (zone-local) | {zone, at}
  resolve(v, zone) {
    if (v && typeof v === 'object' && !Array.isArray(v)) return this.resolve(v.at, v.zone || zone);
    if (typeof v === 'string' && v.includes(':')) { const [z, s] = v.split(':'); return this.resolve(s, z); }
    if (!this.zoneSpecs.has(zone)) zone = [...this.zoneSpecs.keys()][0];
    let local = [0, 0, 0];
    if (Array.isArray(v)) local = [v[0], v[2] || 0, v[1]];
    else if (typeof v === 'string') {
      const sp = this.zoneData(zone).spots[v];
      if (!sp) throw new Error(`zone "${zone}" has no spot "${v}" (have: ${Object.keys(this.zoneData(zone).spots).join(', ')})`);
      local = [sp[0], sp[2] || 0, sp[1]];
    }
    return new THREE.Vector3(...local).applyMatrix4(this.zoneMatrix(zone));
  }
  seatY(zone) { return this.zoneData(zone).seatY; }

  addProp(spec) {
    if (!PROPS[spec.type]) throw new Error(`unknown prop type "${spec.type}" (have: ${Object.keys(PROPS).join(', ')})`);
    const inst = PROPS[spec.type](spec);
    this.scene.add(inst.group);
    this.props.set(spec.id, { spec, inst, state: spec });
  }
  propState(id, t) {
    const p = this.props.get(id);
    return keyed(p.spec, p.spec.keys, t);
  }
  update(t) {
    for (const [id, p] of this.props) {
      const s = keyed(p.spec, p.spec.keys, t);
      const zone = s.zone || [...this.zoneSpecs.keys()][0];
      const pos = this.resolve(s.at || [0, 0], zone);
      const zr = (this.zoneSpecs.get(zone)?.rotY || 0);
      p.inst.group.position.set(pos.x, pos.y + (s.y || 0), pos.z);
      p.inst.group.rotation.y = (((s.rotY || 0) + zr) * Math.PI) / 180;
      p.inst.group.scale.setScalar(s.scale || 1);
      p.inst.apply(s, t);
      p.state = s;
    }
  }
  // world point the camera should look at for a prop ("lift" or "lift.panel")
  propFocus(id) {
    let which = 'focus', pid = id;
    if (!this.props.has(id) && id.includes('.')) { const i = id.lastIndexOf('.'); pid = id.slice(0, i); which = id.slice(i + 1) + 'Focus'; }
    const p = this.props.get(pid); if (!p) return null;
    const fn = p.inst[which] || p.inst.focus;
    p.inst.group.updateMatrixWorld(true);
    return new THREE.Vector3(...fn(p.state)).applyMatrix4(p.inst.group.matrixWorld);
  }
  rideY(id) { const p = this.props.get(id); return p && p.inst.ride ? p.inst.group.position.y + p.inst.ride(p.state) * (p.state.scale || 1) : 0; }
}
