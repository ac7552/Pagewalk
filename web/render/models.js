// Every kind of thing the reader can find, built from smooth shapes.
// makeModel(item, world) -> THREE.Object3D, at the item's size, with what it needs to move
// in userData.anim: 'walk' | 'idle' | 'fly' | 'flap' | 'hover' | 'swim' | 'flicker' | 'bob' | 'turn'

import * as THREE from '../vendor/three.module.min.js';
import { Shape, MATERIALS, sphere, ball, blob, cyl, cone, box, capsule, torus, lathe, blade, colour, mix, shade } from './shape.js';

// Far-off things are built with fewer triangles; nobody can tell at that distance.
let FAR = false;
const blobby = r => (FAR ? ball(r) : blob(r));

const R = (v, n) => ((v * 9301 + n * 49297) % 233280) / 233280; // a number from 0 to 1 that depends on the variant
const pick = (v, n, list) => list[Math.floor(R(v, n) * list.length) % list.length];

// ---------- plants ----------

function leafColour(world, v, base = '#4f8a35') {
  const s = world.season;
  if (s === 'autumn') return pick(v, 3, ['#c56b25', '#d49a2a', '#a8432a', '#b98a2c', '#7f8d33']);
  if (s === 'spring') return mix(base, '#9fd05a', 0.35 + R(v, 4) * 0.3);
  if (world.land === 'jungle') return mix('#2f7a2c', '#4e9a3a', R(v, 5));
  return mix(base, '#3b6b2a', R(v, 6) * 0.6);
}

function broadleaf(item, world, { trunk = '#5b4330', leaves, spread = 0.36, crown = 0.62, birch = false, droop = false } = {}) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  const lean = (R(v, 1) - 0.5) * 0.12;
  const bark = birch ? '#dcd6c8' : trunk;
  s.add(cyl(h * 0.035, h * 0.06, h * crown, 9), bark, { p: [0, h * crown / 2, 0], r: [lean, 0, lean * 0.5] }, {
    jitter: 0.08,
    shade: birch ? (x, y) => (Math.sin(y * 9.1) > 0.82 ? 0.25 : 1) : null,
  });
  // a few limbs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + R(v, 10 + i) * 1.2;
    s.add(cyl(h * 0.012, h * 0.025, h * 0.3, 6), bark, { p: [Math.cos(a) * h * 0.08, h * (crown - 0.05), Math.sin(a) * h * 0.08], r: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9] });
  }
  if (world.season === 'winter' && !droop && world.land !== 'jungle') {
    // bare in winter, with a dusting of snow
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + R(v, 20 + i);
      s.add(cyl(h * 0.006, h * 0.014, h * 0.34, 5), bark, { p: [Math.cos(a) * h * 0.14, h * (crown + 0.1), Math.sin(a) * h * 0.14], r: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] });
    }
    return s.mesh();
  }
  const g = leaves || leafColour(world, v);
  const clumps = droop ? 5 : 7;
  const cg = new Shape();
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * Math.PI * 2 + R(v, 30 + i) * 0.8;
    const r = h * spread * (0.45 + R(v, 40 + i) * 0.4);
    const y = h * (crown + 0.12 + R(v, 50 + i) * 0.18);
    const size = h * (0.2 + R(v, 60 + i) * 0.08);
    if (droop) {
      cg.add(cone(size * 0.9, size * 2.6, 9), mix(g, '#7aa04a', 0.2), { p: [Math.cos(a) * r * 0.7, y - size * 0.6, Math.sin(a) * r * 0.7], r: [Math.PI, 0, 0] }, { bumpy: 0.12 });
    } else {
      cg.add(blobby(size), mix(g, '#1f3a18', R(v, 70 + i) * 0.35), { p: [Math.cos(a) * r, y, Math.sin(a) * r], s: [1, 0.78, 1] }, { bumpy: 0.22, jitter: 0.08, shade: shade.under(y - size, y + size) });
    }
  }
  cg.add(blobby(h * 0.26), g, { p: [0, h * (crown + 0.3), 0], s: [1, 0.8, 1] }, { bumpy: 0.2, shade: shade.under(h * crown, h * (crown + 0.5)) });
  const group = new THREE.Group();
  group.add(s.mesh(), cg.mesh());
  group.userData.anim = 'sway';
  return group;
}

function pine(item, world) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  s.add(cyl(h * 0.02, h * 0.045, h * 0.4, 8), '#4a3524', { p: [0, h * 0.2, 0] });
  const g = mix('#24452a', '#30583a', R(v, 1));
  for (let i = 0; i < 5; i++) {
    const t = i / 5;
    const r = h * (0.26 - t * 0.19);
    const y = h * (0.28 + t * 0.15 * 4);
    s.add(cone(r, h * 0.32, 11), g, { p: [0, y, 0], r: [0, R(v, i) * 3, 0] }, { bumpy: 0.08, shade: shade.under(y - h * 0.16, y + h * 0.16) });
    if (world.season === 'winter' || world.ground === 'snow') s.add(cone(r * 0.75, h * 0.1, 11), '#f2f4f6', { p: [0, y + h * 0.1, 0] }, { jitter: 0.02 });
  }
  return s.mesh();
}

function palm(item, world) {
  const h = item.height;
  const v = item.variant;
  const group = new THREE.Group();
  const s = new Shape();
  const bend = 0.12 + R(v, 1) * 0.18;
  const segs = 7;
  let x = 0, y = 0;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const nx = Math.sin(t * bend * 3) * h * bend;
    const ny = (i + 1) * h / segs;
    const len = Math.hypot(nx - x, ny - y);
    s.add(cyl(h * 0.03, h * 0.036, len, 8), mix('#7a6246', '#5d4a36', i % 2), { p: [(x + nx) / 2, (y + ny) / 2, 0], r: [0, 0, -Math.atan2(nx - x, ny - y)] });
    x = nx; y = ny;
  }
  const top = [x, y, 0];
  const fronds = new Shape();
  const g = leafColour(world, v, '#3f8a34');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R(v, 10 + i) * 0.4;
    fronds.add(blade(h * 0.42, h * 0.11, 0.9, 6), mix(g, '#6aa043', R(v, 20 + i) * 0.4), { p: top, r: [-0.4 - R(v, 30 + i) * 0.5, a, 0] });
  }
  for (let i = 0; i < 3; i++) s.add(sphere(h * 0.025, 7, 6), '#6b4a22', { p: [x + Math.cos(i * 2) * h * 0.03, y - h * 0.03, Math.sin(i * 2) * h * 0.03] });
  group.add(s.mesh(), new THREE.Mesh(fronds.build(), MATERIALS.leaf));
  group.userData.anim = 'sway';
  return group;
}

function treeFern(item, world) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  s.add(cyl(h * 0.05, h * 0.07, h * 0.75, 9), '#4b3a2a', { p: [0, h * 0.375, 0] }, { bumpy: 0.06, jitter: 0.12 });
  const fr = new Shape();
  const g = leafColour(world, v, '#4c8a34');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + R(v, i) * 0.3;
    fr.add(blade(h * 0.55, h * 0.16, 1.1, 7), mix(g, '#2f5f26', R(v, 40 + i) * 0.5), { p: [0, h * 0.74, 0], r: [-0.55, a, 0] });
  }
  const group = new THREE.Group();
  group.add(s.mesh(), new THREE.Mesh(fr.build(), MATERIALS.leaf));
  group.userData.anim = 'sway';
  return group;
}

function fern(item, world) {
  const h = item.height;
  const v = item.variant;
  const fr = new Shape();
  const g = leafColour(world, v, '#4f8f38');
  const n = 7 + Math.floor(R(v, 1) * 4);
  for (let i = 0; i < n; i++) fr.add(blade(h * 1.2, h * 0.32, 1.2, 5), mix(g, '#2d5a22', R(v, 10 + i) * 0.5), { r: [-0.35 - R(v, 20 + i) * 0.4, (i / n) * Math.PI * 2, 0] });
  return new THREE.Mesh(fr.build(), MATERIALS.leaf);
}

function bush(item, world, berries = false) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  const g = world.season === 'winter' ? '#5a5a48' : leafColour(world, v, '#3f6e30');
  const n = 4 + Math.floor(R(v, 1) * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R(v, 2 + i);
    const r = h * 0.35;
    s.add(blobby(h * (0.42 + R(v, 10 + i) * 0.18)), mix(g, '#24401c', R(v, 20 + i) * 0.4), { p: [Math.cos(a) * r, h * 0.45, Math.sin(a) * r], s: [1, 0.8, 1] }, { bumpy: 0.25, shade: shade.under(0, h) });
  }
  if (berries) for (let i = 0; i < 6; i++) s.add(sphere(h * 0.04, 5, 4), '#7a1f2a', { p: [Math.cos(i) * h * 0.5, h * (0.5 + R(v, 30 + i) * 0.4), Math.sin(i) * h * 0.5] });
  if (world.ground === 'snow') s.add(blobby(h * 0.45), '#f1f3f5', { p: [0, h * 0.85, 0], s: [1.2, 0.35, 1.2] }, { bumpy: 0.2, jitter: 0.02 });
  return s.mesh();
}

function hedge(item, world) {
  const h = item.height;
  const v = item.variant;
  const len = 6 + R(v, 1) * 6;
  const s = new Shape();
  const g = world.season === 'winter' ? '#4a4c3a' : leafColour(world, v, '#355f2a');
  for (let i = 0; i < len / 0.9; i++) s.add(blobby(h * 0.55), mix(g, '#203a18', R(v, 10 + i) * 0.4), { p: [i * 0.9 - len / 2, h * 0.5, 0], s: [1, 0.95, 0.8] }, { bumpy: 0.2, shade: shade.under(0, h) });
  if (world.ground === 'snow') s.add(box(len, 0.12, h * 0.7), '#eef1f3', { p: [0, h * 0.95, 0] });
  return s.mesh();
}

function reeds(item, world) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  const n = FAR ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const a = R(v, i) * Math.PI * 2;
    const r = R(v, 10 + i) * 0.4;
    const hh = h * (0.7 + R(v, 20 + i) * 0.4);
    s.add(cone(0.025, hh, 3), mix('#6f8a3a', '#8f9a4a', R(v, 30 + i)), { p: [Math.cos(a) * r, hh / 2, Math.sin(a) * r], r: [(R(v, 40 + i) - 0.5) * 0.3, 0, (R(v, 50 + i) - 0.5) * 0.3] });
    if (i % 3 === 0) s.add(cyl(0.035, 0.035, 0.22, 5), '#5a3a22', { p: [Math.cos(a) * r, hh * 0.88, Math.sin(a) * r] });
  }
  return s.mesh();
}

const FLOWER_COLOURS = ['#f4f1e8', '#f2d03b', '#d9362b', '#7a5bc0', '#e88bb0', '#3f6fd1', '#f29a2e'];
function flowers(item, world) {
  const v = item.variant;
  const s = new Shape();
  const c = item.colour || pick(v, 1, FLOWER_COLOURS);
  const tall = item.height > 0.5;
  const n = FAR ? 6 : 11;
  for (let i = 0; i < n; i++) {
    const a = R(v, i) * Math.PI * 2;
    const r = Math.sqrt(R(v, 20 + i)) * 0.7;
    const hh = item.height * (0.6 + R(v, 30 + i) * 0.5);
    s.add(cyl(0.008, 0.01, hh, 3, true), '#4f7a30', { p: [Math.cos(a) * r, hh / 2, Math.sin(a) * r] });
    if (tall) s.add(cone(0.06, 0.12, 5), c, { p: [Math.cos(a) * r, hh, Math.sin(a) * r], r: [Math.PI, 0, 0] });
    else {
      s.add(cyl(0.045, 0.045, 0.012, 6), c, { p: [Math.cos(a) * r, hh, Math.sin(a) * r] });
      if (!FAR) s.add(cyl(0.016, 0.016, 0.02, 5), '#e8c23a', { p: [Math.cos(a) * r, hh + 0.01, Math.sin(a) * r] });
    }
  }
  return s.mesh();
}

