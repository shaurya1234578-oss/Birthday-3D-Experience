# Sakshi Birthday Experience

Live: https://shaurya1234578-oss.github.io/Birthday-3D-Experience/

Every push to `main` rebuilds and redeploys the site through GitHub Actions (`.github/workflows/deploy.yml`).

An interactive Three.js birthday experience with these scenes in order:

1. PIN gate
2. Timed date sequence
3. Lunar scene: drag to spin the moon, tap the sky for a shooting star, and the evasive YES/NO choice
4. Moon zoom into white
5. Two photographs rebuilt from particles, each with its message beside it (below it on phones): touch the stars to gather them into the first portrait, tap or swipe to let the same particles flow into the second (swipe right or ← to go back), drag to push the particles, and tap once more to let it dissolve into white
6. **The Voyage** (the letter): one continuous, scroll-driven flight through deep space. Her photographs hang in 3D at different depths, keep their original proportions and form out of drifting dust as the camera approaches; each paragraph of the letter appears beside them with a reading stop. Stars at several depths, the Milky Way, soft nebulae, the Moon passing close by. Then, without a cut, the camera turns toward a textured, rotating Earth (clouds, atmosphere, city lights), swings round to India, descends through the night: city lights become towns and villages, low cloud, the floodlit circuit, and the cloud clears onto the race. Scrolling back reverses the whole flight. The words and photo placement are in `LETTER_CONFIG` and `GALLERY_CONFIG` in `index.html`. It is a stylised scene, not a photorealistic simulation.
7. **The Grand Prix**: a cinematic, scroll-driven night race at a fictional circuit (no real teams or logos, synthesized engine sound), reached straight from the voyage on the same scroll. Ten camera shots from the grid through the start lights to the finish, with the birthday lines revealed in sync with the scroll; it plays forward and backward. At the end the circuit and its floodlights dissolve into gold embers that drift up and gather into a galaxy, which carries straight into the finale.
8. **The finale**: in deep space (layered stars, nebulae, the Moon) the galaxy of gold particles gathers into a single, detailed 3D sunflower with textured petals, soft shadows and light behind it. The camera moves slowly around it while a few short lines appear one at a time beside it, then "Happy Birthday, Sakshuuuuu! ❤️". At the end the camera pulls back, particles rise from the flower into a sunflower constellation beside the Moon, and the closing lines stay on screen. Tapping (or clicking) the stars plays the rise again. It plays forward and backward on the same scroll. The wording can be changed without touching the scene by defining `FINALE_CONFIG = {text:{...}}` before the scripts in `index.html` (keys: `intro`, `paras`, `birthday`, `last`, `replay`).

Golden sparkles follow the finger or cursor throughout.

## Run locally

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
npm run preview
```

The app has one entry point, `index.html`. Three.js comes from cdnjs, with a local fallback at `public/vendor/three-r128.min.js`. Fonts come from Google Fonts.

## Memory photos

The two portraits and their messages are configured in `MEMORY_CONFIG` in `index.html`. Each photo has a path, its message, its own timing, scale, position and crop. By default the photos wait for a tap; set `timing.tapToContinue: false` to make them play on their own. The images live in `public/photos/`. See `public/photos/README.md`.

## Earth imagery

The Earth textures in `public/earth/` are made from NASA public-domain imagery: Blue Marble Next Generation (NASA Earth Observatory, Reto Stöckli) for the day side and Black Marble / Earth at Night (NASA Earth Observatory, Suomi NPP VIIRS) for the city lights. Clouds, stars, nebulae and the low-altitude towns and villages are generated procedurally.
