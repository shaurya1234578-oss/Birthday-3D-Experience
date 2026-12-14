/* The full emoji picker (every emoji, search, skin tones, "frequently used"), loaded the first time it is opened.
   Its data file is served by this site, not by a third party. */
import { h } from './util.js';

let mod = null;
async function load() {
  if (!mod) mod = Promise.all([import('emoji-picker-element/picker.js'), import('emoji-picker-element-data/en/emojibase/data.json?url')])
    .then(([p, d]) => ({ Picker: p.default, data: new URL(d.default, location.href).href }));
  return mod;
}

/* a popover above `anchor` on a computer, a bottom sheet on a phone */
export async function openEmoji(parent, anchor, onPick, { title = 'Emoji', keepOpen = false } = {}) {
  const { Picker, data } = await load();
  const picker = new Picker({ dataSource: data, locale: 'en' });
  picker.classList.add('mc-emoji-picker');
  const scrim = h('div.mc-scrim');
  const box = h('div.mc-pop.mc-emoji', { role: 'dialog', 'aria-label': title }, h('div.mc-sheet-grip'), picker);
  parent.append(scrim, box);
  const phone = innerWidth < 720;
  if (!phone && anchor) {
    const r = anchor.getBoundingClientRect(), pr = parent.getBoundingClientRect();
    box.style.left = Math.max(12, Math.min(r.left - pr.left - 20, pr.width - 372)) + 'px';
    box.style.bottom = (pr.bottom - r.top + 10) + 'px';
  } else box.classList.add('sheet');
  requestAnimationFrame(() => { scrim.classList.add('on'); box.classList.add('on'); });
  let done = false;
  const close = () => { if (done) return; done = true; scrim.classList.remove('on'); box.classList.remove('on'); setTimeout(() => { scrim.remove(); box.remove(); }, 260); };
  picker.addEventListener('emoji-click', e => { onPick(e.detail.unicode); if (!keepOpen) close(); });
  scrim.addEventListener('click', close);
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  return { close };
}
