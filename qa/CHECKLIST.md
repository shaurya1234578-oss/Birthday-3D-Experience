# Final test checklist (8 December 2026)

## How it was tested

Automated browsers drove the local dev server (`npm run dev`) on a Mac with Playwright 1.58:

- **Chromium** (GPU, Metal) and **WebKit**. WebKit is the engine inside Safari on iPhone and iPad.
- In WebKit, the iPhone and iPad user agents were sent, so the site's iOS code paths ran.

| Size | Viewport | Input |
|---|---|---|
| Desktop | 1280×800 and 1440×900 at 2× | Mouse and wheel |
| iPhone 16 Plus portrait | 430×932 at 3× | Touch, mobile |
| iPhone 16 Plus landscape | 932×430 at 3× | Touch, mobile |
| Slower phone | 390×844 at 3×, CPU throttled 2× | Touch, mobile |
| iPad | 820×1180 at 2× | Touch |

**Not tested: a real iPhone or iPad.** Emulation checks:

- layout
- input handling
- the WebKit engine
- frame pacing on this Mac's GPU

It cannot show:

- an iPhone's real GPU speed
- heat
- battery drain
- memory limits
- Safari's address bar
- the notch, Dynamic Island and home indicator
- real finger feel

Please do one pass on the actual phone before sharing the link. The last section lists what to look at.

## Functional

| # | Check | Desktop | iPhone size | iPad | WebKit (iPhone / iPad) |
|---|---|---|---|---|---|
| 0 | PIN screen: keypad answers real taps; a wrong code is refused with one clear line, and the screen stays | — | ✅ | — | ✅ |
| 1 | Opening night plays by itself; scroll/swipe moves it forward and back; it resumes after a pause | ✅ | ✅ | — | ✅ |
| 2 | The night holds at the question until YES | ✅ | ✅ | ✅ | ✅ |
| 3 | 14 taps or clicks on NO never answer YES, and neither do 24 quick taps | ✅ | ✅ | ✅ | ✅ |
| 4 | NO never overlaps YES and never leaves the screen, in portrait and landscape | ✅ | ✅ | ✅ | ✅ |
| 5 | A swipe on the question does not answer it | — | — | — | ✅ |
| 6 | YES carries on into the memories | ✅ | ✅ | ✅ | ✅ |
| 7 | Memories: both portraits and messages; scroll moves through them; a tap ripples | ✅ | ✅ | ✅ | ✅ |
| 8 | Voyage: letter, photos, Moon, Earth, India, cloud, all on one scroll | ✅ | ✅ | ✅ | ✅ |
| 9 | Grand Prix follows on the same scroll and plays forward and back | ✅ | ✅ | ✅ | ✅ |
| 10 | Bouquet: a real tap on each sleeping sunflower wakes it; the line changes to "Tap the bouquet" | ✅ | ✅ | — | ✅ |
| 11 | Tapping the bouquet opens the letter; the letter scrolls on its own | ✅ | ✅ | ✅ | ✅ |
| 12 | Tapping the little sunflower makes it bloom; the closing chapter starts | ✅ | ✅ | ✅ | ✅ |
| 13 | Closing chapter scrolls to its end; swipe and wheel both drive it | ✅ | ✅ | ✅ | ✅ |
| 14 | Moon maps load as files (200, image/jpeg) and the Moon renders | — | ✅ | — | ✅ |
| 15 | Production build (`npm run build`) succeeds | ✅ | | | |
| 16 | Console errors and warnings across the whole journey | 0 | 0 | 0 | 0 |
| 17 | Failed network requests | 0 | 0 | — | — |

## Bugs found and fixed during this pass

1. **NO could swing off the bottom of the screen.**
   - Cause: its little "shy" wobble rotated the whole hop around NO's home spot.
   - Effect: a far hop dipped up to about 45 px during the wobble.
   - How it was found: only WebKit, the iPhone engine, showed it at iPad size.
   - Fix: the hop now uses the CSS `translate` property, so the wobble turns the button in place.
   - Related fix: NO's home position is now read from the page layout instead of its moving on-screen box.
2. **PIN screen: the wrong-code line was drawn on top of "Enter your secret code".**
   - Cause: a more specific style rule kept the prompt visible.
   - Fix: the message now replaces the prompt.

## Second pass: a first visit at phone size

A slow, human-paced walk through the whole site at iPhone 16 Plus size in WebKit. It used real pauses, swipes and taps, and took about five minutes. It found these problems, now fixed:

1. **Memories: a dark hole stayed in the middle of a portrait after a swipe.**
   - Cause: the finger's push on the particles was released only on `pointerup`, which an interrupted touch never sends.
   - Fix: it also lets go on `touchend`, `touchcancel` and `pointercancel`.
2. **Race, opening aerial shot: the city floated above a flat blue band.**
   - Cause: the far ground faded to a bright blue fog that matched neither the sky nor the towers.
   - Fix: the far ground and the feet of the towers now fade into the sky's own warm city haze at the horizon, so the skyline stands on the land.
