// Background removal engine: loads an ISNet ONNX model (from the page's own files)
// with onnxruntime-web (WASM, single thread) and returns a 1024x1024 mask.
// The same file runs as a Web Worker (started from a blob URL) or, as a fallback,
// directly in the page through a <script> tag.
var StickerEngine = (function () {
  var BASE = '';
  var MODELS = {
    fast: { files: ['models/fast-0.bin', 'models/fast-1.bin'], size: 44342436, sha256: '7001d60734fdc112dd9c062635fb59cd401fb82a9d4213134bce4dbd655c803a' },
    best: { files: ['models/best-0.bin', 'models/best-1.bin', 'models/best-2.bin', 'models/best-3.bin'], size: 88188479, sha256: 'b6e8497ba978a6f5fbb647e419d2696cd80df5a23cb6a8ea532021911bd76acb' }
  };
  var DB = 'stickersmash-models', STORE = 'm', VERSION_TAG = 'isnet-1.4.5';
  var session = null, loaded = null, ortReady = null;
  var inWorker = typeof window === 'undefined';

  function idb() {
    return new Promise(function (res, rej) {
      var r;
      try { r = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  async function cacheGet(key) {
    try {
      var db = await idb();
      return await new Promise(function (res) {
        var q = db.transaction(STORE).objectStore(STORE).get(key);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { res(null); };
      });
    } catch (e) { return null; }
  }
  async function cachePut(key, val) {
    try {
      var db = await idb();
      await new Promise(function (res) {
        var t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).put(val, key);
        t.oncomplete = res; t.onerror = res; t.onabort = res;
      });
    } catch (e) { /* storage may be unavailable or full */ }
  }

  // Check the model bytes against a known SHA-256, so a corrupted download or a
  // tampered cache is never run. Skipped only where the browser has no Web Crypto
  // (plain-http pages on a local network).
  async function verify(bytes, m) {
    var subtle = self.crypto && self.crypto.subtle;
    if (!subtle) return true;
    var d = new Uint8Array(await subtle.digest('SHA-256', bytes)), hex = '';
    for (var i = 0; i < d.length; i++) hex += (d[i] < 16 ? '0' : '') + d[i].toString(16);
    return hex === m.sha256;
  }

  async function fetchModel(name, post) {
    var key = VERSION_TAG + ':' + name, m = MODELS[name];
    var cached = await cacheGet(key);
    if (cached && cached.byteLength === m.size && await verify(cached, m)) {
      post({ type: 'progress', loaded: 1, total: 1, cached: true });
      return new Uint8Array(cached);
    }
    var out = new Uint8Array(m.size), pos = 0;
    for (var i = 0; i < m.files.length; i++) {
      var r = await fetch(BASE + m.files[i]);
      if (!r.ok) throw new Error('could not download the model (' + r.status + ')');
      var reader = r.body.getReader();
      for (;;) {
        var c = await reader.read();
        if (c.done) break;
        if (pos + c.value.length > m.size) throw new Error('model download was the wrong size');
        out.set(c.value, pos);
        pos += c.value.length;
        post({ type: 'progress', loaded: pos, total: m.size });
      }
    }
    if (pos !== m.size) throw new Error('model download was incomplete, please try again');
    if (!(await verify(out, m))) throw new Error('the model download did not match the expected file, please try again');
    cachePut(key, out.buffer);
    return out;
  }

  function loadOrt() {
    if (ortReady) return ortReady;
    ortReady = (async function () {
      if (typeof ort === 'undefined') {
        if (inWorker) importScripts(BASE + 'ort/ort.wasm.min.js');
        else await new Promise(function (res, rej) {
          var s = document.createElement('script');
          s.src = BASE + 'ort/ort.wasm.min.js';
          s.onload = res; s.onerror = function () { rej(new Error('could not load the cut-out engine')); };
          document.head.appendChild(s);
        });
      }
      ort.env.wasm.wasmPaths = BASE + 'ort/';
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
    })();
    ortReady.catch(function () { ortReady = null; });
    return ortReady;
  }

  async function load(name, post) {
    if (loaded === name && session) return;
    await loadOrt();
    var bytes = await fetchModel(name, post);
    post({ type: 'status', text: 'Starting the cut-out engine…' });
    if (session) { try { await session.release(); } catch (e) {} session = null; }
    session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    loaded = name;
  }

  async function handle(m, post) {
    try {
      if (m.base) BASE = m.base;
      if (m.type !== 'run') return;
      await load(m.model, post);
      post({ type: 'status', text: 'Cutting you out…' });
      if (!inWorker) await new Promise(function (r) { setTimeout(r, 50); }); // let the page paint first
      var t0 = Date.now();
      var input = new ort.Tensor('float32', m.input, [1, 3, 1024, 1024]);
      var feeds = {}; feeds[session.inputNames[0]] = input;
      var res = await session.run(feeds);
      var data = res[session.outputNames[0]].data;
      var outArr = new Float32Array(data.length), lo = Infinity, hi = -Infinity, i;
      for (i = 0; i < data.length; i++) { var v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      var k = 1 / (hi - lo || 1);
      for (i = 0; i < data.length; i++) outArr[i] = (data[i] - lo) * k;
      post({ type: 'mask', mask: outArr, ms: Date.now() - t0, engineReady: true }, [outArr.buffer]);
    } catch (err) {
      post({ type: 'error', message: String((err && err.message) || err), engineReady: !!session });
    }
  }
  return { handle: handle };
})();

if (typeof window === 'undefined') {
  self.onmessage = function (e) {
    StickerEngine.handle(e.data, function (msg, transfer) { postMessage(msg, transfer || []); });
  };
}
