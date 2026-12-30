{
const $ = id => document.getElementById(id);
const $$ = q => document.querySelectorAll(q);
const toast = (msg, ms = 3200) => { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pressSeg = (sel, el) => $$(sel).forEach(x => x.setAttribute('aria-pressed', x === el));

// ---------- words ----------
// All wording lives in lang.js. T('key', ...) gives the words for a key.
const LANGS = window.STICKER_LANGS || { en: {} };
function T(k, ...a) {
  const d = (LANGS.en || {})[k];
  if (d === undefined) return k;
  return typeof d === 'function' ? d(...a) : d;
}
const said = new Map();
function say(id, fn, attr) {
  const el = $(id); if (!el) return;
  const f = typeof fn === 'function' ? fn : () => fn;
  said.set(id + '|' + (attr || ''), { el, f, attr });
  if (attr) el.setAttribute(attr, f()); else el.textContent = f();
}

// ---------- state ----------
// A sticker is one frame; a GIF is several. Each frame keeps its own photo, mask and cut-out.
const S = {
  kind: 'sticker', source: 'photo', quality: 'best', frames: [], fi: 0,
  mode: 'restore', brush: 28, clean: 70, specks: true, smooth: 1, ghost: true,
  undo: [], redo: [],
  view: { s: 1, x: 0, y: 0 },
  person: { scale: 1, dx: 0, dy: 0 },
  outline: 9, olColor: '#ffffff', shadow: true,
  texts: [], sel: null, nextId: 1,
  allFrames: false, fps: 6, speed: 160, bounce: true, playing: true, pi: 0,
  gifBg: 'white', lastBlob: null, lastPng: null, lastUrl: null, gifBlob: null, animBlob: null, union: null
};
const F = () => S.frames[S.fi];
const isGif = () => S.kind === 'gif' && S.frames.length > 1;

// ---------- steps ----------
// The page has two halves: the front (what a visitor sees first) and the tool.
// 'photo' is the front. 'work' is the tool while a clip is trimmed or a photo is being cut.
const steps = ['work', 'edit', 'style', 'save'];
let at = 'photo';
function go(step) {
  at = step;
  const front = step === 'photo';
  $('front').hidden = !front; $('tool').hidden = front;
  steps.forEach(s => { $('s-' + s).hidden = s !== step; });
  $$('#steps button').forEach(b => { if (b.dataset.step === (step === 'work' ? 'photo' : step)) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  $('goOn').hidden = !front || !ready();
  stopAnim();
  if (front) leaveTool(); else enterTool();
  document.dispatchEvent(new CustomEvent('smash:view', { detail: step }));
  if (step === 'edit') { sizeEdit(); fitView(); drawEdit(); }
  if (step === 'style') { ensureFonts().then(() => { renderSticker(); startAnim(); }); }
  if (step === 'save') { (isGif() ? exportGif() : exportSticker()); }
  window.scrollTo({ top: 0 });
}
const ready = () => S.frames.length > 0 && S.frames.every(f => f.cut);
function setSteps(on) { $$('#steps button').forEach(b => { if (b.dataset.step !== 'photo') b.disabled = !on; }); }
$$('#steps button').forEach(b => b.addEventListener('click', () => { if (b.disabled) return; if (at === 'work') cancelWork(); go(b.dataset.step); }));
// Back goes one step back. While a photo is being cut, it stops the cutting.
$('back').addEventListener('click', () => {
  if (at === 'work') { cancelWork(); go('photo'); }
  else go({ edit: 'photo', style: 'edit', save: 'style' }[at] || 'photo');
});
$('goOnBtn').addEventListener('click', () => go(S.lastStep || 'edit'));
// The phone's own Back button returns from the tool to the front instead of leaving the page.
// Only on a page of its own: inside another page's frame the history isn't ours.
const ownPage = (() => { try { return window.top === window && !!history.pushState; } catch (e) { return false; } })();
let pushed = false;
function enterTool() { if (at !== 'work') S.lastStep = at; if (ownPage && !pushed) { try { history.pushState({ tool: 1 }, ''); pushed = true; } catch (e) {} } }
function leaveTool() { if (pushed) { pushed = false; try { history.back(); } catch (e) {} } }
window.addEventListener('popstate', () => { if (!pushed) return; pushed = false; if (at === 'work') cancelWork(); go('photo'); });
$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
$$('[data-again]').forEach(b => b.addEventListener('click', () => go('photo')));

// ---------- kind and quality ----------
function setKind(k) {
  S.kind = k;
  const f = $('file');
  if (k === 'gif') {
    f.accept = 'image/*,video/*'; f.multiple = true;
  } else {
    f.accept = 'image/*'; f.multiple = false;
  }
  $('clipCard').hidden = true;
}
// The two big buttons: say what you're making, then open the phone's own picker.
$$('[data-pick]').forEach(b => b.addEventListener('click', () => { setKind(b.dataset.pick); $('file').click(); }));
$$('#quality button').forEach(b => b.addEventListener('click', () => { S.quality = b.dataset.q; pressSeg('#quality button', b); sayDetail(); }));
function sayDetail() { say('detailSum', () => T('detailSum', T(S.quality === 'best' ? 'detailBest' : 'detailFast'))); }

// ---------- files in ----------
const drop = $('drop');
$('file').addEventListener('change', e => { const fl = [...e.target.files]; e.target.value = ''; if (fl.length) takeFiles(fl); });
// Files can be dropped anywhere on the front. What was dropped decides sticker or GIF.
const hasFiles = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
drop.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', e => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('over'); });
drop.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); drop.classList.remove('over');
  const fl = [...e.dataTransfer.files]; if (!fl.length) return;
  setKind(fl.some(f => /^video\//.test(f.type)) || fl.length > 1 ? 'gif' : 'sticker'); takeFiles(fl);
});

function loadImage(file, max) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
      const c = mk(W, H); c.getContext('2d').drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url); res(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(T('errPhotoOpen'))); };
    img.src = url;
  });
}
async function takeFiles(files) {
  const vids = files.filter(f => /^video\//.test(f.type));
  const imgs = files.filter(f => /^image\//.test(f.type));
  try {
    if (S.kind === 'sticker' || (imgs.length === 1 && !vids.length)) {
      if (!imgs.length) return toast(T('toastStickerNeedsPhoto'));
      if (S.kind === 'gif') { toast(T('toastOnePhoto')); setKind('sticker'); }
      const c = await loadImage(imgs[0], 1600);
      S.source = 'photo';
      await startFrames([c]);
    } else if (vids.length) {
      openClip(vids[0]);
    } else {
      if (imgs.length > 6) toast(T('toastFirst6'));
      const cs = [];
      for (const f of imgs.slice(0, 6)) cs.push(await loadImage(f, 900));
      S.source = 'photos';
      await startFrames(cs);
    }
  } catch (e) { toast(e.message || String(e), 5000); }
}

// ---------- clip ----------
const clip = $('clip');
let clipUrl = null;
function openClip(file) {
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clipUrl = URL.createObjectURL(file);
  clip.src = clipUrl;
  $('clipCard').hidden = false; $('cutCard').hidden = true; $('work').hidden = true;
  go('work');
  say('clipInfo', () => T('clipLoading'));
  clip.onloadedmetadata = () => {
    const d = clip.duration;
    if (!isFinite(d) || d <= 0) { say('clipInfo', () => T('clipUnreadable')); return; }
    $('clipStart').max = Math.max(0, d - 0.5).toFixed(1);
    $('clipStart').value = 0; updClip();
  };
  clip.onerror = () => { say('clipInfo', () => T('clipCantPlay')); };
}
function clipRange() {
  const d = clip.duration || 0, start = Math.min(+$('clipStart').value, Math.max(0, d - 0.3));
  const len = Math.min(+$('clipLen').value, Math.max(0.3, d - start)), fps = +$('clipFps').value;
  return { start, len, fps, n: Math.max(2, Math.round(len * fps)) };
}
function updClip() {
  say('clipStartO', () => (+$('clipStart').value).toFixed(1) + ' ' + T('sec'));
  say('clipLenO', () => $('clipLen').value + ' ' + T('sec'));
  say('clipFpsO', () => $('clipFps').value + ' ' + T('fps'));
  const r = clipRange();
  say('clipInfo', () => T('clipInfo', (clip.duration || 0).toFixed(1), r.len.toFixed(1), r.start.toFixed(1), r.n));
  if (isFinite(clip.duration)) { try { clip.currentTime = r.start; } catch (e) {} }
}
['clipStart', 'clipLen', 'clipFps'].forEach(id => $(id).addEventListener('input', updClip));
function closeClip() { $('clipCard').hidden = true; clip.removeAttribute('src'); clip.load(); }
$('clipCancel').addEventListener('click', () => { cancelWork(); go('photo'); });
function seekTo(t) {
  return new Promise(res => {
    let done = false;
    const fin = () => { if (done) return; done = true; clip.removeEventListener('seeked', on); res(); };
    const on = () => { if (clip.requestVideoFrameCallback) clip.requestVideoFrameCallback(fin); else requestAnimationFrame(() => requestAnimationFrame(fin)); setTimeout(fin, 400); };
    clip.addEventListener('seeked', on);
    clip.currentTime = t;
    setTimeout(fin, 4000);
  });
}
$('clipGo').addEventListener('click', async () => {
  const r = clipRange();
  if (!clip.videoWidth) return toast(T('clipNotReady'));
  $('clipGo').disabled = true;
  const run = ++runId;
  try {
    clip.pause();
    const k = Math.min(1, 640 / Math.max(clip.videoWidth, clip.videoHeight));
    const W = Math.round(clip.videoWidth * k), H = Math.round(clip.videoHeight * k);
    const cs = [];
    setProgress(0.01, () => T('readingFrames'));
    for (let i = 0; i < r.n; i++) {
      await seekTo(Math.min(clip.duration - 0.02, r.start + i / r.fps));
      if (run !== runId) return;
      const c = mk(W, H); c.getContext('2d').drawImage(clip, 0, 0, W, H); cs.push(c);
    }
    S.fps = r.fps; S.speed = Math.round(1000 / r.fps);
    S.source = 'video';
    $('clipCard').hidden = true;
    await startFrames(cs);
  } catch (e) { if (run !== runId) return; const m = e.message || e; showErr(() => T('clipReadErr', m)); }
  finally { $('clipGo').disabled = false; }
});

// ---------- cut-out engine ----------
// Runs in a Web Worker started from a Blob URL. If the browser frame refuses a worker,
// the same engine runs on the page itself (the page pauses while it works).
const BASE = new URL('.', location.href).href;
let engine = null, fellBack = false;
// Each cut has a number. Starting or cancelling one makes the older ones stop where they are.
let runId = 0;
function cancelWork() {
  runId++;
  if (S.busy && engine && engine.kind === 'worker') { engine.stop(); engine = null; }
  S.busy = false; Stage.stop(); $('work').hidden = true; closeClip();
  if (!ready()) S.frames = [];
  setSteps(ready());
}
function setProgress(p, text) {
  $('work').hidden = false;
  $('barFill').style.width = Math.round(p * 100) + '%'; Stage.progress(p); $('workAgain').hidden = true;
  if (text) say('status', text);
  $('status').classList.remove('err');
}
function showErr(text) { S.busy = false; Stage.stop(); $('workAgain').hidden = false; $('work').hidden = false; say('status', text); $('status').classList.add('err'); }
function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }
async function workerEngine() {
  const r = await fetch(BASE + 'worker.js');
  if (!r.ok) throw new Error('worker file ' + r.status);
  const url = URL.createObjectURL(new Blob([await r.text()], { type: 'text/javascript' }));
  const w = new Worker(url);
  return {
    kind: 'worker',
    send(msg, onMsg, transfer) {
      w.onmessage = e => onMsg(e.data);
      w.onerror = e => { e.preventDefault && e.preventDefault(); onMsg({ type: 'error', message: e.message || 'the worker stopped', engineReady: false }); };
      w.postMessage(msg, transfer);
    },
    stop() { w.terminate(); }
  };
}
async function pageEngine() {
  if (!window.StickerEngine) await new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = BASE + 'worker.js';
    s.onload = res; s.onerror = () => rej(new Error('could not load the cut-out engine'));
    document.head.appendChild(s);
  });
  return { kind: 'page', send(msg, onMsg) { window.StickerEngine.handle(msg, m => onMsg(m)); }, stop() {} };
}
// Run one model. makeInput() builds a fresh input each try, since the buffer moves to the worker.
async function infer(model, makeInput, onEvent) {
  for (;;) {
    if (!engine) {
      try { engine = fellBack ? await pageEngine() : await workerEngine(); }
      catch (e) { if (!fellBack) { fellBack = true; continue; } throw new Error(T('errEngine', e.message || e)); }
    }
    const eng = engine, inp = makeInput();
    const res = await new Promise(resolve => {
      eng.send({ type: 'run', model, input: inp.input, w: inp.w, h: inp.h, base: BASE }, m => {
        if (m.type === 'mask' || m.type === 'error') resolve(m); else onEvent(m);
      }, [inp.input.buffer]);
    });
    if (res.type === 'mask') return res;
    eng.stop(); engine = null;
    if (eng.kind === 'worker' && !res.engineReady && !fellBack) { fellBack = true; continue; }
    throw new Error(res.message);
  }
}
function isnetInput(src) {
  return () => {
    const t = mk(1024, 1024), g = t.getContext('2d');
    g.drawImage(src, 0, 0, 1024, 1024);
    const px = g.getImageData(0, 0, 1024, 1024).data, N = 1024 * 1024, input = new Float32Array(3 * N);
    for (let i = 0; i < N; i++) { input[i] = (px[i * 4] - 128) / 256; input[i + N] = (px[i * 4 + 1] - 128) / 256; input[i + 2 * N] = (px[i * 4 + 2] - 128) / 256; }
    return { input, w: 1024, h: 1024 };
  };
}
function personInput(src) {
  return () => {
    const k = 512 / Math.min(src.width, src.height);
    const w = Math.max(32, Math.round(src.width * k / 32) * 32), h = Math.max(32, Math.round(src.height * k / 32) * 32);
    const t = mk(w, h), g = t.getContext('2d');
    g.drawImage(src, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, N = w * h, input = new Float32Array(3 * N);
    for (let i = 0; i < N; i++) { input[i] = px[i * 4] / 127.5 - 1; input[i + N] = px[i * 4 + 1] / 127.5 - 1; input[i + 2 * N] = px[i * 4 + 2] / 127.5 - 1; }
    return { input, w, h };
  };
}
// Scale a model's 0-1 mask to the frame size; returns alpha bytes (0-255).
function scaleMask(arr, w, h, W, H) {
  const id = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) { const o = i * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = 255; id.data[o + 3] = Math.round(arr[i] * 255); }
  const a = mk(w, h); a.getContext('2d').putImageData(id, 0, 0);
  const b = mk(W, H), g = b.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = d[i * 4 + 3];
  return out;
}
// Square dilation of a 0/1 map by r pixels (running sums, linear time).
function dilate(bin, W, H, r) {
  if (r <= 0) return bin;
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H), row = new Int32Array(W + 1), col = new Int32Array(H + 1);
  for (let y = 0; y < H; y++) {
    const o = y * W; row[0] = 0;
    for (let x = 0; x < W; x++) row[x + 1] = row[x] + bin[o + x];
    for (let x = 0; x < W; x++) { const a = Math.max(0, x - r), b = Math.min(W, x + r + 1); tmp[o + x] = row[b] - row[a] > 0 ? 1 : 0; }
  }
  for (let x = 0; x < W; x++) {
    col[0] = 0;
    for (let y = 0; y < H; y++) col[y + 1] = col[y] + tmp[y * W + x];
    for (let y = 0; y < H; y++) { const a = Math.max(0, y - r), b = Math.min(H, y + r + 1); out[y * W + x] = col[b] - col[a] > 0 ? 1 : 0; }
  }
  return out;
}
// Opening: shrink then grow back, which removes parts thinner than about 2r pixels.
function openMap(bin, W, H, r) {
  const inv = new Uint8Array(bin.length);
  for (let p = 0; p < bin.length; p++) inv[p] = bin[p] ? 0 : 1;
  const grownBg = dilate(inv, W, H, r), eroded = new Uint8Array(bin.length);
  for (let p = 0; p < bin.length; p++) eroded[p] = grownBg[p] ? 0 : 1;
  return dilate(eroded, W, H, r);
}
function alphaCanvas(a, W, H) {
  const id = new ImageData(W, H);
  for (let i = 0; i < W * H; i++) { const o = i * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = 255; id.data[o + 3] = a[i]; }
  const c = mk(W, H); c.getContext('2d').putImageData(id, 0, 0); return c;
}

