// The sky, the light and the air: colours by time of day and weather, the sun or the moon,
// stars, fog, and falling rain or snow.

import * as THREE from '../vendor/three.module.min.js';

// top of the sky, horizon, sunlight, sun strength, fill light from the sky, fill from the ground
const TIMES = {
  dawn: { top: '#6c86c4', horizon: '#f3c29a', sun: '#ffd2a0', sunPower: 1.4, sky: '#bcc8e8', ground: '#6a5a4a', fill: 0.75, sunAt: [0.75, 0.16, -0.2] },
  day: { top: '#4f86d6', horizon: '#c4dcef', sun: '#fff4dc', sunPower: 2.1, sky: '#d4e6ff', ground: '#6a6a4a', fill: 0.95, sunAt: [0.35, 0.78, 0.3] },
  evening: { top: '#36457e', horizon: '#ec9466', sun: '#ffaa6a', sunPower: 1.3, sky: '#9a8ab0', ground: '#5a4636', fill: 0.62, sunAt: [-0.8, 0.12, -0.35] },
  night: { top: '#060a1a', horizon: '#1c2846', sun: '#9fb4e6', sunPower: 0.55, sky: '#3a4a78', ground: '#14161e', fill: 0.42, sunAt: [-0.3, 0.6, -0.5] },
};

// how weather changes it: towards grey, how far you can see, and how much sun gets through
const WEATHER = {
  clear: { grey: 0, see: 1, sun: 1 },
  cloudy: { grey: 0.45, see: 0.8, sun: 0.55 },
  rain: { grey: 0.6, see: 0.5, sun: 0.4 },
  storm: { grey: 0.72, see: 0.4, sun: 0.3 },
  snow: { grey: 0.5, see: 0.45, sun: 0.5 },
  fog: { grey: 0.55, see: 0.18, sun: 0.45 },
};

export function skyLook(world) {
  const time = TIMES[world.time] || TIMES.day;
  const w = WEATHER[world.weather] || WEATHER.clear;
  const night = world.time === 'night';
  const grey = new THREE.Color(night ? '#202430' : world.weather === 'snow' ? '#c8ccd2' : '#8a9098');
  const top = new THREE.Color(time.top).lerp(grey, w.grey);
  const horizon = new THREE.Color(time.horizon).lerp(grey, w.grey * 0.8);
  if (world.weather === 'fog' && !night) horizon.lerp(new THREE.Color('#d6d8d8'), 0.5);
  let far = 240 * w.see;
  if (world.mist) far = Math.min(far, 90);
  if (world.room) far = 400;
  return {
    top, horizon,
    fog: { colour: horizon.clone(), near: Math.max(4, far * 0.12), far },
    sun: new THREE.Color(time.sun), sunPower: time.sunPower * w.sun,
    sky: new THREE.Color(time.sky).lerp(grey, w.grey * 0.6), ground: new THREE.Color(time.ground), fill: time.fill,
    sunAt: new THREE.Vector3(...time.sunAt).normalize(),
    night,
  };
}

