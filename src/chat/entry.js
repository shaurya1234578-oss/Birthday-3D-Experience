/* The moon in the corner: the only part of the chat that loads with the birthday site (a few KB).
   It appears once the code has been entered, floats softly, and opens "Our Little Universe" on a tap.
   Everything else (the chat, its styles, the database client) is fetched only then. */

const CSS = `
#mc-moon{position:fixed;z-index:2147482100;top:calc(14px + env(safe-area-inset-top,0px));right:calc(14px + env(safe-area-inset-right,0px));
 width:48px;height:48px;padding:0;margin:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;
 opacity:0;visibility:hidden;transform:translateY(-6px) scale(.86);transition:opacity .9s ease,transform .9s cubic-bezier(.2,.8,.2,1),visibility 0s .9s;outline:none}
#mc-moon.on{opacity:1;visibility:visible;transform:none;transition:opacity 1.2s ease,transform 1.2s cubic-bezier(.2,.8,.2,1),visibility 0s}
#mc-moon .f{position:absolute;inset:0;animation:mcFloat 6.5s ease-in-out infinite}
#mc-moon .g{position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,rgba(214,222,255,.34) 0%,rgba(186,176,255,.12) 38%,rgba(160,150,255,0) 70%);
 animation:mcGlow 6.5s ease-in-out infinite;transition:transform .5s ease,opacity .5s ease}
#mc-moon .b{position:absolute;inset:4px;border-radius:50%;overflow:hidden;
 background:#c9ccd6 url("moon/moon_color.jpg") 50% 50%/auto 118% no-repeat;
 box-shadow:inset -7px -6px 12px rgba(8,10,24,.78),inset 3px 3px 6px rgba(255,255,255,.35),0 0 0 1px rgba(255,255,255,.08),0 6px 18px rgba(0,0,6,.55),0 0 22px rgba(205,212,255,.32);
 transition:transform .45s cubic-bezier(.2,.8,.2,1),box-shadow .45s ease}
#mc-moon .b::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.26),rgba(255,255,255,0) 46%),
 radial-gradient(circle at 78% 82%,rgba(10,12,30,.5),rgba(10,12,30,0) 60%)}
#mc-moon .t{position:absolute;right:56px;top:50%;transform:translate(6px,-50%);white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .35s ease,transform .35s ease;
 font:italic 400 17px/1 'Cormorant Garamond',Georgia,serif;letter-spacing:.02em;color:#eef0fa;padding:8px 13px 9px;border-radius:999px;
 background:rgba(14,16,30,.72);border:1px solid rgba(220,226,255,.14);box-shadow:0 8px 24px rgba(0,0,0,.35);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
#mc-moon .n{position:absolute;top:1px;right:0;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#ff5a7a;color:#fff;
 font:600 11px/18px -apple-system,BlinkMacSystemFont,'Inter',system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #0b0d18;transform:scale(0);transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
#mc-moon.has .n{transform:scale(1)}
@media (hover:hover){#mc-moon:hover .b{transform:scale(1.07) rotate(-8deg)}#mc-moon:hover .g{transform:scale(1.18)}#mc-moon:hover .t{opacity:1;transform:translate(0,-50%)}}
#mc-moon:focus-visible .b{box-shadow:inset -7px -6px 12px rgba(8,10,24,.78),0 0 0 2px #0b0d18,0 0 0 4px rgba(214,220,255,.9)}
#mc-moon:active .b{transform:scale(.93)}
#mc-moon.away{opacity:0!important;transform:scale(.6)!important;pointer-events:none}
@keyframes mcFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes mcGlow{0%,100%{opacity:.78}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){#mc-moon .f,#mc-moon .g{animation:none}}
#mc-veil{position:fixed;inset:0;z-index:2147482400;pointer-events:none;background:radial-gradient(circle at var(--x) var(--y),rgba(236,238,255,.95) 0,rgba(190,186,255,.55) 9%,rgba(28,26,64,.96) 32%,#05060c 62%);
 clip-path:circle(0 at var(--x) var(--y));opacity:1;transition:clip-path .9s cubic-bezier(.65,0,.35,1),opacity .6s ease}
#mc-veil.go{clip-path:circle(150% at var(--x) var(--y))}
#mc-veil.out{opacity:0}
.mc-lune{position:absolute;display:block;border-radius:50%;overflow:hidden;background:#c9ccd6 url("moon/moon_color.jpg") 50% 50%/auto 118% no-repeat;
 box-shadow:0 0 0 1px rgba(255,255,255,.07),0 0 34px rgba(205,218,255,.4),0 0 90px rgba(170,196,255,.2)}
.mc-lune::after{content:"";position:absolute;inset:0;border-radius:50%;box-shadow:inset -14px -12px 26px rgba(6,8,22,.82),inset 5px 5px 12px rgba(255,255,255,.3);
 background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.24),rgba(255,255,255,0) 46%),radial-gradient(circle at 80% 84%,rgba(8,10,26,.55),rgba(8,10,26,0) 62%)}
#mc-fly{position:fixed;z-index:2147482560;width:148px;height:148px;margin:-74px 0 0 -74px;pointer-events:none}
@media (prefers-reduced-motion:reduce){#mc-veil{transition:opacity .3s ease;clip-path:none;opacity:0}#mc-veil.go{opacity:1}#mc-veil.out{opacity:0}}
`;

let btn = null, appP = null, app = null;

/* a personal pairing link (…/#pair=SECRET): the secret leaves the address bar at once, so it stays out of the history,
   bookmarks and screenshots, and waits in this tab for the chat, which then opens by itself after the code */
