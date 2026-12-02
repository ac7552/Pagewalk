// From a scene (what the reader found) to a world you can stand in: the lie of the land,
// water, a room if we're indoors, and every thing given a place, a size and a way to move.
// The same scene and answers always give the same world.
//
//   const world = layout(scene)
//   groundAt(world, x, z), waterAt(world, x, z)

import { KINDS, isA } from './lexicon.js';
import { hash, stream } from './random.js';
import { fbm, smoothstep } from './noise.js';
import { profileKey, treeFor, has } from './profile.js';

export const RADIUS = 95; // how far the world goes

// Hills: how rolling the ground is, by place.
const RELIEF = {
  jungle: 1.5, forest: 1.8, clearing: 1.2, meadow: 1.2, field: 0.9, plain: 2.2, riverbank: 1, river: 1.2, lake: 1.2,
  swamp: 0.4, desert: 3.2, cliff: 2, cave: 1, hills: 7, mountain: 9, sea: 0.8, beach: 0.8, garden: 0.4, road: 1,
  street: 0.3, village: 0.6, camp: 1.2,
};

const GROUND = {
  jungle: 'jungle', forest: 'forest', clearing: 'grass', meadow: 'meadow', field: 'field', plain: 'grass', riverbank: 'grass',
  river: 'grass', lake: 'grass', swamp: 'mud', desert: 'sand', cliff: 'grass', cave: 'rock', hills: 'grass',
  mountain: 'rock', sea: 'sand', beach: 'sand', garden: 'lawn', road: 'grass', street: 'grass', village: 'grass', camp: 'forest',
};

// How much room a thing takes on the ground, in metres.
const FOOTPRINT = {
  tree: 2, oak: 3, elm: 3, birch: 1.6, willow: 2.6, pine: 2, palm: 1.6, 'tree-fern': 1.4, bamboo: 0.6, fern: 0.6, bush: 1.1,
  hedge: 0.8, reeds: 0.5, flowers: 0.3, vine: 0.6, mushroom: 0.2, log: 1.5, rock: 1, hill: 12, cottage: 6, house: 8,
  castle: 18, palace: 26, tower: 5, church: 9, barn: 7, tent: 2.2, statue: 1, fountain: 2.5, well: 1.2, ruins: 6,
  table: 1.3, chair: 0.6, bench: 1.1, bed: 1.4, shelf: 0.8, fireplace: 1.2, fire: 0.9, boat: 2, canoe: 2.4, ship: 10,
  cart: 2.4, carriage: 2.4, car: 2.4, horse: 1.3, cow: 1.3, elephant: 2.5, dinosaur: 3, iguanodon: 3.5, stegosaurus: 4,
  sauropod: 7, plesiosaur: 3, ogre: 1.6, dragon: 4, gate: 1.2, fence: 1, wall: 1, bridge: 3, island: 5, waterfall: 4,
};
const footprint = kind => FOOTPRINT[kind] ?? Math.max(0.35, (KINDS[kind]?.size?.[1] || 1) * 0.3);

// How many of a thing to draw at most.
const CAP = { tree: 40, bush: 30, reeds: 40, flowers: 40, fern: 30, bamboo: 30, bird: 12, pterodactyl: 18, fish: 12, insect: 20, fairy: 16, rock: 16, person: 6, man: 6, woman: 6, child: 4, goblin: 10, sheep: 12, cow: 8 };

// Talking animals are drawn bigger than life, about the height of a child's knee to waist.
const TALKING_HEIGHT = { mole: 0.55, rat: 0.6, toad: 0.55, badger: 0.85, otter: 0.7, hedgehog: 0.4, rabbit: 0.55, weasel: 0.55, squirrel: 0.45, fox: 0.8, mouse: 0.35 };

