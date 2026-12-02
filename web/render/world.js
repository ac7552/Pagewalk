// Puts a laid-out world on screen: ground, water, grass, a room if we're indoors,
// every thing in its place, and what makes them move.
//
//   const view = buildWorld(world)
//   view.scene, view.update(dt, t, camera), view.pick(raycaster), view.highlight(item)

import * as THREE from '../vendor/three.module.min.js';
import { makeModel } from './models.js';
import { Shape, MATERIALS, box, cyl, blade, mix, joinGeometries } from './shape.js';
import { skyLook, makeSky, makeLights, makeWeather } from './sky.js';
import { litMaterial } from './material.js';
import { groundAt, waterAt, RADIUS } from '../../src/layout.js';
import { fbm, smoothstep } from '../../src/noise.js';
import { stream } from '../../src/random.js';

const GROUND_COLOUR = {
  grass: '#5d8c3a', lawn: '#64983c', meadow: '#6c9a40', field: '#8f9c4c', forest: '#4b6a30', jungle: '#3d6a2a',
  mud: '#4f4a32', sand: '#d0b986', rock: '#7a756c', snow: '#eef1f4',
};
const DIRT = '#7d6a4c';
const BANK = '#6a5a3c';
const ROCK = '#77736a';

export function buildWorld(world) {
  const t0 = performance.now();
  const rng = stream(world.seed ^ 0x5eed);
  const scene = new THREE.Scene();
  const look = skyLook(world);
  scene.fog = new THREE.Fog(look.fog.colour, look.fog.near, look.fog.far);
  scene.background = look.horizon.clone();
  if (!world.room) scene.add(makeSky(world, look, rng));
  const lights = makeLights(world, look);
  scene.add(lights.group);

  const movers = [];
  const pickables = [];
  const updates = [];

  if (world.room) buildRoom(world, scene, look, pickables);
  else {
    for (const tile of terrain(world, look)) scene.add(tile);
    const water = waterMesh(world, look);
    if (water) scene.add(water);
    const grass = grassTufts(world, rng);
    if (grass) scene.add(grass);
    if (world.mist || world.weather === 'fog') scene.add(mist(world, rng));
  }

  // things: the ones the text named stay separate (they move, and you can point at them);
  // the rest of the place is merged into a few big meshes so it's cheap to draw
  const statics = new THREE.Group();
  const lamps = [];
  for (const item of world.items) {
    if (item.hidden) continue;
    const far = !item.fromText && Math.hypot(item.x - world.camera.x, item.z - world.camera.z) > 28;
    const obj = makeModel(item, world, { far });
    obj.position.set(item.x, item.y, item.z);
    obj.rotation.y = item.rotY || 0;
    if (obj.userData.light) lamps.push({ obj, ...obj.userData.light });
    const anim = obj.userData.anim;
    const moving = anim && !['sway', 'shimmer'].includes(anim);
    if (item.fromText || moving || obj.userData.light) {
      scene.add(obj);
      if (item.fromText) pickables.push(obj);
      if (anim) movers.push(mover(obj, item, world));
    } else statics.add(obj);
  }
  statics.updateMatrixWorld(true);
  for (const m of merge(statics)) scene.add(m);

  // lights from fires, lamps and lit windows: only the few nearest, since each one costs every pixel
  const eye = new THREE.Vector3(world.camera.x, world.camera.y, world.camera.z);
  lamps.sort((a, b) => a.obj.position.distanceTo(eye) - b.obj.position.distanceTo(eye));
  for (const l of lamps.slice(0, 4)) {
    const p = new THREE.PointLight(l.colour, l.intensity * 4, l.distance * 1.8, 1.2);
    p.position.set(0, l.y || 0, l.z || 0);
    l.obj.add(p);
    if (l.obj.userData.anim === 'flicker') l.obj.userData.pointLight = p;
  }

  if (world.smoke) {
    const from = world.items.find(i => i.kind === 'fire') || world.items.find(i => i.kind === 'cottage' || i.kind === 'house');
    if (from) scene.add(smoke(from, updates));
  }
  const weather = makeWeather(world, rng);
  if (weather) { scene.add(weather); updates.push(weather.userData.update); }

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  ring.renderOrder = 5;
  scene.add(ring);

  const clouds = scene.getObjectByName('sky')?.userData.clouds || [];
  const buildMs = performance.now() - t0;

  return {
    scene,
    buildMs,
    pickables,
    update(dt, t, camera) {
      for (const m of movers) m(dt, t);
      for (const u of updates) u(dt, t, camera);
      for (let i = 0; i < clouds.length; i++) clouds[i].position.x += dt * 0.6;
      if (ring.visible) ring.material.opacity = 0.55 + 0.35 * Math.sin(t * 4);
      if (ring.visible && ring.userData.follow) {
        const o = ring.userData.follow;
        const it = o.userData.item;
        const p = it.hidden ? it : o.position;
        ring.position.set(p.x, (it.air || it.hidden ? groundAt(world, p.x, p.z) : p.y) + 0.06, p.z);
      }
    },
    pick(raycaster) {
      const hits = raycaster.intersectObjects(pickables, true);
      for (const h of hits) {
        let o = h.object;
        while (o && !o.userData.item) o = o.parent;
        if (o) return { item: o.userData.item, object: o, point: h.point };
      }
      return null;
    },
    // a ring on the ground under the thing (or things) you're looking at in the list
    highlight(key) {
      const obj = key && pickables.find(o => o.userData.item.key === key);
      ring.visible = !!obj;
      if (!obj) return null;
      const r = Math.max(0.5, obj.userData.item.r * 0.7);
      ring.scale.setScalar(r);
      ring.userData.follow = obj;
      return obj;
    },
    objectFor(key) {
      return pickables.find(o => o.userData.item.key === key) || null;
    },
    // the middle of a thing, to turn and look at
    centreOf(obj) {
      const it = obj.userData.item;
      if (it.hidden) return new THREE.Vector3(it.x, it.y, it.z);
      return obj.position.clone().add(new THREE.Vector3(0, Math.min(it.height * 0.5, 6), 0));
    },
    dispose() {
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}

// ---------- the ground ----------

// The ground, in tiles: tiles behind you or off to the side aren't drawn at all.
function terrain(world, look) {
  const size = 320;
  const segs = 128;
  const step = size / segs;
  const row = segs + 1;
  // one grid of heights and colours for the whole ground, so tile edges match exactly
  const heights = new Float32Array(row * row);
  for (let iz = 0; iz < row; iz++) for (let ix = 0; ix < row; ix++) heights[iz * row + ix] = groundAt(world, -size / 2 + ix * step, -size / 2 + iz * step);
  const colours = groundColours(world, heights, size, segs);
  const tiles = [];
  const per = 16; // squares along each side of a tile
  const nrm = new THREE.Vector3();
  for (let tz = 0; tz < segs; tz += per) {
    for (let tx = 0; tx < segs; tx += per) {
      const g = new THREE.PlaneGeometry(per * step, per * step, per, per);
      g.rotateX(-Math.PI / 2);
      g.translate(-size / 2 + (tx + per / 2) * step, 0, -size / 2 + (tz + per / 2) * step);
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const ix = tx + (i % (per + 1));
        const iz = tz + Math.floor(i / (per + 1));
        const k = iz * row + ix;
        pos.setY(i, heights[k]);
        const hl = heights[iz * row + Math.max(0, ix - 1)], hr = heights[iz * row + Math.min(segs, ix + 1)];
        const hd = heights[Math.max(0, iz - 1) * row + ix], hu = heights[Math.min(segs, iz + 1) * row + ix];
        nrm.set(hl - hr, 2 * step, hd - hu).normalize();
        nor.setXYZ(i, nrm.x, nrm.y, nrm.z);
        col[i * 3] = colours[k * 3]; col[i * 3 + 1] = colours[k * 3 + 1]; col[i * 3 + 2] = colours[k * 3 + 2];
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      const m = new THREE.Mesh(g, MATERIALS.solid);
      m.name = 'ground';
      tiles.push(m);
    }
  }
  return tiles;
}

function groundColours(world, hs, size, segs) {
  const row = segs + 1;
  const count = row * row;
  const col = new Float32Array(count * 3);
  const base = new THREE.Color(GROUND_COLOUR[world.ground] || GROUND_COLOUR.grass);
  if (world.season === 'autumn' && ['grass', 'meadow', 'lawn', 'field', 'forest'].includes(world.ground)) base.lerp(new THREE.Color('#8a8a40'), 0.45);
  if (world.season === 'winter' && world.ground !== 'snow' && world.ground !== 'sand') base.lerp(new THREE.Color('#7a7e64'), 0.5);
  const dirt = new THREE.Color(world.ground === 'forest' || world.ground === 'jungle' ? '#5a4a32' : DIRT);
  const road = new THREE.Color(world.setting === 'street' && world.era !== 'old' ? '#77726a' : DIRT);
  const rock = new THREE.Color(ROCK);
  const bank = new THREE.Color(world.ground === 'sand' ? '#c2a878' : BANK);
  const snow = new THREE.Color('#eef1f4');
  const c = new THREE.Color();
  const seed = world.seed;
  const step = size / segs;
  for (let i = 0; i < count; i++) {
    const x = -size / 2 + (i % row) * step, z = -size / 2 + Math.floor(i / row) * step;
    const h = hs[i];
    const ix = i % row, iz = Math.floor(i / row);
    const hx = hs[iz * row + Math.min(segs, ix + 1)] - hs[iz * row + Math.max(0, ix - 1)];
    const hz = hs[Math.min(segs, iz + 1) * row + ix] - hs[Math.max(0, iz - 1) * row + ix];
    const slope = Math.hypot(hx, hz) / (2 * size / segs);
    const n = fbm(seed + 21, x / 9, z / 9, 3);
    c.copy(base);
    // patches: darker and lighter, and bare earth in woods
    c.offsetHSL(0, 0, n * 0.06);
    if ((world.ground === 'forest' || world.ground === 'jungle') && n > 0.25) c.lerp(dirt, (n - 0.25) * 1.2);
    if (world.ground === 'meadow' && n > 0.3) c.lerp(new THREE.Color('#9aa84a'), 0.3);
    if (slope > 0.9) c.lerp(rock, smoothstep(0.9, 1.6, slope));
    if (h > 26) c.lerp(world.ground === 'sand' ? rock : snow, smoothstep(26, 32, h));
    // the banks and the beds of water
    if (h < 0.35 && !world.room) c.lerp(bank, smoothstep(0.35, -0.2, h));
    if (world.road && Math.abs(x) < world.road.width / 2) c.lerp(road, 0.85 - Math.abs(n) * 0.2);
    else if (world.road && Math.abs(x) < world.road.width / 2 + 0.6) c.lerp(road, 0.4);
    if (world.path && !world.road && z < 6 && z > -90) {
      const px = Math.sin(z / 17 + (seed % 11)) * 4;
      const d = Math.abs(x - px);
      if (d < 1.4) c.lerp(dirt, smoothstep(1.4, 0.6, d) * 0.85);
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  return col;
}

function waterMesh(world, look) {
  if (!world.water && !(world.pools && world.pools.length)) return null;
  // a grid of squares, keeping only those at or near water, so dips in dry ground stay dry
  const step = 2;
  const half = 160;
  const pos = [];
  for (let x = -half; x < half; x += step) {
    for (let z = -half; z < half; z += step) {
      const wet = waterAt(world, x, z) || waterAt(world, x + step, z) || waterAt(world, x, z + step) || waterAt(world, x + step, z + step);
      if (!wet) continue;
      pos.push(x, 0, z, x, 0, z + step, x + step, 0, z, x + step, 0, z, x, 0, z + step, x + step, 0, z + step);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  const tone = { day: '#3d6f8c', dawn: '#6a7a98', evening: '#5a5878', night: '#0d1a2c' }[world.time] || '#3d6f8c';
  const colour = new THREE.Color(world.setting === 'swamp' ? '#3a4632' : tone).lerp(look.horizon, 0.25);
  const m = new THREE.Mesh(g, litMaterial({ colour, vertexColors: false, transparent: true, opacity: 0.84, depthWrite: false, wrap: 0 }));
  m.position.y = 0.02;
  m.renderOrder = 2;
  m.name = 'water';
  return m;
}

function grassTufts(world, rng) {
  if (!['grass', 'lawn', 'meadow', 'field', 'forest', 'jungle'].includes(world.ground)) return null;
  const tuft = new Shape();
  const tall = world.ground === 'meadow' || world.ground === 'field' ? 0.55 : world.ground === 'lawn' ? 0.12 : 0.35;
  for (let i = 0; i < 3; i++) tuft.add(blade(tall * (0.7 + (i % 2) * 0.4), 0.08, 0.25, 1), '#ffffff', { r: [(i % 2 ? 0.2 : -0.15), (i / 3) * Math.PI * 2, 0] }, { jitter: 0, shade: (x, y) => 0.45 + 0.55 * Math.min(1, y / tall) });
  const geo = tuft.build();
  const n = world.ground === 'lawn' ? 2600 : 3600;
  const mesh = new THREE.InstancedMesh(geo, MATERIALS.leaf, n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const base = new THREE.Color(GROUND_COLOUR[world.ground]).offsetHSL(0, 0.05, 0.06);
  if (world.season === 'autumn') base.lerp(new THREE.Color('#a09a4a'), 0.4);
  if (world.season === 'winter') base.lerp(new THREE.Color('#8a8a6a'), 0.5);
  const c = new THREE.Color();
  let k = 0;
  for (let tries = 0; tries < n * 3 && k < n; tries++) {
    const a = rng() * Math.PI * 2;
    const d = 1.5 + Math.pow(rng(), 0.7) * 34;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (waterAt(world, x, z)) continue;
    if (world.road && Math.abs(x) < world.road.width / 2 + 0.3) continue;
    const y = groundAt(world, x, z);
    if (y < 0.1) continue;
    if (world.cliff && z < world.cliff.z + 1) continue;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng() * Math.PI * 2);
    s.setScalar(0.7 + rng() * 0.7);
    p.set(x, y - 0.02, z);
    m.compose(p, q, s);
    mesh.setMatrixAt(k, m);
    c.copy(base).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.12);
    mesh.setColorAt(k, c);
    k++;
  }
  mesh.count = k;
  mesh.name = 'grass';
  return mesh;
}

function mist(world, rng) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#e4e8ea', transparent: true, opacity: world.time === 'night' ? 0.05 : 0.12, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(14 + rng() * 10, 20), mat);
    p.rotation.x = -Math.PI / 2;
    const a = rng() * Math.PI * 2, d = 6 + rng() * 50;
    p.position.set(Math.cos(a) * d, 0.4 + rng() * 1.6, Math.sin(a) * d);
    g.add(p);
  }
  g.renderOrder = 3;
  return g;
}

function smoke(from, updates) {
  const g = new THREE.Group();
  const mat = litMaterial({ colour: '#c8c8c8', vertexColors: false, transparent: true, opacity: 0.35, depthWrite: false, wrap: 0.8 });
  const puffs = [];
  const top = from.kind === 'fire' ? 0.8 : from.height + 4;
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), mat.clone());
    g.add(p);
    puffs.push(p);
  }
  g.position.set(from.x, from.y + top, from.z);
  updates.push((dt, t) => {
    for (let i = 0; i < puffs.length; i++) {
      const life = ((t * 0.18 + i / puffs.length) % 1);
      const p = puffs[i];
      p.position.set(Math.sin(life * 4 + i) * 0.4 + life * 2, life * 9, Math.cos(life * 3 + i) * 0.3);
      p.scale.setScalar(0.6 + life * 3);
      p.material.uniforms.opacity.value = 0.35 * (1 - life);
    }
  });
  return g;
}

