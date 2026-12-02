// From scene to world: where things go, that the 3D world builds, and how fast.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sceneAt } from '../src/story.js';
import { layout, groundAt, waterAt, RADIUS } from '../src/layout.js';
import { KINDS } from '../src/lexicon.js';
import { makeModel } from '../web/render/models.js';
import { buildWorld } from '../web/render/world.js';

const root = new URL('..', import.meta.url);
const books = {};
const labels = [
  ...JSON.parse(readFileSync(new URL('data/labeled.json', root))).passages,
  ...JSON.parse(readFileSync(new URL('data/heldout.json', root))).passages,
];
const worlds = labels.map(l => {
  books[l.book] ||= JSON.parse(readFileSync(new URL(`books/${l.book}.json`, root)));
  const scene = sceneAt(books[l.book], l.at[0], l.at[1], books[l.book].profile);
  return { id: `${l.book} ${l.at.join('.')}`, scene, world: layout(scene) };
});

const LAND = new Set(['river', 'lake', 'sea', 'stream', 'pool', 'sand', 'snow', 'cliff', 'mountain', 'road', 'grass', 'moss', 'path', 'smoke', 'ditch', 'rope', 'gold', 'bones', 'window', 'door']);

test('same scene: the same world, to the last tree', () => {
  const { scene } = worlds[5];
  assert.deepEqual(layout(scene), layout(scene));
});

test('every thing the text names is placed, unless it is the land or the sky', () => {
  for (const { id, scene, world } of worlds) {
    for (const t of scene.things) {
      if (LAND.has(t.kind) || KINDS[t.kind]?.group === 'sky' || KINDS[t.kind]?.group === 'setting') continue;
      assert.ok(world.items.some(i => i.kind === t.kind), `${id}: ${t.kind} placed`);
    }
  }
});

test('nothing stands in the water unless it swims or floats, and nothing on top of you', () => {
  for (const { id, world } of worlds) {
    if (world.room) continue;
    for (const i of world.items) {
      if (i.air || i.onTop) continue;
      const habitat = KINDS[i.kind]?.habitat;
      if (habitat !== 'water' && !['reeds', 'bridge', 'island', 'waterfall'].includes(i.kind)) assert.ok(!waterAt(world, i.x, i.z), `${id}: ${i.kind} on dry land`);
      assert.ok(Math.hypot(i.x, i.z) > 2, `${id}: ${i.kind} not on the viewer`);
      assert.ok(Math.hypot(i.x, i.z) < RADIUS, `${id}: ${i.kind} inside the world`);
    }
  }
});

test("things on the ground stand on it, and big ones don't overlap", () => {
  for (const { id, world } of worlds) {
    if (world.room) continue;
    const ground = world.items.filter(i => !i.air && !i.onTop && !KINDS[i.kind]?.habitat);
    // reeds and bridges in water stand at the water's surface
    const floor = i => (waterAt(world, i.x, i.z) ? Math.max(0, groundAt(world, i.x, i.z)) : groundAt(world, i.x, i.z));
    for (const i of ground) assert.ok(Math.abs(i.y - floor(i)) < 0.05, `${id}: ${i.kind} on the ground`);
    const big = ground.filter(i => i.r >= 2);
    for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) {
      const d = Math.hypot(big[a].x - big[b].x, big[a].z - big[b].z);
      assert.ok(d >= (big[a].r + big[b].r) * 0.79, `${id}: ${big[a].kind} and ${big[b].kind} apart`);
    }
  }
});

test('indoors, everything is inside the walls', () => {
  for (const { id, world } of worlds) {
    if (!world.room) continue;
    for (const i of world.items) {
      assert.ok(Math.abs(i.x) <= world.room.width / 2 && Math.abs(i.z) <= world.room.depth / 2, `${id}: ${i.kind} inside`);
    }
  }
});

test('laying out a world takes under 50 ms', () => {
  let worst = 0;
  for (const { scene } of worlds) {
    const t0 = performance.now();
    layout(scene);
    worst = Math.max(worst, performance.now() - t0);
  }
  assert.ok(worst < 50, `worst ${worst.toFixed(1)} ms`);
});

test('every kind of thing has a model, and none fall back to a blob', () => {
  const world = { season: null, land: 'green', era: 'victorian', ground: 'grass', time: 'night', setting: 'forest' };
  for (const [kind, entry] of Object.entries(KINDS)) {
    if (['setting', 'sky'].includes(entry.group) || LAND.has(kind)) continue;
    for (const character of [false, true]) {
      const m = makeModel({ kind, height: entry.size ? entry.size[1] : 1, variant: 7, character: character && !!entry.talk, air: entry.habitat === 'air' }, world);
      assert.ok(!m.userData.fallback, `${kind} has a model`);
      let corners = 0;
      m.traverse(o => { if (o.geometry) corners += o.geometry.attributes.position?.count || 0; });
      assert.ok(corners > 0, `${kind} has something to draw`);
    }
  }
});

test('building any world takes under a second, and the same world builds the same', () => {
  let worst = 0;
  for (const { id, world } of worlds) {
    const t0 = performance.now();
    const view = buildWorld(world);
    worst = Math.max(worst, performance.now() - t0);
    assert.ok(view.scene.children.length > 3, `${id}: something built`);
    view.update(1 / 30, 1, { position: { x: 0, y: 1.6, z: 0 } });
    view.dispose();
  }
  assert.ok(worst < 1000, `worst ${worst.toFixed(0)} ms`);
  const count = w => { let n = 0; buildWorld(w).scene.traverse(o => { if (o.geometry) n += o.geometry.attributes.position.count; }); return n; };
  assert.equal(count(worlds[3].world), count(worlds[3].world));
});

test('the things from the text can be pointed at', () => {
  const { world } = worlds.find(w => w.id === 'willows 3.8');
  const view = buildWorld(world);
  const keys = view.pickables.map(o => o.userData.item.key);
  for (const k of ['fireplace', 'table', 'badger']) assert.ok(keys.includes(k), `${k} can be picked`);
});