function vine(item, world) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  for (let i = 0; i < 5; i++) {
    const x = (R(v, i) - 0.5) * 1.2;
    const z = (R(v, 10 + i) - 0.5) * 1.2;
    s.add(cyl(0.015, 0.02, h * 2, 5), '#4a5a2a', { p: [x, h, z] });
    for (let k = 0; k < 6; k++) s.add(blobby(0.12), leafColour(world, v + k), { p: [x + (R(v, 30 + k) - 0.5) * 0.2, k * h * 0.33 + 0.2, z], s: [1, 0.6, 0.4] }, { bumpy: 0.2 });
  }
  return s.mesh();
}

function bamboo(item, world) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  for (let i = 0; i < 7; i++) {
    const a = R(v, i) * Math.PI * 2;
    const r = R(v, 10 + i) * 0.6;
    const hh = h * (0.7 + R(v, 20 + i) * 0.4);
    const lean = (R(v, 30 + i) - 0.5) * 0.15;
    s.add(cyl(0.04, 0.05, hh, 6), mix('#7a9a3a', '#a6b14a', R(v, 40 + i)), { p: [Math.cos(a) * r, hh / 2, Math.sin(a) * r], r: [lean, 0, lean] }, { shade: (x, y) => (Math.abs(Math.sin(y * 3)) < 0.06 ? 0.6 : 1) });
    s.add(blobby(0.35), '#5f8f35', { p: [Math.cos(a) * r, hh, Math.sin(a) * r], s: [1, 0.5, 1] }, { bumpy: 0.3 });
  }
  return s.mesh();
}

function mushroom(item) {
  const h = item.height;
  const s = new Shape();
  s.add(cyl(h * 0.12, h * 0.16, h * 0.7, 8), '#ece4d0', { p: [0, h * 0.35, 0] });
  s.add(sphere(h * 0.45, 12, 6), '#b8322a', { p: [0, h * 0.7, 0], s: [1, 0.55, 1] });
  for (let i = 0; i < 5; i++) s.add(sphere(h * 0.06, 5, 4), '#f4efe2', { p: [Math.cos(i * 1.3) * h * 0.3, h * 0.88, Math.sin(i * 1.3) * h * 0.3] });
  return s.mesh();
}

function log(item, world) {
  const h = item.height;
  const s = new Shape();
  const len = h * 5;
  s.add(cyl(h * 0.45, h * 0.5, len, 10), '#5a4230', { p: [0, h * 0.45, 0], r: [0, 0, Math.PI / 2] }, { bumpy: 0.06, jitter: 0.1 });
  s.add(cyl(h * 0.42, h * 0.42, 0.02, 10), '#b89a6a', { p: [len / 2, h * 0.45, 0], r: [0, 0, Math.PI / 2] });
  if (world.land !== 'dry') s.add(blob(h * 0.3), '#5a7a32', { p: [len * 0.1, h * 0.85, 0], s: [2, 0.3, 1] }, { bumpy: 0.3 });
  return s.mesh();
}

// ---------- land ----------

function rock(item, world) {
  const h = item.height;
  const v = item.variant;
  const s = new Shape();
  const grey = world.ground === 'sand' ? '#a58a63' : mix('#7d7a72', '#5d5a54', R(v, 1));
  s.add(ball(h * 0.6), grey, { p: [0, h * 0.35, 0], s: [1.2 + R(v, 2) * 0.5, 0.85, 1 + R(v, 3) * 0.4], r: [0, R(v, 4) * 3, 0] }, { bumpy: 0.35, jitter: 0.1, shade: shade.under(0, h), flat: true });
  if (world.land === 'green' || world.land === 'jungle') s.add(ball(h * 0.45), '#5c7a3a', { p: [0, h * 0.62, 0], s: [1.1, 0.25, 0.9] }, { bumpy: 0.4 });
  if (world.ground === 'snow') s.add(ball(h * 0.5), '#f0f2f4', { p: [0, h * 0.68, 0], s: [1.3, 0.3, 1.1] }, { bumpy: 0.3, jitter: 0.02 });
  return s.mesh();
}

function hillMound(item, world) {
  const h = item.height;
  const s = new Shape();
  s.add(sphere(h * 1.8, 18, 10, ), world.ground === 'snow' ? '#e8ecef' : '#5b8a3c', { p: [0, -h * 0.9, 0], s: [1.6, 1, 1.3] }, { bumpy: 0.08 });
  return s.mesh();
}

function fence(item, world) {
  const s = new Shape();
  const len = 8;
  const wood = '#6b5540';
  const iron = world.era === 'victorian' || world.era === 'modern';
  for (let i = 0; i <= len; i++) s.add(iron ? cyl(0.025, 0.025, 1.2, 5) : box(0.12, 1.1, 0.12), iron ? '#2b2b2e' : wood, { p: [i - len / 2, 0.55, 0] });
  s.add(box(len, 0.06, 0.05), iron ? '#2b2b2e' : wood, { p: [0, 0.95, 0] });
  s.add(box(len, 0.06, 0.05), iron ? '#2b2b2e' : wood, { p: [0, 0.45, 0] });
  return s.mesh();
}

function wall(item) {
  const s = new Shape();
  for (let i = 0; i < 12; i++) s.add(ball(0.35), mix('#8a857a', '#6e6a62', R(item.variant, i)), { p: [i * 0.55 - 3, 0.3 + (i % 2) * 0.35, 0], s: [1.2, 0.7, 0.9] }, { bumpy: 0.2 });
  return s.mesh();
}

function gate(item) {
  const s = new Shape();
  s.add(box(0.18, 1.5, 0.18), '#5a4632', { p: [-1.3, 0.75, 0] });
  s.add(box(0.18, 1.5, 0.18), '#5a4632', { p: [1.3, 0.75, 0] });
  for (let i = 0; i < 4; i++) s.add(box(2.4, 0.08, 0.05), '#7a6248', { p: [0, 0.3 + i * 0.3, 0] });
  s.add(box(2.6, 0.08, 0.05), '#7a6248', { p: [0, 0.75, 0], r: [0, 0, 0.5] });
  return s.mesh();
}

function bridge(item) {
  const s = new Shape();
  s.add(torus(6, 0.7, Math.PI), '#8a8175', { p: [0, -4.4, 0], s: [1, 0.85, 3] }, { bumpy: 0.03 });
  s.add(box(13, 0.4, 3), '#7d7468', { p: [0, 1, 0] });
  return s.mesh();
}

function island(item, world) {
  const s = new Shape();
  s.add(sphere(4, 14, 8), '#5f7f3a', { p: [0, -1.6, 0], s: [1.3, 0.55, 1] }, { bumpy: 0.1 });
  const g = new THREE.Group();
  g.add(s.mesh());
  for (let i = 0; i < 3; i++) {
    const t = broadleaf({ height: 6 + i, variant: item.variant + i }, world);
    t.position.set(Math.cos(i * 2) * 2, 0.4, Math.sin(i * 2) * 1.5);
    g.add(t);
  }
  return g;
}

function waterfall(item) {
  const s = new Shape();
  s.add(box(3, item.height, 0.4), '#bfe0ea', { p: [0, item.height / 2, 0] }, { jitter: 0.08 });
  s.add(ball(1.5), '#f1f7f9', { p: [0, 0.2, 0.6], s: [1.6, 0.5, 1] }, { bumpy: 0.3 });
  const m = s.mesh(MATERIALS.glass);
  m.userData.anim = 'shimmer';
  return m;
}

// ---------- buildings ----------

function cottage(item, world, house = false) {
  const v = item.variant;
  const w = house ? 7 : 5.5;
  const d = house ? 6 : 4.5;
  const h = house ? 6 : 3;
  const g = new THREE.Group();
  const s = new Shape();
  const wallC = house ? pick(v, 1, ['#9a5a40', '#a8674a', '#8c5038']) : pick(v, 1, ['#e9dfc6', '#efe6d2', '#e2d4b8', '#d8c9a8']);
  s.add(box(w, h, d), wallC, { p: [0, h / 2, 0] }, { jitter: 0.04 });
  const roofC = house ? '#4a4c55' : pick(v, 2, ['#9a7a45', '#8a6a3a', '#a8864e']);
  const roof = new THREE.CylinderGeometry(0.01, d * 0.78, w + 0.6, 3, 1);
  s.add(roof, roofC, { p: [0, h + d * 0.3, 0], r: [0, 0, Math.PI / 2], s: [house ? 0.9 : 1.15, 1, 1] }, { jitter: 0.06, bumpy: house ? 0 : 0.03 });
  s.add(box(0.7, 1.6, 0.7), '#7a4a38', { p: [w * 0.3, h + d * 0.5, 0] });
  s.add(box(0.9, 1.8, 0.1), pick(v, 3, ['#3d5a3a', '#6a3a2a', '#2f4a6a', '#5a4632']), { p: [0, 0.9, d / 2 + 0.05] });
  g.add(s.mesh());
  // windows: lit from inside after dark
  const lit = world.time === 'night' || world.time === 'evening';
  const win = new Shape();
  const wc = lit ? '#ffc56a' : '#36424d';
  for (const x of [-w * 0.3, w * 0.3]) {
    win.add(box(0.8, 0.8, 0.06), wc, { p: [x, house ? h * 0.3 : h * 0.55, d / 2 + 0.03] }, { jitter: 0.02 });
    if (house) win.add(box(0.8, 0.9, 0.06), wc, { p: [x, h * 0.75, d / 2 + 0.03] }, { jitter: 0.02 });
  }
  g.add(win.mesh(lit ? MATERIALS.glow : MATERIALS.solid));
  if (lit) g.userData.light = { colour: '#ffb357', intensity: 0.6, distance: 8, y: 1.2, z: d / 2 + 1 };
  if (world.ground === 'snow') {
    const snow = new Shape();
    snow.add(new THREE.CylinderGeometry(0.01, d * 0.8, w + 0.7, 3, 1), '#f3f5f7', { p: [0, h + d * 0.33, 0], r: [0, 0, Math.PI / 2], s: [house ? 0.92 : 1.17, 0.4, 1.02] }, { jitter: 0.02 });
    g.add(snow.mesh());
  }
  return g;
}

