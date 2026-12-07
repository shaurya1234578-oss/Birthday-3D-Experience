# Sakshi Birthday Experience

Live: https://shaurya1234578-oss.github.io/Birthday-3D-Experience/

Every push to `main` rebuilds and redeploys the site through GitHub Actions (`.github/workflows/deploy.yml`).

An interactive Three.js birthday experience with these scenes in order:

1. PIN gate
2. Timed date sequence
3. Lunar scene: drag to spin the moon, tap the sky for a shooting star, and the evasive YES/NO choice
4. Moon zoom into white
5. Two photographs rebuilt from particles, each with its message beside it (below it on phones): touch the stars to gather them into the first portrait, tap or swipe to let the same particles flow into the second (swipe right or ← to go back), drag to push the particles, and tap once more to let it dissolve into white
6. **The Unwritten Universe** (the letter): one continuous 3D world (a mirror sea with monumental architecture, real shadows and reflections, bloom, depth of field) that the scroll moves the camera through, in seven chapters: Daybreak (the 3D greeting rising out of the water, then a flight through the gateway photograph), the Hall of Pictures, the Sun Court ("thank you" in gold), Night (towers light up as the sentence appears), the Bridge (builds itself plank by plank), Wishes (lanterns rise from the sea) and the final words. Every paragraph gets a reading stop. Pointer = a small lamp; drag = look around; tap a photograph to bring it close. The words and the photo placement are in `LETTER_CONFIG` in `index.html`.
7. **The Grand Prix**: a cinematic, scroll-driven night race at a fictional circuit (no real teams or logos, synthesized engine sound). Ten camera shots from the grid through the start lights to the finish, with the birthday lines revealed in sync with the scroll; it plays forward and backward. At the end the floodlights dissolve into gold sparks that flow into the bouquet.
8. A sunflower bouquet made of glowing particles: tap each sleeping bud to wake it, drag to spin the bouquet, then tap it to open the letter and the sunflower bloom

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