async function startFrames(canvases) {
  const run = ++runId;
  stopAnim();
  setSteps(false);
  S.busy = true;
  const n = canvases.length, detail = n <= 4;
  S.frames = canvases.map(c => ({ src: c, W: c.width, H: c.height, ai: null, mask: null, cut: null, bbox: null }));
  S.fi = 0; S.pi = 0; S.person = { scale: 1, dx: 0, dy: 0 }; $('size').value = 100; $('sizeO').textContent = '100%';
  if (S.source === 'photos') S.speed = 350;
  $('clipCard').hidden = true; $('cutCard').hidden = false;
  go('work'); Stage.start(canvases[0]); setProgress(0, () => T('ready'));
  const steps = n * (detail ? 2 : 1);
  let done = 0;
  const evt = label => m => {
    if (run !== runId) return;
    if (m.type === 'progress') {
      if (m.cached) setProgress((done + 0.5) / steps, label);
      else setProgress(0.6 * (done / steps) + 0.35 * m.loaded / m.total, () => T('download', mb(m.loaded), mb(m.total)));
    } else if (m.type === 'status') setProgress((done + 0.5) / steps, label);
  };
  try {
    for (let i = 0; i < n; i++) {
      const f = S.frames[i], tag = () => n > 1 ? T('frameTag', i + 1, n) : '';
      Stage.photo(f.src);
      const slow = () => fellBack ? T('slow') : '';
      const pm = await infer('person', personInput(f.src), evt(() => T('findPerson') + tag() + '…' + slow()));
      if (run !== runId) return;
      done++;
      const m = scaleMask(pm.mask, pm.w, pm.h, f.W, f.H);
      let a = m;
      if (detail) {
        const im = await infer(S.quality, isnetInput(f.src), evt(() => T('tracing') + tag() + '…' + slow()));
        if (run !== runId) return;
        done++;
        const d = scaleMask(im.mask, 1024, 1024, f.W, f.H);
        // Keep the person model's whole body (clothes included) and add the edge model's
        // detail, like fingers and hair, only close to the person.
        const core = new Uint8Array(f.W * f.H);
        for (let p = 0; p < core.length; p++) core[p] = m[p] >= 204 ? 1 : 0;
        const near = dilate(core, f.W, f.H, Math.round(60 * Math.max(f.W, f.H) / 1600));
        a = new Uint8Array(f.W * f.H);
        for (let p = 0; p < a.length; p++) a[p] = Math.max(m[p], near[p] ? d[p] : 0);
      }
      f.ai = a;
    }
    if (S.source === 'video' && n >= 3) smoothOverTime();
    for (const f of S.frames) { f.mask = alphaCanvas(f.ai, f.W, f.H); computeCut(f); }
    computeUnion();
    setProgress(1, () => n > 1 ? T('doneFrames', n) : T('done'));
  } catch (e) {
    if (run !== runId) return;
    const m = e.message || e; showErr(() => T('errSomething', m));
    return;
  }
  S.busy = false;
  S.undo = []; S.redo = []; updUndo();
  $('frameRow').hidden = $('frameNote').hidden = $('allRow').hidden = n < 2;
  $('frame').max = n; $('frame').value = 1; say('frameO', () => T('frameOf', 1, n));
  $('tabMotion').hidden = n < 2; showTab('words'); $('bounceRow').hidden = S.source !== 'photos';
  $('speed').value = S.speed; $('speedO').textContent = S.speed + ' ' + T('ms');
  say('toSave', () => n > 1 ? T('toSaveGif') : T('toSaveSticker'));
  setSteps(true);
  S.defKey = n > 1 ? 'defaultGif' : 'defaultSticker';
  if (!S.texts.some(t => t.kind !== 'emoji')) { addText(T(S.defKey), true); S.texts[S.texts.length - 1].auto = true; }
  await Stage.peel(S.frames[0]);
  if (run !== runId) return;
  go('edit');
}
// Keep the cut-out steady from frame to frame. Where a pixel's colour hardly changes
// over the clip (background, a still shoulder), it gets one value for every frame:
// kept if the person model saw it in at least about 4 frames out of 10, so a part of
// the body that the model only catches some of the time stays in all of them. Where the
// colour changes (a moving head), it uses only the frames just before and after, so
// real movement isn't smeared.
function smoothOverTime() {
  const fr = S.frames, n = fr.length, N = fr[0].ai.length, W = fr[0].W, H = fr[0].H;
  if (fr.some(f => f.ai.length !== N)) return;
  const lo = new Uint8Array(N).fill(255), hi = new Uint8Array(N);
  for (const f of fr) {
    const d = f.src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    for (let p = 0; p < N; p++) { const y = (d[p * 4] * 77 + d[p * 4 + 1] * 150 + d[p * 4 + 2] * 29) >> 8; if (y < lo[p]) lo[p] = y; if (y > hi[p]) hi[p] = y; }
  }
  const out = fr.map(() => new Uint8Array(N)), buf = new Uint8Array(n), pick = Math.min(n - 1, Math.round(0.6 * (n - 1)));
  for (let p = 0; p < N; p++) {
    if (hi[p] - lo[p] < 30) {
      for (let t = 0; t < n; t++) buf[t] = fr[t].ai[p];
      buf.sort();
      const m = buf[pick];
      for (let t = 0; t < n; t++) out[t][p] = m;
    } else {
      for (let t = 0; t < n; t++) {
        const x = fr[Math.max(0, t - 1)].ai[p], y = fr[t].ai[p], z = fr[Math.min(n - 1, t + 1)].ai[p];
        out[t][p] = Math.max(Math.min(x, y), Math.min(Math.max(x, y), z));
      }
    }
  }
  fr.forEach((f, t) => { f.ai = out[t]; });
}