function towerModel(h, r, wallC, roofC) {
  const s = new Shape();
  s.add(cyl(r, r * 1.05, h, 16), wallC, { p: [0, h / 2, 0] }, { jitter: 0.05 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    s.add(box(0.5, 0.6, 0.5), wallC, { p: [Math.cos(a) * r, h + 0.3, Math.sin(a) * r] });
  }
  if (roofC) s.add(cone(r * 1.2, h * 0.45, 16), roofC, { p: [0, h + h * 0.22, 0] });
  return s;
}

function castle(item, world, palace = false) {
  const g = new THREE.Group();
  const wallC = palace ? '#eceae4' : '#8d887e';
  const roofC = palace ? '#d8dbe2' : '#4c4f5c';
  const s = new Shape();
  const W = palace ? 30 : 22;
  const H = palace ? 9 : 10;
  s.add(box(W, H, W * 0.55), wallC, { p: [0, H / 2, 0] }, { jitter: palace ? 0.02 : 0.06 });
  if (palace) {
    // a gallery of columns along the front, and wings
    for (let i = 0; i < 13; i++) s.add(cyl(0.35, 0.4, H * 0.9, 10), '#f6f4ef', { p: [-W / 2 + 1.5 + i * (W - 3) / 12, H * 0.45, W * 0.3 + 1.2] });
    s.add(box(W + 1, 0.6, 3), '#f6f4ef', { p: [0, H * 0.92, W * 0.3 + 1.2] });
    s.add(box(10, H * 0.7, 10), wallC, { p: [-W / 2 - 4, H * 0.35, -2] });
    s.add(box(10, H * 0.7, 10), wallC, { p: [W / 2 + 4, H * 0.35, -2] });
    s.add(sphere(5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f3f1ec', { p: [0, H, 0] });
  } else {
    for (let i = 0; i < 12; i++) s.add(box(1, 1, 1), wallC, { p: [-W / 2 + 0.5 + i * (W - 1) / 11, H + 0.5, W * 0.275] });
    s.add(box(3, 4, 0.4), '#3a2a20', { p: [0, 2, W * 0.28] });
  }
  g.add(s.mesh());
  const corners = palace ? [[-W / 2 - 4, -7], [W / 2 + 4, -7]] : [[-W / 2, -W * 0.27], [W / 2, -W * 0.27], [-W / 2, W * 0.27], [W / 2, W * 0.27]];
  for (const [x, z] of corners) {
    const t = towerModel(H * (palace ? 1.9 : 1.5), palace ? 2.4 : 2.8, wallC, roofC).mesh();
    t.position.set(x, 0, z);
    g.add(t);
  }
  const scale = item.height / (palace ? 22 : 18);
  g.scale.setScalar(scale);
  return g;
}

function tower(item, world) {
  const t = towerModel(item.height, item.height * 0.16, '#8f8a80', '#5a4c46').mesh();
  return t;
}

function church(item, world) {
  const s = new Shape();
  s.add(box(7, 6, 14), '#9a958a', { p: [0, 3, 0] });
  s.add(new THREE.CylinderGeometry(0.01, 5.2, 14.4, 3, 1), '#4f5058', { p: [0, 7.6, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.8] });
  s.add(box(3.5, 12, 3.5), '#9a958a', { p: [0, 6, 7.5] });
  s.add(cone(2.6, 8, 4), '#4f5058', { p: [0, 16, 7.5], r: [0, Math.PI / 4, 0] });
  const m = s.mesh();
  m.scale.setScalar(item.height / 20);
  return m;
}

function barn(item) {
  const s = new Shape();
  s.add(box(8, 4, 6), '#7a3a2a', { p: [0, 2, 0] });
  s.add(new THREE.CylinderGeometry(0.01, 4.4, 8.6, 3, 1), '#4a3a2e', { p: [0, 5.2, 0], r: [0, 0, Math.PI / 2] });
  s.add(box(3, 3, 0.1), '#5a2a20', { p: [0, 1.5, 3.05] });
  return s.mesh();
}

function tent(item, world) {
  const s = new Shape();
  const c = pick(item.variant, 1, ['#d8cfae', '#c9bb92', '#a89a72']);
  s.add(new THREE.CylinderGeometry(0.01, 1.4, 3, 3, 1), c, { p: [0, 1, 0], r: [0, 0, Math.PI / 2], s: [1.2, 1, 1] }, { jitter: 0.05 });
  s.add(box(0.05, 2.4, 0.05), '#5a4632', { p: [1.5, 1.2, 0] });
  return s.mesh();
}

function statue(item) {
  const s = new Shape();
  s.add(box(1, 1, 1), '#cfcac0', { p: [0, 0.5, 0] });
  s.add(capsule(0.25, 0.8), '#dedad2', { p: [0, 1.7, 0] });
  s.add(sphere(0.2), '#dedad2', { p: [0, 2.4, 0] });
  return s.mesh();
}

function fountain(item) {
  const s = new Shape();
  s.add(cyl(1.6, 1.7, 0.5, 20), '#cfcac0', { p: [0, 0.25, 0] });
  s.add(cyl(1.4, 1.4, 0.06, 20), '#7fb3c9', { p: [0, 0.48, 0] });
  s.add(cyl(0.15, 0.2, 1.6, 10), '#cfcac0', { p: [0, 1, 0] });
  s.add(cyl(0.6, 0.3, 0.3, 14), '#cfcac0', { p: [0, 1.8, 0] });
  const m = s.mesh();
  m.userData.anim = 'shimmer';
  return m;
}

function well(item) {
  const s = new Shape();
  s.add(cyl(0.8, 0.85, 0.9, 16, true), '#8a857a', { p: [0, 0.45, 0] }, { bumpy: 0.05 });
  s.add(box(0.1, 1.8, 0.1), '#5a4632', { p: [-0.8, 1.2, 0] });
  s.add(box(0.1, 1.8, 0.1), '#5a4632', { p: [0.8, 1.2, 0] });
  s.add(new THREE.CylinderGeometry(0.01, 1, 2, 3, 1), '#6a5a42', { p: [0, 2.3, 0], r: [0, 0, Math.PI / 2] });
  return s.mesh();
}

function ruins(item) {
  const s = new Shape();
  for (let i = 0; i < 5; i++) s.add(box(1, 2 + R(item.variant, i) * 3, 0.8), '#8a857a', { p: [i * 1.4 - 3, 1.5, (i % 2) * 2] }, { bumpy: 0.05 });
  return s.mesh();
}

// ---------- indoors ----------

function table(item, world) {
  const s = new Shape();
  const wood = world.setting === 'burrow' ? '#8a6a48' : '#5a3a26';
  const long = world.setting === 'burrow' || world.setting === 'hall';
  const w = long ? 2.6 : 1.4;
  s.add(box(w, 0.07, 0.95), wood, { p: [0, 0.76, 0] }, { jitter: 0.05 });
  for (const [x, z] of [[-w / 2 + 0.1, -0.38], [w / 2 - 0.1, -0.38], [-w / 2 + 0.1, 0.38], [w / 2 - 0.1, 0.38]]) s.add(cyl(0.04, 0.035, 0.74, 7), wood, { p: [x, 0.37, z] });
  return s.mesh();
}

function chair(item, world) {
  const s = new Shape();
  const wood = '#5f4330';
  const arm = item.label && /arm|easy|sofa|couch/i.test(item.label);
  const seatC = arm ? pick(item.variant, 1, ['#7a2f2a', '#3f5a3a', '#6a5a3a']) : wood;
  s.add(box(0.5, arm ? 0.18 : 0.05, 0.5), seatC, { p: [0, 0.45, 0] });
  s.add(box(0.5, arm ? 0.6 : 0.55, 0.06), seatC, { p: [0, 0.78, -0.22] });
  if (arm) { s.add(box(0.1, 0.25, 0.5), seatC, { p: [-0.27, 0.62, 0] }); s.add(box(0.1, 0.25, 0.5), seatC, { p: [0.27, 0.62, 0] }); }
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) s.add(cyl(0.025, 0.025, 0.44, 6), wood, { p: [x, 0.22, z] });
  return s.mesh();
}

function bench(item, world) {
  const s = new Shape();
  const wood = '#6b4f36';
  const settle = /settle/i.test(item.label || '');
  s.add(box(2.2, 0.06, 0.4), wood, { p: [0, 0.45, 0] });
  if (settle) s.add(box(2.2, 1.1, 0.06), wood, { p: [0, 0.95, -0.2] });
  for (const x of [-1, 1]) s.add(box(0.06, 0.45, 0.36), wood, { p: [x, 0.22, 0] });
  return s.mesh();
}

function bed(item) {
  const s = new Shape();
  s.add(box(1.4, 0.35, 2), '#5a3a26', { p: [0, 0.25, 0] });
  s.add(box(1.3, 0.2, 1.9), '#ecebe4', { p: [0, 0.5, 0] });
  s.add(capsule(0.12, 0.8, 6), '#f5f4ef', { p: [0, 0.66, -0.75], r: [0, 0, Math.PI / 2] });
  s.add(box(1.36, 0.06, 1.3), pick(item.variant, 1, ['#3c5a8a', '#8a3a3a', '#5a6a3a', '#6a4a7a']), { p: [0, 0.63, 0.25] });
  s.add(box(1.4, 1.1, 0.08), '#5a3a26', { p: [0, 0.65, -1] });
  return s.mesh();
}

function shelf(item) {
  const s = new Shape();
  const wood = '#5a3e2a';
  s.add(box(1.2, 2, 0.04), wood, { p: [0, 1, -0.18] });
  for (const x of [-0.6, 0.6]) s.add(box(0.05, 2, 0.4), wood, { p: [x, 1, 0] });
  for (let i = 0; i < 5; i++) {
    s.add(box(1.2, 0.04, 0.4), wood, { p: [0, 0.1 + i * 0.47, 0] });
    if (i > 0 && i < 4) for (let k = 0; k < 7; k++) {
      const plate = item.variant % 2 === 0;
      if (plate) s.add(cyl(0.12, 0.12, 0.02, 12), '#f2efe6', { p: [-0.45 + k * 0.15, 0.25 + i * 0.47, -0.05], r: [Math.PI / 2 - 0.15, 0, 0] });
      else s.add(box(0.06, 0.3, 0.22), pick(item.variant + k, i, ['#7a2a2a', '#2a4a6a', '#3a5a2a', '#6a5a2a', '#4a2a4a']), { p: [-0.48 + k * 0.15, 0.27 + i * 0.47, 0] });
    }
  }
  return s.mesh();
}

function fireplace(item, world) {
  const s = new Shape();
  const brick = world.setting === 'burrow' ? '#8a4a32' : '#8a8378';
  s.add(box(2, 1.4, 0.5), brick, { p: [0, 0.7, 0] }, { jitter: 0.08 });
  s.add(box(1.1, 0.9, 0.52), '#1b1512', { p: [0, 0.45, 0.01] });
  s.add(box(2.3, 0.12, 0.6), '#5a3e2a', { p: [0, 1.45, 0.02] });
  s.add(box(1.4, 1.6, 0.4), brick, { p: [0, 2.3, -0.05] });
  return s.mesh();
}

function fire(item, world) {
  const g = new THREE.Group();
  const logs = new Shape();
  for (let i = 0; i < 3; i++) logs.add(cyl(0.07, 0.08, 0.7, 7), '#4a3324', { p: [0, 0.08, 0], r: [0, (i / 3) * Math.PI, Math.PI / 2] });
  if (!world.room) for (let i = 0; i < 8; i++) logs.add(ball(0.12), '#6d6a64', { p: [Math.cos(i / 8 * Math.PI * 2) * 0.55, 0.05, Math.sin(i / 8 * Math.PI * 2) * 0.55] }, { bumpy: 0.2 });
  g.add(logs.mesh());
  const flame = new Shape();
  flame.add(cone(0.28, 0.75, 9), '#ff8a26', { p: [0, 0.45, 0] }, { bumpy: 0.15, jitter: 0.1 });
  flame.add(cone(0.16, 0.5, 8), '#ffd25a', { p: [0.06, 0.35, 0.04] }, { bumpy: 0.1 });
  flame.add(cone(0.12, 0.42, 8), '#ffb03a', { p: [-0.1, 0.3, -0.05] });
  const f = flame.mesh(MATERIALS.glow);
  f.name = 'flame';
  g.add(f);
  g.userData.anim = 'flicker';
  g.userData.light = { colour: '#ff9a3c', intensity: 2.2, distance: world.room ? 9 : 14, y: 0.7 };
  return g;
}

function lamp(item, world) {
  const g = new THREE.Group();
  const s = new Shape();
  const street = item.height > 2 || !world.room;
  if (street && item.height < 2.5) item = { ...item, height: 3.4 };
  const lit = world.time !== 'day' || world.indoor;
  const glow = new Shape();
  if (street) {
    s.add(cyl(0.06, 0.09, item.height, 8), '#2b2c30', { p: [0, item.height / 2, 0] });
    s.add(box(0.35, 0.45, 0.35), '#2b2c30', { p: [0, item.height + 0.1, 0] });
    glow.add(box(0.28, 0.36, 0.28), lit ? '#ffe3a0' : '#c9d2d8', { p: [0, item.height + 0.1, 0] });
  } else {
    s.add(cyl(0.08, 0.1, 0.06, 10), '#b08a3a', { p: [0, 0.03, 0] });
    s.add(cyl(0.02, 0.02, item.height * 0.5, 6), '#b08a3a', { p: [0, item.height * 0.28, 0] });
    glow.add(sphere(item.height * 0.14, 10, 8), lit ? '#ffe1a0' : '#e8e2d2', { p: [0, item.height * 0.62, 0] });
    s.add(cone(item.height * 0.25, item.height * 0.25, 12, true), '#e8d8b0', { p: [0, item.height * 0.82, 0] });
  }
  g.add(s.mesh(), glow.mesh(lit ? MATERIALS.glow : MATERIALS.solid));
  if (lit) g.userData.light = { colour: '#ffcf7a', intensity: street ? 1.4 : 1.1, distance: street ? 14 : 7, y: street ? item.height : item.height * 0.6 };
  return g;
}

function rug(item, world) {
  const s = new Shape();
  const c = item.colour || pick(item.variant, 1, ['#8a2f2a', '#3a4f7a', '#6a4a2a', '#4a6a3a']);
  s.add(box(3.4, 0.015, 2.4), c, { p: [0, 0.008, 0] }, { jitter: 0.04 });
  s.add(box(3.0, 0.017, 2.0), mix(c, '#e8d8b0', 0.35), { p: [0, 0.009, 0] }, { jitter: 0.03 });
  s.add(box(2.4, 0.019, 1.4), c, { p: [0, 0.01, 0] }, { jitter: 0.04 });
  return s.mesh();
}

function picture(item) {
  const s = new Shape();
  s.add(box(0.9, 0.7, 0.05), '#a8863a', { p: [0, 0, 0] });
  const v = item.variant;
  s.add(box(0.75, 0.55, 0.06), pick(v, 1, ['#4a6a8a', '#7a8a5a', '#8a6a4a', '#5a4a6a']), { p: [0, 0, 0.005] });
  s.add(box(0.75, 0.2, 0.065), pick(v, 2, ['#3a5a2a', '#6a5a3a', '#2a3a5a']), { p: [0, -0.17, 0.006] });
  return s.mesh();
}

function smallThings(item, world) {
  const s = new Shape();
  const k = item.kind;
  if (k === 'plate') s.add(cyl(0.12, 0.1, 0.02, 14), '#f2efe6', { p: [0, 0.01, 0] });
  if (k === 'bowl') s.add(lathe([[0.02, 0], [0.07, 0.01], [0.09, 0.06], [0.085, 0.065]]), '#8a6a48', {});
  if (k === 'cup') s.add(cyl(0.045, 0.035, 0.1, 10), '#e8e2d4', { p: [0, 0.05, 0] });
  if (k === 'bottle') { s.add(cyl(0.05, 0.05, 0.22, 10), '#2f5a3a', { p: [0, 0.11, 0] }); s.add(cyl(0.015, 0.03, 0.08, 8), '#2f5a3a', { p: [0, 0.26, 0] }); }
  if (k === 'book') for (let i = 0; i < 3; i++) s.add(box(0.2, 0.04, 0.28), pick(item.variant, i, ['#6a2a2a', '#2a3a5a', '#3a4a2a', '#5a4a2a']), { p: [0, 0.02 + i * 0.04, 0], r: [0, i * 0.2, 0] });
  if (k === 'basket') { s.add(cyl(0.22, 0.18, 0.25, 12), '#a8823e', { p: [0, 0.125, 0] }, { jitter: 0.1 }); s.add(torus(0.2, 0.015, Math.PI), '#8a6a32', { p: [0, 0.25, 0] }); }
  return s.mesh();
}

function mirror(item) {
  const s = new Shape();
  s.add(box(0.8, 1.3, 0.05), '#a8863a', {});
  s.add(box(0.66, 1.16, 0.06), '#c9d6dc', { p: [0, 0, 0.005] }, { jitter: 0.02 });
  return s.mesh();
}

function clock(item) {
  const s = new Shape();
  s.add(box(0.5, 2, 0.35), '#5a3a26', { p: [0, 1, 0] });
  s.add(cyl(0.18, 0.18, 0.04, 16), '#efe8d6', { p: [0, 1.65, 0.18], r: [Math.PI / 2, 0, 0] });
  return s.mesh();
}

function basin(item) {
  const s = new Shape();
  s.add(cyl(0.12, 0.18, 0.75, 10), '#3f6a4f', { p: [0, 0.37, 0] });
  s.add(lathe([[0.05, 0], [0.35, 0.05], [0.45, 0.2], [0.43, 0.22]]), '#4a7a5a', { p: [0, 0.75, 0] });
  return s.mesh();
}

function curtain(item) {
  const s = new Shape();
  for (let i = 0; i < 6; i++) s.add(cyl(0.08, 0.1, 2.2, 6), '#6a2a2a', { p: [i * 0.13 - 0.35, 1.2, 0] });
  return s.mesh();
}

// ---------- getting about ----------

function boat(item, world, canoe = false) {
  const g = new THREE.Group();
  const s = new Shape();
  const len = canoe ? 6 : 3.6;
  const outside = item.colour || (canoe ? '#7a5a3a' : '#3f6fa8');
  const inside = canoe ? '#9a7a52' : '#efeae0';
  const hull = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  s.add(hull, outside, { p: [0, 0.35, 0], s: [canoe ? 0.55 : 0.8, 0.5, len / 2] }, { jitter: 0.04 });
  s.add(new THREE.CircleGeometry(1, 16), inside, { p: [0, 0.34, 0], r: [-Math.PI / 2, 0, 0], s: [canoe ? 0.5 : 0.74, len / 2 - 0.08, 1] });
  if (!canoe) {
    s.add(box(1.4, 0.05, 0.3), '#c9b48a', { p: [0, 0.3, 0.3] });
    s.add(box(1.4, 0.05, 0.3), '#c9b48a', { p: [0, 0.3, -0.9] });
    for (const x of [-0.9, 0.9]) s.add(cyl(0.025, 0.025, 2.4, 6), '#b8945a', { p: [x, 0.38, 0.1], r: [0, 0, Math.PI / 2 - 0.5] });
  } else {
    for (let i = 0; i < 4; i++) s.add(torus(0.5, 0.02, Math.PI), '#5a3e2a', { p: [0, 0.33, -2 + i * 1.3], r: [0, Math.PI / 2, Math.PI] });
  }
  g.add(s.mesh());
  g.userData.anim = 'bob';
  return g;
}

function ship(item) {
  const s = new Shape();
  s.add(box(3, 2, 14), '#2a2a2e', { p: [0, 1, 0] });
  s.add(box(2.6, 2, 5), '#eeeae0', { p: [0, 3, -1] });
  s.add(cyl(0.4, 0.4, 3, 10), '#a83a2a', { p: [0, 5, -1] });
  const m = s.mesh();
  m.userData.anim = 'bob';
  return m;
}

function wheel(s, x, y, z, r, c) {
  s.add(torus(r, r * 0.12), c, { p: [x, y, z], r: [0, Math.PI / 2, 0] });
  for (let i = 0; i < 6; i++) s.add(cyl(r * 0.05, r * 0.05, r * 2, 4), c, { p: [x, y, z], r: [(i / 6) * Math.PI, 0, 0] });
}

function cart(item, world) {
  const s = new Shape();
  const caravan = /caravan/i.test(item.label || '') || item.variant % 3 === 0;
  if (caravan) {
    s.add(box(1.8, 1.6, 3.2), '#f0d24a', { p: [0, 1.6, 0] }, { jitter: 0.03 });
    s.add(cyl(1, 1, 3.3, 16, false, 0, Math.PI), '#e8c23a', { p: [0, 2.4, 0], r: [Math.PI / 2, 0, Math.PI / 2] });
    s.add(box(1.84, 0.12, 3.24), '#3f7a3a', { p: [0, 2.4, 0] });
    s.add(box(1.84, 0.12, 3.24), '#3f7a3a', { p: [0, 0.82, 0] });
  } else {
    s.add(box(1.6, 0.5, 2.6), '#7a5a3a', { p: [0, 0.9, 0] });
  }
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) wheel(s, x, 0.55, z, 0.55, caravan ? '#b8322a' : '#4a3a2a');
  s.add(box(0.06, 0.06, 2), '#5a4632', { p: [-0.4, 0.8, 2.4] });
  s.add(box(0.06, 0.06, 2), '#5a4632', { p: [0.4, 0.8, 2.4] });
  return s.mesh();
}

function carriage(item) {
  const s = new Shape();
  s.add(box(1.5, 1.3, 2), '#2a2a32', { p: [0, 1.5, 0] });
  s.add(box(1.55, 0.1, 2.05), '#b08a3a', { p: [0, 2.2, 0] });
  for (const [x, z] of [[-0.85, 0.9], [0.85, 0.9], [-0.85, -0.9], [0.85, -0.9]]) wheel(s, x, 0.6, z, 0.6, '#3a2a1a');
  return s.mesh();
}

function car(item, world) {
  const s = new Shape();
  const body = item.colour || pick(item.variant, 1, ['#8a1f1f', '#1f3a5a', '#2f4f2f']);
  s.add(capsule(0.5, 2.2, 10), body, { p: [0, 0.9, 0], r: [Math.PI / 2, 0, 0], s: [1.1, 1, 0.7] });
  s.add(box(1.3, 0.35, 1.2), '#4a2a20', { p: [0, 1.2, -0.4] });
  s.add(box(1.2, 0.6, 0.05), '#a8c4d0', { p: [0, 1.5, 0.3] }, { jitter: 0.02 });
  for (const x of [-0.45, 0.45]) s.add(cyl(0.12, 0.1, 0.18, 10), '#d4b04a', { p: [x, 1.05, 1.55], r: [Math.PI / 2, 0, 0] });
  for (const [x, z] of [[-0.75, 1], [0.75, 1], [-0.75, -1], [0.75, -1]]) {
    s.add(torus(0.4, 0.1), '#1c1c1c', { p: [x, 0.45, z], r: [0, Math.PI / 2, 0] });
    s.add(cyl(0.3, 0.3, 0.1, 10), '#d4b04a', { p: [x, 0.45, z], r: [0, 0, Math.PI / 2] });
  }
  return s.mesh();
}

// ---------- held and lying about ----------

function heldThing(item) {
  const s = new Shape();
  if (item.kind === 'rifle') {
    s.add(box(0.05, 0.05, 1.1), '#2a2a2a', { p: [0, 0.08, 0] });
    s.add(box(0.07, 0.12, 0.4), '#5a3a22', { p: [0, 0.06, -0.55] });
  } else if (item.kind === 'sword') {
    s.add(box(0.05, 0.9, 0.015), '#c9ccd2', { p: [0, 0.6, 0] });
    s.add(box(0.25, 0.04, 0.04), '#a8863a', { p: [0, 0.15, 0] });
  } else if (item.kind === 'ladder') {
    for (const x of [-0.25, 0.25]) s.add(box(0.06, item.height, 0.06), '#7a6248', { p: [x, item.height / 2, 0] });
    for (let i = 0; i < item.height / 0.35; i++) s.add(box(0.5, 0.04, 0.04), '#7a6248', { p: [0, 0.2 + i * 0.35, 0] });
  } else if (item.kind === 'egg') {
    s.add(torus(0.4, 0.15), '#7a6a4a', { p: [0, 0.08, 0], r: [Math.PI / 2, 0, 0] }, { bumpy: 0.3 });
    for (let i = 0; i < 4; i++) s.add(sphere(0.13, 10, 8), '#d9c98a', { p: [Math.cos(i * 1.6) * 0.15, 0.15, Math.sin(i * 1.6) * 0.15], s: [1, 1.3, 1] });
  } else if (item.kind === 'gold') {
    for (let i = 0; i < 8; i++) s.add(cyl(0.05, 0.05, 0.015, 10), '#e2b33a', { p: [(R(item.variant, i) - 0.5) * 0.4, 0.01 + i * 0.012, (R(item.variant, 9 + i) - 0.5) * 0.4] });
  } else if (item.kind === 'bones') {
    s.add(capsule(0.04, 0.5, 5), '#e8e2d0', { p: [0, 0.05, 0], r: [0, 0, Math.PI / 2] });
    s.add(sphere(0.12, 8, 6), '#e8e2d0', { p: [0.4, 0.1, 0.1] });
  }
  return s.mesh();
}

// ---------- people ----------

const SKIN = ['#f1c7a5', '#e0ac85', '#c98d65', '#9a6545', '#6e4630'];
const HAIR = ['#2a1f18', '#5a3a22', '#8a5a2a', '#c9a052', '#9a9894', '#3a2a20'];

function clothesFor(item, world, kind) {
  const v = item.variant;
  const era = world.era;
  const dark = ['#2a2d36', '#3a3226', '#2f3a2f', '#4a3a2e', '#3a3a3e'];
  const bright = ['#7a2a2a', '#2f4a7a', '#4a6a3a', '#8a6a2a', '#5a3a6a', '#2a5a5a'];
  if (era === 'old') return { top: pick(v, 1, bright), bottom: pick(v, 2, ['#5a4a3a', '#4a4a3a', '#3a3a3a']), hat: kind === 'man' && R(v, 3) > 0.7 ? 'hood' : null, dress: kind === 'woman' };
  if (era === 'modern') return { top: pick(v, 1, [...bright, '#d8d4c8']), bottom: pick(v, 2, ['#2f3a5a', '#3a3a3a', '#5a4a3a']), hat: null, dress: kind === 'woman' && R(v, 4) > 0.6 };
  return { top: pick(v, 1, dark), bottom: pick(v, 2, dark), waist: pick(v, 5, ['#8a7a5a', '#5a2a2a', '#d8d0c0']), hat: kind === 'man' ? pick(v, 3, ['bowler', 'cap', null, 'topper']) : kind === 'woman' ? pick(v, 3, ['bonnet', null]) : null, dress: kind === 'woman' };
}

// A standing figure with swinging arms and legs. head(shape, y) can draw an animal's head instead.
export function figure(item, world, o = {}) {
  const h = item.height;
  const v = item.variant;
  const g = new THREE.Group();
  const body = new Shape();
  const skin = o.skin || pick(v, 7, SKIN);
  const top = o.top || '#4a4a4a';
  const bottom = o.bottom || '#3a3a3a';
  const legLen = h * (o.legs || 0.47);
  const torso = h * (o.torso || 0.3);
  const width = h * (o.width || 0.13);
  const hipY = legLen;
  // torso
  body.add(capsule(width, torso * 0.7, 12), top, { p: [0, hipY + torso / 2 + width * 0.2, 0], s: [1, 1, o.belly ? 0.95 : 0.7] }, { jitter: 0.04 });
  if (o.waist) body.add(capsule(width * 0.98, torso * 0.35, 12), o.waist, { p: [0, hipY + torso * 0.45, width * 0.05], s: [1, 1, 0.72] });
  if (o.dress) body.add(cone(width * 2.1, legLen * 1.05, 14), bottom, { p: [0, legLen * 0.52, 0], s: [1, 1, 0.8] }, { jitter: 0.04 });
  const headY = hipY + torso + h * 0.09;
  if (o.head) o.head(body, headY, h);
  else {
    body.add(cyl(width * 0.32, width * 0.38, h * 0.06, 8), skin, { p: [0, headY - h * 0.075, 0] });
    body.add(sphere(h * 0.075, 14, 12), skin, { p: [0, headY, 0], s: [0.92, 1.05, 1] }, { jitter: 0.02 });
    body.add(sphere(h * 0.078, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), o.hair || pick(v, 8, HAIR), { p: [0, headY + h * 0.008, -h * 0.006] });
    body.add(sphere(h * 0.009, 6, 5), '#1c1c1c', { p: [-h * 0.025, headY + h * 0.012, h * 0.068] });
    body.add(sphere(h * 0.009, 6, 5), '#1c1c1c', { p: [h * 0.025, headY + h * 0.012, h * 0.068] });
    if (o.hat === 'bowler') { body.add(sphere(h * 0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#1e1e22', { p: [0, headY + h * 0.04, 0] }); body.add(cyl(h * 0.1, h * 0.1, h * 0.01, 14), '#1e1e22', { p: [0, headY + h * 0.04, 0] }); }
    if (o.hat === 'topper') { body.add(cyl(h * 0.06, h * 0.06, h * 0.12, 12), '#1a1a1e', { p: [0, headY + h * 0.11, 0] }); body.add(cyl(h * 0.1, h * 0.1, h * 0.01, 14), '#1a1a1e', { p: [0, headY + h * 0.05, 0] }); }
    if (o.hat === 'cap') body.add(sphere(h * 0.074, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#5a4a3a', { p: [0, headY + h * 0.02, 0.01], s: [1, 0.6, 1.2] });
    if (o.hat === 'bonnet') body.add(sphere(h * 0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), '#d8cdb0', { p: [0, headY + h * 0.01, -0.01] });
    if (o.hat === 'hood') body.add(sphere(h * 0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), top, { p: [0, headY + h * 0.01, -h * 0.01] });
    if (o.helmet) { body.add(sphere(h * 0.085, 14, 10), o.helmet, { p: [0, headY + h * 0.01, 0] }, { jitter: 0.08 }); body.add(cone(h * 0.02, h * 0.12, 6), '#b83a2a', { p: [0, headY + h * 0.13, -h * 0.02] }); }
    if (o.ears) for (const sx of [-1, 1]) body.add(cone(h * 0.02, h * 0.06, 6), skin, { p: [sx * h * 0.07, headY + h * 0.03, 0], r: [0, 0, -sx * 1.1] });
  }
  if (o.tail) body.add(o.tail.geo, o.tail.colour, { p: [0, hipY + h * 0.02, -width * 0.8], r: [o.tail.r || -1, 0, 0] });
  if (o.extra) o.extra(body, h, hipY, headY);
  const bodyMesh = body.mesh();
  g.add(bodyMesh);
  // limbs on pivots so they can swing
  const limb = (x, y, len, r, c, foot) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const s = new Shape();
    s.add(capsule(r, len - r * 2, 8), c, { p: [0, -len / 2, 0] });
    if (foot) s.add(capsule(r * 0.9, r * 1.6, 6), foot, { p: [0, -len + r * 0.3, r * 1.2], r: [Math.PI / 2, 0, 0] });
    else s.add(sphere(r * 1.05, 8, 6), o.hands || skin, { p: [0, -len, 0] });
    pivot.add(s.mesh());
    g.add(pivot);
    return pivot;
  };
  const legs = o.dress ? [] : [limb(-width * 0.5, hipY, legLen, width * 0.33, bottom, o.feet || '#2a2420'), limb(width * 0.5, hipY, legLen, width * 0.33, bottom, o.feet || '#2a2420')];
  const arms = [limb(-width * 1.15, hipY + torso * 0.95, h * 0.33, width * 0.26, o.sleeves || top), limb(width * 1.15, hipY + torso * 0.95, h * 0.33, width * 0.26, o.sleeves || top)];
  arms[0].rotation.z = -0.08;
  arms[1].rotation.z = 0.08;
  if (o.wings) {
    const wing = new Shape();
    wing.add(sphere(h * 0.32, 10, 6), o.wings, { p: [0, 0, 0], s: [1, 0.55, 0.05] }, { jitter: 0.1 });
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wing.build(), MATERIALS.wing);
      const pivot = new THREE.Group();
      pivot.position.set(0, hipY + torso * 0.8, -width * 0.6);
      w.position.set(sx * h * 0.28, 0, 0);
      pivot.add(w);
      pivot.userData.side = sx;
      g.add(pivot);
      (g.userData.wings ||= []).push(pivot);
    }
  }
  g.userData.legs = legs;
  g.userData.arms = arms;
  g.userData.anim = o.anim || 'walk';
  if (o.glow) {
    bodyMesh.material = MATERIALS.glow;
    g.userData.light = { colour: o.glow, intensity: 0.5, distance: 2.5, y: h * 0.6 };
  }
  return g;
}

function person(item, world) {
  const kind = item.kind;
  const c = clothesFor(item, world, kind);
  if (kind === 'knight') return figure(item, world, { top: '#8a5a3a', bottom: '#7a5a3a', sleeves: '#8a6a4a', helmet: '#8a5a3a', hands: '#6a4a2a', feet: '#5a3a2a', width: 0.15 });
  if (kind === 'ape-man') return figure(item, world, { top: '#6a3a22', bottom: '#5a3220', skin: '#7a4a30', hair: '#4a2a18', legs: 0.4, torso: 0.36, width: 0.16, belly: true, feet: '#4a2a18', hands: '#5a3220' });
  return figure(item, world, { ...c, legs: kind === 'child' ? 0.42 : 0.47 });
}

// Animal faces for animals that stand up and talk.
const FACES = {
  mole: { fur: '#2c2a2c', snout: 0.55, ears: 'none', nose: '#e8a0a0', coat: '#5a3a2a', waist: '#c9b48a' },
  rat: { fur: '#7a6a5a', snout: 0.5, ears: 'round', nose: '#d89a9a', coat: '#3a4a6a', waist: '#d8d0c0', tail: true },
  toad: { fur: '#6a7a3a', snout: 0.15, ears: 'none', nose: null, coat: '#8a5a2a', waist: '#d8b84a', eyes: 'big', wide: true },
  badger: { fur: '#7a7a78', snout: 0.4, ears: 'small', nose: '#1a1a1a', coat: '#4a3a2a', waist: '#7a2a2a', stripes: true },
  otter: { fur: '#5a3e28', snout: 0.3, ears: 'small', nose: '#2a1a14', coat: '#2f4a3a', waist: '#c9b48a', tail: true },
  hedgehog: { fur: '#7a5a3a', snout: 0.5, ears: 'small', nose: '#1a1a1a', coat: '#6a4a2a', spines: true },
  rabbit: { fur: '#9a8a72', snout: 0.25, ears: 'long', nose: '#d89a9a', coat: '#5a6a3a', waist: '#e0d8c0' },
  weasel: { fur: '#8a6a3a', snout: 0.45, ears: 'small', nose: '#2a1a14', coat: '#3a3a3a', waist: '#7a2a2a', tail: true },
  squirrel: { fur: '#a85a2a', snout: 0.3, ears: 'tufted', nose: '#2a1a14', coat: '#4a5a2a', tail: true },
  fox: { fur: '#c8642a', snout: 0.55, ears: 'pointed', nose: '#1a1a1a', coat: '#3a3a5a', waist: '#d8d0c0', tail: true },
  mouse: { fur: '#8a7a6a', snout: 0.45, ears: 'round', nose: '#d89a9a', coat: '#7a2a2a', tail: true },
};

function animalHead(face) {
  return (s, y, h) => {
    const r = h * 0.11;
    s.add(sphere(r, 14, 12), face.fur, { p: [0, y, 0], s: face.wide ? [1.35, 0.9, 1.1] : [1, 1, 1.05] }, { jitter: 0.05 });
    if (face.stripes) {
      s.add(sphere(r * 1.01, 14, 12), '#f0ede6', { p: [0, y, 0], s: [0.3, 1, 1.06] });
      for (const sx of [-1, 1]) s.add(sphere(r * 1.005, 12, 10), '#1c1c1c', { p: [sx * r * 0.32, y, 0], s: [0.28, 0.98, 1.05] });
    }
    if (face.snout) s.add(cone(r * 0.55, r * (0.6 + face.snout * 1.4), 12), face.stripes ? '#f0ede6' : face.fur, { p: [0, y - r * 0.15, r * (0.8 + face.snout * 0.6)], r: [Math.PI / 2, 0, 0] });
    if (face.nose) s.add(sphere(r * 0.18, 8, 6), face.nose, { p: [0, y - r * 0.15, r * (1.1 + face.snout * 1.3)] });
    const eyeY = y + r * 0.25;
    const eyeR = face.eyes === 'big' ? r * 0.28 : r * 0.13;
    for (const sx of [-1, 1]) {
      s.add(sphere(eyeR, 8, 6), face.eyes === 'big' ? '#e8d24a' : '#141414', { p: [sx * r * 0.42, eyeY, r * 0.82] });
      if (face.eyes === 'big') s.add(sphere(eyeR * 0.5, 6, 5), '#141414', { p: [sx * r * 0.42, eyeY, r * 0.82 + eyeR * 0.7] });
      if (face.ears === 'round') s.add(sphere(r * 0.38, 10, 8), face.fur, { p: [sx * r * 0.7, y + r * 0.8, -r * 0.1], s: [1, 1, 0.35] });
      if (face.ears === 'small') s.add(sphere(r * 0.22, 8, 6), face.fur, { p: [sx * r * 0.75, y + r * 0.7, -r * 0.2], s: [1, 1, 0.5] });
      if (face.ears === 'long') s.add(capsule(r * 0.2, r * 1.6, 8), face.fur, { p: [sx * r * 0.35, y + r * 1.6, -r * 0.2], r: [-0.2, 0, sx * 0.2], s: [1, 1, 0.45] });
      if (face.ears === 'pointed' || face.ears === 'tufted') s.add(cone(r * 0.3, r * 0.7, 8), face.fur, { p: [sx * r * 0.6, y + r * 0.95, -r * 0.1], s: [1, 1, 0.5] });
    }
    if (face.spines) for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      s.add(cone(r * 0.12, r * 0.9, 5), '#4a3a2a', { p: [Math.cos(a) * r * 0.7, y + Math.abs(Math.sin(a)) * r * 0.3 - r * 0.6 - (i % 3) * r * 0.3, -r * 0.6], r: [-0.9 + Math.sin(a) * 0.4, 0, Math.cos(a) * 0.6] });
    }
  };
}

function talkingAnimal(item, world) {
  const f = FACES[item.kind] || FACES.mole;
  const v = item.variant;
  return figure(item, world, {
    head: animalHead(f),
    top: f.coat, bottom: f.coat, waist: f.waist, sleeves: f.coat, skin: f.fur, hands: f.fur, feet: f.fur,
    legs: 0.36, torso: 0.34, width: f.wide ? 0.2 : 0.16, belly: item.kind === 'toad' || item.kind === 'badger',
    tail: f.tail ? { geo: capsule(item.height * 0.03, item.height * 0.5, 6), colour: f.fur === '#7a6a5a' ? '#c8a8a0' : f.fur, r: -1.3 } : null,
    extra: f.spines ? (s, h, hipY) => { for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI; s.add(cone(h * 0.02, h * 0.12, 5), '#4a3a2a', { p: [Math.cos(a) * h * 0.13, hipY + h * 0.08 + (i % 5) * h * 0.05, -h * 0.08], r: [-1.3, 0, Math.cos(a) * 0.8] }); } } : null,
    anim: 'walk',
  });
}

// ---------- animals on four legs ----------

// body length L, shoulder height H, all in metres
function quadruped(item, world, o) {
  const H = item.height;
  const L = H * (o.length || 1.3);
  const g = new THREE.Group();
  const s = new Shape();
  const legLen = H * (o.legs || 0.55);
  const bodyR = (H - legLen) * 0.6;
  const fur = item.colour || o.colour;
  s.add(capsule(bodyR, L * 0.7, 12), fur, { p: [0, legLen + bodyR * 0.8, 0], r: [Math.PI / 2, 0, 0], s: [o.wide || 1, 1, 1] }, { jitter: 0.05, bumpy: o.woolly ? 0.18 : 0, shade: shade.under(legLen, legLen + bodyR * 2) });
  if (o.belly) s.add(capsule(bodyR * 0.9, L * 0.55, 10), o.belly, { p: [0, legLen + bodyR * 0.55, 0], r: [Math.PI / 2, 0, 0] });
  // neck and head
  const headR = bodyR * (o.head || 0.62);
  const neck = o.neck || 0.35;
  const hx = 0, hy = legLen + bodyR * 0.9 + H * neck, hz = L * 0.5 + headR * 0.4;
  s.add(capsule(bodyR * 0.42, H * neck, 8), fur, { p: [0, legLen + bodyR + H * neck * 0.45, L * 0.42], r: [0.6, 0, 0] });
  s.add(sphere(headR, 12, 10), o.face || fur, { p: [hx, hy, hz], s: [0.9, 0.95, 1.1] });
  s.add(cone(headR * 0.6, headR * (o.snout || 1.2), 10), o.face || fur, { p: [0, hy - headR * 0.2, hz + headR * 0.9], r: [Math.PI / 2 + 0.2, 0, 0] });
  for (const sx of [-1, 1]) {
    s.add(sphere(headR * 0.12, 7, 5), '#151515', { p: [sx * headR * 0.5, hy + headR * 0.2, hz + headR * 0.6] });
    if (o.ears === 'pointed') s.add(cone(headR * 0.25, headR * 0.6, 6), fur, { p: [sx * headR * 0.5, hy + headR * 0.85, hz - headR * 0.2] });
    if (o.ears === 'floppy') s.add(sphere(headR * 0.3, 8, 6), fur, { p: [sx * headR * 0.85, hy + headR * 0.1, hz - headR * 0.1], s: [0.4, 1.2, 0.8] });
    if (o.ears === 'big') s.add(sphere(headR * 0.9, 10, 8), fur, { p: [sx * headR * 1.1, hy, hz - headR * 0.3], s: [0.15, 1.1, 0.9] });
    if (o.horns) s.add(cone(headR * 0.12, headR * 0.7, 6), '#e8e0c8', { p: [sx * headR * 0.45, hy + headR * 0.85, hz], r: [0.3, 0, -sx * 0.6] });
    if (o.antlers) for (let k = 0; k < 3; k++) s.add(cyl(headR * 0.04, headR * 0.06, headR * 1.2, 5), '#8a7a5a', { p: [sx * headR * (0.4 + k * 0.2), hy + headR * (1 + k * 0.3), hz - headR * 0.2], r: [-0.3, 0, -sx * (0.4 + k * 0.3)] });
  }
  if (o.trunk) s.add(cyl(headR * 0.12, headR * 0.3, headR * 2.6, 8), fur, { p: [0, hy - headR * 1.2, hz + headR * 0.9], r: [0.25, 0, 0] });
  if (o.mane) s.add(capsule(bodyR * 0.18, H * neck * 1.2, 6), o.mane, { p: [0, legLen + bodyR * 1.4 + H * neck * 0.45, L * 0.38], r: [0.6, 0, 0] });
  if (o.tail) s.add(capsule(bodyR * (o.tailThick || 0.12), L * (o.tail || 0.4), 6), o.tailColour || fur, { p: [0, legLen + bodyR, -L * 0.5 - L * (o.tail || 0.4) * 0.3], r: [-(o.tailLift ?? 1), 0, 0] });
  if (o.spines) for (let i = 0; i < 40; i++) s.add(cone(bodyR * 0.08, bodyR * 0.5, 5), '#4a3a2a', { p: [(R(item.variant, i) - 0.5) * bodyR * 1.6, legLen + bodyR * (1 + R(item.variant, 50 + i) * 0.6), (R(item.variant, 90 + i) - 0.5) * L * 0.9], r: [-0.8, 0, (R(item.variant, 130 + i) - 0.5)] });
  if (o.extra) o.extra(s, { H, L, legLen, bodyR, hy, hz, headR });
  g.add(s.mesh());
  const legs = [];
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x * bodyR * 0.55 * (o.wide || 1), legLen + bodyR * 0.3, z * L * 0.33);
    const ls = new Shape();
    ls.add(capsule(bodyR * (o.legThick || 0.22), legLen + bodyR * 0.1, 7), o.legColour || fur, { p: [0, -(legLen + bodyR * 0.3) / 2, 0] });
    ls.add(cyl(bodyR * (o.legThick || 0.22) * 1.05, bodyR * (o.legThick || 0.22) * 1.15, H * 0.04, 8), o.hoof || o.legColour || fur, { p: [0, -(legLen + bodyR * 0.3) + H * 0.02, 0] });
    pivot.add(ls.mesh());
    g.add(pivot);
    legs.push(pivot);
  }
  g.userData.legs = legs;
  g.userData.anim = o.anim || 'walk';
  g.userData.quad = true;
  return g;
}

