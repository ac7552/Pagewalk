// Looking and walking: drag to look, WASD or arrows to walk, wheel or pinch to zoom.
// Everything eases toward where you asked it to go, so nothing jumps.

import * as THREE from '../vendor/three.module.min.js';
import { groundAt, waterAt, RADIUS } from '../../src/layout.js';

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export class Controls {
  constructor(camera, dom, world) {
    this.camera = camera;
    this.dom = dom;
    this.world = world;
    this.keys = new Set();
    this.pos = new THREE.Vector3(world.camera.x, world.camera.y, world.camera.z);
    const look = new THREE.Vector3(...world.camera.look).sub(this.pos);
    this.yaw = Math.atan2(-look.x, -look.z);
    this.pitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
    this.want = { yaw: this.yaw, pitch: this.pitch, fov: 62 };
    this.fov = 62;
    this.vel = new THREE.Vector3();
    this.glide = null;
    this.enabled = true;
    this.afloat = !world.room && waterAt(world, this.pos.x, this.pos.z);
    // big solid things you can't walk through
    this.solid = world.items.filter(i => !i.air && !i.hidden && i.r > 0.5 && !['rug', 'flowers', 'reeds', 'fern', 'grass', 'boat', 'canoe'].includes(i.kind) && i.y < groundAt(world, i.x, i.z) + 1);
    this.listen();
    this.apply();
  }

  listen() {
    const dom = this.dom;
    let drag = null;
    const pointers = new Map();
    let pinch = null;
    dom.addEventListener('pointerdown', e => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dom.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: this.want.fov };
        drag = null;
      } else drag = { x: e.clientX, y: e.clientY, moved: 0 };
      if (this.glide && this.glide.skippable) this.glide.t = this.glide.duration;
    });
    dom.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.want.fov = THREE.MathUtils.clamp(pinch.fov * pinch.d / Math.max(1, d), 28, 78);
        return;
      }
      if (!drag || !this.enabled) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX; drag.y = e.clientY;
      const k = 0.0042 * (this.fov / 62);
      this.want.yaw += dx * k;
      this.want.pitch = THREE.MathUtils.clamp(this.want.pitch + dy * k, -1.35, 1.35);
    });
    const up = e => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (drag && drag.moved < 6 && this.onClick) this.onClick(e);
      drag = null;
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', up);
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      this.want.fov = THREE.MathUtils.clamp(this.want.fov * Math.exp(e.deltaY * 0.0012), 28, 78);
    }, { passive: false });
    dom.addEventListener('dblclick', e => this.onDoubleClick && this.onDoubleClick(e));
    window.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      this.keys.add(e.code);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.want.fov = Math.max(28, this.want.fov - 6);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.want.fov = Math.min(78, this.want.fov + 6);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  // The camera flies in from above and behind, down to where you stand.
  enter(duration = 2.2) {
    const end = this.pos.clone();
    const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const start = this.world.room
      ? end.clone().add(new THREE.Vector3(0, -this.world.eye * 0.4, 0)).addScaledVector(back, -0.6)
      : end.clone().add(new THREE.Vector3(0, 16, 0)).addScaledVector(back, 18);
    this.glide = { from: start, to: end, fromPitch: this.world.room ? this.pitch : -0.55, toPitch: this.pitch, t: 0, duration, skippable: true, fovFrom: this.world.room ? 75 : 50, fovTo: this.fov };
    this.pos.copy(start);
    this.pitch = this.want.pitch = this.glide.fromPitch;
    this.apply();
  }

  // Turn smoothly to face a point, and walk closer if it's far away.
  faceTo(point, walk = false) {
    const d = new THREE.Vector3().subVectors(point, this.pos);
    const flat = Math.hypot(d.x, d.z);
    let yaw = Math.atan2(-d.x, -d.z);
    const turn = Math.atan2(Math.sin(yaw - this.want.yaw), Math.cos(yaw - this.want.yaw));
    this.want.yaw += turn;
    this.want.pitch = THREE.MathUtils.clamp(Math.atan2(d.y, flat), -1.0, 1.0);
    if (walk && flat > 4) {
      const stop = Math.min(flat - 2.5, flat * 0.85);
      const to = this.pos.clone().add(new THREE.Vector3(d.x / flat * stop, 0, d.z / flat * stop));
      if (this.allowed(to.x, to.z)) {
        to.y = this.heightAt(to.x, to.z);
        this.glide = { from: this.pos.clone(), to, t: 0, duration: Math.min(3, 0.6 + stop / 8), skippable: false, keepLook: true };
      }
    }
  }

  heightAt(x, z) {
    if (this.world.room) return this.world.eye;
    if (this.afloat) return 0.5 + this.world.eye * 0.75;
    return groundAt(this.world, x, z) + this.world.eye;
  }

  allowed(x, z) {
    const w = this.world;
    if (w.room) return Math.abs(x) < w.room.width / 2 - 0.35 && Math.abs(z) < w.room.depth / 2 - 0.35;
    if (Math.hypot(x, z) > RADIUS - 6) return false;
    const wet = waterAt(w, x, z);
    if (this.afloat ? !wet : wet && groundAt(w, x, z) < -0.5) return false;
    if (w.cliff && z < w.cliff.z + 1.5) return false;
    for (const s of this.solid) {
      if (Math.hypot(s.x - x, s.z - z) < s.r * 0.45 + 0.3) return false;
    }
    return true;
  }

  update(dt) {
    if (this.glide) {
      const g = this.glide;
      g.t = Math.min(g.duration, g.t + dt);
      const k = ease(g.t / g.duration);
      this.pos.lerpVectors(g.from, g.to, k);
      if (g.fromPitch !== undefined) this.pitch = this.want.pitch = g.fromPitch + (g.toPitch - g.fromPitch) * k;
      if (g.fovFrom !== undefined) this.fov = this.want.fov = g.fovFrom + (g.fovTo - g.fovFrom) * k;
      if (g.t >= g.duration) {
        this.glide = null;
        if (this.onArrive) this.onArrive();
      }
      if (!g.keepLook) { this.apply(); return; }
    }
    // looking
    this.yaw += (this.want.yaw - this.yaw) * damp(16, dt);
    this.pitch += (this.want.pitch - this.pitch) * damp(16, dt);
    this.fov += (this.want.fov - this.fov) * damp(10, dt);
    // walking
    if (this.enabled && !this.glide) {
      const k = this.keys;
      let f = 0, s = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyA')) s -= 1;
      if (k.has('KeyD')) s += 1;
      if (k.has('ArrowLeft')) this.want.yaw += dt * 1.8;
      if (k.has('ArrowRight')) this.want.yaw -= dt * 1.8;
      const run = k.has('ShiftLeft') || k.has('ShiftRight');
      const speed = (this.world.room ? 1.8 : 4.2) * (run ? 2.2 : 1) * (this.world.eye < 1 ? 0.7 : 1);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      // forward is (fx, fz); right of it is (-fz, fx)
      const want = new THREE.Vector3(fx * f - fz * s, 0, fz * f + fx * s);
      if (want.lengthSq() > 1) want.normalize();
      want.multiplyScalar(speed);
      this.vel.lerp(want, damp(want.lengthSq() ? 7 : 9, dt));
      const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
      if (this.allowed(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      else if (this.allowed(nx, this.pos.z)) { this.pos.x = nx; this.vel.z = 0; }
      else if (this.allowed(this.pos.x, nz)) { this.pos.z = nz; this.vel.x = 0; }
      else this.vel.set(0, 0, 0);
      const y = this.heightAt(this.pos.x, this.pos.z);
      const bob = this.vel.length() > 0.5 && !this.afloat ? Math.sin(performance.now() / 160) * 0.025 : 0;
      this.pos.y += (y + bob - this.pos.y) * damp(12, dt);
      if (this.afloat) this.pos.y = y + Math.sin(performance.now() / 900) * 0.04;
    }
    this.apply();
  }

  apply() {
    const c = this.camera;
    c.position.copy(this.pos);
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    c.lookAt(this.pos.clone().add(dir));
    if (Math.abs(c.fov - this.fov) > 0.01) {
      c.fov = this.fov;
      c.updateProjectionMatrix();
    }
  }
}
