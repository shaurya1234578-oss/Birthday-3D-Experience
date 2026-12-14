/* Small helpers shared by the chat: DOM building, time formatting, ids, image compression, the moon's phase, a soft chime. */

export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarse = matchMedia('(pointer: coarse)').matches;

/* h('div.a.b', {attrs}, children...): text children are always set as text, never parsed as HTML */
export function h(tag, attrs, ...kids) {
  const m = /^([a-z0-9-]+)?((?:\.[\w-]+)*)$/i.exec(tag) || [];
  const el = document.createElement(m[1] || 'div');
  if (m[2]) el.className = m[2].slice(1).replace(/\./g, ' ');
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;            /* only ever given our own constant SVG markup */
    else if (k === 'style' && typeof v === 'object') { for (const sk in v) { if (sk.startsWith('--')) el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
  const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
}));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

/* ---------- time ---------- */
const DAY = 864e5;
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
export const sameDay = (a, b) => startOfDay(a) === startOfDay(b);
export function clock(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
export function dayLabel(iso) {
  const t = startOfDay(iso), today = startOfDay(Date.now());
  if (t === today) return 'Today';
  if (t === today - DAY) return 'Yesterday';
  const d = new Date(iso), thisYear = d.getFullYear() === new Date().getFullYear();
  if (today - t < 6 * DAY) return d.toLocaleDateString([], { weekday: 'long' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'long', ...(thisYear ? {} : { year: 'numeric' }) });
}
export function ago(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 7 * 86400) return Math.floor(s / 86400) + 'd ago';
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}
export function shortStamp(iso) {
  if (!iso) return '';
  return sameDay(iso, Date.now()) ? clock(iso) : ago(iso);
}
export const fmtDur = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- images: downscale (and turn upright) before upload, so a 12 MP photo becomes a few hundred KB ---------- */
export async function compressImage(file, max = 2048, quality = 0.86) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight, k = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k)), hh = Math.max(1, Math.round(h0 * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0, w, hh);
  if (bmp.close) bmp.close();
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', quality));
  return { blob, width: w, height: hh, mime: 'image/jpeg' };
}

/* ---------- the moon tonight (a small lunar detail in the sidebar) ---------- */
export function moonPhase(date = new Date()) {
  const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14);             /* a known new moon */
  const age = (((date.getTime() - ref) / DAY) % syn + syn) % syn, f = age / syn;
  const lit = Math.round((1 - Math.cos(2 * Math.PI * f)) / 2 * 100);
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return { name: names[Math.floor(f * 8 + 0.5) % 8], lit, f };
}
/* an SVG of that phase: a lit disc with the shadow cut by an ellipse */
export function moonSVG(f, size = 18) {
  const r = 8, waxing = f < 0.5, k = Math.cos(2 * Math.PI * f), rx = Math.abs(k) * r;
  const sweepOuter = waxing ? 1 : 0, sweepInner = (k > 0) === waxing ? 0 : 1;
  const d = `M10 2 A${r} ${r} 0 0 ${sweepOuter} 10 18 A${rx.toFixed(2)} ${r} 0 0 ${sweepInner} 10 2Z`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="rgba(200,206,230,.14)"/><path d="${d}" fill="#e9ebf6"/></svg>`;
}

/* ---------- a soft two-note chime for a new message (made on the spot, no sound file) ---------- */
let actx = null;
export function chime() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') actx.resume();
    const t = actx.currentTime, out = actx.createGain(); out.gain.value = 0.16; out.connect(actx.destination);
    [[987.77, 0], [1318.5, 0.11]].forEach(([fq, dt]) => {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = fq;
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(1, t + dt + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.55);
      o.connect(g); g.connect(out); o.start(t + dt); o.stop(t + dt + 0.6);
    });
  } catch (e) { /* sound is optional */ }
}

/* ---------- preferences kept on this device ---------- */
export const prefs = {
  get(k, d) { try { const v = localStorage.getItem('moonchat:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('moonchat:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

/* a tiny event emitter */
export function emitter() {
  const m = new Map();
  return {
    on(t, f) { (m.get(t) || m.set(t, new Set()).get(t)).add(f); return () => m.get(t).delete(f); },
    emit(t, ...a) { const s = m.get(t); if (s) for (const f of [...s]) { try { f(...a); } catch (e) { console.error(e); } } },
  };
}

/* the text of a message for previews, search and copy */
export function preview(m, meId) {
  if (!m) return '';
  if (m.deletedAt) return 'Message unsent';
  const who = m.senderId === meId ? 'You: ' : '';
  switch (m.kind) {
    case 'image': return who + (m.body ? '📷 ' + m.body : (m.attachments && m.attachments.length > 1 ? `📷 ${m.attachments.length} photos` : '📷 Photo'));
    case 'doodle': return who + '✏️ Doodle';
    case 'voice': return who + '🎙️ Voice message';
    case 'sticker': return who + 'Sticker';
    default: return who + (m.body || '');
  }
}
