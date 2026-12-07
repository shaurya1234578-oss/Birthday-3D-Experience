# Sakshi's birthday — creative blueprint (Phase 1 audit + Phase 2 plan)

Upgrade **this** site (`index.html`) in place. No new separate site: the earlier attempt in `sakshi-universe/`
("The Same Sky") was built as a new project, which is exactly what this brief rules out. It stays untouched;
a few of its verified facts are reused below.

---

## 1. Audit — what exists today

**Stack:** Vite 8 · one `index.html` (1.6 MB, of which ~1.3 MB are base64 moon textures and fonts) · Three.js r128
(CDN + local fallback) · no framework, no GSAP. One shared `WebGLRenderer`; each scene draws its own scene/camera.
Custom tween/spring helpers, Web Audio synthesis, adaptive quality, reduced-motion support, touch + mouse + keyboard.

| # | Scene (in order) | What it does | Words | Verdict |
|---|---|---|---:|---|
| 1 | PIN gate | "Sakshu," · 6-digit secret code, star effects | ~20 | Good. Keep. |
| 2 | Date counters | Year / month / day spin to **10 December 2007** | ~3 | Good idea, thin: no words, no depth. Upgrade. |
| 3 | Moon | Real lunar maps, thin crescent + earthshine, drag to spin, tap sky = shooting star, moon story text, YES / runaway NO | 71 | The heart of the opening. Keep text verbatim, upgrade rendering. |
| 4 | YES flight | Camera dives at the sunlit limb into white | — | Keep. |
| 5 | Memory particles | 120k particles form **PHOTO_1** (flower clip) then flow into **PHOTO_2** (with Yashu), messages beside | 98 | Strong. But PHOTO_2 shares PHOTO_1's scene: the brief wants its **own** scene. |
| 6 | Gallery (added yesterday) | 3D museum, 18 photos, 4 rooms, tap-to-focus, zoom, swipe | ~60 | Strong, but almost no words. Enrich. |
| 7 | Sunflower finale | Particle bouquet, wake the buds, the sunflower-theory letter | 109 | Keep the letter verbatim. Upgrade the scene. |

**Total today: ~360 words of story ≈ 2 minutes of reading inside a 10–12 minute experience.**
Reaching ~31 minutes honestly means roughly **2,600 new words** plus richer interaction — not timers.

**Photos:** `PHOTO_1` (flower clip, hand on cheek) = 7 April 2026. `PHOTO_2` (pouty selfie with little Yashu) = favourite.
Gallery `G01–G18` (from `cleaned_photos.pdf`) — checked: neither special photo is among them, so nothing repeats.

**Weak spots to fix**
- One-way sequence; if she closes the tab at minute 20 she starts again from the PIN. → **save progress, resume**.
- Scenes are separate rooms joined by white flashes; the brief wants **one world that evolves**.
- 1.6 MB single file is hard to grow 10×. → split into modules (same site, same output).
- No celebration moment: nothing gets brighter or more joyful before the end.
- The one sound control lives only in the gallery.

---

## 2. Creative direction — "One night, getting brighter"

The whole site becomes **one continuous sky** that warms as she moves forward:

`night ink → moonlight silver → memory white → warm museum gold → darkroom amber → festival colour → dawn gold → sunrise`

Every chapter hands over to the next **through the camera and the light**, never a blank cut:
the moon dive becomes white light → the light becomes particles → the dust becomes the museum's air →
the museum's last doorway becomes a safelight → lanterns rise and become stars → the stars fade into dawn → sunflowers turn to the sun.

**Verified sky facts to anchor it (from the earlier research; I re-check every number before it ships):**
- She was born under a **new moon** (new 9 Dec 2007, 11:10 PM IST). That is what the existing moon line already hints at.
- Moon phases repeat on nearly the same dates every **19 years** (the Metonic cycle). **She turns 19**, and on 10 Dec 2026 the moon is **new again**.
- 7 April 2026 at 9:05 PM, the moon hadn't risen yet (it rose at 11:47 PM, ~3/4 full).
- Sunrise on 10 Dec 2026: 7:03 AM (Dehradun, assumed — tell me the city).

---

## 3. Chapter plan with reading time

Reading speed: **170 words/min** (text that reveals itself slowly, read carefully). Nothing waits on a timer; each chapter moves on when she acts.

