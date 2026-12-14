/* Voice notes: a recorder (pause, resume, live waveform, delete before sending) and a player with its waveform.
   The microphone is asked for only when she starts a recording. */
import { h, fmtDur, clamp } from './util.js';
import { I } from './icons.js';

const BARS = 48;
export const voiceSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

function pickMime() {
  const list = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* older browsers */ } }
  return '';
}

/* draws bars into a canvas; p = played fraction (0..1) */
export function drawWave(cv, peaks, p = 0, color = 'rgba(255,255,255,.95)', dim = 'rgba(255,255,255,.38)') {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 160, hh = cv.clientHeight || 32;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
  const n = peaks.length || 1, gap = 2, bw = Math.max(1.5, (w - gap * (n - 1)) / n);
  for (let i = 0; i < n; i++) {
    const v = clamp(peaks[i] || 0, 0.06, 1), bh = Math.max(3, v * (hh - 4)), x = i * (bw + gap), y = (hh - bh) / 2;
    g.fillStyle = (i + 0.5) / n <= p ? color : dim;
    const r = Math.min(bw / 2, 2); g.beginPath();
    if (g.roundRect) g.roundRect(x, y, bw, bh, r); else g.rect(x, y, bw, bh);
    g.fill();
  }
}

/* ---------- recorder: returns a controller that renders into `host` ---------- */
export function startRecorder(host, { onDone, onCancel, onError }) {
  let stream = null, rec = null, actx = null, an = null, raf = 0, chunks = [], t0 = 0, acc = 0, paused = false, levels = [], stopped = false, sampleT = 0;
  const cv = h('canvas.mc-rec-wave'), time = h('span.mc-rec-time', { text: '0:00' });
  const pauseB = h('button.mc-ib', { type: 'button', 'aria-label': 'Pause recording', html: I.pause });
  const del = h('button.mc-ib.mc-danger', { type: 'button', 'aria-label': 'Delete recording', html: I.trash });
  const stopB = h('button.mc-send.on', { type: 'button', 'aria-label': 'Finish recording', html: I.check });
  const dot = h('span.mc-rec-dot');
  const bar = h('div.mc-rec', null, del, h('div.mc-rec-mid', null, dot, time, cv), pauseB, stopB);
  host.replaceChildren(bar);
  const elapsed = () => acc + (paused ? 0 : performance.now() - t0);

  function loop() {
    raf = requestAnimationFrame(loop);
    time.textContent = fmtDur(elapsed());
    if (!an || paused) return;
    const buf = new Uint8Array(an.fftSize); an.getByteTimeDomainData(buf);
    let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
    const rms = Math.sqrt(s / buf.length), now = performance.now();
    if (now - sampleT > 70) { sampleT = now; levels.push(Math.min(1, rms * 3.2)); }
    const n = Math.max(12, Math.floor((cv.clientWidth || 200) / 5)), arr = levels.slice(-n);   /* thin bars that scroll in from the right */
    while (arr.length < n) arr.unshift(0);
    drawWave(cv, arr, 1, '#ff8aa5', 'rgba(255,255,255,.3)');
    if (elapsed() > 5 * 60e3) finish();                     /* five minutes is plenty for one note */
  }
  function cleanup() {
    cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (actx) actx.close().catch(() => {});
    stream = null; actx = null; an = null;
  }
  function finish() {
    if (stopped) return; stopped = true;
    const dur = elapsed();
    rec.onstop = () => {
      cleanup();
      const type = rec.mimeType || chunks[0]?.type || 'audio/webm';
      const blob = new Blob(chunks, { type });
      if (dur < 600 || blob.size < 800) { onCancel && onCancel('too-short'); return; }
      onDone({ blob, mime: type.split(';')[0], durationMs: dur, waveform: resample(levels, BARS) });
    };
    try { rec.stop(); } catch (e) { cleanup(); onCancel && onCancel(); }
  }
  pauseB.onclick = () => {
    if (!rec) return;
    if (!paused) { try { rec.pause(); } catch (e) { return; } acc += performance.now() - t0; paused = true; dot.classList.add('off'); pauseB.innerHTML = I.mic; pauseB.setAttribute('aria-label', 'Resume recording'); }
    else { try { rec.resume(); } catch (e) { return; } t0 = performance.now(); paused = false; dot.classList.remove('off'); pauseB.innerHTML = I.pause; pauseB.setAttribute('aria-label', 'Pause recording'); }
  };
  del.onclick = () => { stopped = true; try { rec && rec.state !== 'inactive' && rec.stop(); } catch (e) { /* stopped */ } cleanup(); onCancel && onCancel('deleted'); };
  stopB.onclick = finish;

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (stopped) { cleanup(); return; }
      const mime = pickMime();
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start(250);
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); an = actx.createAnalyser(); an.fftSize = 1024; actx.createMediaStreamSource(stream).connect(an); } catch (e) { an = null; }
      t0 = performance.now(); loop();
    } catch (e) {
      cleanup();
      onError && onError(e && e.name === 'NotAllowedError' ? 'Microphone access was not allowed. You can allow it in your browser settings.' : 'The microphone could not be started on this device.');
    }
  })();
  return { cancel: () => del.onclick() };
}

