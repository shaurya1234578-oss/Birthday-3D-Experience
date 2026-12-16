/* The code screen: the door between the moon and the chat. It only collects six digits and hands them to the database, which
   decides (backend unlock()). Nothing here knows the code, keeps it or logs it, and nothing of the chat is loaded or in the
   page while it is shown, so removing this screen reveals an empty room. */
import './gate.css';
import { h, $$, RM, coarse, sleep } from './util.js';
import { I } from './icons.js';

const N = 6;
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* not offered (iPhone) */ } };
const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

/* onSubmit(code) → { ok } or { ok: false, wait }; onOpen(): it was right; onFirst(): the first digit; onClose(): back to the birthday */
export function createGate({ onSubmit, onOpen, onFirst, onClose }) {
  let digits = [], busy = false, waitTill = 0, waitT = 0, dust = null, round = 0;

  const moon = h('div.gt-moon', { 'aria-hidden': 'true' }, h('i.gt-halo'), h('i.gt-ring'), h('i.gt-burst'), h('i.mc-lune'));
  const beads = Array.from({ length: N }, (_, i) => h('span.gt-dot', { style: { '--i': i } }, h('i.gt-wave'), h('i.gt-bead')));
  const dots = h('div.gt-dots', { role: 'img', 'aria-label': 'No digits entered' }, ...beads);
  const msg = h('p.gt-msg', { role: 'status', 'aria-live': 'polite' });
  const key = d => h('button.gt-key', { type: 'button', dataset: { k: d }, 'aria-label': d }, h('span', { text: d }));
  const clearB = h('button.gt-key.alt', { type: 'button', dataset: { k: 'clear' }, 'aria-label': 'Clear all digits' }, h('span', { text: 'Clear' }));
  const backB = h('button.gt-key.alt', { type: 'button', dataset: { k: 'back' }, 'aria-label': 'Delete the last digit' },
    h('span', { html: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 5.5H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8.6a2 2 0 0 1-1.5-.7L2.8 12l4.3-5.8a2 2 0 0 1 1.5-.7Z"/><path d="m11.5 9.5 5 5m0-5-5 5"/></svg>' }));
  const pad = h('div.gt-pad', { role: 'group', 'aria-label': 'Number pad' }, ...'123456789'.split('').map(key), clearB, key('0'), backB);
  const cv = h('canvas.gt-dust', { 'aria-hidden': 'true' });
  const el = h('section.mc-screen.mc-gate', { 'aria-label': 'Private code' },
    h('div.gt-sky', { 'aria-hidden': 'true' }), cv,
    h('button.mc-ib.mc-x', { type: 'button', 'aria-label': 'Back to the birthday', html: I.close, onclick: () => onClose() }),
    h('div.gt-stage', null,
      h('div.gt-top', null, moon, h('h1', { text: 'Our Little Universe' }), h('p.gt-sub', { text: 'Enter your code to step inside' }), h('div.gt-shake', null, dots), msg),
      pad));

  function paint() {
    beads.forEach((b, i) => b.classList.toggle('on', i < digits.length));
    dots.setAttribute('aria-label', digits.length ? `${digits.length} of ${N} digits entered` : 'No digits entered');
    el.classList.toggle('some', digits.length > 0);
  }
  function say(t, kind = '') { msg.textContent = t; msg.className = 'gt-msg' + (t ? ' on' : '') + (kind ? ' ' + kind : ''); }
  function press(k) {
    if (busy || waitTill > Date.now()) return;
    if (k === 'back') { if (digits.length) { digits.pop(); buzz(6); paint(); } return; }
    if (k === 'clear') { if (digits.length) { digits = []; buzz(6); el.classList.add('drain'); paint(); setTimeout(() => el.classList.remove('drain'), 420); } return; }
    if (!/^[0-9]$/.test(k) || digits.length >= N) return;
    if (!digits.length) { onFirst && onFirst(); say(''); }
    digits.push(k); buzz(8); paint();
    if (digits.length === N) submit();
  }
  async function submit() {
    const mine = round; busy = true; el.classList.add('checking');
    const code = digits.join('');
    let r, down = false;
    try { [r] = await Promise.all([onSubmit(code), sleep(RM ? 0 : 420)]); } catch (e) { down = true; }
    if (mine !== round) return;                         /* closed meanwhile */
    el.classList.remove('checking');
    if (r && r.ok) { digits = []; onOpen(); return; }   /* stays busy: the door is opening */
    if (down) { say(navigator.onLine === false ? 'No internet connection. Try again when you are back.' : 'Could not connect. Please try again.', 'bad'); }
    else say('That code did not open it. Try again.', 'bad');
    el.classList.add('wrong'); buzz([22, 46, 22]);
    await sleep(RM ? 250 : 560);
    if (mine !== round) return;
    digits = []; el.classList.add('drain'); paint();
    await sleep(RM ? 0 : 320);
    if (mine !== round) return;
    el.classList.remove('wrong', 'drain'); busy = false;
    if (r && r.wait > 0) hold(r.wait);
  }
  /* too many tries: the server has already closed the door for a while; this only shows for how long */
  function hold(sec) {
    waitTill = Date.now() + sec * 1000; el.classList.add('held'); clearInterval(waitT);
    const tick = () => {
      const left = Math.ceil((waitTill - Date.now()) / 1000);
      if (left > 0) { msg.setAttribute('aria-live', 'off'); say(`Too many tries. Try again in ${mmss(left)}`, 'bad'); return; }
      clearInterval(waitT); waitTill = 0; el.classList.remove('held'); msg.setAttribute('aria-live', 'polite'); say('You can try again now');
    };
    tick(); waitT = setInterval(tick, 500);
  }

  /* the pad answers on touch-down; a click without a pointer (keyboard, screen reader) counts too */
  let downAt = 0;
  pad.addEventListener('pointerdown', e => {
    const b = e.target.closest('.gt-key'); if (!b || e.button > 0) return;
    downAt = performance.now(); b.classList.add('dn'); press(b.dataset.k);
    const up = () => { b.classList.remove('dn'); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
    addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  });
  pad.addEventListener('click', e => { const b = e.target.closest('.gt-key'); if (b && performance.now() - downAt > 900 && e.detail === 0) press(b.dataset.k); });
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key === 'Backspace' ? 'back' : e.key === 'Delete' ? 'clear' : /^[0-9]$/.test(e.key) ? e.key : null;
    if (!k || (e.repeat && k !== 'back')) return;
    e.preventDefault(); press(k);
    const b = $$('.gt-key', pad).find(x => x.dataset.k === k); if (b) { b.classList.add('dn'); setTimeout(() => b.classList.remove('dn'), 130); }
  }

  return {
    el, onKey,
    get shown() { return el.classList.contains('on'); },
    /* fly: the moon lifted from its corner by entry.js; it lands exactly on the moon of this screen */
    async show({ fly = null, note = '' } = {}) {
      const mine = ++round; digits = []; busy = false;
      el.classList.remove('opening', 'gone', 'wrong', 'checking', 'drain'); paint();
      if (waitTill <= Date.now()) say(note);
      el.classList.toggle('flying', !!fly); el.classList.add('on');
      dust = dust || startDust(cv); dust.go();
      if (!fly) return;
      const a = fly.getBoundingClientRect(), b = moon.getBoundingClientRect();
      const from = getComputedStyle(fly).transform, w = fly.offsetWidth, cx = a.left + a.width / 2, cy = a.top + a.height / 2;
      const to = `translate(${b.left + b.width / 2 - cx}px, ${b.top + b.height / 2 - cy}px)`;
      const base = from === 'none' ? '' : from;
      fly.getAnimations().forEach(x => x.cancel());
      const an = fly.animate([{ transform: base }, { transform: `${to} scale(${b.width / w})` }], { duration: RM ? 1 : 950, easing: 'cubic-bezier(.6,.02,.16,1)', fill: 'forwards' });
      await an.finished.catch(() => {});
      if (mine === round) el.classList.remove('flying');
      fly.remove();
    },
    /* the right code: the moon flares, its light fills the room, and the chat is there behind it */
    async open() { el.classList.add('opening'); buzz(14); await sleep(RM ? 60 : 720); },
    async leave() { el.classList.add('gone'); el.classList.remove('on'); const mine = round; await sleep(RM ? 60 : 650); if (mine === round) this.hide(); },
    hide() { round++; digits = []; busy = false; el.classList.remove('on', 'opening', 'gone', 'flying', 'checking', 'wrong', 'drain'); paint(); if (dust) dust.stop(); },
  };
}

/* moon dust: a few dozen soft points on one small canvas, drawn from one prepared dot; stopped while hidden */
function startDust(cv) {
  const g = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 1.5), count = coarse ? 34 : 58;
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dg = dot.getContext('2d'), gr = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(236,241,255,1)'); gr.addColorStop(0.22, 'rgba(206,220,255,.55)'); gr.addColorStop(1, 'rgba(170,194,255,0)');
  dg.fillStyle = gr; dg.fillRect(0, 0, 32, 32);
  let W = 0, H = 0, raf = 0, last = 0;
  const ps = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() ** 2 * 0.75, p: Math.random() * 6.28, s: 0.5 + Math.random() }));
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  function draw(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (cv.clientWidth !== W || cv.clientHeight !== H) size();
    g.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.y -= dt * 0.009 * (0.4 + p.z); p.x += Math.sin(t / 5200 * p.s + p.p) * dt * 0.006;
      if (p.y < -0.03) { p.y = 1.03; p.x = Math.random(); }
      const r = 1.5 + p.z * 5;
      g.globalAlpha = (0.16 + p.z * 0.5) * (0.62 + 0.38 * Math.sin(t / 1500 * p.s + p.p));
      g.drawImage(dot, p.x * W - r, p.y * H - r, r * 2, r * 2);
    }
    raf = RM ? 0 : requestAnimationFrame(draw);
  }
  return { go() { cancelAnimationFrame(raf); last = performance.now(); size(); raf = requestAnimationFrame(draw); }, stop() { cancelAnimationFrame(raf); raf = 0; } };
}