const ANIMALS = {
  dog: { colour: '#8a6a42', ears: 'floppy', tail: 0.4, tailLift: 1.6, legs: 0.5 },
  cat: { colour: '#5a5048', ears: 'pointed', tail: 0.8, tailLift: 2, legs: 0.5, length: 1.6 },
  horse: { colour: '#6a4a30', ears: 'pointed', neck: 0.5, head: 0.55, snout: 1.6, mane: '#2a1e16', tail: 0.5, tailLift: 0.4, tailColour: '#2a1e16', legs: 0.58, hoof: '#2a2420', length: 1.35 },
  cow: { colour: '#e8e2d6', ears: 'floppy', horns: true, neck: 0.2, tail: 0.5, tailLift: 0.2, legs: 0.5, length: 1.5, extra: (s, d) => { for (let i = 0; i < 4; i++) s.add(sphere(d.bodyR * 0.5, 8, 6), '#2a2622', { p: [d.bodyR * (i % 2 ? 0.7 : -0.7), d.legLen + d.bodyR, (i - 1.5) * d.L * 0.2], s: [0.4, 0.8, 1] }); } },
  sheep: { colour: '#e9e5da', face: '#2a2622', woolly: true, ears: 'floppy', neck: 0.15, legs: 0.45, legColour: '#2a2622', tail: 0.15 },
  goat: { colour: '#d8d0c0', ears: 'floppy', horns: true, legs: 0.55, tail: 0.15, tailLift: 2 },
  pig: { colour: '#e8b4a8', ears: 'floppy', neck: 0.05, snout: 0.5, legs: 0.35, tail: 0.15, tailLift: 1.6, wide: 1.1 },
  deer: { colour: '#9a6a3a', belly: '#d8c4a0', ears: 'pointed', antlers: true, neck: 0.45, legs: 0.62, tail: 0.1, tailLift: 2 },
  rabbit: { colour: '#9a8a72', ears: 'pointed', legs: 0.3, neck: 0.1, length: 1.1, tail: 0.1, tailColour: '#f0ece0', extra: (s, d) => { for (const sx of [-1, 1]) s.add(capsule(d.headR * 0.22, d.headR * 1.6, 6), '#9a8a72', { p: [sx * d.headR * 0.35, d.hy + d.headR * 1.3, d.hz - d.headR * 0.2], s: [1, 1, 0.5] }); } },
  fox: { colour: '#c8642a', ears: 'pointed', tail: 0.7, tailThick: 0.25, tailLift: 0.6, legColour: '#2a1e16', legs: 0.5 },
  wolf: { colour: '#7a7670', ears: 'pointed', tail: 0.5, tailThick: 0.2, tailLift: 0.7, legs: 0.55 },
  bear: { colour: '#4a3424', ears: 'pointed', neck: 0.1, legs: 0.45, wide: 1.2, legThick: 0.32, length: 1.2 },
  mole: { colour: '#2c2a2c', legs: 0.2, neck: 0.02, snout: 1.4, length: 1.6, tail: 0.1 },
  rat: { colour: '#6a5a4a', ears: 'pointed', legs: 0.3, snout: 1.4, tail: 1.3, tailColour: '#c8a8a0', tailLift: 0.1, tailThick: 0.08 },
  mouse: { colour: '#8a7a6a', ears: 'big', legs: 0.3, tail: 1.2, tailLift: 0.1, tailThick: 0.07 },
  badger: { colour: '#7a7a78', face: '#f0ede6', ears: 'pointed', legs: 0.35, legColour: '#1c1c1c', wide: 1.2, tail: 0.2 },
  otter: { colour: '#5a3e28', legs: 0.3, length: 1.9, neck: 0.15, tail: 0.6, tailThick: 0.2, tailLift: 0.2 },
  weasel: { colour: '#8a6a3a', belly: '#f0e8d8', legs: 0.3, length: 2.2, neck: 0.25, tail: 0.5, tailLift: 0.4 },
  hedgehog: { colour: '#7a5a3a', legs: 0.2, neck: 0.02, spines: true, length: 1.1, snout: 1.2 },
  squirrel: { colour: '#a85a2a', ears: 'pointed', legs: 0.35, tail: 0.9, tailThick: 0.35, tailLift: 2.4 },
  tapir: { colour: '#2f2a28', ears: 'pointed', legs: 0.45, snout: 2, neck: 0.1, length: 1.6, tail: 0.1 },
  puma: { colour: '#b98a4a', ears: 'pointed', legs: 0.52, length: 1.7, tail: 0.9, tailLift: 0.6, tailThick: 0.15 },
  elephant: { colour: '#7a7672', ears: 'big', trunk: true, neck: 0.05, legs: 0.5, legThick: 0.38, length: 1.3, wide: 1.2, tail: 0.3, tailLift: 0.3, snout: 0.5 },
  tortoise: { colour: '#5a4a32', legs: 0.2, neck: 0.15, length: 1.1, extra: (s, d) => s.add(sphere(d.bodyR * 1.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#6a5a3a', { p: [0, d.legLen + d.bodyR * 0.3, 0], s: [1, 0.7, 1.2] }) },
};

function lowReptile(item, world, colour = '#4a5a32') {
  // lizards and crocodiles: long and low
  return quadruped(item, world, { colour, legs: 0.3, length: 4.5, neck: 0.02, snout: 3, head: 0.8, tail: 1.1, tailThick: 0.35, tailLift: 0.1, wide: 1.4, legThick: 0.3 });
}

function snake(item, world) {
  const s = new Shape();
  const r = item.height * 0.4;
  const pts = [];
  for (let i = 0; i < 20; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.6) * 0.4, r, i * 0.12 - 1.2));
  const curve = new THREE.CatmullRomCurve3(pts);
  s.add(new THREE.TubeGeometry(curve, 40, r, 8), item.colour || '#5a6a2a', {}, { jitter: 0.1 });
  s.add(sphere(r * 1.5, 10, 8), item.colour || '#5a6a2a', { p: [pts[19].x, r, pts[19].z + r], s: [1, 0.7, 1.3] });
  return s.mesh();
}

// ---------- birds ----------

function bird(item, world, o = {}) {
  const h = item.height;
  const g = new THREE.Group();
  const s = new Shape();
  const c = item.colour || o.colour || '#6a5a4a';
  s.add(sphere(h * 0.35, 12, 10), c, { p: [0, h * (o.legs || 0.15) + h * 0.3, 0], s: [0.8, 0.75, 1.3] });
  s.add(sphere(h * 0.18, 10, 8), o.head || c, { p: [0, h * (o.legs || 0.15) + h * 0.55 + (o.neck || 0), h * 0.32] });
  if (o.neck) s.add(cyl(h * 0.05, h * 0.07, o.neck, 6), o.head || c, { p: [0, h * (o.legs || 0.15) + h * 0.45 + o.neck / 2, h * 0.3], r: [0.2, 0, 0] });
  s.add(cone(h * 0.05, h * (o.beak || 0.2), 6), o.beakColour || '#d8a032', { p: [0, h * (o.legs || 0.15) + h * 0.53 + (o.neck || 0), h * (0.48 + (o.beak || 0.2) / 2)], r: [Math.PI / 2, 0, 0] });
  s.add(cone(h * 0.15, h * 0.35, 6), c, { p: [0, h * (o.legs || 0.15) + h * 0.32, -h * 0.45], r: [-Math.PI / 2 - 0.3, 0, 0], s: [1, 1, 0.3] });
  if (o.legs) for (const sx of [-1, 1]) s.add(cyl(h * 0.015, h * 0.015, h * o.legs * 1.2, 4), '#c88a3a', { p: [sx * h * 0.08, h * o.legs * 0.6, 0] });
  for (const sx of [-1, 1]) s.add(sphere(h * 0.03, 6, 5), '#111', { p: [sx * h * 0.09, h * (o.legs || 0.15) + h * 0.58 + (o.neck || 0), h * 0.42] });
  g.add(s.mesh());
  const wing = new Shape();
  wing.add(sphere(h * 0.5, 10, 6), o.wing || mix(c, '#000', 0.15), { p: [0, 0, 0], s: [1, 0.08, 0.5] });
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * h * 0.18, h * (o.legs || 0.15) + h * 0.38, 0);
    const w = new THREE.Mesh(wing.build(), MATERIALS.solid);
    w.position.x = sx * h * 0.45;
    pivot.add(w);
    pivot.userData.side = sx;
    g.add(pivot);
    (g.userData.wings ||= []).push(pivot);
  }
  g.userData.anim = item.air ? 'fly' : o.water ? 'swim' : 'idle';
  return g;
}

