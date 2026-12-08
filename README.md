# Sakshi Birthday Experience

Live: https://shaurya1234578-oss.github.io/Birthday-3D-Experience/

Every push to `main` rebuilds and redeploys the site through GitHub Actions (`.github/workflows/deploy.yml`).

An interactive Three.js birthday experience with these scenes in order:

1. PIN gate
2. The night opens: the date sequence and the story lines play by themselves, and scrolling or swiping moves them forward or back
3. Lunar scene: drag to spin the Moon (cratered, lit from one side by the Sun), tap the sky for a shooting star, and the YES/NO question. NO slips away from the finger or cursor but always stays fully on screen, its hit area never overlaps YES, and only a deliberate tap or click on YES answers. Until then the night rests on the question.
4. Moon zoom into white
5. Two photographs rebuilt from particles, each with its message beside it (below it on phones). They play by themselves and linger on each portrait long enough to read; scrolling or swiping moves through them in either direction, dragging pushes the particles and a tap sends a ripple through the light. The second portrait dissolves into white.
6. **The Voyage** (the letter): one continuous, scroll-driven flight through deep space. Her photographs hang in 3D at different depths, keep their original proportions and form out of drifting dust as the camera approaches; each paragraph of the letter appears beside them with a reading stop. Stars at several depths, the Milky Way, soft nebulae, the Moon passing close by. Then, without a cut, the camera turns toward a textured, rotating Earth (clouds, atmosphere, city lights), swings round to India, descends through the night: city lights become towns and villages, low cloud, the floodlit circuit, and the cloud clears onto the race. Scrolling back reverses the whole flight. The words and photo placement are in `LETTER_CONFIG` and `GALLERY_CONFIG` in `index.html`. It is a stylised scene, not a photorealistic simulation.
7. **The Grand Prix**: a cinematic, scroll-driven night race at a fictional circuit (no real teams or logos,) reached straight from the voyage on the same scroll. The camera moves from an aerial establishing shot down to the grid, through the start lights, low trackside and tracking shots, a chase camera, close-ups and a wide finish; the birthday lines appear in sync with the scroll, and it plays forward and backward. The circuit is lit by its floodlights only: rubbered asphalt with tyre marks, launch marks and lock-ups, worn kerbs, barriers, fencing, grandstands, pit lane, trees and a distant city standing in low mist, its streets, avenues and slow traffic lit below the towers. The cars have physically based paint, turning wheels, contact shadows, per-car motion blur and a faint heat haze off the gearbox; the frame adds depth of field, restrained bloom and filmic tone mapping. Everything is modelled and shaded procedurally in code (no external 3D models), so it is cinematic and grounded but not a photograph. At the end the floodlights dissolve into gold sparks that flow into the bouquet.
8. A sunflower bouquet made of glowing particles: tap each sleeping bud to wake it, drag to spin the bouquet, then tap it to open the final letter. The letter is a personal note to Sakshu on ivory paper with a double gold hairline: a DM Serif Display heading, Cormorant Garamond text and a handwritten (Allura) "Happy Birthday, Sakshu." The paper rises out of the dark and each paragraph appears in reading order as it comes into view; with reduced motion it simply fades in. The letter scrolls inside its paper, with a thin gold line showing the place. It ends with a little sunflower and a gold arrow, "A little more…": either one makes the sunflower bloom, the paper lifts away, and the closing chapter begins. The words are in the `#letter` article in `index.html`
9. **The universe has one more thing to say**: a closing chapter that begins a few seconds after the little sunflower or the "A little more…" arrow at the end of the letter is tapped and the sunflower has bloomed. The camera pulls back from the bouquet and its light becomes a small golden seed in deep space; scrolling then carries that light as a stream of particles past asteroids, the Moon and a ringed gas giant, into a 3D sunflower that materialises and opens its petals. The message is written into the space beside the flower by a moving point of light, one line at a time, and dissolves into dust as she scrolls on (scrolling back reforms it). At the end the flower releases its light, the camera floats back, and the light settles into a sunflower constellation above the last words. Tap at the very end to watch the stars form again. The words are in `UNIVERSE_CONFIG = {text:{...}}` (optional) or in the `TX` block of the `UNI` module in `index.html`.

Golden sparkles follow the finger or cursor throughout.

