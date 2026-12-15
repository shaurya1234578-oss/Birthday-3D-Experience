/* The doodle studio: a notebook page to draw on with a finger or a mouse.
   Pen, marker, eraser, shapes (line, arrow, box, circle, heart, star), handwritten text, colours, sizes, undo / redo / clear.
   Every mark is kept as an operation, so undo redraws the page exactly; "Send" turns the page into a PNG for the chat. */
import { h, clamp } from './util.js';
import { I } from './icons.js';

const COLORS = ['#1b1a2e', '#ffffff', '#ff5f86', '#ffb000', '#ffd75e', '#62a84a', '#6fc3ff', '#8f7bff'];
const PAPERS = { ivory: { bg: '#fbf6ea', line: 'rgba(120,110,160,.16)', ink: '#1b1a2e' }, midnight: { bg: '#121427', line: 'rgba(200,206,255,.09)', ink: '#ffffff' } };

export function openDoodle({ onSend, onClose }) {
  let paper = 'ivory', tool = 'pen', shape = 'heart', color = PAPERS.ivory.ink, size = 6;
  const ops = [], redo = [];
  let cur = null, W = 0, H = 0, dpr = 1, pid = null;

  const cv = h('canvas.mc-dd-cv'), ov = h('canvas.mc-dd-ov');
  const page = h('div.mc-dd-page', null, cv, ov);
  const undoB = h('button.mc-ib', { type: 'button', 'aria-label': 'Undo', html: I.undo });
  const redoB = h('button.mc-ib', { type: 'button', 'aria-label': 'Redo', html: I.redo });
  const clearB = h('button.mc-ib', { type: 'button', 'aria-label': 'Clear the page', html: I.clear });
  const sendB = h('button.mc-pill.mc-primary', { type: 'button' }, h('span', { text: 'Send' }), h('i', { html: I.send }));
  const closeB = h('button.mc-ib', { type: 'button', 'aria-label': 'Close the doodle studio', html: I.close });
  const paperB = h('button.mc-chip', { type: 'button', text: 'Midnight page' });

  const toolBtn = (id, icon, label) => h('button.mc-tool', { type: 'button', 'aria-label': label, 'aria-pressed': String(tool === id), dataset: { t: id }, html: icon });
  const tools = h('div.mc-dd-tools', { role: 'toolbar', 'aria-label': 'Drawing tools' },
    toolBtn('pen', I.pen, 'Pen'), toolBtn('marker', I.marker, 'Marker'), toolBtn('eraser', I.eraser, 'Eraser'), toolBtn('shape', I.shapes, 'Shapes'), toolBtn('text', I.text, 'Handwritten text'));
  const shapeRow = h('div.mc-dd-shapes', { role: 'group', 'aria-label': 'Shape' },
    ...[['line', I.line, 'Line'], ['arrow', I.arrow, 'Arrow'], ['rect', I.rect, 'Box'], ['circle', I.circle, 'Circle'], ['heart', I.heart, 'Heart'], ['star', I.starShape, 'Star']]
      .map(([id, ic, l]) => h('button.mc-tool.sm', { type: 'button', 'aria-label': l, 'aria-pressed': String(shape === id), dataset: { s: id }, html: ic })));
  const swatches = h('div.mc-dd-colors', { role: 'group', 'aria-label': 'Colour' },
    ...COLORS.map(c => h('button.mc-sw', { type: 'button', 'aria-label': 'Colour ' + c, style: { '--c': c }, dataset: { c } })),
    h('label.mc-sw.custom', { 'aria-label': 'Choose any colour' }, h('input', { type: 'color', value: '#ff5f86' })));
  const sizeIn = h('input.mc-range', { type: 'range', min: '2', max: '40', value: String(size), 'aria-label': 'Brush size' });
  const sizeDot = h('span.mc-dd-size');
  const textIn = h('input.mc-dd-text', { type: 'text', maxlength: '80', placeholder: 'Write…', 'aria-label': 'Handwritten text', enterkeyhint: 'done' });

  const root = h('div.mc-dd', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Doodle studio' },
    h('header.mc-dd-head', null, closeB, h('div.mc-dd-title', null, h('b', { text: 'Doodle' }), h('small', { text: 'draw something for them' })), h('div.mc-grow'), undoB, redoB, clearB, sendB),
    h('div.mc-dd-stage', null, page, textIn),
    h('footer.mc-dd-bar', null, tools, shapeRow, h('div.mc-dd-row', null, swatches, h('div.mc-dd-sizebox', null, sizeDot, sizeIn), paperB)));

  /* ---------- drawing ---------- */
  function fit() {
    const r = page.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2.5);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    for (const c of [cv, ov]) { c.width = W * dpr; c.height = H * dpr; }
    redraw();
  }
  const ctx = () => { const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return g; };
  function bg(g, w, hh, k = 1) {
    const P = PAPERS[paper]; g.fillStyle = P.bg; g.fillRect(0, 0, w, hh);
    g.strokeStyle = P.line; g.lineWidth = 1 * k; const step = 28 * k;
    for (let y = step * 1.6; y < hh; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = paper === 'ivory' ? 'rgba(255,95,134,.22)' : 'rgba(255,95,134,.16)'; g.beginPath(); g.moveTo(40 * k, 0); g.lineTo(40 * k, hh); g.stroke();
  }
  /* ops are stored in page fractions so the drawing survives a resize or rotation */
  function drawOp(g, op, w, hh) {
    const X = v => v * w, Y = v => v * hh, sz = op.size * Math.min(w, hh) / 400;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    if (op.t === 'stroke') {
      if (op.eraser) { g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; }
      else { g.strokeStyle = op.color; if (op.marker) g.globalAlpha = 0.42; }
      g.lineWidth = sz * (op.marker ? 2.6 : 1);
      const p = op.pts; g.beginPath(); g.moveTo(X(p[0]), Y(p[1]));
      if (p.length === 2) g.lineTo(X(p[0]) + 0.01, Y(p[1]));
      for (let i = 2; i < p.length - 2; i += 2) { const mx = (X(p[i]) + X(p[i + 2])) / 2, my = (Y(p[i + 1]) + Y(p[i + 3])) / 2; g.quadraticCurveTo(X(p[i]), Y(p[i + 1]), mx, my); }
      if (p.length > 2) g.lineTo(X(p[p.length - 2]), Y(p[p.length - 1]));
      g.stroke();
    } else if (op.t === 'shape') {
      g.strokeStyle = op.color; g.lineWidth = sz; const [a, b, c, d] = [X(op.x0), Y(op.y0), X(op.x1), Y(op.y1)];
      g.beginPath();
      if (op.s === 'line' || op.s === 'arrow') {
        g.moveTo(a, b); g.lineTo(c, d);
        if (op.s === 'arrow') { const an = Math.atan2(d - b, c - a), L = Math.max(12, sz * 3.2); g.moveTo(c, d); g.lineTo(c - L * Math.cos(an - 0.45), d - L * Math.sin(an - 0.45)); g.moveTo(c, d); g.lineTo(c - L * Math.cos(an + 0.45), d - L * Math.sin(an + 0.45)); }
      } else if (op.s === 'rect') { const r = Math.min(14, Math.abs(c - a) / 4, Math.abs(d - b) / 4); if (g.roundRect) g.roundRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b), r); else g.rect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)); }
      else if (op.s === 'circle') g.ellipse((a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2 || 1, Math.abs(d - b) / 2 || 1, 0, 0, Math.PI * 2);
      else if (op.s === 'heart') {
        const x = Math.min(a, c), y = Math.min(b, d), ww = Math.abs(c - a) || 1, hh2 = Math.abs(d - b) || 1;
        g.moveTo(x + ww / 2, y + hh2 * 0.95);
        g.bezierCurveTo(x - ww * 0.15, y + hh2 * 0.5, x + ww * 0.08, y - hh2 * 0.12, x + ww / 2, y + hh2 * 0.25);
        g.bezierCurveTo(x + ww * 0.92, y - hh2 * 0.12, x + ww * 1.15, y + hh2 * 0.5, x + ww / 2, y + hh2 * 0.95);
      } else if (op.s === 'star') {
        const cx = (a + c) / 2, cy = (b + d) / 2, R = Math.max(Math.abs(c - a), Math.abs(d - b)) / 2 || 1;
        for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.45 : R, an = -Math.PI / 2 + i * Math.PI / 5; g[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(an), cy + r * Math.sin(an)); }
        g.closePath();
      }
      g.stroke();
    } else if (op.t === 'text') {
      g.fillStyle = op.color; g.textBaseline = 'middle';
      g.font = `500 ${Math.max(16, sz * 4.2)}px Caveat, 'Segoe Script', cursive`;
      g.fillText(op.text, X(op.x), Y(op.y));
    }
    g.restore();
  }
  function redraw() {
    const g = ctx(); g.clearRect(0, 0, W, H);
    /* marks go on a layer above the paper, so the eraser removes ink and never the page */
    for (const op of ops) drawOp(g, op, W, H);
    page.dataset.paper = paper;                          /* the same ruled page as bg() draws for the PNG, shown in CSS */
    undoB.disabled = !ops.length; redoB.disabled = !redo.length; clearB.disabled = !ops.length; sendB.disabled = !ops.length;
  }
  function overlay(op) { const g = ov.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (op) drawOp(g, op, W, H); }
  const pt = e => { const r = page.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };

  page.addEventListener('pointerdown', e => {
    if (pid !== null || e.button > 0) return;
    e.preventDefault(); try { page.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer tracks */ } pid = e.pointerId;
    const [x, y] = pt(e);
    if (tool === 'text') { pid = null; placeText(x, y); return; }
    if (tool === 'shape') cur = { t: 'shape', s: shape, color, size, x0: x, y0: y, x1: x, y1: y };
    else cur = { t: 'stroke', color, size: tool === 'eraser' ? size * 2.2 : size, marker: tool === 'marker', eraser: tool === 'eraser', pts: [x, y] };
    overlay(cur.eraser ? null : cur);
    if (cur.eraser) { ops.push(cur); redraw(); }
  });
  page.addEventListener('pointermove', e => {
    if (e.pointerId !== pid || !cur) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ce of evs.length ? evs : [e]) {
      const [x, y] = pt(ce);
      if (cur.t === 'shape') { cur.x1 = x; cur.y1 = y; }
      else { const p = cur.pts, lx = p[p.length - 2], ly = p[p.length - 1]; if (Math.hypot((x - lx) * W, (y - ly) * H) > 1.2) p.push(x, y); }
    }
    if (cur.eraser) redraw(); else overlay(cur);
  });
  const up = e => {
    if (e.pointerId !== pid) return; pid = null;
    if (cur && !cur.eraser) ops.push(cur);
    if (cur) { redo.length = 0; }
    cur = null; overlay(null); redraw();
  };
  page.addEventListener('pointerup', up); page.addEventListener('pointercancel', up);

  let textAt = null;
  function placeText(x, y) {
    textAt = [x, y]; textIn.value = '';
    textIn.style.left = clamp(x * 100, 4, 70) + '%'; textIn.style.top = clamp(y * 100, 4, 92) + '%';
    textIn.style.color = color; textIn.classList.add('on'); textIn.focus();
  }
  function commitText() {
    if (!textAt) return; const v = textIn.value.trim(); textIn.classList.remove('on');
    if (v) { ops.push({ t: 'text', text: v, color, size, x: textAt[0], y: textAt[1] }); redo.length = 0; redraw(); }
    textAt = null;
  }
  textIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commitText(); } if (e.key === 'Escape') { textIn.value = ''; commitText(); } });
  textIn.addEventListener('blur', commitText);

  /* ---------- controls ---------- */
  function setTool(t) {
    tool = t; tools.querySelectorAll('.mc-tool').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
    shapeRow.classList.toggle('on', t === 'shape'); page.dataset.tool = t;
  }
  tools.addEventListener('click', e => { const b = e.target.closest('.mc-tool'); if (b) setTool(b.dataset.t); });
  shapeRow.addEventListener('click', e => { const b = e.target.closest('.mc-tool'); if (!b) return; shape = b.dataset.s; shapeRow.querySelectorAll('.mc-tool').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  function setColor(c) { color = c; swatches.querySelectorAll('.mc-sw').forEach(b => b.classList.toggle('on', b.dataset.c === c)); sizeDot.style.background = c; if (tool === 'eraser') setTool('pen'); }
  swatches.addEventListener('click', e => { const b = e.target.closest('.mc-sw[data-c]'); if (b) setColor(b.dataset.c); });
  swatches.querySelector('input').addEventListener('input', e => setColor(e.target.value));
  const showSize = () => { const d = 4 + size * 0.8; sizeDot.style.width = sizeDot.style.height = d + 'px'; };
  sizeIn.addEventListener('input', () => { size = +sizeIn.value; showSize(); });
  undoB.onclick = () => { if (ops.length) { redo.push(ops.pop()); redraw(); } };
  redoB.onclick = () => { if (redo.length) { ops.push(redo.pop()); redraw(); } };
  clearB.onclick = () => { if (!ops.length) return; redo.push(...ops.splice(0).reverse()); redraw(); };
  paperB.onclick = () => {
    const wasInk = color === PAPERS[paper].ink;
    paper = paper === 'ivory' ? 'midnight' : 'ivory'; paperB.textContent = paper === 'ivory' ? 'Midnight page' : 'Ivory page';
    if (wasInk) setColor(PAPERS[paper].ink); redraw();
  };
  const keys = e => {
    e.stopPropagation();
    if (document.activeElement === textIn) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redoB : undoB).onclick(); }
    else if (e.key === 'Escape') close();
  };
  root.addEventListener('keydown', keys);

  /* ---------- send: the page (paper + ink) as a PNG at a crisp, bounded size ---------- */
  sendB.onclick = async () => {
    if (!ops.length) return;
    sendB.disabled = true;
    const k = clamp(1400 / Math.max(W, H), 1, 2.5), w = Math.round(W * k), hh = Math.round(H * k);
    const out = document.createElement('canvas'); out.width = w; out.height = hh;
    const g = out.getContext('2d'); bg(g, w, hh, k);
    const ink = document.createElement('canvas'); ink.width = w; ink.height = hh;
    const gi = ink.getContext('2d'); for (const op of ops) drawOp(gi, op, w, hh);
    g.drawImage(ink, 0, 0);
    const blob = await new Promise(r => out.toBlob(r, 'image/png'));
    close(); onSend({ blob, width: w, height: hh, mime: 'image/png', drawing: { v: 1, width: W, height: H, ops: JSON.parse(JSON.stringify(ops)) } });   /* the marks themselves too, kept with the picture */
  };
  function close() { ro.disconnect(); root.classList.remove('on'); setTimeout(() => root.remove(), 260); onClose && onClose(); }
  closeB.onclick = () => { if (ops.length && !confirmLeave()) return; close(); };
  function confirmLeave() { closeB.dataset.n = String(+(closeB.dataset.n || 0) + 1); if (closeB.dataset.n === '1') { closeB.setAttribute('aria-label', 'Tap again to discard the doodle'); closeB.classList.add('warn'); setTimeout(() => { closeB.dataset.n = '0'; closeB.classList.remove('warn'); }, 2600); return false; } return true; }

  const ro = new ResizeObserver(() => fit());
  setTool('pen'); setColor(color); showSize();
  return {
    el: root,
    mount(parent) { parent.append(root); ro.observe(page); requestAnimationFrame(() => root.classList.add('on')); },
  };
}
