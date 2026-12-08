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

## Third pass: one experience on every device

### Why the race looked different on a laptop and a phone

The race chose its version by asking "is this a phone?" instead of "can this GPU do it?" (`Q=mobile||lowEnd?0:1`). So even a top-end iPhone got a different scene:

| | Laptop (before) | Phone (before) |
|---|---|---|
| City towers / trees | 320 / 520 | 180 / 260, faceted |
| Depth of field | on | off |
| Motion-blur / focus samples | 10 / 14 | 6 / 8 |
| Bloom layers | 5 | 4 |
| Shadows | 2048 map, soft | 1024 map, harder |
| Anti-aliasing | 4× | 2× |
| Tyre marks, fireworks, light particles | full | about half |

The other worlds did the same thing:
- **Opening:** phones got half the stars, one of the three nebulae was missing, and the Moon had half the mesh detail.
- **Memories:** half the particles in each portrait.
- **Voyage:** half-size Earth maps, smaller photographs, no anti-aliasing.
- **Bouquet:** sunflowers at 55% detail.
- **Closing chapter:** a middle tier.

### What changed

1. **Detection.** A device is "low-end" only if its GPU is old or entry-level by name: Adreno 2xx–5xx and 600–613, Mali-4xx, Mali-T and the small Mali-G parts, PowerVR, older Intel HD. It also counts if the browser hides the GPU's name and reports 4 GB or less, or if the device has 4 or fewer CPU cores.
   - Before, any Android reporting 4 GB counted. Chrome reports a 6 GB phone as 4 GB, so many current phones were treated as weak.
   - iPhones and iPads are never low-end.
2. **Same worlds everywhere.** Every capable device, phones included, now gets the same contents and the same effects. The light path is only for old GPUs.
3. **One resolution rule.** The race and the closing chapter draw as close to the screen's own pixels as a budget allows: about 3.2 million on a computer, 2.8 million on a phone or tablet. They never go below 1.5× on a high-density screen.
   - iPhone 16 Plus: 2.64× (1136×2463), up from 1.75×.
   - 1440×900 retina laptop: 1.57×.
   - The frame-time governor steps down only if the device falls behind.
4. **Portrait framing.** A tall screen sees a narrower slice of each shot.
   - In the side-by-side shot the camera now stands further off on a tall screen, so her whole car fits.
   - In every shot whose subject is her car, a portrait camera turns just enough to keep the car in frame, but only where a wide screen would also show it.
   - Shots framed on something else (start lights, aerial, crowd) are left as they are.
5. **Same speed at 60 and 120 Hz.** The opening's parallax was the one motion that eased by a fixed amount per frame. It now uses elapsed time. Every other animation was already time-based.
6. **Closing chapter: the old-GPU setting was upside down.** Since the chapter was written, 12 of its detail settings picked the larger value on an old GPU (`QD?2600:5200`, where QD is 0 on an old GPU).
   - An old GPU, such as the Redmi Note 4's Adreno 506, drew the heaviest version: 7,720 stars instead of 4,000, 7 and 12 large nebula clouds instead of 4 and 7, and finer Moon, planet and ring meshes.
   - Every other device always drew the lighter values.
   - Now every device draws what capable devices always drew. Nothing changes on a capable device; an old GPU does less work.

### Measured (Chromium on this Mac's GPU, so not a phone's GPU)

- **Race on a phone-sized screen** (430×932 at 3×): holds 2.64× for the whole race. Median frame 16.7 ms, 95th percentile 18.1 ms.
- **Race on a 1440×900 laptop screen:** starts at 1.57×. It steps to 1.34× in the busiest stretch (grid and start). Median frame 16.7 ms, 95th percentile 17.7 ms.
- **Correction to the second pass:** it said the race held 2× on a laptop without stepping down. That figure was read after the race had ended, when the resolution is restored. On this Mac the race in fact steps down from 2× to about 1.3–1.5×, which is why the computer budget is now 3.2 million pixels.
- **Closing chapter, old-GPU path** (Adreno 506 name spoofed, Android user agent, 360×640): bouquet → letter → little sunflower → closing chapter to its last frame. It draws at 1× (360×640). Median frame 16.7 ms, 95th percentile 17.6 ms, no errors.
- **Closing chapter, capable phone** (WebKit, iPhone user agent, 430×932 at 3×): same meshes as before the fix, 2.64× (1136×2463), reaches its last frame with no errors.

### Checked again after these changes

- **YES / NO:** NO never answers and YES starts the journey, at phone, laptop and iPad sizes. 0 problems, 0 errors.
- **PIN:** a wrong code is refused with one clear line and the screen stays, in WebKit and Chromium. 0 errors.
- **Full journeys:**
  - WebKit at iPhone and iPad sizes completes, from opening to closing chapter.
  - The old-GPU spoof completes from opening to bouquet.
- **Guide line versus text and buttons:** 0 overlaps on every route at all four sizes.
  - With Google Fonts blocked (fallback fonts), the phone-size voyage also has 0 overlaps.
  - An earlier run reported 41. That was the test measuring the guide while the race's buttons switched its lift on and off during loading, not a real overlap.

## Recovery: when the phone's GPU drops the picture

An old phone short of memory, or a browser taking the GPU back while the page was in the background, can take the 3D picture away. Before this, the screen stayed black or frozen.

**What happens now:**
1. A calm card covers the screen at once: "Just a moment… picking up where you were".
2. The page reopens at the same scene and the same point in it, without the code. Her place is kept for this browser tab only.
3. If the same scene has to reopen a second time, it opens in the light version (1× resolution, lighter effects).
4. A third time, she chooses **TRY AGAIN** or **SKIP AHEAD**. There is no skip in the closing chapter, because nothing comes after it.

