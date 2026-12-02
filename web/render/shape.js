// Building models out of simple smooth shapes, each painted with its own colour,
// merged into one mesh per moving part so a whole scene stays cheap to draw.

import * as THREE from '../vendor/three.module.min.js';
import { litMaterial } from './material.js';

const tmpColor = new THREE.Color();

export const MATERIALS = {
  solid: litMaterial(),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  glass: litMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
  wing: litMaterial({ transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  leaf: litMaterial({ side: THREE.DoubleSide }),
};

// A small deterministic wobble so a painted surface isn't flat colour.
function speckle(x, y, z, amount) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return ((s - Math.floor(s)) - 0.5) * amount;
}

export class Shape {
  constructor() {
    this.parts = [];
  }

  // geo: a BufferGeometry made for this call; colour: '#rrggbb' or THREE.Color;
  // at: { p: [x, y, z], r: [x, y, z], s: [x, y, z] | number }, jitter: colour variation, bumpy: shape variation,
  // flat: show every face (rocks) instead of a smooth surface
  add(geo, colour, at = {}, { jitter = 0.06, bumpy = 0, shade = null, flat = false } = {}) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(at.r || [0, 0, 0])));
    const s = typeof at.s === 'number' ? [at.s, at.s, at.s] : at.s || [1, 1, 1];
    m.compose(new THREE.Vector3(...(at.p || [0, 0, 0])), q, new THREE.Vector3(...s));
    // smooth surfaces keep their shared corners (each corner is lit once, not once per triangle);
    // faceted ones get their own corners per face
    if (geo.attributes.uv) geo.deleteAttribute('uv');
    let g = geo;
    if (flat) { if (g.index) g = g.toNonIndexed(); }
    else if (!g.index) g = indexed(g);
    if (!g.attributes.normal) g.computeVertexNormals();
    let dents = null;
    if (bumpy) {
      const pos = g.attributes.position;
      dents = new Float32Array(pos.count);
      // move each vertex by the same amount wherever it is shared, so the surface stays closed;
      // the normals stay smooth, and hollows are painted a little darker instead
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const k = 1 + speckle(x * 3.1, y * 3.1, z * 3.1, bumpy);
        pos.setXYZ(i, x * k, y * k, z * k);
        dents[i] = Math.max(0.6, Math.min(1.15, 1 + (k - 1) * 1.6));
      }
      if (flat) g.computeVertexNormals();
    }
    g.applyMatrix4(m);
    if (flat && !bumpy) g.computeVertexNormals();
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const base = colour instanceof THREE.Color ? colour : tmpColor.set(colour).clone();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const v = speckle(x, y, z, jitter);
      const d = dents ? dents[i] : 1;
      let r = (base.r + v) * d, gg = (base.g + v) * d, b = (base.b + v) * d;
      if (shade) {
        const t = shade(x, y, z);
        r *= t; gg *= t; b *= t;
      }
      colors[i * 3] = Math.max(0, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0, Math.min(1, gg));
      colors[i * 3 + 2] = Math.max(0, Math.min(1, b));
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  build() {
    return joinGeometries(this.parts);
  }

  mesh(material = MATERIALS.solid) {
    return new THREE.Mesh(this.build(), material);
  }
}

// Many geometries joined into one, with one list of corners.
export function joinGeometries(parts, transform = null) {
  if (!parts.length) return new THREE.BufferGeometry();
  let count = 0, indices = 0;
  for (const p of parts) {
    count += p.attributes.position.count;
    indices += p.index ? p.index.count : p.attributes.position.count;
  }
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const idx = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  let o = 0, k = 0;
  for (const p of parts) {
    const n = p.attributes.position.count;
    pos.set(p.attributes.position.array, o * 3);
    nor.set(p.attributes.normal.array, o * 3);
    col.set(p.attributes.color.array, o * 3);
    if (p.index) {
      const a = p.index.array;
      for (let i = 0; i < a.length; i++) idx[k++] = a[i] + o;
    } else for (let i = 0; i < n; i++) idx[k++] = i + o;
    o += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (transform) g.applyMatrix4(transform);
  g.computeBoundingSphere();
  return g;
}

// Give a geometry that repeats its corners (three's icosahedron does) one shared corner each.
function indexed(g) {
  const pos = g.attributes.position, nor = g.attributes.normal;
  const map = new Map();
  const P = [], N = [], index = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = Math.round(x * 1e4) + '_' + Math.round(y * 1e4) + '_' + Math.round(z * 1e4) + (nor ? '_' + Math.round(nor.getX(i) * 50) + '_' + Math.round(nor.getY(i) * 50) + '_' + Math.round(nor.getZ(i) * 50) : '');
    let j = map.get(key);
    if (j === undefined) {
      j = P.length / 3;
      map.set(key, j);
      P.push(x, y, z);
      if (nor) N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    }
    index[i] = j;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (nor) out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setIndex(new THREE.BufferAttribute(P.length / 3 > 65535 ? index : new Uint16Array(index), 1));
  return out;
}

// Round shapes are made once and copied: building and indexing an icosahedron each time is slow.
const unitBalls = new Map();
function unitBall(detail) {
  if (!unitBalls.has(detail)) unitBalls.set(detail, indexed(new THREE.IcosahedronGeometry(1, detail)));
  return unitBalls.get(detail);
}

// Shorthands for the shapes everything is made of.
export const sphere = (r = 1, w = 12, h = 9, ...part) => new THREE.SphereGeometry(r, w, h, ...part);
export const ball = (r = 1) => unitBall(1).clone().scale(r, r, r);
export const blob = (r = 1) => unitBall(2).clone().scale(r, r, r);
export const cyl = (rt, rb, h, seg = 10, open = false, ...part) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ...part);
export const cone = (r, h, seg = 10, open = false) => new THREE.ConeGeometry(r, h, seg, 1, open);
// Light is worked out at corners, so big flat faces get more corners: a fire lights a wall
// in the middle, not only at its edges.
const cuts = n => Math.max(1, Math.min(14, Math.round(n / 0.7)));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d, cuts(w), cuts(h), cuts(d));
export const capsule = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
export const torus = (r, t, a = Math.PI * 2) => new THREE.TorusGeometry(r, t, 6, 16, a);
export const plane = (w, h) => new THREE.PlaneGeometry(w, h);
export const lathe = (points, seg = 14) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
// A flat leaf-like blade from base to tip, bending forward by `bend`.
export function blade(length, width, bend = 0.3, seg = 5) {
  const g = new THREE.PlaneGeometry(width, length, 1, seg);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + length / 2;
    const t = y / length;
    pos.setXYZ(i, pos.getX(i) * (1 - t * 0.85), y, -bend * length * t * t);
  }
  g.computeVertexNormals();
  return g;
}

export const shade = {
  // darker underneath: a cheap stand-in for shadow
  under: (lo, hi) => (x, y) => 0.6 + 0.4 * Math.min(1, Math.max(0, (y - lo) / (hi - lo))),
};

export function colour(hex) {
  return new THREE.Color(hex);
}

export function mix(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}