| Ch | Title | What she sees and does | Photo | Words | Read | Explore | Total |
|---|---|---|---|---:|---:|---:|---:|
| 0 | Before you begin | Dark screen, "about half an hour, it remembers where you were", sound on/off | — | 60 | 0.4 | 0.3 | **0.7** |
| 1 | Your key | Existing PIN gate | — | 25 | 0.2 | 0.6 | **0.8** |
| 2 | Nineteen years back | Counters become a flight backwards through 19 years of stars; land on 10·12·2007 | — | 120 | 0.7 | 0.8 | **1.5** |
| 3 | The same sky | Split sky 2007 \| 2026: drag a divider, the new moon sits in the same place. Metonic cycle in plain words | — | 300 | 1.8 | 1.0 | **2.8** |
| 4 | A little moon story | Existing moon, upgraded (relief, terminator, earthshine, inertia). **Text verbatim**, YES / runaway NO. Hidden stars hold tiny notes | — | 110 | 0.7 | 1.2 | **1.9** |
| 5 | 7 April 2026 · 9:05 PM | Clock flips to 21:05, that evening's sky; particles gather into PHOTO_1; existing text verbatim + the moonrise fact | **PHOTO_1** | 160 | 0.9 | 1.0 | **1.9** |
| 6 | A gallery of moments | The 3D museum (exists), with a short line per room and per photo — observations and wishes, no invented stories | G01–G18 | 300 | 1.8 | 3.5 | **5.3** |
| 7 | Small things | Lights float in the dark; each one she catches opens a **real** small moment | — | 450 | 2.6 | 1.2 | **3.8** |
| 8 | The one I'd save | Its own scene: a print develops in a darkroom tray under amber light as she holds; existing favourite-photo text verbatim | **PHOTO_2** | 150 | 0.9 | 1.2 | **2.1** |
| 9 | Nineteen for nineteen | The world turns colourful: she releases **19 lanterns**, each with a birthday wish; then 19 candles of light to blow out (hold), and the sky bursts | — | 550 | 3.2 | 1.8 | **5.0** |
| 10 | Sunflowers | Dawn field of 3D sunflowers turning to follow her finger; the existing bouquet and **letter verbatim** | — | 130 | 0.8 | 1.2 | **2.0** |
| 11 | Happy 19th birthday | Sunrise. The final birthday letter, then "Happy 19th birthday, Sakshu"; replay any chapter | — | 600 | 3.5 | 0.5 | **4.0** |
| | | | | **2,955** | **17.4** | **14.3** | **≈ 31.7 min** |

**Where the ~2,600 new words come from**
| Source | Words | Who writes it |
|---|---:|---|
| Sky facts, dates, transitions (Ch 0, 2, 3, 5) | ~600 | I write from verified facts |
| Birthday wishes (Ch 9) and gallery lines (Ch 6) | ~800 | I draft, you approve or edit |
| **Small things** (Ch 7) | ~450 | **Needs your real moments** |
| **Final letter** (Ch 11) + a little more for PHOTO_2 | ~700 | **Needs you**: your notes, I shape them; or you write, I polish |

---

## 4. Interaction and motion

- **Input everywhere:** drag (orbit with inertia), scroll / swipe (camera travel), tap (open, reveal), hold (develop, blow candles). Keyboard equivalents for all.
- **Cursor and finger:** nearby stars lean and brighten; the existing golden sparkles stay.
- **Scroll-driven travel** where it fits (gallery, lanterns, the dawn field); tap-paced reading where words matter.
- **Particles with purpose only:** forming PHOTO_1, the lantern bursts, the candle sparks.
- **Easing:** springs and inertia, the same feel as the gallery's camera, across all chapters.

## 5. Technical plan

- **Keep:** Vite, vanilla Three.js r128, one renderer, the scenes that already work. No React / R3F: one canvas and one render loop are lighter on phones, and a rewrite would risk everything that works now. No GSAP: the existing spring/tween system already covers it.
- **Restructure (same site, same output):** split `index.html` into `src/` modules: `content.js` (every word, editable in one place), `engine/` (renderer, loop, input, audio, quality), `chapters/00…11`. The moon textures move out of base64 into files. `npm run build` and the single-file `Sakshi-Birthday.html` keep working.
- **Chapter state machine:** progress saved on her device, "continue where you left off", chapter menu after she finishes. Test links `?ch=N` (only on your computer or home Wi-Fi).
- **Performance:** load each chapter's assets just before it; dispose the previous one; quality tiers by device and measured frame rate; recover from a lost WebGL context (common on iPhone); fallbacks for reduced motion and no WebGL.
- **Sound:** one global, always-visible sound control; the gallery's synthesised ambience extended per chapter. Never autoplays.
- **Backup first:** commit the current working state (and a dated copy) before Phase 3.

## 6. Testing (Phase 4)

Every chapter, transition, photo, button and gesture; MacBook (Chrome, Safari), iPhone Safari, Android Chrome over the ngrok link;
low-power mode, reduced motion, slow network; a timed full read-through to check the ~31 minutes.

## 7. Questions before Phase 3

1. **Real small moments (Ch 7):** 8–15 true things — a joke, a phrase she uses, a topic you always end up on, a small habit, a day you remember. Hinglish is fine. I will not invent any.
2. **Final letter (Ch 11):** you write it and I polish, or you give me bullet points and I draft it for your approval?
3. **City** for the sky times (Dehradun assumed).
4. **The restructure** into modules: OK?