// ---------- indoors ----------

function buildRoom(world, scene, look, pickables) {
  const room = world.room;
  const W = room.width / 2, D = room.depth / 2, H = room.height;
  const burrow = room.kind === 'burrow';
  const hall = room.kind === 'hall';
  const s = new Shape();
  const wallC = burrow ? '#8a6a48' : hall ? '#9a958a' : '#d9cdb2';
  const floorC = burrow ? '#7a5c3c' : hall ? '#8a857a' : '#6e4e34';
  // floor: boards, flags, or beaten earth
  if (burrow) s.add(box(room.width, 0.1, room.depth), floorC, { p: [0, -0.05, 0] }, { jitter: 0.1 });
  else if (hall) for (let x = -W; x < W; x += 1.2) for (let z = -D; z < D; z += 1.2) s.add(box(1.17, 0.1, 1.17), mix(floorC, '#6a665e', ((x * 7 + z * 13) % 3 + 3) % 3 * 0.15), { p: [x + 0.6, -0.05, z + 0.6] });
  else for (let x = -W, i = 0; x < W; x += 0.22, i++) s.add(box(0.215, 0.1, room.depth), mix(floorC, '#5a3e28', (i * 37 % 5) / 8), { p: [x + 0.11, -0.05, 0] }, { jitter: 0.04 });
  // walls with holes for windows and the door
  const holes = { left: [], right: [], back: [], front: [] };
  for (const w of room.windows) holes[w.wall].push({ at: w.at, width: w.width, bottom: 0.9, top: 0.9 + w.height });
  for (const d of room.doors) holes[d.wall].push({ at: d.at, width: 1.05, bottom: 0, top: 2.05 });
  const wallH = burrow ? 1.5 : H;
  wallWithHoles(s, 'left', -W, room.depth, wallH, holes.left, wallC);
  wallWithHoles(s, 'right', W, room.depth, wallH, holes.right, wallC);
  wallWithHoles(s, 'back', -D, room.width, wallH, holes.back, wallC);
  wallWithHoles(s, 'front', D, room.width, wallH, holes.front, wallC);
  if (!burrow) {
    // a darker band along the bottom of the walls
    const panel = hall ? '#77726a' : '#7a5a3e';
    for (const [x, z, w, d] of [[-W + 0.03, 0, 0.04, room.depth], [W - 0.03, 0, 0.04, room.depth], [0, -D + 0.03, room.width, 0.04]]) s.add(box(w, 0.9, d), panel, { p: [x, 0.45, z] });
    s.add(box(room.width, 0.1, room.depth), hall ? '#8a857a' : '#e9e2d2', { p: [0, H + 0.05, 0] });
    for (let z = -D + 1; z < D; z += hall ? 2.4 : 1.6) s.add(box(room.width, 0.22, 0.18), '#4a3424', { p: [0, H - 0.11, z] });
  } else {
    // a rounded earth roof with roots poking through
    const vault = new THREE.CylinderGeometry(W, W, room.depth, 18, 1, true, -Math.PI / 2, Math.PI);
    s.add(vault, '#7a5a3a', { p: [0, wallH, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, (H - wallH) / W] }, { jitter: 0.12, bumpy: 0.04 });
    for (let i = 0; i < 9; i++) s.add(cyl(0.02, 0.04, 0.6, 5), '#5a3e24', { p: [Math.sin(i * 2.1) * W * 0.6, H - 0.3, Math.cos(i * 1.7) * D * 0.7], r: [0.3 * Math.sin(i), 0, 0.3 * Math.cos(i)] });
  }
  const shell = s.mesh(litMaterial({ side: THREE.DoubleSide }));
  shell.name = 'room';
  scene.add(shell);

  // windows: frames and glass that shows the time of day
  const glassColour = world.time === 'night' ? '#14203a' : look.horizon.clone().lerp(new THREE.Color('#ffffff'), 0.3);
  for (const w of room.windows) {
    const x = w.wall === 'left' ? -W : W;
    const g = new Shape();
    g.add(box(0.04, w.height, w.width), glassColour, { p: [x, 0.9 + w.height / 2, w.at] }, { jitter: 0.03 });
    const win = g.mesh(MATERIALS.glow);
    const f = new Shape();
    f.add(box(0.1, w.height + 0.1, 0.08), '#5a3e2a', { p: [x, 0.9 + w.height / 2, w.at] });
    f.add(box(0.1, 0.08, w.width + 0.1), '#5a3e2a', { p: [x, 0.9 + w.height / 2, w.at] });
    for (const dy of [0, w.height]) f.add(box(0.14, 0.08, w.width + 0.1), '#5a3e2a', { p: [x, 0.9 + dy, w.at] });
    for (const dz of [-w.width / 2, w.width / 2]) f.add(box(0.14, w.height + 0.1, 0.08), '#5a3e2a', { p: [x, 0.9 + w.height / 2, w.at + dz] });
    const frame = f.mesh();
    const marker = world.items.find(i => i.kind === 'window-marker');
    const holder = new THREE.Group();
    holder.add(win, frame);
    if (marker) { holder.userData.item = marker; pickables.push(holder); }
    scene.add(holder);
  }
  for (const d of room.doors) {
    const x = d.wall === 'right' ? W : -W;
    const g = new Shape();
    g.add(box(0.08, 2.02, 1.0), burrow ? '#3f5a3a' : '#5a3a26', { p: [x - Math.sign(x) * 0.02, 1.01, d.at] }, { jitter: 0.05 });
    g.add(cyl(0.05, 0.05, 0.06, 8), '#c9a24a', { p: [x - Math.sign(x) * 0.08, 1.0, d.at - 0.35], r: [0, 0, Math.PI / 2] });
    const door = g.mesh();
    const marker = world.items.find(i => i.kind === 'door-marker');
    const holder = new THREE.Group();
    holder.add(door);
    if (marker) { holder.userData.item = marker; pickables.push(holder); }
    scene.add(holder);
  }
  if (room.stream) {
    // the stream that runs across the carpet
    const w = new THREE.Mesh(new THREE.PlaneGeometry(room.width, 0.9), litMaterial({ colour: '#4a7a98', vertexColors: false, transparent: true, opacity: 0.85 }));
    w.rotation.x = -Math.PI / 2;
    w.position.set(0, 0.02, 1.4);
    scene.add(w);
  }
}