const BIRDS = {
  bird: () => ({ colour: pick(0, 0, ['#6a5a4a']) }),
  owl: () => ({ colour: '#8a6a4a', head: '#9a7a5a', beak: 0.08 }),
  duck: () => ({ colour: '#8a6a4a', head: '#2f6a3a', beak: 0.25, water: true }),
  swan: () => ({ colour: '#f4f2ec', neck: 0.5, beak: 0.2, beakColour: '#e0702a', water: true }),
  wader: (item) => ({ colour: pick(item.variant, 1, ['#f2f0ea', '#8a8f96', '#c8322a']), legs: 0.55, neck: item.height * 0.35, beak: 0.45, beakColour: '#2a2a2a' }),
  eagle: () => ({ colour: '#4a3424', head: '#f0ece0', beak: 0.15 }),
};

// ---------- dinosaurs ----------

function theropod(item, world) {
  // the flesh-eater: big head, small arms, long tail, warty and dark
  const H = item.height;
  const g = new THREE.Group();
  const s = new Shape();
  const skin = item.colour || '#4a4a32';
  const hip = H * 0.45;
  s.add(capsule(H * 0.2, H * 0.55, 12), skin, { p: [0, hip + H * 0.15, H * 0.05], r: [Math.PI / 2 - 0.5, 0, 0] }, { bumpy: 0.08, jitter: 0.08, shade: shade.under(hip - H * 0.2, hip + H * 0.4) });
  s.add(sphere(H * 0.16, 12, 10), skin, { p: [0, hip + H * 0.55, H * 0.42], s: [0.9, 0.85, 1.5] }, { bumpy: 0.08 });
  s.add(box(H * 0.2, H * 0.06, H * 0.3), '#2a1a14', { p: [0, hip + H * 0.47, H * 0.55] });
  for (let i = 0; i < 8; i++) s.add(cone(H * 0.012, H * 0.05, 4), '#ece6d0', { p: [(i % 2 ? 1 : -1) * H * 0.08, hip + H * 0.47, H * (0.44 + Math.floor(i / 2) * 0.06)], r: [Math.PI, 0, 0] });
  for (const sx of [-1, 1]) {
    s.add(sphere(H * 0.03, 8, 6), '#e8c84a', { p: [sx * H * 0.11, hip + H * 0.6, H * 0.5] });
    s.add(capsule(H * 0.025, H * 0.12, 5), skin, { p: [sx * H * 0.12, hip + H * 0.2, H * 0.28], r: [1, 0, 0] });
  }
  s.add(cone(H * 0.16, H * 0.95, 10), skin, { p: [0, hip + H * 0.02, -H * 0.55], r: [-Math.PI / 2 - 0.15, 0, 0] }, { bumpy: 0.05 });
  g.add(s.mesh());
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * H * 0.12, hip, 0);
    const ls = new Shape();
    ls.add(capsule(H * 0.075, hip * 0.7, 8), skin, { p: [0, -hip / 2, 0] });
    ls.add(box(H * 0.1, H * 0.04, H * 0.18), '#2a2a1e', { p: [0, -hip + H * 0.02, H * 0.05] });
    pivot.add(ls.mesh());
    g.add(pivot);
    legs.push(pivot);
  }
  g.userData.legs = legs;
  g.userData.anim = 'walk';
  return g;
}