// ---------- the cutting stage ----------
// Shows your photo as a print. Scissors run round it while the models work, and when the
// cut is ready the sticker peels off the print, the way the front page shows it.
const Stage = (() => {
  const c = $('cutView'), g = c.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let src = null, p = 0, shown = 0, on = false, raf = 0, last = 0, t = 0;
  const hot = '#ff5a3c', ink = '#1a1330';
  function size() { const r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), w = Math.max(200, Math.round((r.width || 360) * d)); if (c.width !== w) { c.width = w; c.height = w; } }
  // the print: a white card with the photo in it, everything in a 400 x 400 space
  function box() { const k = Math.min(300 / src.width, 290 / src.height), w = src.width * k, h = src.height * k; return { x: 200 - w / 2, y: 188 - h / 2, w, h, k }; }
  function rounded(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function base() { size(); const s = c.width / 400; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, 400, 400); g.translate(200, 200); g.rotate(-0.035); g.translate(-200, -200); }
  function print(fade, drop) {
    const b = box(), m = 12;
    g.save(); g.translate(0, drop || 0);
    rounded(b.x - m + 5, b.y - m + 9, b.w + 2 * m, b.h + 2 * m + 22, 10); g.fillStyle = 'rgba(11,79,134,.28)'; g.fill();
    rounded(b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m + 22, 10); g.fillStyle = '#fff'; g.fill();
    g.drawImage(src, b.x, b.y, b.w, b.h);
    if (fade) { g.fillStyle = 'rgba(255,255,255,' + fade + ')'; g.fillRect(b.x, b.y, b.w, b.h); }
    g.restore(); return b;
  }
  // a point part of the way round the photo, starting at the top middle
  function along(b, k) {
    const x0 = b.x + 14, y0 = b.y + 14, w = b.w - 28, h = b.h - 28, L = 2 * (w + h); let d = k * L;
    const legs = [[w / 2, x0 + w / 2, y0, 1, 0], [h, x0 + w, y0, 0, 1], [w, x0 + w, y0 + h, -1, 0], [h, x0, y0 + h, 0, -1], [w / 2 + 1, x0, y0, 1, 0]];
    for (const l of legs) { if (d <= l[0]) return { x: l[1] + l[3] * d, y: l[2] + l[4] * d, a: Math.atan2(l[4], l[3]) }; d -= l[0]; }
    return { x: x0 + w / 2, y: y0, a: 0 };
  }
  function scissors(q) {
    const o = 0.16 + 0.16 * Math.sin(t * 14);
    g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.lineCap = 'round';
    for (const [w1, w2, c1, c2] of [[15, 16, '#fff', '#fff'], [7, 8, ink, hot]]) for (const s of [-1, 1]) {
      g.save(); g.rotate(s * o);
      g.lineWidth = w1; g.strokeStyle = c1; g.beginPath(); g.moveTo(0, 0); g.lineTo(44, 0); g.stroke();
      g.lineWidth = w2; g.strokeStyle = c2; g.beginPath(); g.arc(-22, s * -7, 11, 0, 7); g.stroke(); g.restore();
    }
    g.restore();
  }
  function draw() {
    base(); const b = print(0.12 + 0.3 * shown);
    g.save(); g.setLineDash([12, 10]); g.lineDashOffset = calm ? 0 : -t * 26; g.lineWidth = 5; g.lineCap = 'butt'; g.strokeStyle = hot; g.beginPath();
    const n = 90, e = Math.max(1, Math.round(n * shown));
    for (let i = 0; i <= e; i++) { const q = along(b, shown * i / e); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }
    g.stroke(); g.restore(); scissors(along(b, shown));
  }
  function loop(now) { if (!on) return; const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; t += dt; shown += (Math.max(p, shown) - shown) * Math.min(1, dt * 3); if (src) draw(); raf = requestAnimationFrame(loop); }
  return {
    start(s) { src = s; p = shown = t = 0; on = true; last = performance.now(); cancelAnimationFrame(raf); if (calm) draw(); raf = requestAnimationFrame(loop); },
    photo(s) { src = s; }, progress(v) { p = v; }, stop() { on = false; cancelAnimationFrame(raf); },
    // the peel itself: the cut-out folds back over a slanted line and shows its white paper side
    peel(f) {
      this.stop(); if (calm || !f || !f.cut) return Promise.resolve();
      src = f.src; const b = box(), u = f.bbox;
      const pic = mk(Math.round(b.w * 2), Math.round(b.h * 2)), k = pic.width / f.W; pic.getContext('2d').drawImage(f.cut, 0, 0, pic.width, pic.height);
      const fat = (color, r) => { const a = mk(pic.width + 40, pic.height + 40), q = a.getContext('2d'); for (let i = 0; i < 20; i++) q.drawImage(pic, 20 + Math.cos(i / 20 * 6.2832) * r, 20 + Math.sin(i / 20 * 6.2832) * r); q.drawImage(pic, 20, 20); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, a.width, a.height); return a; };
      const white = fat('#fff', 9), hole = fat('#cfe6f7', 9), rim = fat('#b9cbe2', 11), back = fat('#eef4fc', 8);
      const put = a => g.drawImage(a, b.x - 10, b.y - 10, b.w + 20, b.h + 20);
      const cx = b.x + (u.x + u.w / 2) * b.k, cy = b.y + (u.y + u.h / 2) * b.k, R = Math.hypot(u.w, u.h) * b.k / 2 + 14, A = 28 * Math.PI / 180;
      const half = (y0, y1, fn) => { g.save(); g.translate(cx, cy); g.rotate(A); g.beginPath(); g.rect(-900, y0, 1800, y1 - y0); g.clip(); g.rotate(-A); g.translate(-cx, -cy); fn(); g.restore(); };
      const fold = (y, dx, dy, fn) => { g.save(); g.translate(dx, dy); g.translate(cx, cy); g.rotate(A); g.transform(1, 0, 0, -1, 0, 2 * y); g.beginPath(); g.rect(-900, y - 1800, 1800, 1800); g.clip(); g.rotate(-A); g.translate(-cx, -cy); fn(); g.restore(); };
      const ease = v => v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
      return new Promise(done => {
        const t0 = performance.now(), D = 1500; let over = false; const end = () => { if (!over) { over = true; cancelAnimationFrame(raf); done(); } };
        setTimeout(end, D + 900); // never let a paused tab hold the page here
        const step = now => {
          if (over) return; const v = (now - t0) / D, e = ease(clamp((v - 0.12) / 0.88, 0, 1)), y = -R + e * 2.05 * R;
          base(); print(0.5);
          if (e > 0) put(hole);
          half(y, 1800, () => { put(white); g.drawImage(pic, b.x, b.y, b.w, b.h); });
          if (e > 0) { g.globalAlpha = 0.2; fold(y, 7, 12, () => put(fat.s || (fat.s = fat('#0b2a50', 9)))); g.globalAlpha = 1; fold(y, 0, 0, () => { put(rim); put(back); }); }
          if (v >= 1) return end(); raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      });
    }
  };
})();
$('workAgain').addEventListener('click', () => { cancelWork(); go('photo'); });