**Other rules:**
- If the browser itself reloads a crashed page (iPhones do this when memory runs out), it comes back to her scene in the same way.
- A reload she makes herself also returns to her scene, but never counts as a failure.
- After the last scene has played, or two hours later, a reload starts afresh with the code.
- If the browser refuses 3D entirely, the "needs WebGL" screen now has a TRY AGAIN button.

**Tested** by forcing the GPU to drop the picture, at iPhone size, 0 errors in every run:

| Where | Engine | Result |
|---|---|---|
| Race (position 58.17 of 93.83) | Chromium, WebKit | Card shown. Reopened at exactly 58.17, 2.64× resolution, no code screen |
| Memories | Chromium | Reopened in the memories at the same point (they play on by themselves) |
| Opening | Chromium | Reopened at the same point of the night |
| Bouquet | Chromium | Reopened on the bouquet |
| Closing chapter | Chromium | Reopened at the same point, 2.64×. At the very end the saved place is cleared |
| Lost three times in the race | Chromium | 2nd retry at 1×. 3rd: the choice card; SKIP AHEAD opened the bouquet |
| Her own reload | Chromium | Back at her place, not counted as a failure |
| Reopening the live page with a saved place | Chromium, WebKit | No code screen; the voyage opens |

**Checked again after this change:**
- A first visit still shows the code, and nothing is saved before it is entered.
- A wrong code is still refused (WebKit, Chromium).
- Full journeys from the opening to the end of the closing chapter, with NO tapped four times first: WebKit at iPhone size, and Chromium at 1440×900. Both had 0 errors.
- The closing chapter on the old-GPU spoof: median frame 16.7 ms, 95th percentile 17.2 ms.

## Fourth pass: the Grand Prix on every screen

The race was captured at the same 12 scroll moments on seven setups: desktop 1920×1080, 2560×1440 and 3840×2160; iPhone 16 Plus (430×932 at 3×); Android phones at 390 and 430 wide; and the old-GPU spoof (Adreno 506, 360×640). The comparison sheets were reviewed shot by shot. All setups use the same world, lighting, city and effects. What was wrong, and what changed:

| Found | Where | Fix |
|---|---|---|
| The distant towers hovered over a flat band of mist: their bases took much less fog than the ground at the same distance | Aerial opening and wide finish, every device (clearest at 4K) | Bases now take the ground's own mist, which thins with height. The city floor gains about 40,000 lamps on a street grid with dark districts, 16 lit avenues and a ring road, with slow head- and tail-light traffic. All lamps are one draw call, sized by screen pixels the same way on every device |
| Upright phones lost her car in the start-lights shot (it sits at the right edge of a wide frame) | u ≈ 12–15 | Upright phones see the shot from just behind her car, lights stacked above, focus on the car. The launch then joins the wide-screen path before the gantry |
| Upright phones cut the leading or trailing car during the side-by-side pass | u ≈ 22–24.5 | Upright phones aim at the middle of the two cars, and move ahead of them while they are apart, so the angle shortens the gap. Both whole cars stay in frame. Desktop framing is unchanged |
| The old-GPU path drew the race at 1× (360×640 on that phone) with lighter geometry and effects | Redmi Note 4 class | The race now gives it the same effects tier and geometry, starting at 1.5× (540×960). The frame-time governor steps down from there. The lighter tier now applies only after the scene has had to reopen twice (`RCV.safe`) |
| "Happy B / Cham" looked clipped on phones | u ≈ 37.8 | Not a bug: the headline was mid-reveal. At u 38.4–40.4 it reads "Happy Birthday, Champion!" in full on every phone |

The scene's text was not changed. No other scene was touched. The only change outside the race is a test-only `__dbg.noAdapt` switch, which exists only on this computer. It holds quality steady while screenshots are taken, because screenshots stall frames.

**Race frame times with the governor live** (Chromium on this Mac's GPU, no screenshots, a 40-second scroll through the whole race):

| Setup | Final canvas | Median | 95th percentile |
|---|---|---|---|
| Desktop 1920×1080 | 1920×1080 | 16.7 ms | 17.1 ms |
| Desktop 2560×1440 | 2176×1224 (stepped to 0.85×) | 16.7 ms | 17.6 ms |
| Desktop 3840×2160 | 2880×1620 (stepped to 0.75×) | 32.9 ms | 34.0 ms |
| iPhone 16 Plus size | 1136×2463 (about 2.6×) | 16.7 ms | 17.2 ms |
| Android 390 wide | 1137×2461 | 16.7 ms | 17.3 ms |
| Old-GPU spoof 360×640 | 540×960 (1.5×) | 16.7 ms | 17.0 ms |

- At 4K this Mac's GPU cannot hold 60 fps for the full effect chain. The governor brings it down to 0.75× (2880×1620) and about 30 fps. A 4K screen is therefore not rendered at native 4K on this machine.
- The phone rows use this Mac's GPU with a phone's screen size. They do not measure a phone's GPU.
- The old-GPU row only spoofs the GPU name. A real Adreno 506 is far slower, and there the governor will step down further.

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
   - In the start-lights shot, her whole car sits below the lights; in the side-by-side pass, both cars are whole.
   - The distant city stands in mist with lit streets below it, not hovering.
6. **Bouquet.** Each sunflower wakes with one tap, and the letter scrolls with a finger.
7. **Little sunflower.** Tapping it starts the closing chapter, which swipes smoothly to the constellation.
8. **Rotation.** Turn the phone sideways once in the letter and once in the race: nothing should overlap.