export function layout(scene, opts = {}) {
  const seed = hash(scene.text || '', profileKey(scene.profile), scene.setting, opts.salt || 0);
  const rng = stream(seed);
  const setting = scene.setting;
  const profile = scene.profile;
  const talking = has(profile, 'talking');

  const world = {
    seed,
    setting,
    indoor: scene.indoor,
    time: scene.time,
    weather: scene.weather,
    season: scene.season || (scene.weather === 'snow' ? 'winter' : null),
    land: profile.land,
    era: profile.era,
    relief: RELIEF[setting] ?? 1,
    ground: GROUND[setting] || 'grass',
    water: null,
    cliff: null,
    mountains: false,
    road: null,
    room: null,
    items: [],
    sky: {
      time: scene.time,
      weather: scene.weather,
      moon: scene.time === 'night' || scene.things.some(t => t.kind === 'moon'),
      stars: scene.time === 'night' && !['rain', 'storm', 'fog', 'cloudy'].includes(scene.weather),
    },
    eye: talking ? 0.8 : 1.6,
  };
  if (world.season === 'winter' && scene.weather === 'snow') world.ground = 'snow';

  const kinds = new Set(scene.things.map(t => t.kind));
  const hasKind = k => scene.things.some(t => isA(t.kind, k));

  // water and the shape of the land
  if (!scene.indoor) {
    if (setting === 'river' || (setting === 'riverbank' && hasKind('boat'))) world.water = { type: 'river', axis: 'z', center: 0, width: 14 };
    else if (setting === 'riverbank' || kinds.has('river')) world.water = { type: 'river', axis: 'x', center: -13, width: 12 };
    else if (setting === 'lake' || kinds.has('lake')) world.water = { type: 'lake', cx: 0, cz: -46, r: 30 };
    else if (setting === 'sea' || setting === 'beach' || kinds.has('sea')) world.water = { type: 'sea', edge: -24 };
    else if (kinds.has('stream')) world.water = { type: 'stream', axis: 'x', center: -7, width: 2.6 };
    if (setting === 'swamp' || kinds.has('pool')) {
      const pools = [];
      const n = setting === 'swamp' ? 7 : 3;
      for (let i = 0; i < n * 4 && pools.length < n; i++) {
        const a = rng.range(-1.2, 1.2) - Math.PI / 2;
        const d = rng.range(7, 40);
        const p = { x: Math.cos(a) * d, z: Math.sin(a) * d, r: rng.range(2.5, 7) };
        if (!pools.some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r + 2)) pools.push(p);
      }
      world.pools = pools;
    }
    if (setting === 'cliff' || kinds.has('cliff')) world.cliff = { z: setting === 'cliff' ? -48 : -70, height: setting === 'cliff' ? 46 : 38 };
    if (setting === 'mountain' || kinds.has('mountain')) world.mountains = true;
    if (['road', 'street', 'village'].includes(setting) || kinds.has('road')) world.road = { width: setting === 'road' ? 4.5 : 6 };
  }

  const placed = world.items;
  const ground = (x, z) => groundAt(world, x, z);

  const free = (x, z, r, kind) => {
    if (Math.hypot(x, z) < 2.2 + r * 0.5) return false; // not on top of the viewer
    if (Math.hypot(x, z) > RADIUS - 4) return false;
    const habitat = KINDS[kind]?.habitat;
    const wet = waterAt(world, x, z);
    if (habitat === 'water' ? !wet : wet && !['reeds', 'bridge', 'island', 'waterfall'].includes(kind) && habitat !== 'air') return false;
    if (world.road && Math.abs(x) < world.road.width / 2 + r * 0.6 && !['cart', 'carriage', 'car', 'horse', 'person', 'man', 'woman', 'child', 'dog'].includes(kind) && !TALKING_HEIGHT[kind] && kind !== 'lamp') return false;
    if (world.cliff && z < world.cliff.z + 3) return false;
    for (const p of placed) {
      if (p.air || p.onTop) continue;
      if (Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.8) return false;
    }
    return true;
  };

  const heightOf = (thing, kind) => {
    const entry = KINDS[kind] || {};
    const [lo, hi] = entry.size || [1, 1];
    let h = lo + (hi - lo) * rng();
    if (talking && TALKING_HEIGHT[kind]) h = TALKING_HEIGHT[kind] * rng.range(0.92, 1.08);
    return h * Math.min(1.8, Math.max(0.45, thing.size || 1));
  };

  // Where to try: a ring of distances, mostly in front of us.
  const spot = (region) => {
    const a = region.angle ?? (region.around ? rng.range(-Math.PI, Math.PI) : (region.center || 0) + rng.range(-region.spread, region.spread));
    const d = rng.range(region.min, region.max);
    const heading = -Math.PI / 2 + a; // straight ahead is -z
    return [Math.cos(heading) * d, Math.sin(heading) * d];
  };

  const put = (thing, kind, region, extra = {}) => {
    const r = footprint(kind) * Math.min(1.6, Math.max(0.6, thing.size || 1));
    const entry = KINDS[kind] || {};
    const air = entry.habitat === 'air' || extra.air;
    for (let tries = 0; tries < 60; tries++) {
      let x, z;
      if (region.near) {
        const a = rng.range(0, Math.PI * 2);
        const d = rng.range(region.near.r * 0.5, region.near.r + 1.5 + tries * 0.15);
        x = region.near.x + Math.cos(a) * d;
        z = region.near.z + Math.sin(a) * d;
      } else {
        [x, z] = spot({ ...region, max: region.max + tries * 0.4 });
      }
      if (!air && !free(x, z, r, kind)) continue;
      if (air && Math.hypot(x, z) < 3) continue;
      const height = extra.height ?? heightOf(thing, kind);
      const wet = waterAt(world, x, z);
      const baseY = wet && entry.habitat === 'water' ? (kind === 'fish' ? -0.6 : 0) : Math.max(ground(x, z), wet ? 0 : -Infinity);
      const item = {
        key: thing.key || thing.name || kind,
        kind,
        x, z,
        y: air ? baseY + (extra.flyHeight ?? rng.range(4, 14)) : baseY,
        r,
        height,
        rotY: extra.rotY ?? rng.range(0, Math.PI * 2),
        colour: thing.colour || null,
        character: talking && !!entry.talk,
        air,
        here: !!thing.here,
        label: thing.words || null,
        why: thing.why || null,
        name: thing.name || null,
        guessed: !!thing.guessed,
        fromText: !!thing.fromText,
        variant: rng.int(0, 1000),
      };
      placed.push(item);
      return item;
    }
    return null;
  };

  if (scene.indoor) {
    layoutRoom(world, scene, rng, put, talking);
  } else {
    layoutOutdoors(world, scene, rng, put, kinds, talking);
  }

  // the camera: where we stand
  world.camera = { x: 0, y: groundAt(world, 0, 0) + world.eye, z: 0, look: [0, groundAt(world, 0, -12) + world.eye * 0.8, -12] };
  if (world.water && world.water.type === 'river' && world.water.axis === 'z') world.camera.y = 0.5 + world.eye * 0.75;
  if (world.room) world.camera = { x: 0, y: world.eye, z: world.room.depth / 2 - 1.2, look: [0, world.eye * 0.85, -world.room.depth / 2] };
  return world;
}