// ---------- mask processing ----------
function computeCut(f) {
  const { W, H } = f;
  const t = mk(W, H), g = t.getContext('2d', { willReadFrequently: true });
  if (S.smooth > 0) g.filter = 'blur(' + (S.smooth * Math.max(W, H) / 1600) + 'px)';
  g.drawImage(f.mask, 0, 0);
  g.filter = 'none';
  const m = g.getImageData(0, 0, W, H).data;
  const c = mk(W, H), cg = c.getContext('2d', { willReadFrequently: true });
  cg.drawImage(f.src, 0, 0);
  const id = cg.getImageData(0, 0, W, H), d = id.data, N = W * H;
  // Soft pixels count only near the solid body, which drops faint bits of chair or wall.
  // Thin strips stuck to the body, like a sofa edge or a cable, are cut off first.
  let near = null;
  if (S.specks) {
    const sc = Math.max(W, H) / 1600, core = new Uint8Array(N);
    for (let p = 0; p < N; p++) core[p] = m[p * 4 + 3] >= 204 ? 1 : 0;
    near = dilate(openMap(core, W, H, Math.max(1, Math.round((S.source === 'video' ? 11 : 7) * sc))), W, H, Math.max(1, Math.round(6 * sc)));
  }
  const s = S.clean / 100, lo = 0.04 + 0.38 * s, hi = Math.min(0.98, 0.5 + 0.35 * s), k = 1 / (hi - lo);
  for (let p = 0; p < N; p++) {
    let v = near && !near[p] ? 0 : (m[p * 4 + 3] / 255 - lo) * k;
    v = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
    d[p * 4 + 3] = Math.round(v * 255);
  }
  if (S.specks) removeSpecks(d, W, H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (d[i] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  cg.putImageData(id, 0, 0);
  f.cut = c;
  f.bbox = x1 < 0 ? { x: 0, y: 0, w: W, h: H } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
// Drop small islands that are not joined to the person (leftover bits of background).
function removeSpecks(d, W, H) {
  const N = W * H, lab = new Int32Array(N), stack = new Int32Array(N), sizes = [0];
  let n = 0;
  for (let p = 0; p < N; p++) {
    if (lab[p] || d[p * 4 + 3] <= 64) continue;
    n++; let sp = 0, cnt = 0; stack[sp++] = p; lab[p] = n;
    while (sp) {
      const q = stack[--sp]; cnt++;
      const x = q % W;
      if (x > 0 && !lab[q - 1] && d[(q - 1) * 4 + 3] > 64) { lab[q - 1] = n; stack[sp++] = q - 1; }
      if (x < W - 1 && !lab[q + 1] && d[(q + 1) * 4 + 3] > 64) { lab[q + 1] = n; stack[sp++] = q + 1; }
      if (q >= W && !lab[q - W] && d[(q - W) * 4 + 3] > 64) { lab[q - W] = n; stack[sp++] = q - W; }
      if (q < N - W && !lab[q + W] && d[(q + W) * 4 + 3] > 64) { lab[q + W] = n; stack[sp++] = q + W; }
    }
    sizes.push(cnt);
  }
  if (n < 2) return;
  const big = Math.max(...sizes.slice(1)), min = Math.max(200 * N / 1920000, big * 0.004);
  for (let p = 0; p < N; p++) { const l = lab[p]; if (l && sizes[l] < min) d[p * 4 + 3] = 0; }
}
// For a clip, or photos of the same size, every frame uses the same crop, so the
// person moves the way they did in the shots instead of being re-centred each frame.
function computeUnion() {
  const fr = S.frames;
  if (fr.length < 2 || fr.some(f => f.W !== fr[0].W || f.H !== fr[0].H)) { S.union = null; return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of fr) { const b = f.bbox; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  S.union = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function recutAll() { for (const f of S.frames) computeCut(f); computeUnion(); drawEdit(); }
let cutTimer = 0;
function recutSoon() { clearTimeout(cutTimer); cutTimer = setTimeout(recutAll, 80); }

// ---------- edit view ----------
const ev = $('editView'), eg = ev.getContext('2d');
let dpr = 1, hover = null;
function sizeEdit() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = ev.getBoundingClientRect();
  ev.width = Math.max(1, Math.round(r.width * dpr)); ev.height = Math.max(1, Math.round(r.height * dpr));
}
function fitView() {
  const f = F(); if (!f) return;
  const s = Math.min(ev.width / f.W, ev.height / f.H) * 0.96;
  S.view = { s, x: (ev.width - f.W * s) / 2, y: (ev.height - f.H * s) / 2 };
}
const liveC = { c: null };
function drawEdit(live) {
  const f = F();
  if (!f || !f.cut || $('s-edit').hidden) return;
  const v = S.view;
  eg.setTransform(1, 0, 0, 1, 0, 0);
  eg.clearRect(0, 0, ev.width, ev.height);
  eg.setTransform(v.s, 0, 0, v.s, v.x, v.y);
  eg.imageSmoothingQuality = 'high';
  if (S.ghost) { eg.globalAlpha = 0.32; eg.drawImage(f.src, 0, 0); eg.globalAlpha = 1; }
  if (live) {
    if (!liveC.c || liveC.c.width !== f.W || liveC.c.height !== f.H) liveC.c = mk(f.W, f.H);
    const g = liveC.c.getContext('2d');
    g.globalCompositeOperation = 'copy'; g.drawImage(f.mask, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.drawImage(f.src, 0, 0);
    g.globalCompositeOperation = 'source-over';
    eg.drawImage(liveC.c, 0, 0);
  } else eg.drawImage(f.cut, 0, 0);
  eg.setTransform(1, 0, 0, 1, 0, 0);
  if (hover) {
    eg.beginPath(); eg.arc(hover.x, hover.y, S.brush * dpr, 0, Math.PI * 2);
    eg.lineWidth = 2 * dpr; eg.strokeStyle = S.mode === 'restore' ? '#00c46a' : '#ff5a3c'; eg.stroke();
  }
}
// A phone's address bar sliding away also counts as a resize, so refit only when the canvas itself changed size.
window.addEventListener('resize', () => {
  if ($('s-edit').hidden) return;
  const r = ev.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  if (Math.abs(r.width * d - ev.width) < 2 && Math.abs(r.height * d - ev.height) < 2) return;
  sizeEdit(); fitView(); drawEdit();
});
$('frame').addEventListener('input', e => {
  S.fi = +e.target.value - 1; const i = S.fi + 1, n = S.frames.length; say('frameO', () => T('frameOf', i, n));
  S.undo = []; S.redo = []; updUndo(); drawEdit();
});

// The brush paints on the frame you're on, or on every frame when that box is ticked.
const targets = () => (S.allFrames && S.frames.length > 1) ? S.frames : [F()];
function copyMask(list = targets()) { return list.map(f => { const c = mk(f.W, f.H); c.getContext('2d').drawImage(f.mask, 0, 0); return { f, c }; }); }
function putMask(snap) { for (const { f, c } of snap) { const g = f.mask.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-over'; } }
function snapshot() { S.undo.push(copyMask()); if (S.undo.length > (S.frames.length > 1 ? 5 : 10)) S.undo.shift(); S.redo = []; updUndo(); }
function updUndo() { $('undo').disabled = !S.undo.length; $('redo').disabled = !S.redo.length; }
function swapMask(from, to) {
  if (!from.length) return;
  const snap = from.pop();
  to.push(copyMask(snap.map(x => x.f))); putMask(snap);
  for (const { f } of snap) computeCut(f);
  updUndo(); computeUnion(); drawEdit();
}
$('undo').addEventListener('click', () => swapMask(S.undo, S.redo));
$('redo').addEventListener('click', () => swapMask(S.redo, S.undo));
$('resetMask').addEventListener('click', () => {
  if (!F() || !F().ai) return; snapshot();
  putMask(targets().map(f => ({ f, c: alphaCanvas(f.ai, f.W, f.H) })));
  for (const f of targets()) computeCut(f);
  computeUnion(); drawEdit(); toast(T('toastReset'));
});
$$('#brushMode button').forEach(b => b.addEventListener('click', () => { S.mode = b.dataset.m; pressSeg('#brushMode button', b); }));
$('ghost').addEventListener('click', () => {
  S.ghost = !S.ghost; say('ghost', () => S.ghost ? T('hidePhoto') : T('showPhoto'));
  $('ghost').setAttribute('aria-pressed', S.ghost); drawEdit();
});
$('fitView').addEventListener('click', () => { fitView(); drawEdit(); });
function bindRange(id, fn, fmt = v => v) {
  const el = $(id), o = $(id + 'O');
  el.addEventListener('input', () => { const v = +el.value; if (o) o.textContent = fmt(v); fn(v); });
}
bindRange('brush', v => { S.brush = v; });
bindRange('clean', v => { S.clean = v; recutSoon(); });
bindRange('smooth', v => { S.smooth = v; recutSoon(); });
$('specks').addEventListener('change', e => { S.specks = e.target.checked; recutSoon(); });
$('allFrames').addEventListener('change', e => { S.allFrames = e.target.checked; S.undo = []; S.redo = []; updUndo(); });

function stamp(x, y) {
  const r = S.brush / S.view.s * dpr;
  for (const f of targets()) {
    const g = f.mask.getContext('2d');
    const grd = g.createRadialGradient(x, y, r * 0.55, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = S.mode === 'restore' ? 'source-over' : 'destination-out';
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
}
function toImg(cx, cy) { const v = S.view; return { x: (cx - v.x) / v.s, y: (cy - v.y) / v.s }; }
const ptrs = new Map();
let stroke = null, pinch = null;
function evPos(e) { const r = ev.getBoundingClientRect(); return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr }; }
ev.addEventListener('pointerdown', e => {
  if (!F() || !F().mask) return;
  ev.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, evPos(e));
  if (ptrs.size === 1) {
    snapshot();
    const p = evPos(e), q = toImg(p.x, p.y);
    stroke = { last: q }; stamp(q.x, q.y); hover = p; drawEdit(true);
  } else if (ptrs.size === 2) {
    if (stroke) { const p = S.undo.pop(); if (p) putMask(p); updUndo(); stroke = null; }
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, v: { ...S.view } };
    hover = null; drawEdit(true);
  }
});
ev.addEventListener('pointermove', e => {
  const p = evPos(e);
  if (!ptrs.has(e.pointerId)) { if (e.pointerType === 'mouse' && F() && F().mask) { hover = p; drawEdit(); } return; }
  ptrs.set(e.pointerId, p);
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const s = clamp(pinch.v.s * d / (pinch.d || 1), 0.1, 30);
    const ix = (pinch.cx - pinch.v.x) / pinch.v.s, iy = (pinch.cy - pinch.v.y) / pinch.v.s;
    S.view = { s, x: cx - ix * s, y: cy - iy * s };
    drawEdit(true);
  } else if (stroke) {
    const q = toImg(p.x, p.y), l = stroke.last;
    const step = Math.max(1, S.brush / S.view.s * dpr * 0.3), dist = Math.hypot(q.x - l.x, q.y - l.y);
    for (let t = step; t <= dist; t += step) stamp(l.x + (q.x - l.x) * t / dist, l.y + (q.y - l.y) * t / dist);
    if (dist >= step) stroke.last = q;
    hover = p; drawEdit(true);
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0) {
    if (e.pointerType !== 'mouse') hover = null;
    if (stroke) { stroke = null; for (const f of targets()) computeCut(f); computeUnion(); }
    drawEdit();
  }
}
ev.addEventListener('pointerup', endPtr);
ev.addEventListener('pointercancel', endPtr);
ev.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; drawEdit(); } });
ev.addEventListener('wheel', e => {
  e.preventDefault(); if (!F()) return;
  const p = evPos(e), v = S.view, s = clamp(v.s * Math.exp(-e.deltaY * 0.0015), 0.1, 30);
  const ix = (p.x - v.x) / v.s, iy = (p.y - v.y) / v.s;
  S.view = { s, x: p.x - ix * s, y: p.y - iy * s }; drawEdit();
}, { passive: false });

// ---------- sticker render ----------
const SZ = 512, pc = $('prev'), pg = pc.getContext('2d');
let fontsReady = null;
function ensureFonts() {
  if (!fontsReady) {
    const fams = ['Luckiest Guy', 'Bagel Fat One', 'Bangers', 'Anton', 'Poppins', 'Baloo 2', 'Baloo Tamma 2'];
    const loads = fams.map(f => document.fonts.load('800 48px "' + f + '"').catch(() => null));
    loads.push(document.fonts.load('800 48px "Baloo 2"', 'धन्यवाद').catch(() => null), document.fonts.load('800 48px "Baloo Tamma 2"', 'ಧನ್ಯವಾದ').catch(() => null));
    fontsReady = Promise.all(loads).catch(() => null);
  }
  return fontsReady;
}
// Where a frame's cut-out lands on the 512 canvas. A clip shares one crop; photos fit one by one.
function personRect(f) {
  const b = S.union || f.bbox, pad = 10 + S.outline, avail = SZ - 2 * pad;
  const s = Math.min(avail / b.w, avail / b.h) * S.person.scale;
  const w = b.w * s, h = b.h * s;
  return { b, x: (SZ - w) / 2 + S.person.dx, y: (SZ - h) / 2 + S.person.dy, w, h };
}
// Emoji are drawn with the phone's own colour emoji font; letters use the chosen font with
// Baloo 2 behind it, so Hindi and Kannada still draw in any font.
const EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", sans-serif';
const emojiRe = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
const graphSeg = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
// Whole characters as people see them, so skin tones, flags and families never split.
function graphemes(str) { return graphSeg ? Array.from(graphSeg.segment(str), x => x.segment) : Array.from(str); }
function fontStr(t) { return '800 ' + t.size + 'px "' + t.font + '", "Baloo 2", "Baloo Tamma 2", Impact, ' + EMOJI_FONT; }
function emojiFont(t) { return t.size + 'px ' + EMOJI_FONT; }
function splitRuns(line) {
  const out = [];
  for (const ch of graphemes(line)) {
    const e = emojiRe.test(ch), last = out[out.length - 1];
    if (last && last.e === e) last.s += ch; else out.push({ s: ch, e });
  }
  return out;
}
function textBox(g, t) {
  const tf = fontStr(t), ef = emojiFont(t), emo = t.kind === 'emoji';
  const lines = t.text.split('\n').map(l => {
    const runs = splitRuns(l);
    let w = 0;
    for (const r of runs) { g.font = r.e ? ef : tf; r.w = g.measureText(r.s).width; w += r.w; }
    return { runs, w };
  });
  const lh = t.size * (emo ? 1.2 : 1.05);
  return { lines, lh, w: Math.max(10, ...lines.map(l => l.w)), h: lh * lines.length };
}
function drawItem(g, t) {
  const bx = textBox(g, t), tf = fontStr(t), ef = emojiFont(t);
  g.save(); g.translate(t.x, t.y); g.rotate(t.rot * Math.PI / 180);
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.miterLimit = 2;
  bx.lines.forEach((ln, i) => {
    const y = (i - (bx.lines.length - 1) / 2) * bx.lh, x0 = -ln.w / 2;
    // The edge goes round letters only; an edge drawn round an emoji turns it into a blob.
    if (t.stroke > 0 && t.kind !== 'emoji') {
      let x = x0; g.font = tf; g.lineWidth = t.stroke * 2; g.strokeStyle = t.edge;
      for (const r of ln.runs) { if (!r.e) g.strokeText(r.s, x, y); x += r.w; }
    }
    let x = x0; g.fillStyle = t.fill;
    for (const r of ln.runs) { g.font = r.e ? ef : tf; g.fillText(r.s, x, y); x += r.w; }
  });
  g.restore();
}
function drawSticker(g, f) {
  g.clearRect(0, 0, SZ, SZ);
  if (!f || !f.cut) return;
  const r = personRect(f), b = r.b;
  const A = mk(SZ, SZ), ag = A.getContext('2d');
  ag.imageSmoothingQuality = 'high';
  ag.drawImage(f.cut, b.x, b.y, b.w, b.h, r.x, r.y, r.w, r.h);
  if (S.outline > 0) {
    const Sil = mk(SZ, SZ), sg = Sil.getContext('2d');
    sg.drawImage(A, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = S.olColor; sg.fillRect(0, 0, SZ, SZ);
    const O = mk(SZ, SZ), og = O.getContext('2d', { willReadFrequently: true });
    const rings = Math.max(1, Math.ceil(S.outline / 3));
    for (let k = 1; k <= rings; k++) {
      const rad = S.outline * k / rings, n = Math.max(12, Math.ceil(2 * Math.PI * rad / 2));
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; og.drawImage(Sil, Math.cos(a) * rad, Math.sin(a) * rad); }
    }
    og.drawImage(Sil, 0, 0);
    const od = og.getImageData(0, 0, SZ, SZ), dd = od.data;
    for (let i = 3; i < dd.length; i += 4) { const v = dd[i]; dd[i] = v < 40 ? 0 : v > 150 ? 255 : Math.round((v - 40) / 110 * 255); }
    og.putImageData(od, 0, 0);
    if (S.shadow) { g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.drawImage(O, 0, 0); g.restore(); }
    else g.drawImage(O, 0, 0);
  }
  g.drawImage(A, 0, 0);
  for (const t of S.texts) { if (t.text.trim()) drawItem(g, t); }
}
// The order frames play in: a clip runs forward; photos can go back and forth.
function order() {
  const n = S.frames.length, o = [...Array(n).keys()];
  if (S.source === 'photos' && S.bounce && n > 2) for (let i = n - 2; i > 0; i--) o.push(i);
  return o;
}
let rq = 0;
function renderSticker() { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => {
  const o = order(), f = S.frames[o[S.pi % o.length]] || F();
  drawSticker(pg, f);
  const t = S.texts.find(x => x.id === S.sel);
  if (t && t.text.trim()) {
    const bx = textBox(pg, t);
    pg.save(); pg.translate(t.x, t.y); pg.rotate(t.rot * Math.PI / 180);
    pg.setLineDash([8, 6]); pg.lineWidth = 2; pg.strokeStyle = '#ff5a3c';
    pg.strokeRect(-bx.w / 2 - 10, -bx.h / 2 - 8, bx.w + 20, bx.h + 16); pg.restore();
  }
}); }
let animT = 0;
function stopAnim() { clearTimeout(animT); animT = 0; }
function startAnim() {
  stopAnim();
  if (!isGif() || !S.playing || $('s-style').hidden) return;
  const tick = () => { S.pi = (S.pi + 1) % order().length; renderSticker(); animT = setTimeout(tick, S.speed); };
  animT = setTimeout(tick, S.speed);
}
$('play').addEventListener('click', () => { S.playing = !S.playing; say('play', () => S.playing ? T('pause') : T('play')); S.playing ? startAnim() : stopAnim(); });
bindRange('speed', v => { S.speed = v; }, v => v + ' ' + T('ms'));
$('bounce').addEventListener('change', e => { S.bounce = e.target.checked; S.pi = 0; });

// ---------- tabs under the picture ----------
function showTab(n) {
  $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === n));
  $$('[data-for]').forEach(p => { p.hidden = !p.dataset.for.split(' ').includes(n); });
}
$$('#tabs button').forEach(b => b.addEventListener('click', () => {
  showTab(b.dataset.tab);
  // open the editor on something this tab can edit
  const want = b.dataset.tab === 'emoji' ? t => t.kind === 'emoji' : b.dataset.tab === 'words' ? t => t.kind !== 'emoji' : null;
  if (want) { const c = S.texts.find(t => t.id === S.sel), n = c && want(c) ? c : S.texts.filter(want).pop(); S.sel = n ? n.id : null; syncTextUI(); renderSticker(); }
}));

