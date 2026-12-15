/* Fullscreen viewer for photos and doodles: swipe or arrow keys between them, pinch / double-tap / wheel to zoom, drag to pan,
   swipe down (or Esc) to close, and a download button. */
import { h, clamp } from './util.js';
import { I } from './icons.js';

export function openViewer(items, start, { getUrl, getBlob, parent }) {
  let i = start, z = 1, tx = 0, ty = 0, img = null;
  const ptrs = new Map(); let g = null, lastTap = 0, swipe = null;
  const stage = h('div.mc-vw-stage');
  const count = h('span.mc-vw-count');
  const cap = h('p.mc-vw-cap');
  const prev = h('button.mc-vw-nav.p', { type: 'button', 'aria-label': 'Previous photo', html: I.back });
  const next = h('button.mc-vw-nav.n', { type: 'button', 'aria-label': 'Next photo', html: I.chevron });
  const dl = h('button.mc-ib', { type: 'button', 'aria-label': 'Download', html: I.download });
  const x = h('button.mc-ib', { type: 'button', 'aria-label': 'Close', html: I.close });
  const root = h('div.mc-vw', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo viewer', tabindex: '-1' },
    h('header.mc-vw-top', null, count, h('div.mc-grow'), dl, x), stage, prev, next, cap);

  const apply = (anim) => { if (!img) return; img.style.transition = anim ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : 'none'; img.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${z})`; };
  function bound() {
    if (!img) return; const r = stage.getBoundingClientRect(), iw = img.offsetWidth * z, ih = img.offsetHeight * z;
    const mx = Math.max(0, (iw - r.width) / 2), my = Math.max(0, (ih - r.height) / 2); tx = clamp(tx, -mx, mx); ty = clamp(ty, -my, my);
  }
  async function show(k, dir = 0) {
    i = (k + items.length) % items.length; z = 1; tx = ty = 0;
    const it = items[i];
    count.textContent = items.length > 1 ? `${i + 1} of ${items.length}` : (it.kind === 'doodle' ? 'Doodle' : 'Photo');
    cap.textContent = it.caption || ''; cap.hidden = !it.caption;
    prev.hidden = next.hidden = items.length < 2;
    const el = h('img.mc-vw-img', { alt: it.caption || (it.kind === 'doodle' ? 'Doodle' : 'Photo'), draggable: 'false' });
    if (it.width && it.height) el.style.aspectRatio = `${it.width}/${it.height}`;
    el.classList.add('in'); if (dir) el.style.setProperty('--dx', dir * 40 + 'px');
    stage.replaceChildren(h('div.mc-skel.mc-vw-skel')); img = el;
    try { el.src = await getUrl(it.path); } catch (e) { stage.replaceChildren(h('p.mc-vw-err', { text: 'This photo could not be loaded.' })); return; }
    el.decode ? el.decode().catch(() => {}).then(() => { if (img === el) stage.replaceChildren(el); }) : stage.replaceChildren(el);
  }
  function zoomAt(nz, cx, cy) {
    const r = stage.getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
    nz = clamp(nz, 1, 5); tx = ox - (ox - tx) * nz / z; ty = oy - (oy - ty) * nz / z; z = nz; if (z === 1) tx = ty = 0; bound();
  }

  stage.addEventListener('pointerdown', e => {
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* untracked pointer */ } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; g = { d: Math.hypot(a.x - b.x, a.y - b.y), z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; swipe = null; }
    else if (ptrs.size === 1) { swipe = { x: e.clientX, y: e.clientY, tx, ty, t: performance.now(), moved: false }; }
  });
  stage.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); z = g.z; zoomAt(g.z * d / g.d, (a.x + b.x) / 2, (a.y + b.y) / 2); apply(false); return; }
    if (!swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; if (Math.hypot(dx, dy) > 6) swipe.moved = true;
    if (z > 1) { tx = swipe.tx + dx; ty = swipe.ty + dy; bound(); apply(false); }
    else { tx = dx; ty = Math.max(0, dy) * 0.9; if (Math.abs(dy) > Math.abs(dx)) tx = 0; else ty = 0; apply(false); root.style.setProperty('--fade', String(1 - clamp(ty / 400, 0, 0.6))); }
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
    if (ptrs.size < 2) g = null;
    if (!swipe || ptrs.size) return;
    const s = swipe; swipe = null;
    if (!s.moved) {
      const n = performance.now();
      if (n - lastTap < 300) { zoomAt(z > 1 ? 1 : 2.6, e.clientX, e.clientY); apply(true); lastTap = 0; }
      else lastTap = n;
      return;
    }
    if (z > 1) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    root.style.setProperty('--fade', '1');
    if (dy > 110 && Math.abs(dy) > Math.abs(dx)) { close(); return; }
    if (Math.abs(dx) > 70 && items.length > 1) { show(i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); return; }
    tx = ty = 0; apply(true);
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); zoomAt(z * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); apply(false); }, { passive: false });
  prev.onclick = () => show(i - 1, -1); next.onclick = () => show(i + 1, 1);
  x.onclick = close;
  dl.onclick = async () => {
    const it = items[i];
    try {
      const b = await getBlob(it.download || it.path), u = URL.createObjectURL(b), a = h('a', { href: u, download: `our-little-universe-${it.kind}-${Date.now()}.${/png/.test(b.type) ? 'png' : /webp/.test(b.type) ? 'webp' : /hei[cf]/.test(b.type) ? 'heic' : /gif/.test(b.type) ? 'gif' : 'jpg'}` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    } catch (e) { cap.hidden = false; cap.textContent = 'Download failed. Please try again.'; }
  };
  root.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') show(i - 1, -1); else if (e.key === 'ArrowRight') show(i + 1, 1);
  });
  let closed = false;
  function close() { if (closed) return; closed = true; root.classList.remove('on'); setTimeout(() => root.remove(), 280); }
  parent.append(root); show(i); requestAnimationFrame(() => { root.classList.add('on'); root.focus(); });
  return { close };
}