function layoutOutdoors(world, scene, rng, put, kinds, talking) {
  const setting = world.setting;
  const things = [...scene.things].sort((a, b) => (b.here - a.here) || order(a.kind) - order(b.kind));
  const at = new Map(); // key -> placed item, for "near the fire"

  for (const t of things) {
    const entry = KINDS[t.kind];
    if (!entry || ['sky'].includes(entry.group)) continue;
    if (['river', 'lake', 'sea', 'stream', 'pool', 'sand', 'snow', 'cliff', 'mountain', 'road', 'grass', 'moss', 'path', 'smoke', 'ditch', 'rope', 'gold', 'bones'].includes(t.kind)) {
      if (t.kind === 'smoke') world.smoke = true;
      if (t.kind === 'path') world.path = true;
      continue;
    }
    const cap = CAP[t.kind] ?? (entry.group === 'plant' ? 20 : 8);
    const count = Math.min(t.count || 1, cap);
    let region = regionFor(t, entry, world);
    const target = t.relation && t.relation.target !== 'viewer' ? at.get(t.relation.targetName || t.relation.target) : null;
    let group = null;
    for (let i = 0; i < count; i++) {
      let r = region;
      if (target) r = { near: { x: target.x, z: target.z, r: target.r + 1.2 } };
      else if (group && count > 1 && entry.group !== 'plant') r = { near: { x: group.x, z: group.z, r: 2 + count * 0.35 } };
      const flyHeight = t.kind === 'fairy' ? rng.range(0.6, 2.2) : t.kind === 'insect' ? rng.range(0.4, 2) : undefined;
      const item = put({ ...t, key: t.name || t.kind, fromText: true }, t.kind, r, { flyHeight });
      if (item && t.relation?.rel === 'on' && target) { item.y = target.y + target.height * 0.9; item.onTop = true; }
      if (item && !group) group = item;
    }
    if (group) at.set(t.name || t.kind, group);
  }

  // the place itself: trees, grass, reeds, houses
  fill(world, scene, rng, put, kinds);
}