let pairing = false;
try {
  const m = location.hash.match(/(?:^#|&)pair=([A-Za-z0-9_-]{32,200})/);
  if (m) { sessionStorage.setItem('mc-pair', m[1]); history.replaceState(history.state, '', location.pathname + location.search); }
  pairing = !!sessionStorage.getItem('mc-pair');
} catch (e) { /* storage blocked: the link can still be pasted in the chat */ }

function addMoon() {
  if (btn) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  btn = document.createElement('button');
  btn.id = 'mc-moon'; btn.type = 'button'; btn.setAttribute('aria-label', 'Our Little Universe: open your private messages');
  btn.innerHTML = '<span class="f"><span class="g"></span><span class="b"></span></span><span class="t">Our Little Universe</span><span class="n" aria-hidden="true"></span>';
  /* the moon is only a door: no tap or key on it may reach the scenes behind */
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel'].forEach(t => btn.addEventListener(t, e => e.stopPropagation(), { passive: true }));
  btn.addEventListener('click', e => { e.stopPropagation(); open(); });
  document.body.append(btn);
  requestAnimationFrame(() => requestAnimationFrame(() => btn.classList.add('on')));
  /* nothing else of the chat loads until she taps the moon (or arrives from a sign-in link / a ?chat bookmark) */
  if (pairing || /[?&]chat\b/.test(location.search)) {
    setTimeout(open, 400);
    /* the address goes back to plain, so a later reload does not reopen the chat on its own */
    try { const u = new URL(location.href); if (u.searchParams.has('chat') || u.searchParams.has('mcv')) { u.searchParams.delete('chat'); u.searchParams.delete('mcv'); history.replaceState(history.state, '', u); } } catch (e) { /* old browser */ }
  }
}

/* A page kept from before an update (a phone, or the Instagram browser, can hold it for a while) asks for chat files that the
   update replaced, and the import fails. Then the page reloads itself once, fresh, and opens the chat straight away: the site
   brings her back to the scene she was in without the code (RCV). Never more than once in two minutes, so it cannot loop. */
function reloadFresh() {
  let last = 0;
  try { last = +sessionStorage.getItem('mc-fresh') || 0; } catch (e) { /* private mode */ }
  if (Date.now() - last < 120000) return false;
  try { sessionStorage.setItem('mc-fresh', String(Date.now())); } catch (e) { return false; }
  const u = new URL(location.href); u.searchParams.set('chat', '1'); u.searchParams.set('mcv', Date.now().toString(36));
  location.replace(u.href);
  return true;
}

function load() {
  if (!appP) appP = import('./app.js').then(m => (app = m)).catch(e => { appP = null; throw e; });
  return appP;
}

/* the cinematic way in: moonlight spreads out from the moon itself while the chat loads behind it */
async function open() {
  if (!btn || btn.classList.contains('away')) return;
  const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const veil = document.createElement('div'); veil.id = 'mc-veil';
  veil.style.setProperty('--x', x + 'px'); veil.style.setProperty('--y', y + 'px');
  document.body.append(veil);
  /* the moon itself lifts off and swells a little; the code screen then carries it to its own place (gate.js) */
  const fly = document.createElement('i'); fly.id = 'mc-fly'; fly.className = 'mc-lune'; fly.style.left = x + 'px'; fly.style.top = y + 'px';
  const k = 40 / 148; fly.style.transform = `scale(${k})`;
  document.body.append(fly);
  if (fly.animate) fly.animate([{ transform: `scale(${k})` }, { transform: `scale(${k * 1.5})` }], { duration: 900, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
  btn.classList.add('away');
  window.__chatOpen = true; dispatchEvent(new Event('chat:open'));
  requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('go')));
  let m = null;
  try { [m] = await Promise.all([load(), new Promise(r => setTimeout(r, 650))]); }
  catch (e) { console.error(e); if (navigator.onLine !== false && reloadFresh()) return; }   /* the veil stays up while the page reloads */
  try {
    if (!m) throw new Error('chat code could not be loaded');
    await m.open({ x, y, fly, onClose: close, setBadge });
  } catch (e) {
    console.error(e);
    fly.remove(); close();
    alertFail();
  }
  veil.classList.add('out');
  setTimeout(() => veil.remove(), 700);
}

function close() {
  window.__chatOpen = false; dispatchEvent(new Event('chat:close'));
  if (btn) btn.classList.remove('away');
}

function setBadge(n) {
  if (!btn) return;
  const el = btn.querySelector('.n');
  el.textContent = n > 9 ? '9+' : String(n || '');
  btn.classList.toggle('has', n > 0);
  btn.setAttribute('aria-label', 'Our Little Universe: open your private messages' + (n > 0 ? ` (${n} unread)` : ''));
}

function alertFail() {
  const t = document.createElement('div');
  t.setAttribute('role', 'status');
  t.textContent = 'Our Little Universe could not open. Please check your connection and try again.';
  Object.assign(t.style, { position: 'fixed', zIndex: 2147482600, left: '50%', top: 'calc(70px + env(safe-area-inset-top,0px))', transform: 'translateX(-50%)', maxWidth: '86vw',
    padding: '12px 16px', borderRadius: '14px', background: 'rgba(16,18,32,.92)', color: '#eef0fa', font: '14px/1.4 -apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif',
    border: '1px solid rgba(220,226,255,.14)', boxShadow: '0 10px 30px rgba(0,0,0,.4)' });
  document.body.append(t); setTimeout(() => t.remove(), 4200);
}

/* shown only after the secret code: the site announces it (and a page reopened at her scene skips the code) */
if (window.__siteUnlocked) addMoon();
else addEventListener('site:unlocked', addMoon, { once: true });
