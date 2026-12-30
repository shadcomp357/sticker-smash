# Sticker smash

Turn a photo or a short clip of yourself into a WhatsApp-ready sticker or GIF, right in your phone's browser.

Sticker smash cuts the person out of a photo with an AI model that runs on your device, lets you fix the edges by hand, adds a sticker-style outline and text, and saves a 512×512 transparent image sized for WhatsApp stickers.

It is built to fix the common problems with automatic sticker makers, such as raised fingers getting cut off, jagged edges around hands, and bits of the background left behind.

- No sign-up, no backend, nothing to compile.
- Your photo never leaves your phone. The cut-out runs in the browser.
- Works on Android and iPhone browsers, and on laptops.

## Features

The front page plays a short looping cartoon that shows the whole thing: pick a photo, cut, peel, add words, make it move, send. Under it is a sheet of cartoon stickers to drag around, with a switch between stickers and GIFs. The drawings are original and made in code. With "reduce motion" on, the cartoon waits until someone presses play.

| Step | What you can do |
| --- | --- |
| **1. Photo** | Press **Pick a photo** (one photo, for a sticker) or **Make a GIF** (2 to 6 photos of the same pose, or a video clip). For a clip, pick where to start, how long (1 to 3 seconds) and how smooth (4 to 10 frames a second). Two models run on the phone: a person model that keeps the whole body, clothes included, and an edge model for fingers and hair (**Best** 88 MB or **Fast** 44 MB). They download once and are then remembered. |
| **2. Edges** | **Restore** brush paints back anything the AI missed, like fingers or hair. **Erase** brush removes leftovers, like a chair. Pinch to zoom, undo and redo. Sliders to clean and smooth edges, and an automatic clean-up of leftover background bits. For a GIF, step through the frames, and tick **Paint on every frame at once** to erase a background bit from the whole clip in one stroke. |
| **3. Style** | Outline width and colour (white, black, yellow or any colour), optional soft shadow. Drag and pinch to move and resize yourself. Add several text lines with a choice of fonts (including Hindi and Kannada), size, edge colour and tilt. Add emojis from a quick row of expressions or type any emoji from the phone keyboard; each emoji moves, resizes, tilts and deletes on its own, and emojis typed inside a text line draw in colour too. A GIF plays live here, with frame time and back-and-forth controls. |
| **4. Save** | Where the browser allows it, **Share** opens the phone's own share sheet. Sticker: save a **WebP** (512×512, kept under WhatsApp's 100 KB limit) or a **PNG**, and keep stickers in a "My stickers" tray to build a pack. GIF: save a looping **GIF** (white, black or see-through background) and an **animated WebP sticker** (512×512, kept under WhatsApp's 500 KB limit). |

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

**GIFs:** save the GIF and attach it from your gallery or files. WhatsApp can show the see-through parts of a GIF as a solid colour, so the White or Black background is the safe choice.

**Animated stickers:** save the animated sticker (WebP). WhatsApp's sticker rules (from WhatsApp's own sticker sample project on GitHub): 512×512 WebP, up to 500 KB, up to 10 seconds, at least 3 stickers per pack, and a pack is either all still or all animated. Import them into a sticker pack app the same way.

## Privacy and security