// Big things first, so small ones fit around them.
function order(kind) {
  const g = KINDS[kind]?.group;
  return { structure: 0, vehicle: 1, feature: 2, plant: 5, dino: 3, magic: 3, creature: 4, person: 4, object: 6 }[g] ?? 7;
}

function regionFor(t, entry, world) {
  if (t.far) return { spread: 0.9, min: 45, max: 75 };
  if (t.relation?.target === 'viewer') {
    if (t.relation.rel === 'behind') return { center: Math.PI, spread: 0.6, min: 6, max: 16 };
    return { spread: 0.5, min: 3, max: 9 };
  }
  const g = entry.group;
  const big = (entry.size?.[1] || 1) > 4;
  if (g === 'structure') return { spread: 0.7, min: big ? 22 : 10, max: big ? 45 : 26 };
  if (g === 'vehicle') {
    if (world.water && entry.habitat === 'water') return { spread: 0.9, min: 3, max: 16 };
    return { spread: 0.6, min: 5, max: 16 };
  }
  if (g === 'plant') return { spread: 1.3, min: 4, max: 28 };
  if (g === 'person' || g === 'creature' || g === 'magic' || g === 'dino') {
    if (entry.habitat === 'water') return { spread: 1, min: 4, max: 24 };
    const size = entry.size?.[1] || 1;
    return { spread: 0.7, min: Math.min(14, 3 + size * 1.4), max: Math.min(40, 9 + size * 3) };
  }
  if (g === 'object') return { spread: 0.6, min: 3, max: 9 };
  return { spread: 0.9, min: 5, max: 24 };
}

