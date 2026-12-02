// Stepping into a paragraph: the page lifts off, the world builds behind it, and the camera
// comes down to where you stand. One renderer is made once and kept, since browsers only
// allow a few at a time.
//
//   const walk = new Walk(document.getElementById('walk'))
//   walk.open({ book, chapter, paragraph, profile, from: paragraphElement })
//   walk.onClose = ({ chapter, paragraph }) => ...

import * as THREE from '../vendor/three.module.min.js';
import { sceneAt } from '../../src/story.js';
import { layout } from '../../src/layout.js';
import { buildWorld } from '../render/world.js';
import { Controls } from './controls.js';
import { chips, thingList, passage, askQuestions, tip } from './panel.js';

export class Walk {
  constructor(root) {
    this.root = root;
    this.$ = sel => root.querySelector(sel);
    this.canvas = this.$('#stage');
    this.renderer = null;
    this.view = null;
    this.controls = null;
    this.running = false;
    this.scale = Math.min(window.devicePixelRatio || 1, 1.25);
    this.software = false;
    this.frames = [];
    // on a phone the list would cover half the scene: start with it closed
    if (window.innerWidth < 760) this.$('#things-btn').setAttribute('aria-pressed', 'false');
    this.wire();
  }

  wire() {
    const $ = this.$;
    $('#back').addEventListener('click', () => this.close());
    $('#prev').addEventListener('click', () => this.step(-1));
    $('#next').addEventListener('click', () => this.step(1));
    $('#answers-btn').addEventListener('click', () => this.changeAnswers());
    const toggle = (btn, panel) => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', on);
      $(panel).hidden = !on;
    };
    $('#things-btn').addEventListener('click', () => toggle($('#things-btn'), '#things'));
    $('#text-btn').addEventListener('click', () => toggle($('#text-btn'), '#passage'));
    window.addEventListener('keydown', e => {
      if (!this.running || e.target.closest?.('input, textarea, select, dialog[open]')) return;
      if (e.code === 'Escape') this.close();
      if (e.code === 'BracketLeft') this.step(-1);
      if (e.code === 'BracketRight') this.step(1);
      if (e.code === 'KeyL') toggle($('#things-btn'), '#things');
      if (e.code === 'KeyT') toggle($('#text-btn'), '#passage');
      if (e.code === 'KeyQ') this.changeAnswers();
      if (e.code === 'KeyF') $('#stats').hidden = !$('#stats').hidden;
    });
    window.addEventListener('resize', () => this.resize());
  }

  ensureRenderer() {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    // without a graphics card the browser draws with the processor (SwiftShader and the like):
    // start at a lower resolution and let adapt() find the right one
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(name);
    if (this.software) this.scale = 0.6;
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
    this.resize();
  }

  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // book: a parsed book; from: the paragraph element on the page, if there is one
  async open({ book, chapter, paragraph, profile, from, ask }) {
    this.book = book;
    this.at = { chapter, paragraph };
    this.profile = profile;
    if (ask) {
      const answers = await askQuestions(document.getElementById('questions'), profile, book.title);
      if (!answers) return false;
      this.profile = answers;
      if (this.onAnswers) this.onAnswers(answers);
    }
    this.root.hidden = false;
    this.root.classList.remove('shown');
    this.ensureRenderer();
    this.showPage(from);
    // let the page card paint before the world is built
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    try {
      this.build();
    } catch (err) {
      console.error(err);
      this.$('#error').textContent = 'Something went wrong building this scene: ' + err.message;
      this.$('#error').hidden = false;
      return false;
    }
    this.$('#top').hidden = false;
    this.$('#things').hidden = this.$('#things-btn').getAttribute('aria-pressed') !== 'true';
    this.$('#passage').hidden = this.$('#text-btn').getAttribute('aria-pressed') !== 'true';
    this.controls.enter(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.01 : 2.2);
    this.root.classList.add('shown');
    this.openPage();
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(t => this.frame(t));
    }
    return true;
  }

  showPage(from) {
    const page = this.$('#page');
    page.className = 'page';
    page.style.cssText = '';
    const text = this.book.chapters[this.at.chapter].paragraphs[this.at.paragraph].text;
    page.querySelector('.page-text').textContent = text;
    if (from) {
      // the card sits exactly where the paragraph was, then opens up
      const r = from.getBoundingClientRect();
      const cs = getComputedStyle(from);
      page.classList.add('at-rect');
      Object.assign(page.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', font: cs.font, lineHeight: cs.lineHeight, color: cs.color, background: getComputedStyle(document.body).backgroundColor });
      this.root.style.setProperty('--clip', `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round 6px)`);
    } else this.root.style.setProperty('--clip', 'inset(40% 30% 40% 30% round 12px)');
    page.hidden = false;
  }

  openPage() {
    const page = this.$('#page');
    requestAnimationFrame(() => {
      page.classList.add('opening');
      setTimeout(() => { page.hidden = true; }, 1600);
    });
  }

  build() {
    if (this.view) {
      this.view.scene.traverse(o => { if (o.isPointLight) o.dispose?.(); });
      this.view.dispose();
    }
    const t0 = performance.now();
    this.scene = sceneAt(this.book, this.at.chapter, this.at.paragraph, this.profile);
    const t1 = performance.now();
    this.world = layout(this.scene);
    const t2 = performance.now();
    this.view = buildWorld(this.world);
    this.timing = { read: t1 - t0, layout: t2 - t1, build: performance.now() - t2 };
    this.controls = new Controls(this.camera, this.canvas, this.world);
    this.controls.onClick = e => this.click(e);
    this.controls.onDoubleClick = e => this.click(e, true);
    this.renderer.compile(this.view.scene, this.camera);
    this.fillPanels();
    const ch = this.book.chapters[this.at.chapter];
    this.$('#prev').hidden = this.at.paragraph === 0 && this.at.chapter === 0;
    this.$('#next').hidden = this.at.paragraph === ch.paragraphs.length - 1 && this.at.chapter === this.book.chapters.length - 1;
    this.$('#error').hidden = true;
  }

  fillPanels() {
    const on = {
      select: key => this.select(key),
      go: key => this.select(key, true),
    };
    chips(this.$('#chips'), this.scene);
    thingList(this.$('#thing-list'), this.$('#dropped-list'), this.scene, this.world, on);
    passage(this.$('#passage-text'), this.scene, on);
  }

  select(key, go = false) {
    const obj = this.view.highlight(key);
    for (const e of this.root.querySelectorAll('[data-key]')) e.classList.toggle('on', e.dataset.key === key);
    if (obj) this.controls.faceTo(this.view.centreOf(obj), go);
  }

  click(e, go = false) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(p, this.camera);
    const hit = this.view.pick(ray);
    tip(this.$('#tip'), hit?.item, e.clientX, e.clientY);
    if (hit) {
      this.select(hit.item.key, go);
      clearTimeout(this.tipTimer);
      this.tipTimer = setTimeout(() => tip(this.$('#tip'), null), 5000);
    } else this.select(null);
  }

  // the next or previous paragraph, across chapter ends
  step(d) {
    if (!this.view) return;
    let { chapter, paragraph } = this.at;
    paragraph += d;
    if (paragraph < 0) {
      if (chapter === 0) return;
      chapter--;
      paragraph = this.book.chapters[chapter].paragraphs.length - 1;
    } else if (paragraph >= this.book.chapters[chapter].paragraphs.length) {
      if (chapter === this.book.chapters.length - 1) return;
      chapter++;
      paragraph = 0;
    }
    this.at = { chapter, paragraph };
    // keep where we were looking if the place hasn't changed
    const keep = this.controls && { yaw: this.controls.want.yaw, pitch: this.controls.want.pitch, setting: this.world.setting };
    this.build();
    if (keep && keep.setting === this.world.setting) {
      this.controls.yaw = this.controls.want.yaw = keep.yaw;
      this.controls.pitch = this.controls.want.pitch = keep.pitch;
    }
    tip(this.$('#tip'), null);
    if (this.onMove) this.onMove(this.at);
  }

  async changeAnswers() {
    if (!this.view) return;
    const answers = await askQuestions(document.getElementById('questions'), this.profile, this.book.title);
    if (!answers) return;
    this.profile = answers;
    if (this.onAnswers) this.onAnswers(answers);
    this.build();
  }

  close() {
    if (!this.running) return;
    this.running = false;
    this.root.classList.remove('shown');
    tip(this.$('#tip'), null);
    setTimeout(() => {
      this.root.hidden = true;
      this.$('#top').hidden = true;
    }, 350);
    if (this.onClose) this.onClose(this.at);
  }

  frame(now) {
    if (!this.running) return;
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.controls.update(dt);
    this.view.update(dt, now / 1000, this.camera);
    this.renderer.render(this.view.scene, this.camera);
    this.adapt(dt);
  }

  // Keep it smooth without a graphics card: draw fewer pixels when frames run slow.
  adapt(dt) {
    this.frames.push(dt);
    if (this.frames.length < 30) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.frames.length = 0;
    const most = Math.min(window.devicePixelRatio || 1, this.software ? 0.85 : 1.25);
    let next = this.scale;
    if (avg > 1 / 30 && this.scale > 0.4) next = Math.max(0.4, this.scale * (avg > 1 / 20 ? 0.75 : 0.88));
    else if (avg < 1 / 48 && this.scale < most) next = Math.min(most, this.scale * 1.08);
    if (next !== this.scale) { this.scale = next; this.resize(); }
    const info = this.renderer.info.render;
    const stats = this.$('#stats');
    if (!stats.hidden) {
      stats.textContent = `${(1 / avg).toFixed(0)} fps  ${(avg * 1000).toFixed(1)} ms\nresolution ×${this.scale.toFixed(2)}${this.software ? ' (no graphics card)' : ''}\n${info.calls} draws  ${(info.triangles / 1000).toFixed(0)}k triangles\nread ${this.timing.read.toFixed(0)} ms  layout ${this.timing.layout.toFixed(0)} ms  build ${this.timing.build.toFixed(0)} ms\n${this.world.items.length} things placed`;
    }
    this.fps = 1 / avg;
  }
}