export function makeSky(world, look, rng) {
  const group = new THREE.Group();
  group.name = 'sky';
  // the dome: a big sphere painted from the horizon up
  const dome = new THREE.SphereGeometry(450, 32, 16);
  const pos = dome.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 450;
    const t = Math.pow(Math.max(0, y), 0.55);
    c.copy(look.horizon).lerp(look.top, t);
    if (y < 0) c.copy(look.horizon).multiplyScalar(0.92);
    col.set([c.r, c.g, c.b], i * 3);
  }
  dome.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const domeMesh = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  // drawn after the land, so only the sky you can actually see gets painted
  domeMesh.renderOrder = 10;
  domeMesh.frustumCulled = false;
  group.add(domeMesh);

  // the sun or the moon, where the light comes from
  const overcast = ['rain', 'storm', 'fog', 'snow'].includes(world.weather);
  const where = look.sunAt.clone().multiplyScalar(400);
  if (!overcast && world.time !== 'night') {
    const sun = new THREE.Mesh(new THREE.CircleGeometry(world.time === 'day' ? 14 : 20, 24), new THREE.MeshBasicMaterial({ color: look.sun.clone().lerp(new THREE.Color('#ffffff'), 0.5), fog: false }));
    sun.position.copy(where);
    sun.lookAt(0, 0, 0);
    group.add(sun);
  }
  if (world.sky.moon && !overcast) {
    const moon = new THREE.Mesh(new THREE.CircleGeometry(11, 24), new THREE.MeshBasicMaterial({ color: '#eef0e6', fog: false }));
    moon.position.copy(world.time === 'night' ? where : new THREE.Vector3(-200, 220, -260));
    moon.lookAt(0, 0, 0);
    group.add(moon);
  }
  if (world.sky.stars) {
    const n = 900;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const y = 0.08 + rng() * 0.92;
      const r = Math.sqrt(1 - y * y);
      p.set([Math.cos(a) * r * 420, y * 420, Math.sin(a) * r * 420], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false })));
  }
  // a few soft clouds, more when it's cloudy
  const clouds = world.weather === 'cloudy' ? 18 : world.weather === 'clear' || world.time === 'night' ? 0 : overcast ? 0 : 7;
  if (clouds) {
    const cg = [];
    const mat = new THREE.MeshBasicMaterial({ color: look.horizon.clone().lerp(new THREE.Color('#ffffff'), 0.6), transparent: true, opacity: 0.85, fog: false, depthWrite: false });
    for (let i = 0; i < clouds; i++) {
      const cloud = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), mat);
        s.position.set((k - 2) * 9 + rng() * 4, rng() * 3, rng() * 6);
        s.scale.set(10 + rng() * 6, 4 + rng() * 2, 8);
        cloud.add(s);
      }
      const a = rng() * Math.PI * 2;
      const d = 180 + rng() * 150;
      cloud.position.set(Math.cos(a) * d, 90 + rng() * 60, Math.sin(a) * d);
      cloud.lookAt(0, cloud.position.y, 0);
      group.add(cloud);
      cg.push(cloud);
    }
    group.userData.clouds = cg;
  }
  return group;
}

export function makeLights(world, look) {
  const lights = new THREE.Group();
  const hemi = new THREE.HemisphereLight(look.sky, look.ground, look.fill * (world.room ? 0.55 : 1));
  lights.add(hemi);
  const sun = new THREE.DirectionalLight(look.sun, look.sunPower * (world.room ? 0.35 : 1));
  sun.position.copy(look.sunAt).multiplyScalar(100);
  lights.add(sun);
  if (world.room) {
    // daylight falling in through the windows
    const win = world.room.windows[0];
    if (win && world.time !== 'night') {
      const d = new THREE.DirectionalLight(look.sun, 0.8 * (WEATHER[world.weather]?.sun ?? 1));
      d.position.set(win.wall === 'left' ? -20 : 20, 12, win.at);
      lights.add(d);
    }
    lights.add(new THREE.AmbientLight('#ffe8d0', world.time === 'night' ? 0.9 : 1.3));
  }
  return { group: lights, hemi, sun };
}

// Rain, snow, or nothing: particles that fall around the viewer.
export function makeWeather(world, rng) {
  if (world.room) return null;
  const kind = world.weather === 'snow' ? 'snow' : world.weather === 'rain' || world.weather === 'storm' ? 'rain' : null;
  if (!kind) return null;
  const n = kind === 'rain' ? 1800 : 1400;
  const box = 40;
  const top = 26;
  const p = new Float32Array(n * (kind === 'rain' ? 6 : 3));
  const drift = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * box, y = rng() * top, z = (rng() - 0.5) * box;
    drift[i] = rng();
    if (kind === 'rain') p.set([x, y, z, x + 0.05, y - 0.7, z], i * 6);
    else p.set([x, y, z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const obj = kind === 'rain'
    ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b8c4d0', transparent: true, opacity: 0.45 }))
    : new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, transparent: true, opacity: 0.9 }));
  obj.frustumCulled = false;
  const speed = kind === 'rain' ? 22 : 1.4;
  obj.userData.update = (dt, t, camera) => {
    const a = g.attributes.position.array;
    const stride = kind === 'rain' ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const o = i * stride;
      let y = a[o + 1] - speed * dt * (0.8 + drift[i] * 0.4);
      let x = a[o], z = a[o + 2];
      if (kind === 'snow') { x += Math.sin(t * 0.7 + i) * dt * 0.4; z += Math.cos(t * 0.5 + i * 1.3) * dt * 0.3; }
      if (y < camera.position.y - 4) {
        y += top;
        // keep the fall centred on whoever is watching
        x = camera.position.x + (drift[i] - 0.5) * box;
        z = camera.position.z + ((i * 0.618) % 1 - 0.5) * box;
      }
      a[o] = x; a[o + 1] = y; a[o + 2] = z;
      if (kind === 'rain') { a[o + 3] = x + 0.05; a[o + 4] = y - 0.7; a[o + 5] = z; }
    }
    g.attributes.position.needsUpdate = true;
  };
  return obj;
}