// style controls
bindRange('size', v => { S.person.scale = v / 100; renderSticker(); }, v => v + '%');
bindRange('outline', v => { S.outline = v; renderSticker(); });
$$('#olColors .sw').forEach(b => b.addEventListener('click', () => { S.olColor = b.dataset.c; pressSeg('#olColors .sw', b); renderSticker(); }));
$('olCustom').addEventListener('input', e => { S.olColor = e.target.value; $$('#olColors .sw').forEach(x => x.setAttribute('aria-pressed', false)); renderSticker(); });
$('shadow').addEventListener('change', e => { S.shadow = e.target.checked; renderSticker(); });

// texts
function addText(str, quiet) {
  const first = !S.texts.some(t => t.kind !== 'emoji');
  const t = { id: S.nextId++, kind: 'text', text: str, font: T('textFont'), size: 56, stroke: 7, rot: -4, fill: '#ffffff', edge: '#111111', x: SZ / 2, y: first ? SZ - 64 : SZ / 2 };
  S.texts.push(t); S.sel = t.id; syncTextUI();
  if (!quiet) { renderSticker(); $('tText').focus(); $('tText').select(); }
}
// An emoji is its own item: drag it, pinch or slide to resize, tilt it, delete it.
function addEmoji(e) {
  const k = S.texts.filter(t => t.kind === 'emoji').length % 5;
  const t = { id: S.nextId++, kind: 'emoji', text: e, font: 'Luckiest Guy', size: 96, stroke: 0, rot: 0, fill: '#ffffff', edge: '#111111', x: SZ * 0.8 - k * 70, y: SZ * 0.2 + (k % 2) * 40 };
  S.texts.push(t); S.sel = t.id; syncTextUI(); renderSticker();
}
const EMOJIS = ['😂', '🤣', '😍', '🥰', '😘', '😎', '🤩', '🤔', '😮', '🙄', '😅', '😢', '😭', '😡', '🙈', '🙏', '👍', '👌', '✌️', '👏', '💪', '🔥', '❤️', '💯', '🎉', '✨'];
function buildEmojiRow() {
  const row = $('emojiRow'); row.textContent = '';
  for (const e of EMOJIS) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = e; b.setAttribute('aria-label', T('emojiAddOne', e));
    b.addEventListener('click', () => addEmoji(e));
    row.appendChild(b);
  }
}
function addTypedEmoji() {
  const v = $('emojiIn').value, picks = graphemes(v).filter(ch => emojiRe.test(ch)).slice(0, 4);
  if (!picks.length) { toast(T('emojiNone')); return; }
  addEmoji(picks.join('')); $('emojiIn').value = '';
}
$('emojiAdd').addEventListener('click', addTypedEmoji);
$('emojiIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTypedEmoji(); } });
function syncTextUI() {
  const list = $('textList'); list.textContent = '';
  for (const t of S.texts) {
    const b = document.createElement('button');
    b.textContent = t.text.trim() || T('empty'); b.setAttribute('aria-pressed', t.id === S.sel);
    b.addEventListener('click', () => { S.sel = t.id; syncTextUI(); renderSticker(); });
    list.appendChild(b);
  }
  const t = S.texts.find(x => x.id === S.sel);
  $('textEd').hidden = !t;
  if (!t) return;
  const emo = t.kind === 'emoji';
  showTab(emo ? 'emoji' : 'words');
  $('tFontRow').hidden = $('tStrokeRow').hidden = $('tColorRow').hidden = emo;
  $('tText').value = t.text; $('tFont').value = t.font;
  $('tSize').value = t.size; $('tSizeO').textContent = t.size;
  $('tStroke').value = t.stroke; $('tStrokeO').textContent = t.stroke;
  $('tRot').value = t.rot; $('tRotO').textContent = t.rot + '°';
  $('tFill').value = t.fill; $('tEdge').value = t.edge;
}
const cur = () => S.texts.find(x => x.id === S.sel);
$('addText').addEventListener('click', () => addText(T('yourText')));
$('tText').addEventListener('input', e => { const t = cur(); if (!t) return; t.text = e.target.value; t.auto = false; const b = $('textList').querySelector('[aria-pressed=true]'); if (b) b.textContent = t.text.trim() || T('empty'); renderSticker(); });
$('tFont').addEventListener('change', e => { const t = cur(); if (!t) return; t.font = e.target.value; document.fonts.load('800 48px "' + t.font + '"').then(renderSticker, renderSticker); });
bindRange('tSize', v => { const t = cur(); if (t) { t.size = v; renderSticker(); } });
bindRange('tStroke', v => { const t = cur(); if (t) { t.stroke = v; renderSticker(); } });
bindRange('tRot', v => { const t = cur(); if (t) { t.rot = v; renderSticker(); } }, v => v + '°');
$('tFill').addEventListener('input', e => { const t = cur(); if (t) { t.fill = e.target.value; renderSticker(); } });
$('tEdge').addEventListener('input', e => { const t = cur(); if (t) { t.edge = e.target.value; renderSticker(); } });
$('tDel').addEventListener('click', () => { S.texts = S.texts.filter(x => x.id !== S.sel); S.sel = S.texts.length ? S.texts[S.texts.length - 1].id : null; syncTextUI(); renderSticker(); });

// drag / pinch on preview
const pp = new Map(); let drag = null, ppinch = null;
function prevPos(e) { const r = pc.getBoundingClientRect(); return { x: (e.clientX - r.left) * SZ / r.width, y: (e.clientY - r.top) * SZ / r.height }; }
function hitText(p) {
  for (let i = S.texts.length - 1; i >= 0; i--) {
    const t = S.texts[i]; if (!t.text.trim()) continue;
    const bx = textBox(pg, t), a = -t.rot * Math.PI / 180, dx = p.x - t.x, dy = p.y - t.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(lx) <= bx.w / 2 + 14 && Math.abs(ly) <= bx.h / 2 + 12) return t;
  }
  return null;
}
pc.addEventListener('pointerdown', e => {
  if (!F() || !F().cut) return;
  pc.setPointerCapture(e.pointerId);
  const p = prevPos(e); pp.set(e.pointerId, p);
  if (pp.size === 1) {
    const t = hitText(p);
    if (t) { S.sel = t.id; syncTextUI(); drag = { t, ox: t.x - p.x, oy: t.y - p.y }; }
    else drag = { person: true, ox: S.person.dx - p.x, oy: S.person.dy - p.y };
    renderSticker();
  } else if (pp.size === 2) {
    const [a, b] = [...pp.values()];
    const target = drag && drag.t ? drag.t : null;
    ppinch = { d: Math.hypot(a.x - b.x, a.y - b.y), target, start: target ? target.size : S.person.scale };
    drag = null;
  }
});
pc.addEventListener('pointermove', e => {
  if (!pp.has(e.pointerId)) return;
  const p = prevPos(e); pp.set(e.pointerId, p);
  if (ppinch && pp.size >= 2) {
    const [a, b] = [...pp.values()], k = Math.hypot(a.x - b.x, a.y - b.y) / (ppinch.d || 1);
    if (ppinch.target) { ppinch.target.size = Math.round(clamp(ppinch.start * k, 16, 220)); syncTextUI(); }
    else { S.person.scale = clamp(ppinch.start * k, 0.4, 1.7); $('size').value = Math.round(S.person.scale * 100); $('sizeO').textContent = $('size').value + '%'; }
    renderSticker();
  } else if (drag) {
    if (drag.t) { drag.t.x = clamp(p.x + drag.ox, 0, SZ); drag.t.y = clamp(p.y + drag.oy, 0, SZ); }
    else { S.person.dx = clamp(p.x + drag.ox, -SZ / 2, SZ / 2); S.person.dy = clamp(p.y + drag.oy, -SZ / 2, SZ / 2); }
    renderSticker();
  }
});
function endPrev(e) { pp.delete(e.pointerId); if (pp.size < 2) ppinch = null; if (!pp.size) drag = null; }
pc.addEventListener('pointerup', endPrev); pc.addEventListener('pointercancel', endPrev);