function wallWithHoles(s, side, at, length, height, holes, colour) {
  // walls run along z (left, right) or x (back, front); holes are cut by building around them
  const along = side === 'left' || side === 'right';
  const piece = (from, to, bottom, top) => {
    if (to - from < 0.01 || top - bottom < 0.01) return;
    const mid = (from + to) / 2, len = to - from, h = top - bottom;
    if (along) s.add(box(0.14, h, len), colour, { p: [at + (side === 'left' ? -0.07 : 0.07), bottom + h / 2, mid] }, { jitter: 0.04 });
    else s.add(box(len, h, 0.14), colour, { p: [mid, bottom + h / 2, at + (side === 'back' ? -0.07 : 0.07)] }, { jitter: 0.04 });
  };
  const sorted = [...holes].sort((a, b) => a.at - b.at);
  let from = -length / 2;
  for (const hole of sorted) {
    const a = hole.at - hole.width / 2, b = hole.at + hole.width / 2;
    piece(from, a, 0, height);
    piece(a, b, 0, hole.bottom);
    piece(a, b, Math.min(height, hole.top), height);
    from = b;
  }
  piece(from, length / 2, 0, height);
}

// ---------- making things move ----------

function mover(obj, item, world) {
  const anim = obj.userData.anim;
  const rng = stream(item.variant * 7919 + 13);
  const legs = obj.userData.legs || [];
  const arms = obj.userData.arms || [];
  const wings = obj.userData.wings || [];
  const flame = obj.getObjectByName('flame');
  const home = { x: item.x, z: item.z };
  const h = Math.max(0.2, item.height);
  const quad = obj.userData.quad;
  const swimmer = anim === 'swim';
  // walkers wander a little around where the text put them, and stop now and then
  const roam = world.room ? 0 : item.character || ['man', 'woman', 'child', 'person', 'knight'].includes(item.kind) ? 2.5 : Math.min(9, 2 + h * 1.2);
  const speed = Math.min(2.2, 0.35 + h * 0.35) * (item.character ? 0.6 : 1);
  let target = null, rest = rng.range(0.5, 4), phase = rng() * 10, heading = obj.rotation.y;
  const flyR = rng.range(5, 14), flyW = rng.range(0.15, 0.35) * (rng.chance(0.5) ? 1 : -1), flyA = rng() * Math.PI * 2;
  const baseY = obj.position.y;
  const swing = (amp) => {
    for (let i = 0; i < legs.length; i++) legs[i].rotation.x = Math.sin(phase + (quad ? (i === 0 || i === 3 ? 0 : Math.PI) : i * Math.PI)) * amp;
    for (let i = 0; i < arms.length; i++) arms[i].rotation.x = Math.sin(phase + (i ? 0 : Math.PI)) * amp * 0.8;
  };

  return (dt, t) => {
    switch (anim) {
      case 'walk': {
        if (roam && !target && (rest -= dt) <= 0) {
          for (let k = 0; k < 6 && !target; k++) {
            const a = rng() * Math.PI * 2, d = rng() * roam;
            const x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d;
            if (!waterAt(world, x, z) && Math.hypot(x, z) > 2.5 && Math.hypot(x, z) < RADIUS - 5) target = { x, z };
          }
          if (!target) rest = 2;
        }
        if (target) {
          const dx = target.x - obj.position.x, dz = target.z - obj.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.15) { target = null; rest = rng.range(1.5, 6); break; }
          const want = Math.atan2(dx, dz);
          let turn = want - heading;
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          heading += turn * Math.min(1, dt * 3);
          const step = Math.min(d, speed * dt * (Math.abs(turn) > 1 ? 0.3 : 1));
          obj.position.x += Math.sin(heading) * step;
          obj.position.z += Math.cos(heading) * step;
          obj.position.y = groundAt(world, obj.position.x, obj.position.z);
          obj.rotation.y = heading;
          phase += dt * speed / h * 5;
          swing(0.55);
        } else {
          // standing: breathe, and look about
          phase += dt * 1.5;
          swing(0.04);
          obj.rotation.y = heading + Math.sin(t * 0.4 + item.variant) * 0.12;
        }
        break;
      }
      case 'idle':
        obj.scale.y = 1 + Math.sin(t * 1.8 + item.variant) * 0.012;
        obj.rotation.y = (item.rotY || 0) + Math.sin(t * 0.3 + item.variant) * 0.25;
        for (const w of wings) w.rotation.z = w.userData.side * (0.2 + Math.sin(t * 2 + item.variant) * 0.05);
        break;
      case 'fly': {
        const a = flyA + t * flyW;
        obj.position.set(home.x + Math.cos(a) * flyR, baseY + Math.sin(t * 0.7 + item.variant) * 0.8, home.z + Math.sin(a) * flyR);
        obj.rotation.y = Math.atan2(-Math.sin(a) * flyW, Math.cos(a) * flyW);
        obj.rotation.z = -Math.sign(flyW) * 0.25;
        const beat = Math.sin(t * (h > 2 ? 3 : 9) + item.variant);
        for (const w of wings) w.rotation.z = w.userData.side * beat * 0.6;
        break;
      }
      case 'hover': {
        obj.position.set(home.x + Math.sin(t * 0.5 + item.variant) * 0.8, baseY + Math.sin(t * 1.7 + item.variant) * 0.25, home.z + Math.cos(t * 0.4 + item.variant) * 0.8);
        for (const w of wings) w.rotation.y = w.userData.side * (0.4 + Math.sin(t * 22 + item.variant) * 0.5);
        break;
      }
      case 'swim': {
        const a = flyA + t * flyW * 0.6;
        const r = Math.min(4, flyR * 0.3);
        const x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
        if (!swimmer || waterAt(world, x, z)) obj.position.set(x, baseY + Math.sin(t * 2 + item.variant) * 0.03, z);
        obj.rotation.y = Math.atan2(-Math.sin(a) * flyW, Math.cos(a) * flyW);
        break;
      }
      case 'flicker': {
        if (flame) {
          flame.scale.set(1 + Math.sin(t * 17) * 0.06, 1 + Math.sin(t * 11 + 1) * 0.16 + Math.sin(t * 23) * 0.08, 1 + Math.cos(t * 13) * 0.06);
          flame.rotation.y = t * 0.8;
        }
        const p = obj.userData.pointLight;
        if (p) p.intensity = (obj.userData.light.intensity * 4) * (0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29 + 2) * 0.07);
        break;
      }
      case 'bob':
        obj.position.y = baseY + Math.sin(t * 1.3 + item.variant) * 0.05;
        obj.rotation.z = Math.sin(t * 1.1 + item.variant) * 0.03;
        obj.rotation.x = Math.sin(t * 0.9 + item.variant) * 0.02;
        break;
      case 'sway':
        obj.rotation.z = Math.sin(t * 0.8 + item.variant) * 0.012;
        break;
      default:
        break;
    }
  };
}

// ---------- merging what never moves ----------

// Grouped by material and by which part of the world they're in, so whatever is behind
// you is skipped whole.
function merge(group) {
  const byMaterial = new Map();
  const where = new THREE.Vector3();
  group.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.color) return;
    o.getWorldPosition(where);
    const d = Math.hypot(where.x, where.z);
    const sector = Math.floor(((Math.atan2(where.z, where.x) + Math.PI) / (Math.PI * 2)) * 8) % 8;
    const ring = d < 22 ? 0 : d < 50 ? 1 : 2;
    const key = o.material.uuid + '/' + (d < 6 ? 'centre' : sector + '/' + ring);
    const entry = byMaterial.get(key) || { material: o.material, meshes: [] };
    entry.meshes.push(o);
    byMaterial.set(key, entry);
  });
  const out = [];
  for (const { material, meshes } of byMaterial.values()) {
    const parts = meshes.map(m => {
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      m.geometry.dispose();
      return g;
    });
    const g = joinGeometries(parts);
    for (const p of parts) p.dispose();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'place';
    out.push(mesh);
  }
  return out;
}