- **Photos stay on the device.** The cut-out runs in the browser. No photo, clip or sticker is uploaded, and there is no account or cookie. The public site counts visits, and nothing you make or press (see [Visitor counts](#visitor-counts)).
- **Keep in my stickers** stores finished stickers as small images in the browser's local storage, on that device only. Anyone using the same browser can see them, and other pages served from the same address (`<user>.github.io`) can read that storage too, so don't host untrusted pages under the same GitHub account. **Remove all kept stickers** deletes them, and so does clearing the site's data.
- **Emojis** use the phone's own emoji font, so nothing is downloaded for them.
- **Fonts are self-hosted** in `fonts/`, so they send no requests to Google. The only other service the page contacts is GoatCounter, for the visit count.
- **Model integrity:** after download, and each time it loads from the cache, the model is checked against a known SHA-256 before it runs. The check needs Web Crypto, which browsers only offer on https or localhost.
- **Content Security Policy:** `index.html` carries a strict CSP. Besides its own files, the page can only load one exact version of the GoatCounter script, which the browser refuses if its contents have changed, and it can only send data to its own address and to the GoatCounter count address. It has no inline scripts, and it can only start workers from its own files or Blob URLs.
- **Stored data is validated:** the sticker tray only shows base64 WebP or PNG data images, so tampered storage can't load outside URLs.
- **Not covered:** GitHub Pages can't send security headers such as `frame-ancestors`, so another site could embed the page in a frame. GitHub itself keeps standard server logs for Pages visits.

## Visitor counts

The public site counts visits with [GoatCounter](https://www.goatcounter.com/), a free counter that sets no cookies. The owner sees the numbers after signing in at https://shadcomp753.goatcounter.com.

- **What GoatCounter gets:** each time the page opens, the page's address and title, the page the visitor came from, and their screen size. As with any web request it also sees the browser, system, language and IP address. GoatCounter says it uses the IP address to work out a rough location and does not store it.
- **What it never gets:** photos, clips, stickers, the words on them, or which buttons were pressed.
- **If it is blocked,** as by an ad blocker, the page works the same and that visit is not counted.
- **Leave out your own visits:** in each browser you use, open the site with `#toggle-goatcounter` at the end of the address. A message says that tracking is now disabled in that browser. Opening that address again turns it back on.
- **Running your own copy?** Remove the `data-goatcounter` script tag at the end of `index.html`, or put your own GoatCounter address there and in the CSP at the top. Visits on `localhost` are not counted.

## Stop serving

- **GitHub Pages:** Settings → Pages, then **Unpublish site** in the menu next to the live address (or set the branch to **None** and save). Making the repository private on a free plan also stops the site.
- **Local server:** press **Ctrl+C** in the terminal running `python -m http.server`. In Termux, tap **CTRL** on the extra-keys row, then **C**.

## How it works

| Path | What it is |
| --- | --- |
| `index.html`, `style.css` | The page and its look, for phones, tablets and laptops |
| `home.js` | The front page's cartoon and sticker sheet |
| `app.js` | The sticker tool and canvas work: brushes, edge clean-up, outline, text, emoji, export |
| `lang.js` | All the words shown on the page, kept in one place |
| `share-card.png` | The picture chat and social apps show when someone shares the link. The words beside it, and the title and description for search results, are at the top of `index.html` |
| `worker.js` | The cut-out engine. Runs as a Web Worker started from a Blob URL, or on the page itself as a fallback |
| `ort/` | onnxruntime-web 1.17.3 (WASM, single thread) |
| `fonts/`, `fonts.css` | Self-hosted fonts (Fontsource builds, OFL-1.1 and Apache-2.0) |
| `models/` | `person-*`: MODNet portrait model (26 MB), keeps the whole person, clothes included. `best-*` / `fast-*`: ISNet edge model, fp16 (88 MB) or int8 (44 MB) |
| `lib/gifenc.js` | gifenc 1.0.3 GIF encoder, wrapped as a plain script |

1. The photo is drawn to a canvas, capped at 1600 px on its longest side.
2. MODNet gets a copy whose short side is 512 px (sides rounded to multiples of 32), normalised to −1…1. ISNet gets a 1024×1024 copy normalised as `(value - 128) / 256`.
3. The worker runs each ONNX model and returns a 0–1 mask. The final mask keeps MODNet's whole person and adds ISNet's detail only within about 60 px of MODNet's solid body, so fingers and hair stay sharp while chairs and walls far from the person are ignored. Models are cached in IndexedDB after the first download and checked against a SHA-256 each time.
4. Clean-up: soft pixels count only near the solid body (after cutting off strips thinner than about 14 px), and small loose islands are removed with a flood fill.
5. GIFs: clips with more than 4 frames use MODNet only, to stay quick. Where a pixel barely changes colour over the clip (background, a still shoulder), it gets one value for every frame, kept if the person model saw it in at least about 4 frames out of 10, so a body part the model only catches some of the time stays in all frames; where it changes (a moving head), the median of just the frames before, at and after it is used, so real movement stays sharp. Frames of the same size share one crop, so the movement stays natural.
6. The Restore and Erase brushes paint the mask (`source-over` and `destination-out`). When you lift your finger, the mask is optionally blurred, passed through a smoothstep curve (Clean edges slider), and small loose islands are removed with a flood fill.
7. The sticker is cropped to the cut-out and fitted to 512×512. The outline is made by stamping a solid silhouette around rings (a dilation). Text is split into whole characters with `Intl.Segmenter` (so skin tones, flags and family emojis stay in one piece). Letters are drawn with `strokeText` and `fillText` in the chosen font, with Baloo 2 behind it so Hindi always draws; emojis are drawn with the phone's own colour emoji font and get no edge, so they never turn into a blob.
8. Export lowers WebP quality step by step until the file is under 100 KB. A GIF uses one 256-colour palette for all frames, so colours don't shimmer. The animated WebP is built by encoding each frame as a still WebP and joining the frames into one animated file (VP8X, ANIM and ANMF chunks), lowering quality until it fits in 500 KB.

## Testing status

Tested in desktop Chromium on a sample selfie, where it kept raised fingers that WhatsApp's own sticker maker cut off, and on a selfie with a dark shirt in front of a dark chair, where the shirt is now kept. GIFs were tested from 3 photos and from short clips, frame by frame, and the animated WebP was checked to decode with 512×512 frames and the right timing. A real phone opened the page and finished a cut-out on Dec 27, 2026. Not yet tested on a real Android phone or iPhone. The page was checked at phone width (360 px) for wrapping and cut-off words, and emojis were checked on a sticker and on a GIF. The privacy fixes (self-hosted fonts, CSP, model hash check, storage validation) were tested in headless Chromium, including inside a sandboxed frame.

The Peel look (Dec 30, 2026) was tested in a simulated page with the real cut-out models: photo to saved sticker, clip to saved GIF, 3 photos to GIF, Back, cancel and error messages, at phone, tablet and laptop sizes. On the live site it was also run in desktop Chromium at phone, tablet and laptop widths, with a cartoon photo and a cartoon clip. It has not been tested on a real phone yet.

## Licences

- `models/best-*` and `models/fast-*` come from `@imgly/background-removal-data` 1.4.5, licensed under the GNU AGPL v3 (`licenses/imgly-background-removal-data-AGPL-3.0.md`). If you host this publicly, keep this source available.
- `models/person-*` is MODNet, Apache 2.0 (`licenses/modnet-Apache-2.0.txt`).
- `ort/` is onnxruntime-web, MIT licensed (`licenses/onnxruntime-web-MIT.txt`).
- `lib/gifenc.js` is gifenc by Matt DesLauriers, MIT licensed (`licenses/gifenc-MIT.md`).
- `fonts/` are from Fontsource: Bagel Fat One, Outfit, Inter, Poppins, Anton, Bangers, Baloo 2 and Baloo Tamma 2 under the SIL Open Font License 1.1, and Luckiest Guy under Apache 2.0.
