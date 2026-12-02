// Opens the app in a real Chrome with the graphics card switched off (software drawing, as on a
// computer with no GPU), steps into a few paragraphs, and reports frame rate, build time and any
// errors. Screenshots go to check/. Nothing to install: it talks to Chrome over its own
// debugging protocol.
//
//   node tools/check-browser.mjs                  uses google-chrome / chromium on the PATH
//   CHROME=/path/to/chrome node tools/check-browser.mjs
//   MIN_FPS=30 node tools/check-browser.mjs       fail below this frame rate (default 20)

import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const PORT = 8097;
const MIN_FPS = Number(process.env.MIN_FPS || 20);
const SCENES = [
  ['lostworld', 10, 33, 'dinosaurs in a clearing'],
  ['willows', 4, 9, 'Badger\'s kitchen, firelit'],
  ['willows', 7, 1, 'a river bank at evening'],
  ['phantastes', 3, 53, 'fairies in a garden at night'],
  ['lostworld', 2, 33, 'a London street at night'],
];

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name]).toString().trim(); } catch { /* next */ }
  }
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(mac)) return mac;
  throw new Error('No Chrome found. Set CHROME=/path/to/chrome');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const server = await serve(PORT);
  const profile = mkdtempSync(join(tmpdir(), 'pagewalk-chrome-'));
  const chrome = spawn(findChrome(), [
    '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1280,800', '--no-first-run', 'about:blank',
  ], { stdio: 'ignore' });
  let port = null;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not yet */ }
  }
  if (!port) throw new Error('Chrome did not start');
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(resolve => { const n = ++id; waiting.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'evaluate failed');
    return r.result.result.value;
  };
  const shot = async file => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  const base = `http://localhost:${PORT}/`;
  mkdirSync(new URL('../check/', import.meta.url), { recursive: true });
  const out = name => new URL(`../check/${name}`, import.meta.url).pathname;
  let failed = 0;
  const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };

  // the library
  await send('Page.navigate', { url: base });
  await sleep(1500);
  const books = await evaluate('document.querySelectorAll("#books .book").length');
  check(books >= 3, `library shows ${books} books`);
  await shot(out('library.png'));
  const renderer = await evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); const i = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(i.UNMASKED_RENDERER_WEBGL); })()`);
  console.log(`     drawing with: ${renderer}`);

  // answer the questions ahead of time, so the dialog doesn't wait for a click
  await evaluate(`(async () => { const idx = await (await fetch('books/index.json')).json(); for (const b of idx) localStorage.setItem('pagewalk:answers:' + b.id, JSON.stringify(b.profile)); })()`);

  // reading, and stepping in from a paragraph the way a person would
  await send('Page.navigate', { url: `${base}#/read/willows/1` });
  await sleep(1200);
  const paragraphs = await evaluate('document.querySelectorAll("#text p[data-i]").length');
  check(paragraphs > 10, `reader shows ${paragraphs} paragraphs`);
  await evaluate('document.querySelector("#text p[data-i=\\"3\\"] .step-in").click()');
  await sleep(700);
  await shot(out('opening.png'));
  await sleep(3500);
  check(await evaluate('!document.getElementById("walk").hidden && window.pagewalk.walk.running'), 'stepping in from the page opens the scene');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(800);
  check(await evaluate('!window.pagewalk.walk.running && location.hash.startsWith("#/read/")'), 'Esc goes back to the page');

  // scenes: frame rate once the resolution has settled
  for (const [book, c, p, what] of SCENES) {
    // a fresh page each time, opened straight at the paragraph
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: `${base}#/walk/${book}/${c}/${p}` });
    for (let i = 0; i < 40 && !(await evaluate('!!(window.pagewalk && window.pagewalk.walk.timing)')); i++) await sleep(250);
    await sleep(6000);
    const s = await evaluate(`(() => { const w = window.pagewalk.walk; return { fps: w.fps, scale: w.scale, build: w.timing.build + w.timing.layout + w.timing.read, calls: w.renderer.info.render.calls, tris: w.renderer.info.render.triangles }; })()`);
    const name = `${book}-${c}-${p}.png`;
    await shot(out(name));
    check(s.fps >= MIN_FPS && s.build < 1000, `${what}: ${s.fps.toFixed(0)} fps at ×${s.scale.toFixed(2)} resolution, ready in ${s.build.toFixed(0)} ms, ${s.calls} draws, ${Math.round(s.tris / 1000)}k triangles (check/${name})`);
  }
  check(!errors.length, `no errors in the console${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);

  ws.close();
  chrome.kill();
  server.close();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
  console.log(failed ? `\n${failed} check(s) failed` : '\nall browser checks passed');
  process.exit(failed ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
