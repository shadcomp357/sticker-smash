# Sticker smash

Turn a photo of yourself into a WhatsApp-ready sticker, right in your phone's browser.

Sticker smash cuts the person out of a photo with an AI model that runs on your device, lets you fix the edges by hand, adds a sticker-style outline and text, and saves a 512×512 transparent image sized for WhatsApp stickers.

It is built to fix the common problems with automatic sticker makers, such as raised fingers getting cut off, jagged edges around hands, and bits of the background left behind.

- No sign-up, no backend, nothing to compile.
- Your photo never leaves your phone. The cut-out runs in the browser.
- Works on Android and iPhone browsers, and on laptops.

## Features

| Step | What you can do |
| --- | --- |
| **1. Photo** | Take a photo or pick one from your gallery. Choose **Best** (88 MB model, cleanest edges) or **Fast** (44 MB, for older phones). The model downloads once and is then remembered. |
| **2. Edges** | **Restore** brush paints back anything the AI missed, like fingers or hair. **Erase** brush removes leftovers, like a chair. Pinch to zoom, undo and redo. Sliders to clean and smooth edges, and an automatic clean-up of loose specks. |
| **3. Style** | Outline width and colour (white, black, yellow or any colour), optional soft shadow. Drag and pinch to move and resize yourself. Add several text lines with a choice of fonts (including Hindi and Kannada), size, edge colour and tilt. |
| **4. Save** | Save a **WebP** sticker (512×512, kept under WhatsApp's 100 KB limit) or a **PNG**. Keep stickers in a "My stickers" tray on your phone so you can build a pack. |

## Open it

The app is a static web page, so it has to be served from a web address. It does **not** work if you open `index.html` straight from a downloaded zip (`file://`), because the browser blocks the model download and background worker there.

### Hosted on GitHub Pages

Once GitHub Pages is turned on for this repository (Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`), the app is at:

```
https://shadcomp357.github.io/sticker-smash/
```

Open that address on any phone or laptop.

### Run it yourself

From the project folder on a laptop:

```bash
python -m http.server 8000
```

Open http://localhost:8000. To try it on your phone, connect both to the same Wi-Fi and open `http://<your-laptop-ip>:8000` on the phone.

## Install on Android

1. Open the app address in **Chrome**.
2. Tap the **⋮** menu, then **Add to Home screen** (on some phones it says **Install app**).
3. Tap **Add**. Sticker smash now opens from its own icon.

The first time you pick a photo, the model downloads (88 MB for Best, 44 MB for Fast). Use Wi-Fi for that step. After that it loads from your phone.

**Run it offline on Android with Termux (optional)**

1. Install Termux.
2. Copy this folder to your phone and unzip it.
3. In Termux:
   ```bash
   pkg install python
   termux-setup-storage
   cd ~/storage/downloads/sticker-smash
   python -m http.server 8080
   ```
4. Open http://localhost:8080 in Chrome.

## Install on iPhone and iPad

1. Open the app address in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Tap **Add**. Sticker smash now opens from its own icon.

Things to know on iPhone:

- Choose **Fast** quality if the page reloads or stops during the cut-out. Safari gives web pages less memory than Chrome on Android, and the Best model is large.
- Safari can't make WebP files, so the app saves a **PNG** instead. Sticker apps accept PNG and convert it.
- The Smooth edges slider has no effect on older iOS versions (before iOS 18).

## Getting stickers into WhatsApp

**As a picture:** save the sticker, then share it from your gallery or files to any chat. It arrives as an image, not a sticker.

**As a real sticker:** WhatsApp only takes stickers that come in a pack of at least 3, added through a sticker app.

1. Make 3 or more stickers in Sticker smash and save them.
2. Install a free sticker pack maker app (Play Store on Android, App Store on iPhone).
3. Create a new pack in that app and import your saved stickers.
4. Tap **Add to WhatsApp**.

## Privacy and security

- **Photos stay on the device.** The cut-out runs in the browser. Nothing is uploaded, and there is no server, account, cookie or tracking.
- **Keep in my stickers** stores finished stickers as small images in the browser's local storage, on that device only. Anyone using the same browser can see them, and other pages served from the same address (`<user>.github.io`) can read that storage too, so don't host untrusted pages under the same GitHub account. **Remove all kept stickers** deletes them, and so does clearing the site's data.
- **Fonts are self-hosted** in `fonts/`, so opening the page sends no requests to Google or any other third party.
- **Model integrity:** after download, and each time it loads from the cache, the model is checked against a known SHA-256 before it runs. The check needs Web Crypto, which browsers only offer on https or localhost.
- **Content Security Policy:** `index.html` carries a strict CSP. The page can only load its own files, its one inline script is pinned by hash, and it can only start workers from its own files or Blob URLs.
- **Stored data is validated:** the sticker tray only shows base64 WebP or PNG data images, so tampered storage can't load outside URLs.
- **Not covered:** GitHub Pages can't send security headers such as `frame-ancestors`, so another site could embed the page in a frame. GitHub itself keeps standard server logs for Pages visits.

## Visitor counts

GitHub has no visitor analytics for Pages sites. Insights → Traffic in the repository only counts visits to the repository on github.com, for the last 14 days.

For free, cookie-free counts, use a privacy-friendly service such as GoatCounter or Cloudflare Web Analytics. Each gives you a small script tag, and the CSP in `index.html` then has to allow that service's script and request hosts.

## Stop serving

- **GitHub Pages:** Settings → Pages, then **Unpublish site** in the menu next to the live address (or set the branch to **None** and save). Making the repository private on a free plan also stops the site.
- **Local server:** press **Ctrl+C** in the terminal running `python -m http.server`. In Termux, tap **CTRL** on the extra-keys row, then **C**.

## How it works

| Path | What it is |
| --- | --- |
| `index.html` | The whole UI and canvas work: brushes, edge clean-up, outline, text, export |
| `worker.js` | The cut-out engine. Runs as a Web Worker started from a Blob URL, or on the page itself as a fallback |
| `ort/` | onnxruntime-web 1.17.3 (WASM, single thread) |
| `fonts/`, `fonts.css` | Self-hosted fonts (Fontsource builds, OFL-1.1 and Apache-2.0) |
| `models/` | ISNet background-removal model in 22 MB pieces. `best-*` is fp16 (88 MB), `fast-*` is int8 (44 MB) |

1. The photo is drawn to a canvas, capped at 1600 px on its longest side.
2. A 1024×1024 copy becomes a CHW `Float32Array` normalised as `(value - 128) / 256`.
3. The worker runs the ONNX model and returns a 0–1 mask, used as the image's alpha channel. The model is cached in IndexedDB after the first download.
4. The Restore and Erase brushes paint the mask (`source-over` and `destination-out`). When you lift your finger, the mask is optionally blurred, passed through a smoothstep curve (Clean edges slider), and small loose islands are removed with a flood fill.
5. The sticker is cropped to the cut-out and fitted to 512×512. The outline is made by stamping a solid silhouette around rings (a dilation). Text is drawn with `strokeText` and `fillText`.
6. Export lowers WebP quality step by step until the file is under 100 KB.

## Testing status

Tested in desktop Chromium on a sample selfie, where it kept raised fingers that WhatsApp's own sticker maker cut off. Not yet tested on a real Android phone or iPhone. The privacy fixes (self-hosted fonts, CSP, model hash check, storage validation) were tested in headless Chromium, including inside a sandboxed frame.

## Licences

- `models/` comes from `@imgly/background-removal-data` 1.4.5, licensed under the GNU AGPL v3 (`licenses/imgly-background-removal-data-AGPL-3.0.md`). If you host this publicly, keep this source available.
- `ort/` is onnxruntime-web, MIT licensed (`licenses/onnxruntime-web-MIT.txt`).
- `fonts/` are from Fontsource: Inter, Poppins, Anton, Bangers, Baloo 2 and Baloo Tamma 2 under the SIL Open Font License 1.1, and Luckiest Guy under Apache 2.0.