// ---------- export: still sticker ----------
function toBlob(c, type, q) { return new Promise(r => c.toBlob(r, type, q)); }
function showSave(gif) {
  $('stickerSave').hidden = gif; $('gifSave').hidden = !gif;
  say('final', () => gif ? T('altGif') : T('altSticker'), 'alt');
}
async function exportSticker() {
  showSave(false);
  if (!F() || !F().cut) return;
  await ensureFonts();
  const c = mk(SZ, SZ), g = c.getContext('2d'); drawSticker(g, F());
  let blob = null;
  for (const q of [0.92, 0.85, 0.75, 0.65, 0.55, 0.45]) {
    blob = await toBlob(c, 'image/webp', q);
    if (!blob || blob.type !== 'image/webp' || blob.size <= 100 * 1024) break;
  }
  S.lastPng = await toBlob(c, 'image/png');
  const isWebp = blob && blob.type === 'image/webp';
  S.lastBlob = isWebp ? blob : null;
  $('saveWebp').disabled = !isWebp;
  const url = c.toDataURL(isWebp ? 'image/webp' : 'image/png', 0.9);
  $('final').src = url; S.lastUrl = isWebp ? await blobUrl(blob) : url;
  const kb = isWebp ? Math.round(blob.size / 1024) : 0, ok = isWebp && blob.size <= 100 * 1024;
  say('finalInfo', () => isWebp ? T('infoWebp', kb, ok) : T('infoNoWebp'));
}
function blobUrl(b) { return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); }