function resample(a, n) {
  if (!a.length) return Array(n).fill(0.1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = Math.floor(i * a.length / n), e = Math.max(s + 1, Math.floor((i + 1) * a.length / n));
    let m = 0; for (let j = s; j < e && j < a.length; j++) m = Math.max(m, a[j]);
    out.push(+m.toFixed(3));
  }
  const top = Math.max(...out, 0.05); return out.map(v => +(Math.min(1, v / top * 0.95 + 0.05)).toFixed(3));
}

/* ---------- player: one shared <audio>, so starting a note stops any other ---------- */
let current = null;
export function voicePlayer({ getUrl, durationMs, waveform, mine }) {
  const cv = h('canvas.mc-vwave'), btn = h('button.mc-vplay', { type: 'button', 'aria-label': 'Play voice message', html: I.play });
  const t = h('span.mc-vtime', { text: fmtDur(durationMs || 0) });
  const el = h('div.mc-voice', null, btn, h('div.mc-vbody', null, cv, t));
  const peaks = waveform && waveform.length ? waveform : Array(BARS).fill(0.3);
  const col = mine ? ['#1a1640', 'rgba(26,22,64,.32)'] : ['#f1f2fb', 'rgba(241,242,251,.32)'];
  let audio = null, raf = 0;
  const draw = p => drawWave(cv, peaks, p, col[0], col[1]);
  requestAnimationFrame(() => draw(0));
  new ResizeObserver(() => draw(audio && audio.duration ? audio.currentTime / audio.duration : 0)).observe(cv);
  function tick() {
    raf = requestAnimationFrame(tick);
    const d = audio.duration && isFinite(audio.duration) ? audio.duration : (durationMs || 1) / 1000;
    draw(audio.currentTime / d); t.textContent = fmtDur(audio.currentTime * 1000);
  }
  function stopUI() { cancelAnimationFrame(raf); btn.innerHTML = I.play; btn.setAttribute('aria-label', 'Play voice message'); el.classList.remove('playing'); }
  btn.onclick = async e => {
    e.stopPropagation();
    if (audio && !audio.paused) { audio.pause(); return; }
    if (current && current !== audio) current.pause();
    if (!audio) {
      btn.classList.add('busy');
      try { const u = await getUrl(); audio = new Audio(); audio.preload = 'auto'; audio.src = u; }
      catch (err) { btn.classList.remove('busy'); t.textContent = 'Unavailable'; return; }
      btn.classList.remove('busy');
      audio.onplay = () => { current = audio; btn.innerHTML = I.pause; btn.setAttribute('aria-label', 'Pause voice message'); el.classList.add('playing'); tick(); };
      audio.onpause = stopUI;
      audio.onended = () => { stopUI(); draw(0); t.textContent = fmtDur(durationMs || audio.duration * 1000); };
      audio.onerror = () => { stopUI(); t.textContent = 'Can’t play here'; };
    }
    audio.play().catch(() => { t.textContent = 'Tap again to play'; });
  };
  /* tap or drag on the waveform to jump */
  cv.addEventListener('pointerdown', e => {
    if (!audio || !audio.duration) return; e.stopPropagation();
    const r = cv.getBoundingClientRect(); audio.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * audio.duration; draw(audio.currentTime / audio.duration);
  });
  el.destroy = () => { if (audio) { audio.pause(); audio.src = ''; } cancelAnimationFrame(raf); };
  return el;
}

/* a preview of a finished recording before it is sent */
export function recordingPreview(host, rec, { onSend, onDelete }) {
  const url = URL.createObjectURL(rec.blob);
  const pl = voicePlayer({ getUrl: async () => url, durationMs: rec.durationMs, waveform: rec.waveform, mine: false });
  const del = h('button.mc-ib.mc-danger', { type: 'button', 'aria-label': 'Delete recording', html: I.trash, onclick: () => { pl.destroy(); URL.revokeObjectURL(url); onDelete(); } });
  const send = h('button.mc-send.on', { type: 'button', 'aria-label': 'Send voice message', html: I.send, onclick: () => { pl.destroy(); onSend(rec); setTimeout(() => URL.revokeObjectURL(url), 30000); } });
  host.replaceChildren(h('div.mc-rec.preview', null, del, h('div.mc-rec-mid', null, pl), send));
}