function iguanodon(item, world) {
  // sitting up on its tail, browsing: "like monstrous kangaroos"
  const H = item.height;
  const g = new THREE.Group();
  const s = new Shape();
  const skin = item.colour || '#55606a';
  s.add(capsule(H * 0.17, H * 0.45, 12), skin, { p: [0, H * 0.42, 0], r: [-0.35, 0, 0] }, { jitter: 0.06, bumpy: 0.04, shade: shade.under(0.1 * H, 0.8 * H) });
  s.add(capsule(H * 0.07, H * 0.2, 8), skin, { p: [0, H * 0.78, H * 0.12], r: [0.4, 0, 0] });
  s.add(sphere(H * 0.09, 12, 10), skin, { p: [0, H * 0.9, H * 0.22], s: [0.8, 0.85, 1.5] });
  for (const sx of [-1, 1]) {
    s.add(sphere(H * 0.018, 6, 5), '#111', { p: [sx * H * 0.06, H * 0.93, H * 0.28] });
    s.add(capsule(H * 0.03, H * 0.18, 6), skin, { p: [sx * H * 0.12, H * 0.6, H * 0.15], r: [0.9, 0, 0] });
    s.add(cone(H * 0.015, H * 0.05, 5), '#ddd6c0', { p: [sx * H * 0.12, H * 0.55, H * 0.25], r: [0.9, 0, 0] });
    s.add(capsule(H * 0.08, H * 0.25, 8), skin, { p: [sx * H * 0.15, H * 0.15, H * 0.05], r: [-0.5, 0, 0] });
    s.add(box(H * 0.1, H * 0.03, H * 0.18), '#3a3e44', { p: [sx * H * 0.15, H * 0.015, H * 0.12] });
  }
  s.add(cone(H * 0.14, H * 0.9, 10), skin, { p: [0, H * 0.1, -H * 0.5], r: [-Math.PI / 2 + 0.05, 0, 0] });
  g.add(s.mesh());
  g.userData.anim = 'idle';
  return g;
}