// ---------- export: GIF and animated sticker ----------
let gifLib = null;
function loadGifLib() {
  if (window.gifenc) return Promise.resolve(window.gifenc);
  if (!gifLib) gifLib = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = BASE + 'lib/gifenc.js';
    s.onload = () => window.gifenc ? res(window.gifenc) : rej(new Error('GIF encoder missing'));
    s.onerror = () => { gifLib = null; rej(new Error('could not load the GIF encoder')); };
    document.head.appendChild(s);
  });
  return gifLib;
}
function renderFrames() {
  const o = order(), out = [];
  for (const i of o) { const c = mk(SZ, SZ); drawSticker(c.getContext('2d'), S.frames[i]); out.push(c); }
  return out;
}
let finalUrl = null;
async function exportGif() {
  showSave(true);
  if (!S.frames.length || !F().cut) return;
  say('finalInfo', () => T('gifMaking'));
  $('saveGif').disabled = $('saveAnim').disabled = $('shareGif').disabled = true;
  try {
    await ensureFonts();
    const { GIFEncoder, quantize, applyPalette } = await loadGifLib();
    const frames = renderFrames(), see = S.gifBg === 'none';
    const rgba = frames.map(c => {
      const g = c.getContext('2d', { willReadFrequently: true });
      if (!see) { const t = mk(SZ, SZ), tg = t.getContext('2d'); tg.fillStyle = S.gifBg === 'black' ? '#000' : '#fff'; tg.fillRect(0, 0, SZ, SZ); tg.drawImage(c, 0, 0); return tg.getImageData(0, 0, SZ, SZ).data; }
      const d = g.getImageData(0, 0, SZ, SZ).data;
      // GIF pixels are fully see-through or fully solid.
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; } else d[i + 3] = 255; }
      return d;
    });
    // One shared palette for all frames, so colours don't shimmer.
    const step = Math.max(1, Math.round(rgba.length / 6)), parts = [];
    for (let i = 0; i < rgba.length; i += step) parts.push(rgba[i]);
    const sample = new Uint8ClampedArray(parts.length * SZ * SZ * 4);
    parts.forEach((p, i) => sample.set(p, i * SZ * SZ * 4));
    const fmt = see ? 'rgba4444' : 'rgb565';
    const palette = see ? quantize(sample, 256, { format: fmt, oneBitAlpha: true, clearAlpha: true, clearAlphaColor: 0 }) : quantize(sample, 256, { format: fmt });
    let tIndex = see ? palette.findIndex(c => c[3] === 0) : -1;
    if (see && tIndex < 0) { palette[palette.length - 1] = [0, 0, 0, 0]; tIndex = palette.length - 1; }
    const gif = GIFEncoder();
    rgba.forEach((d, i) => {
      const idx = applyPalette(d, palette, fmt);
      if (see) for (let p = 0; p < idx.length; p++) if (d[p * 4 + 3] === 0) idx[p] = tIndex;
      const opts = { delay: S.speed, repeat: 0 };
      if (i === 0) opts.palette = palette;
      if (see) { opts.transparent = true; opts.transparentIndex = tIndex; opts.dispose = 2; }
      gif.writeFrame(idx, SZ, SZ, opts);
    });
    gif.finish();
    S.gifBlob = new Blob([gif.bytes()], { type: 'image/gif' });
    if (finalUrl) URL.revokeObjectURL(finalUrl);
    finalUrl = URL.createObjectURL(S.gifBlob);
    $('final').src = finalUrl;
    S.animBlob = await animatedWebp(frames, S.speed);
    const gk = Math.round(S.gifBlob.size / 1024);
    const nf = frames.length, secs = (nf * S.speed / 1000).toFixed(1), anim = S.animBlob;
    const ak = anim ? Math.round(anim.size / 1024) : 0, aok = anim && anim.size <= 500 * 1024;
    say('finalInfo', () => T('gifInfo', nf, secs, gk) + (anim ? T('animInfo', ak, aok) : T('animNone')));
    $('saveGif').disabled = $('shareGif').disabled = false; $('saveAnim').disabled = !S.animBlob;
  } catch (e) {
    const m = e.message || e; say('finalInfo', () => T('gifErr', m));
  }
}
$$('#gifBg button').forEach(b => b.addEventListener('click', () => { S.gifBg = b.dataset.bg; pressSeg('#gifBg button', b); exportGif(); }));
// Animated WebP: encode each frame as a still WebP, then wrap them in one animated file.
async function webpChunks(c, q) {
  const blob = await toBlob(c, 'image/webp', q);
  if (!blob || blob.type !== 'image/webp') return null;
  const b = new Uint8Array(await blob.arrayBuffer()), out = [];
  for (let p = 12; p + 8 <= b.length;) {
    const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
    const sz = (b[p + 4] | b[p + 5] << 8 | b[p + 6] << 16 | b[p + 7] << 24) >>> 0, end = p + 8 + sz + (sz & 1);
    if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') out.push(b.subarray(p, end));
    p = end;
  }
  return out;
}
function u24(v) { return [v & 255, v >> 8 & 255, v >> 16 & 255]; }
function u32(v) { return [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24 & 255]; }
function chunk(id, data) {
  const pad = data.length & 1, out = new Uint8Array(8 + data.length + pad);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  out.set(u32(data.length), 4); out.set(data, 8); return out;
}
function concat(parts) { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; }
async function animatedWebp(frames, ms) {
  const dur = Math.max(8, Math.round(ms));
  let best = null;
  for (const q of [0.8, 0.7, 0.6, 0.5, 0.4, 0.3]) {
    const anmf = [];
    for (const c of frames) {
      const ch = await webpChunks(c, q);
      if (!ch || !ch.length) return null;
      const head = new Uint8Array([...u24(0), ...u24(0), ...u24(SZ - 1), ...u24(SZ - 1), ...u24(dur), 0x03]);
      anmf.push(chunk('ANMF', concat([head, ...ch])));
    }
    const vp8x = chunk('VP8X', new Uint8Array([0x12, 0, 0, 0, ...u24(SZ - 1), ...u24(SZ - 1)]));
    const anim = chunk('ANIM', new Uint8Array([0, 0, 0, 0, 0, 0]));
    const body = concat([new Uint8Array([87, 69, 66, 80]), vp8x, anim, ...anmf]);
    const file = concat([new Uint8Array([82, 73, 70, 70, ...u32(body.length)]), body]);
    best = new Blob([file], { type: 'image/webp' });
    if (file.length <= 500 * 1024) break;
  }
  return best;
}

