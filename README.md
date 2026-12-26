# Sticker smash

A single-page sticker maker that runs entirely in the browser. Pick a photo, it cuts the person out with an on-device AI model, you fix the edges with a brush, add an outline and text, and save a 512×512 WebP sized for WhatsApp stickers (or a PNG).

No backend, no build step, no install. The photo never leaves the device.

## Run it

Chrome blocks this page when it is opened straight from a file (`file://`), because it loads its model with `fetch` and starts a Web Worker. Serve the folder over HTTP instead.

**Laptop**

```bash
python -m http.server 8000
```

Then open http://localhost:8000. To use it on your phone, open `http://<laptop-wifi-ip>:8000` with both devices on the same Wi-Fi.

**Android (Termux)**

```bash
pkg install python
cd /path/to/sticker-smash
python -m http.server 8080
```

Then open http://localhost:8080 in Chrome.

**GitHub Pages**

Settings → Pages → Deploy from a branch → `main` / root. The site gets an https address that works on any phone. Each model file is about 22 MB, under GitHub's 100 MB file limit.

## How it works

| Path | What it is |
| --- | --- |
| `index.html` | UI and all canvas work: brushes, edge clean-up, outline, text, export |
| `worker.js` | The cut-out engine. Runs as a Web Worker started from a Blob URL, or on the page itself as a fallback |
| `ort/` | onnxruntime-web 1.17.3 (WASM build, single thread) |
| `models/` | ISNet background-removal model in 22 MB pieces. `best-*` is the fp16 model (88 MB), `fast-*` the int8 model (44 MB) |

1. The photo is drawn to a canvas, capped at 1600 px on its longest side.
2. A 1024×1024 copy becomes a CHW `Float32Array` normalised as `(value - 128) / 256`.
3. The worker runs the ONNX session and returns a 0–1 mask, which becomes the image's alpha channel. The model is cached in IndexedDB after the first download.
4. Restore and Erase brushes paint the mask (`source-over` / `destination-out`). On release the mask is blurred (optional), passed through a smoothstep curve (the Clean edges slider), and small loose islands are removed with a flood fill.
5. The sticker is cropped to the cut-out, fitted to 512×512, outlined by stamping a solid silhouette around rings (a dilation), then text is drawn with `strokeText` + `fillText`.
6. Export steps WebP quality down until the file is under 100 KB.

## WhatsApp

A saved sticker shared from the gallery arrives in WhatsApp as a picture. To use it as a real sticker, WhatsApp needs a pack of at least 3 stickers from a sticker-pack app: make 3 or more here, save them, and import them into such an app.

## Licences

- Model files in `models/` come from `@imgly/background-removal-data` 1.4.5 and are licensed under the GNU AGPL v3 (`licenses/imgly-background-removal-data-AGPL-3.0.md`). If you host this publicly, keep this source available.
- `ort/` is onnxruntime-web, MIT licensed (`licenses/onnxruntime-web-MIT.txt`).