function pterodactyl(item, world) {
  const H = item.height;
  const g = new THREE.Group();
  const s = new Shape();
  const skin = '#8a7a62';
  s.add(capsule(H * 0.1, H * 0.25, 8), skin, { p: [0, H * 0.3, 0], r: [Math.PI / 2, 0, 0] });
  s.add(sphere(H * 0.08, 10, 8), skin, { p: [0, H * 0.42, H * 0.25] });
  s.add(cone(H * 0.05, H * 0.5, 6), '#c8b48a', { p: [0, H * 0.4, H * 0.55], r: [Math.PI / 2, 0, 0] });
  s.add(cone(H * 0.04, H * 0.35, 5), skin, { p: [0, H * 0.5, H * 0.05], r: [-Math.PI / 2 - 0.4, 0, 0] });
  for (const sx of [-1, 1]) s.add(sphere(H * 0.02, 6, 5), '#b8241a', { p: [sx * H * 0.05, H * 0.45, H * 0.3] });
  g.add(s.mesh());
  const wing = new Shape();
  const wg = new THREE.BufferGeometry();
  const span = H * 1.4;
  wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.15 * H, span, 0, 0.05 * H, 0, 0, -0.2 * H, span, 0, 0.05 * H, span * 0.5, 0, -0.25 * H, 0, 0, -0.2 * H]), 3));
  wing.add(wg, '#7a5e48', {}, { jitter: 0.06 });
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * H * 0.08, H * 0.33, 0);
    const w = new THREE.Mesh(wing.build(), MATERIALS.wing);
    w.scale.x = sx;
    pivot.add(w);
    pivot.userData.side = sx;
    g.add(pivot);
    (g.userData.wings ||= []).push(pivot);
  }
  g.userData.anim = item.air ? 'fly' : 'perch';
  return g;
}