// ---------- saving ----------
let dlApi = null, dlTried = false;
async function getDl() {
  if (dlTried) return dlApi;
  dlTried = true;
  try { dlApi = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { dlApi = null; }
  return dlApi;
}
getDl();
function stamp8() { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
async function saveFile(blob, name) {
  if (!blob) return;
  const api = await getDl();
  if (api) {
    try { await api.save({ filename: name, data: blob }); toast(T('saved', name)); }
    catch (e) {
      const code = e && e.code;
      if (code === 'declined') toast(T('notSaved'));
      else if (code === 'host_unavailable') toast(T('hostUnavailable'), 5000);
      else if (code === 'rate_limited') toast(T('rateLimited'));
      else toast(T('saveUnavailable'), 5000);
    }
    return;
  }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(T('saving', name));
  } catch (e) { toast(T('saveUnavailable'), 5000); }
}
$('saveWebp').addEventListener('click', () => saveFile(S.lastBlob, 'sticker-' + stamp8() + '.webp'));
$('savePng').addEventListener('click', () => saveFile(S.lastPng, 'sticker-' + stamp8() + '.png'));
$('saveGif').addEventListener('click', () => saveFile(S.gifBlob, 'sticker-' + stamp8() + '.gif'));
$('saveAnim').addEventListener('click', () => saveFile(S.animBlob, 'animated-sticker-' + stamp8() + '.webp'));
// Share opens the phone's own share sheet, so a sticker or GIF can go straight into a chat.
const canShare = (() => {
  try {
    const pol = document.permissionsPolicy || document.featurePolicy;
    if (pol && pol.allowsFeature && !pol.allowsFeature('web-share')) return false;
    return !!navigator.share && !!navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] });
  } catch (e) { return false; }
})();
if (canShare) ['saveWebp', 'saveGif'].forEach(i => $(i).classList.add('two')); // one main button at a time
$$('[data-share]').forEach(b => { b.hidden = !canShare; b.addEventListener('click', async () => {
  const gif = isGif(), blob = gif ? S.gifBlob : S.lastPng; if (!blob) return;
  try { await navigator.share({ files: [new File([blob], 'sticker-' + stamp8() + (gif ? '.gif' : '.png'), { type: blob.type })] }); }
  catch (e) { if (!e || e.name !== 'AbortError') toast(T('shareFail')); }
}); });
$('copyImg').addEventListener('click', async () => {
  try {
    if (!S.lastPng || !window.ClipboardItem) throw 0;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': S.lastPng })]);
    toast(T('copied'));
  } catch (e) { toast(T('copyBlocked')); }
});

// ---------- my stickers (this browser only) ----------
const KEY = 'stickersmash.v1';
// Only accept what this page itself saves: small base64 WebP or PNG data URLs.
const okUrl = u => typeof u === 'string' && u.length < 400000 && /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(u);
function loadTray() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter(s => s && okUrl(s.url)).slice(0, 24) : [];
  } catch (e) { return []; }
}
function saveTray(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
function dataUrlToBlob(u) {
  const [h, b64] = u.split(','), mime = (h.match(/data:([^;]+)/) || [])[1] || 'image/png';
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
function drawTray() {
  const a = loadTray(), el = $('tray'); el.textContent = '';
  $('clearTray').hidden = !a.length;
  $('trayCount').textContent = a.length ? T('trayCount', a.length) : '';
  a.forEach((s, i) => {
    const f = document.createElement('figure');
    const img = document.createElement('img'); img.src = s.url; img.alt = T('traySaved', i + 1); img.className = 'checker';
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕'; x.setAttribute('aria-label', T('trayRemove', i + 1));
    x.addEventListener('click', () => { const b = loadTray(); b.splice(i, 1); saveTray(b); drawTray(); });
    const sv = document.createElement('button'); sv.className = 's'; sv.textContent = T('traySave');
    sv.addEventListener('click', () => saveFile(dataUrlToBlob(s.url), 'sticker-' + (i + 1) + (s.url.startsWith('data:image/webp') ? '.webp' : '.png')));
    f.append(img, x, sv); el.appendChild(f);
  });
}
$('clearTray').addEventListener('click', () => {
  if ($('clearTray').dataset.sure !== '1') { $('clearTray').dataset.sure = '1'; say('clearTray', () => T('tapAgain')); setTimeout(() => { $('clearTray').dataset.sure = ''; say('clearTray', () => T('clearTray')); }, 4000); return; }
  try { localStorage.removeItem(KEY); } catch (e) {}
  $('clearTray').dataset.sure = ''; say('clearTray', () => T('clearTray'));
  drawTray(); toast(T('removedAll'));
});
$('keep').addEventListener('click', () => {
  if (!S.lastUrl || !okUrl(S.lastUrl)) { toast(T('tooLargeKeep')); return; }
  const a = loadTray(); a.unshift({ url: S.lastUrl, at: Date.now() });
  if (a.length > 24) a.length = 24;
  if (saveTray(a)) { drawTray(); toast(T('kept', a.length)); }
  else toast(T('noRoom'));
});
drawTray();

// ---------- words on the page ----------
function applyWords() {
  document.title = T('title');
  $$('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); });
  $$('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', T(el.dataset.i18nAria)));
  $$('[data-i18n-ph]').forEach(el => el.setAttribute('placeholder', T(el.dataset.i18nPh)));
  buildEmojiRow();
}
// An earlier version could save a language choice here; English is the only one now.
try { localStorage.removeItem('stickersmash.lang'); } catch (e) {}
say('ghost', () => S.ghost ? T('hidePhoto') : T('showPhoto'));
say('play', () => S.playing ? T('pause') : T('play'));
say('toSave', () => T('toSaveSticker'));
say('final', () => T('altSticker'), 'alt');
say('status', () => T('ready'));
$('fine').open = innerWidth >= 760;
setKind(S.kind); sayDetail();
showTab('words');
applyWords();
go('photo');
}