3. **Race: words over the bright grandstand were hard to read.**
   - Fix: a slightly darker halo behind the words, and a tight shadow on each letter.
4. **Closing chapter: the last lines ran close to the gold scroll line on the right.**
   - Fix: wider side margins on phones, about 37 px instead of 22 px.
5. **Voyage greeting: the heart touched the "!".**
   - Fix: a little space before the heart, and a slightly smaller heart, here and on the last line of the voyage.
6. **Bouquet letter.**
   - The guide line sits at the top on a phone (the letter fills the bottom), and now says "Tap the little sunflower below".
   - On small phones the letter's type no longer drops below 14.5 px; the last lines scroll instead.
   - On the iPhone 16 Plus the type is 16.5 px.
7. **Sharper race and closing chapter on computers.**
   - Before: both were capped at 1.5× resolution.
   - Now: a laptop's Retina screen gets its full 2×. Very large windows stay at no less than 1.5×.
   - The race measured a median frame of 16.7 ms and a 95th percentile of 18.6 ms at 1280×800, 1440×900 and 1920×1080 (all at 2×), without stepping down.

## Layout: guide line versus text and buttons

The guide line shows how to move on, for example "Scroll to explore" or "Tap each sunflower". The test probed where it stands (bottom or top) at every step of every scene, including where it would appear if she paused. It then checked that against every visible line of text and every visible button.

| Scene | Desktop | iPhone portrait | iPhone landscape | iPad |
|---|---|---|---|---|
| Opening and Moon question | 0 overlaps | 0 | 0 | 0 |
| Memories | 0 | 0 | 0 | 0 |
| Voyage and Grand Prix | 0 | 0 | 0 | 0 |
| Bouquet, letter and closing-chapter text | 0 | 0 | 0 | 0 |

The closing chapter's message is drawn in WebGL, so the test couldn't measure it. Screenshots were checked by eye instead: the words sit at the top and the guide line at the bottom.

## Performance

These frame times come from Chromium on this Mac's GPU. An iPhone's GPU will differ. Each 3D scene measures its own frames and steps its pixel ratio and effects down if it falls behind.

| Run | Scene | Median frame | 95th percentile | Long tasks while she scrolls |
|---|---|---|---|---|
| Desktop 1440×900 at 2× (final run, after all fixes) | Opening | 16.7 ms | 17.6 ms | none |
| | Memories | 16.7 ms | 17.7 ms | none |
| | Voyage and Grand Prix | 16.7 ms | 17.7 ms (worst frame 50 ms) | one of 57 ms in 2,244 frames |
| | Bouquet | 16.7 ms | 17.6 ms | none |
| Phone 390×844 at 3×, CPU 2× slower | Opening | 16.6 ms | 18.5 ms | none |
| | Memories | 16.7 ms | 18.5 ms | none |
| | Voyage and Grand Prix | 16.7 ms | 18.5 ms (worst frame 19 ms) | none |
| | Bouquet | 16.7 ms | 18.5 ms | none |

- Only one WebGL context is created for the whole journey, and only one render loop is running at a time. The audit counted at most 2 animation-frame callbacks per frame during the scenes: the scene's own loop and the shared scroll engine.
- Each world is built and its shaders compiled behind the white hand-over screen. The work is split into chunks of at most about 360 ms, so the scenes themselves never stall.
- WebKit needed about 1.1 s to build the voyage and race (0.7 s and 0.4 s) behind the white screen after the memories. A real iPhone may differ.
- The page's own HTML went from 1.9 MB to 470 KB: the Moon maps are now separate image files that download while the PIN screen is up.

## Look

- Contact sheets of the race were checked at desktop and iPhone sizes: aerial establishing shot, descent, grid, start lights, low trackside, tracking, chase, overhead, close-up and wide finish.
- The race is modelled and shaded in code, with no external 3D models or photographs. It aims for grounded and cinematic, but it is not photoreal.
- The voyage, the Moon and Earth use NASA imagery. The rest of space is procedural.

## On the real iPhone 16 Plus, please check

1. **PIN screen.** Enter the real code: the correct-code path hasn't been run, because the PIN isn't known here. A wrong code was tested.
2. **Opening night.** It plays smoothly, and a swipe takes over right away. Tapping NO again and again never moves on.
3. **Memories.** Both portraits are sharp, and the messages sit below them without touching the guide line.
4. **Voyage.** The letter is readable over the photos, and there's no stutter as Earth and India come in.
5. **Race.**
   - The phone shouldn't get hot over the roughly two-minute run.
   - The SOUND button works.
   - The text never sits under the CAM and SOUND buttons.
6. **Bouquet.** Each sunflower wakes with one tap, and the letter scrolls with a finger.
7. **Little sunflower.** Tapping it starts the closing chapter, which swipes smoothly to the constellation.
8. **Rotation.** Turn the phone sideways once in the letter and once in the race: nothing should overlap.