function stegosaurus(item, world) {
  return quadruped(item, world, {
    colour: '#6a7040', legs: 0.4, length: 2, neck: 0.05, head: 0.35, snout: 1, tail: 0.6, tailThick: 0.3, tailLift: 0.15, legThick: 0.3,
    extra: (s, d) => {
      for (let i = 0; i < 9; i++) s.add(cone(d.bodyR * 0.45, d.bodyR * 1.1, 4), '#8a5a3a', { p: [(i % 2 ? 0.15 : -0.15) * d.bodyR, d.legLen + d.bodyR * 1.9, (i - 4) * d.L * 0.09], s: [0.25, 1, 1] });
    },
  });
}

function sauropod(item, world) {
  return quadruped(item, world, { colour: '#6a6e62', legs: 0.45, length: 1.6, neck: 0.9, head: 0.3, snout: 0.8, tail: 1.2, tailThick: 0.3, tailLift: 0.25, legThick: 0.32, wide: 1.1 });
}

function plesiosaur(item, world) {
  const H = item.height;
  const s = new Shape();
  s.add(sphere(H * 0.3, 12, 8), '#3a4a44', { p: [0, 0, 0], s: [1, 0.4, 1.6] });
  const pts = [new THREE.Vector3(0, 0, 0.4 * H), new THREE.Vector3(0, H * 0.6, 0.6 * H), new THREE.Vector3(0, H * 0.95, 0.75 * H), new THREE.Vector3(0, H * 1.0, 0.95 * H)];
  s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, H * 0.06, 8), '#3a4a44', {});
  s.add(sphere(H * 0.09, 10, 8), '#3a4a44', { p: [0, H * 1.0, H * 1.0], s: [0.8, 0.8, 1.4] });
  const m = s.mesh();
  m.userData.anim = 'swim';
  return m;
}

// ---------- fairy tale ----------

function fairy(item, world) {
  const c = pick(item.variant, 1, ['#f4d0e0', '#d8f0c8', '#fff0b0', '#d0e4f8', '#f8d8b0']);
  return figure(item, world, { top: c, bottom: c, dress: true, skin: '#fbe8d8', hair: pick(item.variant, 2, ['#f3d36a', '#e8b0c8', '#8a5a2a', '#f0f0f0']), wings: '#e8f4ff', glow: '#fff2c8', anim: 'hover', width: 0.11 });
}

function elf(item, world) {
  return figure(item, world, { top: '#3f6a3a', bottom: '#5a6a4a', skin: '#f0d8c0', hair: '#e8d8a0', ears: true, width: 0.11, legs: 0.5 });
}

function goblin(item, world) {
  return figure(item, world, { top: '#5a4a2a', bottom: '#4a3a2a', skin: '#8a9a62', hair: '#2a2a1e', ears: true, legs: 0.38, torso: 0.28, width: 0.17, belly: true });
}

function ogre(item, world) {
  const g = figure(item, world, { top: '#6a5a3a', bottom: '#5a4a32', skin: '#9a8a6a', hair: '#3a2a1a', legs: 0.42, torso: 0.36, width: 0.2, belly: true });
  return g;
}

function dragon(item, world) {
  const g = quadruped(item, world, { colour: '#3f5a2a', legs: 0.42, length: 2.2, neck: 0.55, head: 0.5, snout: 1.6, tail: 1.1, tailThick: 0.25, tailLift: 0.3, legThick: 0.28, ears: 'pointed' });
  const wing = new Shape();
  wing.add(sphere(item.height * 0.9, 10, 6), '#5a3a2a', { s: [1, 0.05, 0.6] });
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(wing.build(), MATERIALS.wing);
    w.position.set(sx * item.height * 0.8, item.height * 0.8, 0);
    g.add(w);
  }
  return g;
}

function unicorn(item, world) {
  return quadruped(item, world, { ...ANIMALS.horse, colour: '#f4f2ee', mane: '#e8d0e8', tailColour: '#e8d0e8', extra: (s, d) => s.add(cone(d.headR * 0.12, d.headR * 1.4, 8), '#f0d890', { p: [0, d.hy + d.headR * 1.1, d.hz + d.headR * 0.3], r: [0.5, 0, 0] }) });
}

function ghost(item, world) {
  const s = new Shape();
  s.add(capsule(item.height * 0.18, item.height * 0.6, 10), '#e8eef4', { p: [0, item.height * 0.55, 0] });
  const m = s.mesh(MATERIALS.glass);
  m.userData.anim = 'hover';
  return m;
}

function fish(item, world) {
  const s = new Shape();
  const h = item.height;
  s.add(sphere(h * 0.5, 10, 8), item.colour || '#8a9aa0', { s: [0.35, 0.5, 1.2] });
  s.add(cone(h * 0.3, h * 0.4, 6), item.colour || '#8a9aa0', { p: [0, 0, -h * 0.7], r: [Math.PI / 2, 0, 0], s: [0.2, 1, 1] });
  const m = s.mesh();
  m.userData.anim = 'swim';
  return m;
}

function monkey(item, world) {
  const g = figure(item, world, { top: '#2a2220', bottom: '#2a2220', skin: '#5a4232', hair: '#2a2220', legs: 0.35, torso: 0.32, width: 0.16, ears: true, tail: { geo: capsule(item.height * 0.03, item.height * 0.7, 6), colour: '#2a2220', r: -2 } });
  g.userData.anim = 'idle';
  return g;
}

function kangaroo(item, world) {
  const g = figure(item, world, { top: '#a87a4a', bottom: '#a87a4a', skin: '#a87a4a', legs: 0.4, torso: 0.36, width: 0.17, belly: true, head: animalHead({ fur: '#a87a4a', snout: 0.4, ears: 'long', nose: '#2a1a14' }), tail: { geo: cone(item.height * 0.08, item.height * 0.7, 8), colour: '#a87a4a', r: -2.3 } });
  g.userData.anim = 'idle';
  return g;
}

function frog(item, world) {
  const h = item.height;
  const s = new Shape();
  const c = item.kind === 'toad' ? '#6a6a3a' : '#4f8a3a';
  s.add(sphere(h * 0.6, 12, 10), c, { p: [0, h * 0.45, 0], s: [1, 0.7, 1.2] }, { bumpy: item.kind === 'toad' ? 0.12 : 0 });
  for (const sx of [-1, 1]) {
    s.add(sphere(h * 0.16, 8, 6), '#d8c84a', { p: [sx * h * 0.28, h * 0.8, h * 0.4] });
    s.add(sphere(h * 0.08, 6, 5), '#141414', { p: [sx * h * 0.3, h * 0.84, h * 0.52] });
    s.add(capsule(h * 0.1, h * 0.5, 6), c, { p: [sx * h * 0.5, h * 0.2, -h * 0.2], r: [1.2, 0, sx * 0.3] });
  }
  const m = s.mesh();
  m.userData.anim = 'idle';
  return m;
}

function rope(item) {
  const s = new Shape();
  s.add(torus(0.25, 0.03), '#a8905a', { p: [0, 0.03, 0], r: [Math.PI / 2, 0, 0] });
  s.add(torus(0.2, 0.03), '#a8905a', { p: [0, 0.08, 0], r: [Math.PI / 2, 0, 0] });
  return s.mesh();
}

// ---------- the table of kinds ----------

const BUILDERS = {
  tree: (i, w) => broadleaf(i, w), oak: (i, w) => broadleaf(i, w, { spread: 0.45, crown: 0.55 }), elm: (i, w) => broadleaf(i, w, { spread: 0.34, crown: 0.66 }),
  birch: (i, w) => broadleaf(i, w, { birch: true, spread: 0.26, crown: 0.62 }), willow: (i, w) => broadleaf(i, w, { droop: true, spread: 0.5, crown: 0.6 }),
  pine: pine, palm: palm, 'tree-fern': treeFern, bamboo: bamboo, fern: fern, bush: (i, w) => bush(i, w, R(i.variant, 9) > 0.7), hedge: hedge,
  reeds: reeds, flowers: flowers, vine: vine, mushroom: mushroom, log: log,
  rock: rock, hill: hillMound, island: island, waterfall: waterfall,
  bridge: bridge, fence: fence, wall: wall, gate: gate,
  cottage: (i, w) => cottage(i, w), house: (i, w) => cottage(i, w, true), castle: (i, w) => castle(i, w), palace: (i, w) => castle(i, w, true),
  tower: tower, church: church, barn: barn, tent: tent, statue: statue, fountain: fountain, well: well, ruins: ruins,
  table: table, chair: chair, bench: bench, bed: bed, shelf: shelf, fireplace: fireplace, fire: fire, lamp: lamp, rug: rug,
  picture: picture, mirror: mirror, plate: smallThings, bowl: smallThings, cup: smallThings, bottle: smallThings, book: smallThings,
  basket: smallThings, clock: clock, basin: basin, curtain: curtain,
  boat: (i, w) => boat(i, w), canoe: (i, w) => boat(i, w, true), ship: ship, cart: cart, carriage: carriage, car: car,
  rifle: heldThing, sword: heldThing, ladder: heldThing, egg: heldThing, gold: heldThing, bones: heldThing,
  man: person, woman: person, child: person, person: (i, w) => person({ ...i, kind: R(i.variant, 11) > 0.5 ? 'man' : 'woman' }, w), knight: person, 'ape-man': person,
  snake: snake, lizard: (i, w) => lowReptile(i, w, '#5a6a3a'), crocodile: (i, w) => lowReptile(i, w, '#3f4a2a'), turtle: (i, w) => quadruped(i, w, ANIMALS.tortoise),
  fish: fish, monkey: monkey, kangaroo: kangaroo, toad: frog, frog: frog, rope: rope,
  dinosaur: theropod, iguanodon: iguanodon, pterodactyl: pterodactyl, stegosaurus: stegosaurus, sauropod: sauropod, plesiosaur: plesiosaur,
  fairy: fairy, elf: elf, goblin: goblin, ogre: ogre, dragon: dragon, unicorn: unicorn, ghost: ghost,
};

export function makeModel(item, world, { far = false } = {}) {
  FAR = far;
  let obj;
  if (item.character && FACES[item.kind]) obj = talkingAnimal(item, world);
  else if (BUILDERS[item.kind]) obj = BUILDERS[item.kind](item, world);
  else if (ANIMALS[item.kind]) obj = quadruped(item, world, ANIMALS[item.kind]);
  else if (BIRDS[item.kind] || ['bird', 'owl', 'duck', 'swan', 'wader', 'eagle'].includes(item.kind)) obj = bird(item, world, (BIRDS[item.kind] || BIRDS.bird)(item));
  else if (item.kind === 'insect' || item.kind === 'bat') obj = bird({ ...item, height: item.kind === 'bat' ? 0.25 : 0.05 }, world, { colour: item.kind === 'bat' ? '#2a2422' : '#3a3a2a', beak: 0.05 });
  else {
    const s = new Shape();
    s.add(sphere(Math.max(0.2, item.height * 0.4)), '#9a8a7a', { p: [0, item.height * 0.4, 0] });
    obj = s.mesh();
    obj.userData.fallback = true;
  }
  obj.userData.item = item;
  return obj;
}
