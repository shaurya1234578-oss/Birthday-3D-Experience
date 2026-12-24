# Sakshi Birthday Experience

An interactive 3D birthday website built with Three.js and Vite: a scroll-driven journey from a secret code, past the Moon and through space, to a night race, a sunflower bouquet and a personal letter.

**Live site:** https://shaurya1234578-oss.github.io/Birthday-3D-Experience/

## The experience

1. **PIN gate**
2. **The night opens:** a date sequence and story lines
3. **The Moon:** a Moon you can spin, and a YES / NO question
4. **Into the light:** the camera zooms through the Moon into white
5. **Memories:** two photographs rebuilt from particles
6. **The Voyage:** the letter, told as one flight through space to Earth and India
7. **The Grand Prix:** a cinematic night race
8. **The bouquet:** sunflowers that open the final letter
9. **One more thing:** a closing chapter that ends in a sunflower constellation

A small moon in the top-right corner opens **Our Little Universe**, a private two-person chat.

Each scene, its controls and its performance behaviour are described in [docs/EXPERIENCE.md](docs/EXPERIENCE.md).

## Project structure

```
.
├── index.html              The birthday experience: markup, styles, scenes and words
├── src/chat/               Private chat (loaded only when the moon is tapped)
├── public/
│   ├── photos/             Memory portraits and the letter's photo gallery
│   ├── music/              Soundtrack
│   ├── fonts/              Self-hosted typefaces
│   ├── earth/, moon/       Planet imagery
│   └── vendor/             Three.js r128
├── supabase/migrations/    Database schema and access rules for the chat
├── tools/                  Chat recovery links and encrypted backup scripts
├── docs/                   Documentation
├── .github/workflows/      GitHub Pages deployment
└── vite.config.js          Build settings
```

## Run locally

Requires Node.js 22 (the version the deployment uses).

```bash
npm install
```

```bash
npm run dev
```

To check a production build:

```bash
npm run build
```

```bash
npm run preview
```

Open the site through one of these servers or a web host, not by opening the file directly: browsers do not let a page read photo pixels from a `file://` URL.

## Editing content

| What | Where |
|---|---|
| Memory photos and their messages | `MEMORY_CONFIG` in `index.html`; images in `public/photos/` |
| Voyage letter and photo placement | `LETTER_CONFIG` and `GALLERY_CONFIG` in `index.html` |
| Final letter | the `#letter` article in `index.html` |
| Closing chapter | `UNIVERSE_CONFIG`, or the `TX` block of the `UNI` module, in `index.html` |

## Deployment

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml), which can also be started by hand from the Actions tab. It:

1. installs dependencies with `npm ci` on Node.js 22
2. builds the site with `npm run build`
3. adds `.nojekyll`, leaves out the photo notes, and publishes `dist/` to GitHub Pages

`vite.config.js` uses relative paths (`base: './'`), so the site works under the GitHub Pages sub-path.

The chat reads two repository variables, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; see [.env.example](.env.example). Without them it runs in a preview mode that stays on one device.

## Documentation

- [The experience in detail](docs/EXPERIENCE.md)
- [Private chat: setup, access code, storage and backups](docs/CHAT_SETUP.md)
- [Test checklist and results](docs/QA_CHECKLIST.md)

## Credits

- **3D engine:** [Three.js](https://threejs.org/) r128, MIT License.
- **Typefaces:** Cormorant Garamond, Allura, DM Serif Display, Inter, Caveat and Titillium Web, from Google Fonts under the SIL Open Font License.
- **Moon imagery:** NASA Lunar Reconnaissance Orbiter (public domain).
- **Earth imagery:** Blue Marble Next Generation (NASA Earth Observatory, Reto Stöckli) and Black Marble / Earth at Night (NASA Earth Observatory, Suomi NPP VIIRS).
- **Soundtrack:** "Apocalypse" by Cigarettes After Sex, supplied by the site's owner. All rights remain with their holders.
