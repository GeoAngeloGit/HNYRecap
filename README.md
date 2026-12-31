# Scrapbook Flipbook Web App

A static, browser-based square photobook & scrapbook flipbook powered by [StPageFlip (`page-flip`)](https://nodlik.github.io/StPageFlip/) with realistic curved page-curl physics, a Heyzine-style floating viewer toolbar, synthesized paper-rustle audio, and a built-in visual **Layout Editor**.

## Run Locally

Because the app loads `config/pages.json` via `fetch`, serve it over local HTTP:

```bash
npm run dev
```

Then open **http://127.0.0.1:4173** in your browser. (You can also use VS Code Live Server, `npx serve`, or Python `python -m http.server`.)

## Folder Structure

- `config/pages.json` — Single source of truth for page order, templates, photo filenames, focal crop/zoom, tilt, Polaroid/washi tape toggles, and all text fields.
- `assets/photos/` — Place your album photos here.
- `assets/audio/` — Optional audio files:
  - `assets/audio/background.mp3` — Optional background music (started only on user click).
  - `assets/audio/page-flip.mp3` — Optional custom page-flip sound (by default, a soft paper-rustle sound is synthesized with the Web Audio API; set `"useCustomFlipSfx": true` in `config/pages.json` to override).

## 3-Step Publishing Routine

1. **Design in the Browser:** Click **Edit** in the bottom toolbar to upload or drag-and-drop photos onto slots, adjust focal crop/zoom/tilt/frames/washi tape, switch templates, reorder pages, and write your titles, captions, dates, and closing letter. All work-in-progress edits auto-save in your browser's IndexedDB.
2. **Export & Save Assets:** Click **Export pages.json** in the Layout Editor footer. Replace `config/pages.json` with the downloaded file, and copy any newly uploaded photo files into `assets/photos/` (keeping their exact filenames).
3. **Deploy to Static Hosting:** Upload the project folder (without `node_modules`) to GitHub Pages, Netlify, Vercel, or Cloudflare Pages. No build step is required.