**Soundtrack.** "Apocalypse" by Cigarettes After Sex (`public/music/apocalypse.mp3`, supplied by the site's owner) plays as one continuous track from the start to the end. It is a single audio element created once for the whole page, so no scene can restart it. It starts the moment the page opens where the browser allows sound without a tap, and otherwise with her first touch (Safari and Chrome require one). It fades in, keeps its place if the page has to reopen, and begins again after a short breath when the song ends. Only the song's length is fetched up front (`preload="metadata"`); the music streams once it plays. One small mute button sits quietly in the top-left corner (it remembers a mute across a reload). It is the only sound: the race has no engine sound or SOUND button.

## Moving through it

The whole experience uses one interaction language:

- **Scrolling or swiping is primary.** A single quiet line at the bottom of the screen says "Scroll to explore" (or "Swipe up to explore" on touch screens) and "Keep scrolling" ("Keep swiping") once she has started and pauses. It moves out of the way, to the top or above the buttons, wherever a scene's words or buttons need the bottom of the screen.
- **Taps are optional moments**, and the line names them when they matter: "Tap each sunflower", "Tap the bouquet", "Tap the little sunflower".
- Nothing needs a scroll and a tap at the same time, and nothing depends on hover. A scroll never presses a button.

## Quality and testing

Phones and computers get the same worlds with the same effects. The version is chosen by the GPU, not by screen size: only an old or entry-level GPU, such as the Adreno 506 in a 2017 Redmi Note 4, gets a lighter version at 1× resolution in the other 3D scenes. The Grand Prix gives even that GPU the same effects as every other device, starting at 1.5×, and steps down only if its frames run long. Phones held upright get their own framing in a few race shots (the start lights stacked above her car, the side-by-side pass from a little further ahead), so nothing important is cut off a tall screen. The heavy scenes draw as close to the screen's own pixels as a budget allows (an iPhone 16 Plus about 2.6×, a retina laptop about 1.5×). Each 3D scene measures its own frame times; if frames run long it steps down the pixel ratio and then the most expensive effects, one stage at a time. Only one scene renders at a time. Each scene stops its render loop and releases its GPU resources when it ends, and rendering stops while the tab is hidden.

The experience has been checked in Playwright with Chromium and with WebKit (the engine inside Safari on iPhone and iPad):

- desktop at 1280×800 and 1440×900
- iPhone 16 Plus size, portrait and landscape (430×932, touch, 3× pixel ratio)
- iPad size (820×1180, touch)

It has not yet been tried on a real iPhone or iPad. `qa/CHECKLIST.md` has the results and a short list of things to check on the phone itself.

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

The app has one entry point, `index.html`. Nothing is loaded from another server: Three.js is `public/vendor/three-r128.min.js`, and every typeface (Cormorant Garamond, Allura, DM Serif Display, Inter, Caveat and the race's Titillium Web; latin and latin-ext, from Google Fonts under the SIL Open Font License) is a `.woff2` file in `public/fonts/`, declared at the top of `index.html`. If the 3D engine cannot be read, or has not arrived after 15 s, a short card with TRY AGAIN appears instead of a black screen.

If the browser takes the 3D picture away (an old phone short of graphics memory), a quiet card covers it and the picture is redrawn in place when the browser gives it back: the scene, the scroll and the song carry on. Every picture drawn once into the GPU (sky cubes, cloud and light maps) registers how to draw itself again (`rebake` in `index.html`). Only if the picture does not come back within 4 s, or is lost again within 20 s, does the page reopen at the same scene.

## Memory photos

The two portraits and their messages are configured in `MEMORY_CONFIG` in `index.html`. Each photo has a path, its message, its own timing, scale, position and crop. By default the photos wait for a tap; set `timing.tapToContinue: false` to make them play on their own. The images live in `public/photos/`. See `public/photos/README.md`.

## Moon and Earth imagery

The Moon's colour and relief maps in `public/moon/` are NASA Lunar Reconnaissance Orbiter imagery (public domain). The opening, the voyage and the closing chapter all use them. The Earth textures in `public/earth/` are made from NASA public-domain imagery: Blue Marble Next Generation (NASA Earth Observatory, Reto Stöckli) for the day side and Black Marble / Earth at Night (NASA Earth Observatory, Suomi NPP VIIRS) for the city lights. Clouds, stars, nebulae and the low-altitude towns and villages are generated procedurally.