function fill(world, scene, rng, put, kinds) {
  const s = world.setting;
  const land = world.land;
  const tree = () => treeFor(land, rng);
  const add = (kind, n, region) => { for (let i = 0; i < n; i++) put({ kind, size: 1 }, kind, region); };
  const many = k => scene.things.some(t => t.kind === k);

  if (world.road) {
    // houses along the street
    if (s === 'street' || s === 'village') {
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1;
        const z = -6 - Math.floor(i / 2) * 13 - rng.range(0, 3);
        put({ kind: 'cottage', size: 1 }, rng.chance(0.4) ? 'house' : 'cottage', { near: { x: side * (world.road.width / 2 + 6), z, r: 1 } }, { rotY: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      }
      if (world.era !== 'old') for (let i = 0; i < 4; i++) put({ kind: 'lamp' }, 'lamp', { near: { x: (i % 2 ? 1 : -1) * (world.road.width / 2 + 0.6), z: -5 - i * 9, r: 0.2 } }, { height: 3.4 });
    } else {
      add('hedge', 8, { spread: 1.4, min: 5, max: 30 });
      add(tree(), 10, { around: true, min: 12, max: 60 });
    }
  }

  switch (s) {
    case 'forest':
    case 'camp':
      add(tree(), 46, { around: true, min: 5, max: 60 });
      add('bush', 18, { around: true, min: 4, max: 30 });
      add('fern', 22, { around: true, min: 3, max: 25 });
      break;
    case 'jungle':
      add('palm', 18, { around: true, min: 5, max: 55 });
      add('elm', 16, { around: true, min: 7, max: 60 });
      add('tree-fern', 14, { around: true, min: 4, max: 35 });
      add('vine', 8, { around: true, min: 5, max: 30 });
      add('bush', 24, { around: true, min: 3, max: 30 });
      add('fern', 26, { around: true, min: 3, max: 25 });
      break;
    case 'clearing':
      for (let i = 0; i < 44; i++) put({ kind: 'tree' }, land === 'jungle' && rng.chance(0.5) ? 'palm' : tree(), { around: true, min: 17, max: 55 });
      add('bush', 16, { around: true, min: 13, max: 22 });
      add('fern', 12, { around: true, min: 10, max: 22 });
      add('flowers', 10, { around: true, min: 4, max: 16 });
      break;
    case 'meadow':
    case 'field':
    case 'plain':
      add('flowers', s === 'meadow' ? 34 : 8, { around: true, min: 3, max: 35 });
      add(s === 'plain' && land === 'jungle' ? 'tree-fern' : tree(), s === 'plain' ? 14 : 7, { around: true, min: 20, max: 80 });
      if (s !== 'plain') add('hedge', s === 'field' ? 10 : 4, { around: true, min: 14, max: 50 });
      add('bush', 8, { around: true, min: 10, max: 50 });
      break;
    case 'riverbank':
    case 'river':
    case 'lake':
      add('reeds', 34, { around: true, min: 3, max: 40 });
      add(land === 'jungle' ? 'palm' : land === 'green' ? 'willow' : tree(), 8, { around: true, min: 8, max: 45 });
      add(tree(), s === 'river' ? 30 : 16, { around: true, min: 10, max: 70 });
      add('bush', 16, { around: true, min: 5, max: 40 });
      if (s === 'riverbank') add('flowers', 12, { spread: 1.4, min: 3, max: 12 });
      break;
    case 'swamp':
      add('reeds', 40, { around: true, min: 3, max: 40 });
      add('log', 3, { around: true, min: 6, max: 25 });
      add(tree(), 10, { around: true, min: 14, max: 60 });
      add('rock', 8, { around: true, min: 5, max: 30 });
      world.mist = true;
      break;
    case 'desert':
      add('rock', 18, { around: true, min: 5, max: 70 });
      add('bush', 6, { around: true, min: 8, max: 50 });
      break;
    case 'cliff':
      add('rock', 16, { spread: 1.2, min: 6, max: 40 });
      add(land === 'jungle' ? 'palm' : tree(), 14, { around: true, min: 10, max: 50 });
      add('bush', 14, { around: true, min: 4, max: 30 });
      break;
    case 'hills':
    case 'mountain':
      add(tree(), 16, { around: true, min: 10, max: 75 });
      add('rock', 12, { around: true, min: 5, max: 60 });
      add('bush', 10, { around: true, min: 5, max: 40 });
      break;
    case 'beach':
    case 'sea':
      add('rock', 8, { spread: 1.3, min: 6, max: 30 });
      if (land === 'jungle') add('palm', 8, { angle: Math.PI, min: 8, max: 30 });
      break;
    case 'garden':
      add('flowers', 40, { around: true, min: 3, max: 28 });
      add('hedge', 6, { around: true, min: 10, max: 30 });
      add(tree(), 6, { around: true, min: 14, max: 45 });
      add('bush', 10, { around: true, min: 6, max: 30 });
      break;
    case 'road':
      break;
    case 'street':
    case 'village':
      add(tree(), 6, { around: true, min: 20, max: 60 });
      break;
    default:
      add(tree(), 10, { around: true, min: 10, max: 60 });
  }
  if (world.water && world.water.type !== 'sea' && !many('reeds') && s !== 'swamp') add('reeds', 10, { spread: 1.4, min: 4, max: 20 });
  if (world.pools) add('reeds', 14, { spread: 1.4, min: 4, max: 36 });
}

// A room, a hall, or a burrow: furniture against the walls, people where people sit.
function layoutRoom(world, scene, rng, put, talking) {
  const s = world.setting;
  const dims = s === 'hall' ? { width: 12, depth: 18, height: 5.5 } : s === 'burrow' ? { width: 8, depth: 9, height: 2.9 } : { width: 7, depth: 8, height: 3.1 };
  const room = { ...dims, kind: s, windows: [], doors: [] };
  world.room = room;
  world.eye = talking ? 0.8 : 1.6;
  const W = dims.width / 2;
  const D = dims.depth / 2;
  const items = world.items;
  const add = (kind, x, z, extra = {}) => {
    const entry = KINDS[kind] || {};
    const [lo, hi] = entry.size || [1, 1];
    const height = extra.height ?? (talking && TALKING_HEIGHT[kind] ? TALKING_HEIGHT[kind] : (lo + hi) / 2);
    const item = { kind, x, z, y: extra.y ?? 0, r: footprint(kind), height, rotY: extra.rotY ?? 0, colour: extra.colour || null, character: talking && !!entry.talk,
      here: !!extra.here, label: extra.label || null, why: extra.why || null, name: extra.name || null, variant: rng.int(0, 1000), key: extra.key || kind, air: entry.habitat === 'air', fromText: !!extra.fromText };
    items.push(item);
    return item;
  };
  const thing = k => scene.things.find(t => t.kind === k);
  const things = scene.things.filter(t => KINDS[t.kind] && KINDS[t.kind].group !== 'sky');
  const meta = t => ({ here: t.here, label: t.words, why: t.why, name: t.name, colour: t.colour, key: t.name || t.kind, fromText: true });

  // walls first: windows, door, fireplace
  const fire = thing('fire');
  const hearth = thing('fireplace') || (fire ? { kind: 'fireplace', here: fire.here } : null);
  let fireplace = null;
  if (hearth) {
    fireplace = add('fireplace', 0, -D + 0.45, meta(hearth));
    if (fire) add('fire', 0, -D + 0.55, { ...meta(fire), height: 0.6 });
  }
  const win = thing('window');
  if (s !== 'burrow' || win) {
    room.windows.push({ wall: 'left', at: -D * 0.3, width: 1.4, height: 1.6 });
    if (win && (win.count || 1) > 1) room.windows.push({ wall: 'right', at: -D * 0.45, width: 1.4, height: 1.6 });
  }
  room.doors.push({ wall: 'right', at: D * 0.45 });
  // the door and windows are part of the walls; these mark them so the page can point at them
  if (thing('door')) items.push({ kind: 'door-marker', key: 'door', x: W - 0.05, z: D * 0.45, y: 1, r: 0.6, height: 2, here: thing('door').here, label: thing('door').words, why: thing('door').why, hidden: true, fromText: true });
  if (win) items.push({ kind: 'window-marker', key: 'window', x: -W + 0.05, z: -D * 0.3, y: 1.6, r: 0.8, height: 1.6, here: win.here, label: win.words, why: win.why, hidden: true, fromText: true });

  // the middle of the room
  const tbl = thing('table');
  let table = null;
  if (tbl || things.some(t => ['plate', 'bowl', 'cup', 'bottle', 'book', 'basket'].includes(t.kind))) table = add('table', 0, -0.6, tbl ? meta(tbl) : {});
  if (thing('rug')) add('rug', 0, 0.2, { ...meta(thing('rug')), height: 0.01 });
  const chairs = thing('chair');
  if (chairs) {
    const n = Math.min(chairs.count || 2, 4);
    const seats = table ? [[-1.4, -0.6, Math.PI / 2], [1.4, -0.6, -Math.PI / 2], [0, -2.0, 0], [0, 0.8, Math.PI]] : [[-W + 1, -D + 2, Math.PI / 3], [W - 1, -D + 2, -Math.PI / 3], [-W + 1, 0, Math.PI / 2], [W - 1, 0, -Math.PI / 2]];
    for (let i = 0; i < n; i++) add('chair', seats[i][0], seats[i][1], { ...meta(chairs), rotY: seats[i][2] });
  }
  const bench = thing('bench');
  if (bench) {
    if (table) { add('bench', 0, -1.55, { ...meta(bench), rotY: 0 }); add('bench', 0, 0.35, { ...meta(bench), rotY: Math.PI }); }
    else add('bench', -W + 0.7, 0, { ...meta(bench), rotY: Math.PI / 2 });
  }
  if (thing('bed')) add('bed', W - 1.1, -D + 1.6, { ...meta(thing('bed')), rotY: -Math.PI / 2 });
  const shelf = thing('shelf');
  if (shelf) {
    add('shelf', -W + 0.35, -D + 2.2, { ...meta(shelf), rotY: Math.PI / 2 });
    if ((shelf.count || 1) > 1) add('shelf', W - 0.35, -D + 3.6, { ...meta(shelf), rotY: -Math.PI / 2 });
  }
  if (thing('picture')) {
    const n = Math.min(thing('picture').count || 2, 6);
    for (let i = 0; i < n; i++) {
      const wall = i % 2 ? 1 : -1;
      add('picture', wall * (W - 0.04), -D + 1.4 + Math.floor(i / 2) * 1.8, { ...meta(thing('picture')), y: 1.6, rotY: wall > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }
  for (const k of ['mirror', 'clock', 'basin', 'curtain']) {
    if (!thing(k)) continue;
    if (k === 'mirror') add(k, -W + 0.04, D * 0.1, { ...meta(thing(k)), y: 1.2, rotY: Math.PI / 2 });
    if (k === 'clock') add(k, W - 0.4, -D + 0.4, { ...meta(thing(k)), rotY: -Math.PI / 4 });
    if (k === 'basin') add(k, -W + 0.6, -D + 0.6, { ...meta(thing(k)), rotY: Math.PI / 4 });
    if (k === 'curtain') add(k, -W + 0.08, -D * 0.3, { ...meta(thing(k)), rotY: Math.PI / 2 });
  }
  if (thing('lamp')) {
    if (table) add('lamp', 0.5, -0.8, { ...meta(thing('lamp')), y: 0.78, height: 0.45 });
    else add('lamp', -W + 0.5, -D + 0.5, { ...meta(thing('lamp')), height: 1.6 });
  }
  // small things on the table
  const onTable = ['plate', 'bowl', 'cup', 'bottle', 'book', 'basket'];
  let slot = 0;
  for (const t of things.filter(x => onTable.includes(x.kind))) {
    const n = Math.min(t.count || 1, 6);
    for (let i = 0; i < n; i++, slot++) add(t.kind, -0.9 + (slot % 6) * 0.36, -0.85 + Math.floor(slot / 6) * 0.5, { ...meta(t), y: table ? 0.78 : 0 });
  }
  // anything else that grew or wandered in: the stream across the carpet, the tree in the corner
  const handled = new Set(['fire', 'fireplace', 'window', 'door', 'table', 'rug', 'chair', 'bench', 'bed', 'shelf', 'picture', 'mirror', 'clock', 'basin', 'curtain', 'lamp', ...onTable]);
  if (thing('stream') || thing('river')) room.stream = true;
  let free = 0;
  const spots = [[-W + 1.2, -0.2], [W - 1.2, 0.4], [-1.6, 1.6], [1.6, 1.8], [-W + 1.3, D - 1.6], [W - 1.6, -D + 3.2], [0, 2.4], [-2.4, -D + 1.4]];
  for (const t of things) {
    if (handled.has(t.kind) || ['stream', 'river', 'snow', 'grass', 'moss', 'smoke', 'gold', 'rope'].includes(t.kind)) continue;
    const entry = KINDS[t.kind];
    const n = Math.min(t.count || 1, entry.group === 'plant' ? 6 : 4);
    for (let i = 0; i < n; i++) {
      const [sx, sz] = spots[free++ % spots.length];
      const nearTable = table && (entry.group === 'person' || entry.talk || entry.group === 'creature');
      const x = nearTable && i < 2 ? (i ? 0.7 : -0.7) * 1 : sx + rng.range(-0.3, 0.3);
      const z = nearTable && i < 2 ? (t.relation?.rel === 'on' ? -1.55 : 0.9) : sz + rng.range(-0.3, 0.3);
      const y = t.relation?.rel === 'on' && bench && nearTable ? 0.45 : 0;
      const air = entry.habitat === 'air';
      add(t.kind, x, z, { ...meta(t), y: air ? rng.range(1.2, dims.height - 0.5) : y, rotY: Math.atan2(-x, -z + 0.6) + Math.PI });
    }
  }
}

// Height of the ground (or the bed under water) at x, z.
export function groundAt(world, x, z) {
  if (world.room) return 0;
  const d = Math.hypot(x, z);
  let h = world.relief * fbm(world.seed, x / 38, z / 38, 4) * smoothstep(3, 26, d);
  if (world.mountains) h += smoothstep(55, 95, d) * 35 * (0.6 + 0.4 * fbm(world.seed + 9, x / 20, z / 20, 3));
  if (world.cliff && z < world.cliff.z) h = world.cliff.height + fbm(world.seed + 3, x / 15, 0, 3) * 4;
  else if (world.cliff) h += smoothstep(world.cliff.z + 12, world.cliff.z, z) * 3;
  const w = waterDepth(world, x, z);
  if (w > 0) return Math.min(h, -0.15) - w;
  // banks slope down to the water
  const edge = waterEdge(world, x, z);
  if (edge !== null) h = Math.min(h, 0.15 + Math.max(0, edge) * 0.35 + Math.max(0, h) * smoothstep(0, 10, edge));
  if (world.road && Math.abs(x) < world.road.width / 2 + 1) h *= 0.3;
  return h;
}

// Distance from the nearest water's edge (negative inside water), or null if there's none nearby.
function waterEdge(world, x, z) {
  const w = world.water;
  let e = null;
  const take = v => { e = e === null ? v : Math.min(e, v); };
  if (w) {
    if (w.type === 'river' || w.type === 'stream') {
      const wobble = Math.sin((w.axis === 'z' ? z : x) / 13 + world.seed % 7) * (w.type === 'stream' ? 1.5 : 3);
      const off = w.axis === 'z' ? Math.abs(x - w.center - wobble) : Math.abs(z - w.center - wobble);
      take(off - w.width / 2);
    } else if (w.type === 'lake') take(Math.hypot(x - w.cx, (z - w.cz) * 1.4) - w.r);
    else if (w.type === 'sea') take(-(w.edge - z) + fbm(world.seed, x / 30, 0, 2) * 3);
  }
  for (const p of world.pools || []) take(Math.hypot(x - p.x, z - p.z) - p.r);
  return e;
}

function waterDepth(world, x, z) {
  const e = waterEdge(world, x, z);
  return e !== null && e < 0 ? Math.min(2.5, -e * 0.4) : 0;
}

export function waterAt(world, x, z) {
  const e = waterEdge(world, x, z);
  return e !== null && e < 0;
}
