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
7. **The Grand Prix**: a cinematic, scroll-driven night race at a fictional circuit (no real teams or logos, synthesized engine sound), reached straight from the voyage on the same scroll. Ten camera shots from the grid through the start lights to the finish, with the birthday lines revealed in sync with the scroll; it plays forward and backward. At the end the floodlights dissolve into gold sparks that flow into the bouquet.
8. A sunflower bouquet made of glowing particles: tap each sleeping bud to wake it, drag to spin the bouquet, then tap it to open the letter and the sunflower bloom
9. **The universe has one more thing to say**: a closing chapter that begins a few seconds after the little sunflower at the end of the letter is tapped and has bloomed. Nothing before it changes. The camera pulls back from the bouquet and its light becomes a small golden seed in deep space; scrolling then carries that light as a stream of particles past asteroids, the Moon and a ringed gas giant, into a 3D sunflower that materialises and opens its petals. The message is written into the space beside the flower by a moving point of light, one line at a time, and dissolves into dust as she scrolls on (scrolling back reforms it). At the end the flower releases its light, the camera floats back, and the light settles into a sunflower constellation above the last words. Tap at the very end to watch the stars form again. The words are in `UNIVERSE_CONFIG = {text:{...}}` (optional) or in the `TX` block of the `UNI` module in `index.html`.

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
