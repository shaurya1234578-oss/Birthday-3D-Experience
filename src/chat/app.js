/* Our Little Universe: the private messages of Sakshi and Shaurya, opened from the moon in the corner of the birthday site.
   Loaded only when the moon is tapped. One root element above the site; nothing of the site is changed while it is open
   (its scroll is paused by the site itself on 'chat:open'), and no tap, key or wheel inside reaches the scenes behind. */
import './chat.css';
import { h, $, $$, clamp, uid, sleep, clock, dayLabel, sameDay, ago, shortStamp, compressImage, moonPhase, moonSVG, chime, prefs, emitter, preview, RM, coarse } from './util.js';
import { I } from './icons.js';
import { createBackend, configured } from './backend/index.js';
import { STICKERS, stickerSVG } from './stickers.js';
import { startRecorder, recordingPreview, voicePlayer, voiceSupported } from './voice.js';
import { openViewer } from './viewer.js';
import { openEmoji } from './emoji.js';
import { outbox } from './outbox.js';
import { createGate } from './gate.js';

const QUICK = ['❤️', '😂', '🥺', '😭', '😘', '✨'];
const WALLS = [
  { id: 'midnight', name: 'Midnight' }, { id: 'moonrise', name: 'Moonrise' }, { id: 'stardust', name: 'Stardust' },
  { id: 'sunflower', name: 'Sunflower dusk' }, { id: 'aurora', name: 'Aurora' }, { id: 'plain', name: 'Quiet' },
];
const DEFAULT_AVATAR = { sakshi: 'photos/gallery/G08.jpg' };
const GROUP_MS = 5 * 60e3, GAP_MS = 45 * 60e3, PAGE = 50;

let root = null, be = null, hooks = null, ev = emitter();
let S = null;                      /* the state of this visit: made after the code, gone when the chat closes or locks */
let gate = null, visit = 0, unreadT = 0, lastUnread = 0;
const E = {};                      /* elements */

/* ======================================================================= open / close */
export async function open(o) {
  hooks = o;
  if (!root) build();
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('on'));
  document.documentElement.classList.add('mc-open');
  fitViewport(); addEventListener('resize', fitViewport);
  if (window.visualViewport) { visualViewport.addEventListener('resize', fitViewport); visualViewport.addEventListener('scroll', fitViewport); }
  clearInterval(unreadT); visit++; wipe();
  if (be) be.lock();
  else {
    try { const b = await createBackend(); await b.init(); be = b; }
    catch (e) { root.classList.remove('on'); root.hidden = true; document.documentElement.classList.remove('mc-open'); throw e; }
    be.onLocked = () => { if (S || (root.classList.contains('on') && !gate.shown)) askAgain(); };
  }
  gate.show({ fly: o.fly });                                                  /* every time: nothing of the chat exists before the code */
  root.focus({ preventScroll: true });
}
/* after the right code */
async function unlocked() {
  const v = visit, [, r] = await Promise.all([gate.open(), be.resume().then(() => null, e => e)]);
  if (v !== visit) return;
  if (r) { console.error(r); wipe(); gate.show({ note: 'The connection dropped. Please enter the code again.' }); return; }
  const pairing = be.takePairing ? be.takePairing() : {};
  if (pairing.paired && be.me) { const n = be.me.name; enterAs(be.me).then(() => toast(`This device is now linked to ${n}`)); }
  else if (be.mode === 'supabase' && be.me && !pairing.error) enterAs(be.me);      /* this device already chose: straight in */
  else { showPick(); if (pairing.error) showPairing(null, pairing.error.message); }
  gate.leave();
}
/* the time ran out (or the database says so): everything leaves the page at once, and the code is asked again */
function askAgain() {
  if (!root) return;
  wipe();
  if (root.classList.contains('on')) { visit++; gate.show({ note: 'Locked while you were away. Enter your code again.' }); root.focus({ preventScroll: true }); }
}
/* the conversation leaves memory and the page; messages still on their way are given back, so close() can wait for them */
function wipe() {
  const s = S; let going = [];
  if (s) {
    clearTimeout(draftT); if (E.input && !s.editing) prefs.set('draft', E.input.value);
    stopTyping(); s.open = false; clearTimeout(s.readT); clearTimeout(s.typingT); cancelAnimationFrame(scrollRaf);
    const rec = $('.mc-rec .mc-danger', root); if (rec) rec.click();                       /* a recording in progress: the microphone goes off */
    $$('.mc-voice', root).forEach(x => x.destroy && x.destroy());
    if (s.unsub) s.unsub();
    going = [...s.outbox.values()].filter(x => x.busy).map(x => x.going);
  }
  closeLayers(); E.searchBox = null; S = null;
  E.shell.replaceChildren(); E.pick.replaceChildren(); showScreen(null); localPreview.clear();
  return going;
}
function close() {
  if (!root || !root.classList.contains('on')) return;
  const v = ++visit, known = !!S;
  root.classList.remove('on');
  document.documentElement.classList.remove('mc-open');
  removeEventListener('resize', fitViewport);
  if (window.visualViewport) { visualViewport.removeEventListener('resize', fitViewport); visualViewport.removeEventListener('scroll', fitViewport); }
  if (known) updateBadge();
  hooks && hooks.onClose && hooks.onClose();
  setTimeout(async () => {
    if (v !== visit) return;
    const going = wipe(); gate.hide(); root.hidden = true;
    if (going.length) await Promise.race([Promise.allSettled(going), sleep(60e3)]);      /* a photo still uploading gets to finish first */
    if (v !== visit) return;
    await be.lock();
    if (known && v === visit) { lastUnread = -1; countUnread(v); unreadT = setInterval(() => countUnread(v), 30e3); }
  }, 520);
}
/* while the chat is closed, the moon still shows how many messages wait (the database gives only the number) */
async function countUnread(v) {
  if (document.hidden) return;
  const n = await be.unread().catch(() => null);
  if (n == null || v !== visit) return;
  hooks && hooks.setBadge && hooks.setBadge(n);
  if (lastUnread >= 0 && n > lastUnread && !prefs.get('mute', false)) chime();
  lastUnread = n;
}
/* the iPhone keyboard: keep the chat inside the part of the screen that is still visible */
function fitViewport() {
  const vv = window.visualViewport;
  const hgt = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0;
  root.style.setProperty('--mc-vh', hgt + 'px');
  root.style.setProperty('--mc-vt', top + 'px');
}

/* ======================================================================= the root and its screens */
function build() {
  root = h('div.mc-root', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Our Little Universe', tabindex: '-1', hidden: true });
  if (RM) root.classList.add('mc-rm');
  E.bg = h('div.mc-bg', null, h('i.mc-stars'), h('i.mc-stars.b'), h('i.mc-glow'));
  E.pick = h('section.mc-screen.mc-pick');
  E.shell = h('section.mc-screen.mc-shell', { dataset: { view: 'chat' } });
  E.layer = h('div.mc-layer');
  E.toast = h('div.mc-toast', { role: 'status', 'aria-live': 'polite' });
  gate = createGate({ onClose: close, onFirst: () => be.warm(), onSubmit: code => be.unlock(code), onOpen: unlocked });
  root.append(E.bg, E.pick, E.shell, E.layer, gate.el, E.toast);
  /* nothing done in here may reach the birthday scenes (their scroll, keys, taps and wheel listen on the window) */
  ['wheel', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'contextmenu', 'paste', 'gesturestart']
    .forEach(t => root.addEventListener(t, e => e.stopPropagation(), { passive: true }));
  root.addEventListener('keydown', e => { if (gate.shown) { if (e.key === 'Escape') close(); else gate.onKey(e); return; } if (e.key === 'Escape') { if (!closeTopLayer()) { if (S && S.reply) setReply(null); else if (S && S.editing) setEdit(null); else close(); } } });
  document.body.append(root);
  document.addEventListener('visibilitychange', () => { if (S && S.me && !document.hidden) { markSeen(); refreshProfiles(); } });
  addEventListener('online', () => { if (S && S.me) { setStatus('connecting'); retryOutbox(); resync(); } });
  addEventListener('offline', () => setStatus('offline'));
}
function showScreen(which) {
  E.pick.classList.toggle('on', which === 'pick');
  E.shell.classList.toggle('on', which === 'shell');
}

/* ======================================================================= 1. two profiles */
function showPick() {
  showScreen('pick');
  const phase = moonPhase();
  const last = prefs.get('handle', null);
  const card = (handle, name, line) => {
    const av = h('span.mc-card-av'); avatarInto(av, { handle, name }, 112);
    const go = h('button.mc-card-go', { type: 'button' }, h('span', { text: `Enter as ${name}` }), h('i', { html: I.chevron }));
    const el = h('article.mc-card', { dataset: { h: handle }, 'aria-label': name },
      h('i.mc-card-light'), h('div.mc-card-ring', null, av), h('h2', { text: name }), h('p', { text: line }),
      last === handle ? h('small.mc-card-last', { text: 'Last here on this device' }) : null, go);
    go.addEventListener('click', () => pickProfile(handle, el));
    if (!coarse && !RM) tilt(el);
    return el;
  };
  E.pick.replaceChildren(
    h('button.mc-ib.mc-x', { type: 'button', 'aria-label': 'Back to the birthday', html: I.close, onclick: close }),
    h('header.mc-pick-head', null,
      h('div.mc-emblem', { 'aria-hidden': 'true' }, h('i')),
      h('h1', { text: 'Our Little Universe' }),
      h('p', null, h('span', { html: moonSVG(phase.f, 16) }), ` ${phase.name} tonight · a sky for two`)),
    h('div.mc-cards', null, card('sakshi', 'Sakshi', 'the birthday girl'), card('shaurya', 'Shaurya', 'made this little universe')),
    h('p.mc-pick-note', { text: be && be.mode === 'supabase'
      ? (be.me ? `This device opens as ${be.me.name}. Tap the other name to switch.` : 'Tap your name to start chatting. This device will remember it.')
      : 'Preview: the chat is not connected to its database yet, so messages stay on this device. Try both profiles in two tabs.' }),
    E.auth = h('div.mc-auth'));
}
/* a gentle 3D tilt that follows the pointer (computers only) */
function tilt(el) {
  let raf = 0;
  el.addEventListener('pointermove', e => {
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { el.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * 9).toFixed(2) + 'deg'); el.style.setProperty('--lx', (x * 100 + 50).toFixed(1) + '%'); el.style.setProperty('--ly', (y * 100 + 50).toFixed(1) + '%'); });
  });
  el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
}

async function pickProfile(handle, cardEl) {
  if (!be) return;
  $$('.mc-card', E.pick).forEach(c => c.classList.toggle('chosen', c === cardEl));
  if (be.mode === 'local') { await enterAs(await be.identify(handle)); return; }
  /* the real backend: tapping a name makes this device that person's (remembered); the database stamps every message with it */
  if (be.me && be.me.handle === handle) { await enterAs(be.me); return; }
  E.auth.classList.remove('on'); cardEl && cardEl.classList.add('busy');
  try { await enterAs(await be.claim(handle)); }
  catch (e) {
    console.error(e);
    E.auth.replaceChildren(h('div.mc-auth-box', null, h('p.mc-auth-msg', { role: 'alert', text: e.message || 'The chat could not open. Please try again.' })));
    E.auth.classList.add('on'); $$('.mc-card', E.pick).forEach(c => c.classList.remove('chosen'));
  } finally { cardEl && cardEl.classList.remove('busy'); }
}

/* linking this device: shown under the cards. Not a login: a personal link is opened (or pasted) once per device. */
function showPairing(handle, error) {
  const mine = be.me, name = handle === 'sakshi' ? 'Sakshi' : handle === 'shaurya' ? 'Shaurya' : null;
  const msg = h('p.mc-auth-msg', { role: 'alert', text: error || '' });
  const back = h('button.mc-link', { type: 'button', text: 'Cancel', onclick: () => { E.auth.classList.remove('on'); $$('.mc-card', E.pick).forEach(c => c.classList.remove('chosen')); } });
  if (mine && name && mine.handle !== handle) {
    E.auth.replaceChildren(h('div.mc-auth-box', null,
      h('h3', { text: `This device belongs to ${mine.name}` }),
      h('p', { text: `It was linked to ${mine.name}'s side of the universe. To open ${name}'s, use ${name}'s own phone, or open ${name}'s personal link here.` }),
      h('div.mc-auth-row', null, h('button.mc-pill.mc-primary', { type: 'button', text: `Continue as ${mine.name}`, onclick: () => enterAs(mine) }), back)));
    E.auth.classList.add('on'); return;
  }
  const field = h('input.mc-input', { type: 'url', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Paste the personal link', 'aria-label': 'Personal link' });
  const go = h('button.mc-pill.mc-primary', { type: 'submit', text: 'Link this device' });
  const who = name ? `${name}'s` : 'your';
  const form = h('form.mc-auth-box', null,
    h('h3', { text: name ? `Link this device to ${name}` : 'Link this device' }),
    h('p', { text: `Open ${who} personal link on this phone or computer once, or paste it here. After that it opens straight into the chat. ${handle === 'sakshi' ? 'Shaurya has your link.' : 'Lost it? Make a new one from a device that is already linked: Details › Devices.'}` }),
    field, msg, h('div.mc-auth-row', null, go, back));
  form.addEventListener('submit', async e => {
    e.preventDefault(); msg.textContent = ''; go.disabled = true; go.textContent = 'Linking…';
    try {
      const p = await be.pair(field.value);
      if (name && p.handle !== handle) toast(`That link belongs to ${p.name}, so this device is now ${p.name}'s`);
      await enterAs(p);
    } catch (err) { msg.textContent = err.message; go.disabled = false; go.textContent = 'Link this device'; }
  });
  E.auth.replaceChildren(form); E.auth.classList.add('on'); if (!coarse) setTimeout(() => field.focus(), 60);
}

/* ======================================================================= 2. the app */
async function enterAs(me) {
  if (!me) return;
  if (S && S.unsub) S.unsub();
  prefs.set('handle', me.handle);
  S = { me, them: null, profiles: new Map(), conv: null, msgs: new Map(), order: [], hasMore: true, loadingOlder: false, receipts: new Map(),
    online: new Set(), typing: false, typingT: 0, favs: new Set(), pins: new Map(), status: 'connecting', reply: null, editing: null, files: [],
    outbox: new Map(), open: true, unreadMark: null, newBelow: 0, nodes: new Map(), unsub: null, readT: 0, deliveredT: 0 };
  const s = S;
  buildShell();
  showShell();
  setStatus('connecting');
  try {
    const [profiles, conv] = await Promise.all([be.profiles(), be.conversation()]);
    if (S !== s) return;                                                      /* closed or locked meanwhile */
    profiles.forEach(p => S.profiles.set(p.id, p));
    S.me = S.profiles.get(me.id) || me;
    S.them = profiles.find(p => p.id !== me.id) || { id: 'other', handle: me.handle === 'sakshi' ? 'shaurya' : 'sakshi', name: me.handle === 'sakshi' ? 'Shaurya' : 'Sakshi' };
    S.conv = conv;
    const [msgs, rcs, favs, pins] = await Promise.all([be.messages(conv.id, { limit: PAGE }), be.receipts(conv.id), be.favorites(), be.pinned(conv.id)]);
    if (S !== s) return;
    S.hasMore = msgs.length === PAGE;
    msgs.forEach(m => S.msgs.set(m.id, m)); sortOrder();
    rcs.forEach(r => S.receipts.set(r.userId, r));
    S.favs = favs; pins.forEach(m => S.pins.set(m.id, m));
    const mine = S.receipts.get(S.me.id);
    const firstUnread = S.order.map(id => S.msgs.get(id)).find(m => m.senderId !== S.me.id && !m.deletedAt && (!mine || !mine.readAt || m.createdAt > mine.readAt));
    S.unreadMark = firstUnread ? firstUnread.id : null;
    S.unsub = be.subscribe(conv.id, {
      message: onRemoteMessage, receipt: onReceipt, typing: onTyping, presence: onPresence, status: setStatus,
      conversation: c => { S.conv = { ...S.conv, ...c }; applyWall(); renderSidebar(); },
      profile: p => { if (!S.profiles.has(p.id)) return; S.profiles.set(p.id, { ...S.profiles.get(p.id), ...p }); if (p.id === S.me.id) S.me = S.profiles.get(p.id); else S.them = S.profiles.get(p.id); renderHeader(); renderSidebar(); },
      resync,
    });
    if (be.mode === 'local') setStatus('live');
  } catch (e) {
    if (S !== s) return;
    console.error(e); setStatus('offline');
    E.timeline.replaceChildren(h('div.mc-empty', null, h('h3', { text: 'The chat could not load' }), h('p', { text: e.message || 'Please check your connection.' }),
      h('button.mc-pill.mc-primary', { type: 'button', text: 'Try again', onclick: () => enterAs(me) })));
    return;
  }
  applyWall(); renderHeader(); renderSidebar(); renderPins(); render({ toBottom: true });
  afterOpen();
  markDelivered();
  if (be.mode === 'supabase') restoreOutbox();
}
setInterval(refreshProfiles, 45e3);
setInterval(() => { if (S && S.open && S.conv) renderHeader(); }, 30e3);
function afterOpen() {
  if (innerWidth >= 900 || E.shell.dataset.view === 'chat') setView('chat');
  requestAnimationFrame(() => { markSeen(); updateBadge(); });
  if (!coarse) setTimeout(() => E.input && E.input.focus({ preventScroll: true }), 300);
}
function showShell() { showScreen('shell'); }

async function refreshProfiles() {
  if (!S || !S.me || !be) return;
  try { (await be.profiles()).forEach(p => { S.profiles.set(p.id, p); if (p.id === S.them.id) S.them = p; if (p.id === S.me.id) S.me = p; }); renderHeader(); renderSidebar(); } catch (e) { /* next time */ }
}

/* ---------------------------------------------------------------- layout */
function buildShell() {
  /* sidebar */
  E.sideMe = h('button.mc-me', { type: 'button', 'aria-label': 'Your profile', onclick: openProfileEditor });
  E.convSearch = h('input.mc-input.mc-search-in', { type: 'search', placeholder: 'Search', 'aria-label': 'Search conversations', enterkeyhint: 'search' });
  E.convList = h('ul.mc-convs', { role: 'list' });
  E.convSearch.addEventListener('input', renderSidebar);
  const phase = moonPhase();
  E.side = h('aside.mc-side', { 'aria-label': 'Conversations' },
    h('header.mc-side-head', null, E.sideMe, h('div.mc-grow'),
      h('button.mc-ib', { type: 'button', 'aria-label': 'Settings', html: I.palette, onclick: () => openInfo('settings') }),
      h('button.mc-ib', { type: 'button', 'aria-label': 'Back to the birthday', html: I.close, onclick: close })),
    h('div.mc-side-search', null, h('i', { html: I.search }), E.convSearch),
    h('p.mc-side-label', { text: 'Messages' }), E.convList,
    h('footer.mc-side-foot', null,
      h('div.mc-lunar', { title: `${phase.lit}% of the moon is lit tonight` }, h('span', { html: moonSVG(phase.f, 22) }), h('div', null, h('b', { text: phase.name }), h('small', { text: `${phase.lit}% lit tonight` }))),
      h('button.mc-link', { type: 'button', text: 'Switch profile', onclick: switchProfile })));

  /* chat */
  E.hAv = h('span.mc-av.md'); E.hName = h('b'); E.hSub = h('small');
  E.head = h('header.mc-head', null,
    h('button.mc-ib.mc-back', { type: 'button', 'aria-label': 'Back to messages', html: I.back, onclick: () => setView('list') }),
    h('button.mc-head-who', { type: 'button', 'aria-label': 'Conversation details', onclick: () => openInfo() }, E.hAv, h('span.mc-head-txt', null, E.hName, E.hSub)),
    h('div.mc-grow'),
    h('button.mc-ib', { type: 'button', 'aria-label': 'Search messages', html: I.search, onclick: openSearch }),
    h('button.mc-ib', { type: 'button', 'aria-label': 'Conversation details', html: I.info, onclick: () => openInfo() }));
  E.banner = h('div.mc-banner', { hidden: true });
  E.pinBar = h('button.mc-pinbar', { type: 'button', hidden: true });
  E.timeline = h('div.mc-list', { role: 'log', 'aria-live': 'polite', 'aria-label': 'Messages' });
  E.scroller = h('div.mc-scroll', null, h('div.mc-older', { hidden: true }), E.timeline);
  E.jump = h('button.mc-jump', { type: 'button', 'aria-label': 'Jump to the latest message', hidden: true }, h('i', { html: I.down }), h('span'));
  E.compose = buildComposer();
  E.main = h('main.mc-main', null, E.head, E.banner, E.pinBar, h('div.mc-wall'), E.scroller, E.jump, E.compose);
  E.info = h('aside.mc-info', { 'aria-label': 'Conversation details' });
  E.shell.replaceChildren(E.side, E.main, E.info);

  E.scroller.addEventListener('scroll', onScroll, { passive: true });
  E.jump.addEventListener('click', () => { if (S.windowed) reloadLatest(); else scrollToBottom(true); });
  E.pinBar.addEventListener('click', () => { const ids = pinsSorted(); if (!ids.length) return; S.pinI = ((S.pinI || 0) + 1) % ids.length; jumpTo(ids[(S.pinI + ids.length - 1) % ids.length].id); renderPins(); });
  /* drop photos anywhere on the conversation */
  E.main.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); E.main.classList.add('drop'); } });
  E.main.addEventListener('dragleave', e => { if (e.target === E.main) E.main.classList.remove('drop'); });
  E.main.addEventListener('drop', e => { e.preventDefault(); E.main.classList.remove('drop'); addImages([...e.dataTransfer.files].filter(f => f.type.startsWith('image/'))); });
  E.timeline.replaceChildren(...Array.from({ length: 6 }, (_, i) => h('div.mc-skel-row' + (i % 2 ? '.me' : ''), null, h('i.mc-skel', { style: { width: (38 + (i * 17) % 40) + '%' } }))));
  initGestures();
}
function setView(v) {
  E.shell.dataset.view = v;
  if (v === 'chat') requestAnimationFrame(markSeen);
}
function setStatus(st) {
  if (!S) return;
  S.status = st;
  const local = be && be.mode === 'local';
  E.banner.hidden = !(local || st === 'offline' || st === 'connecting');
  E.banner.className = 'mc-banner ' + (local ? 'local' : st);
  E.banner.replaceChildren(
    h('i', { html: local ? I.info : st === 'offline' ? I.wifiOff : I.retry }),
    h('span', { text: local ? 'Preview on this device: messages are not sent anywhere until the chat is connected.' : st === 'offline' ? 'You are offline. Messages will send when you are back.' : 'Connecting…' }));
  if (st === 'live') retryOutbox();
}

/* ---------------------------------------------------------------- avatars */
function avatarInto(el, p, size = 40) {
  el.replaceChildren(); el.classList.add('mc-av');
  const path = p.avatarPath, def = DEFAULT_AVATAR[p.handle];
  const mono = () => el.replaceChildren(h('span.mc-mono', { 'aria-hidden': 'true' }, h('i'), h('b', { text: (p.name || '?')[0] })));
  if (path && be) {
    be.mediaUrl(path).then(u => { if (u) el.replaceChildren(h('img', { src: u, alt: '', width: size, height: size, decoding: 'async' })); else mono(); }).catch(mono);
  } else if (def) {
    const img = h('img', { src: def, alt: '', width: size, height: size, decoding: 'async' }); img.onerror = mono; el.replaceChildren(img);
  } else mono();
}
const nameOf = id => (S.profiles.get(id) || {}).name || (id === S.me.id ? S.me.name : S.them.name);

/* ---------------------------------------------------------------- header, sidebar */
function presenceLine() {
  if (S.typing) return { text: 'typing…', cls: 'typing' };
  if (S.online.has(S.them.id)) return { text: 'Active now', cls: 'online' };
  if (S.them.lastSeenAt) return { text: 'Active ' + ago(S.them.lastSeenAt), cls: '' };
  return { text: be && be.mode === 'local' ? 'Open their profile in another tab' : 'Not here yet', cls: '' };
}
function renderHeader() {
  if (!S || !S.them || !E.hName) return;
  E.hName.textContent = S.them.name;
  const pl = presenceLine(); E.hSub.textContent = pl.text; E.hSub.className = pl.cls;
  E.hAv.dataset.k !== S.them.avatarPath + S.them.handle && (avatarInto(E.hAv, S.them, 36), E.hAv.dataset.k = S.them.avatarPath + S.them.handle);
  E.hAv.classList.toggle('live', S.online.has(S.them.id));
  E.input && (E.input.placeholder = innerWidth < 520 ? 'Message…' : `Message ${S.them.name}…`);
}
function renderSidebar() {
  if (!S || !S.me || !E.convList) return;
  const meAv = h('span.mc-av.sm'); avatarInto(meAv, S.me, 32);
  E.sideMe.replaceChildren(meAv, h('span', null, h('b', { text: S.me.name }), h('small', { text: be.mode === 'local' ? 'Preview on this device' : 'Signed in' })));
  const q = E.convSearch.value.trim().toLowerCase();
  const last = lastVisible(), unread = unreadCount(), pl = presenceLine();
  const show = !q || S.them.name.toLowerCase().includes(q) || (last && preview(last, S.me.id).toLowerCase().includes(q));
  if (!show) { E.convList.replaceChildren(h('li.mc-conv-none', { text: 'No conversations match.' })); return; }
  const av = h('span.mc-av.lg'); avatarInto(av, S.them, 52); av.classList.toggle('live', S.online.has(S.them.id));
  const item = h('li', null, h('button.mc-conv' + (unread ? '.unread' : ''), { type: 'button', 'aria-current': E.shell.dataset.view === 'chat' ? 'true' : null, onclick: () => setView('chat') },
    av, h('span.mc-conv-txt', null, h('b', { text: S.them.name }),
      h('small' + (S.typing ? '.typing' : ''), { text: S.typing ? 'typing…' : last ? preview(last, S.me.id) : 'Say hello under the moon' })),
    h('span.mc-conv-meta', null, h('time', { text: last ? shortStamp(last.createdAt) : '' }), unread ? h('span.mc-badge', { text: unread > 99 ? '99+' : String(unread) }) : null)));
  E.convList.replaceChildren(item);
}
const lastVisible = () => { for (let i = S.order.length - 1; i >= 0; i--) { const m = S.msgs.get(S.order[i]); if (!m.deletedAt) return m; } return null; };
function unreadCount() {
  if (!S || !S.me) return 0;
  const r = S.receipts.get(S.me.id), t = r && r.readAt;
  let n = 0; for (const id of S.order) { const m = S.msgs.get(id); if (m.senderId !== S.me.id && !m.deletedAt && (!t || m.createdAt > t)) n++; }
  return n;
}
function updateBadge() { const n = unreadCount(); hooks && hooks.setBadge && hooks.setBadge(S && S.open && E.shell.dataset.view === 'chat' && !document.hidden ? 0 : n); renderSidebar(); }

/* ---------------------------------------------------------------- wallpaper / theme */
function applyWall() { E.shell.dataset.wall = (S.conv && S.conv.settings && S.conv.settings.wallpaper) || 'midnight'; }

/* ======================================================================= the timeline */
function sortOrder() {
  S.order = [...S.msgs.values()].sort((a, b) => a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : (a.id < b.id ? -1 : 1)).map(m => m.id);
}
function atBottom(px = 90) { const s = E.scroller; return s.scrollHeight - s.scrollTop - s.clientHeight < px; }
function scrollToBottom(smooth) { const s = E.scroller; s.scrollTo({ top: s.scrollHeight, behavior: smooth && !RM ? 'smooth' : 'auto' }); S.newBelow = 0; E.jump.hidden = true; }

/* a message's look depends on these; a node is rebuilt only when one of them changes */
const sig = m => [m.body, m.editedAt, m.deletedAt, m.pinnedAt, m.status, m.kind, (m.attachments || []).map(a => a.path).join(','), (m.reactions || []).map(r => r.userId + r.emoji).join(','), S.favs.has(m.id) ? 1 : 0, m.replyTo ? (S.msgs.get(m.replyTo) || {}).deletedAt || 'x' : ''].join('|');

function render({ toBottom = false, keep = null } = {}) {
  if (!S || !E.timeline) return;
  const wasBottom = atBottom(), s = E.scroller;
  /* keep what she is reading in place when older messages arrive above it */
  let anchor = null, anchorTop = 0;
  if (keep === 'anchor') { for (const el of E.timeline.children) { if (el.offsetTop + el.offsetHeight > s.scrollTop) { anchor = el; anchorTop = el.offsetTop - s.scrollTop; break; } } }
  const want = [];
  const vis = S.order.map(id => S.msgs.get(id)).filter(m => !m.deletedAt);
  if (!vis.length && !S.hasMore) want.push(node('empty', () => h('div.mc-empty.hello', null, h('div.mc-hello-moon', { 'aria-hidden': 'true' }), h('h3', { text: `This is the beginning of your little universe with ${S.them.name}` }),
    h('p', { text: 'Say something, send a doodle, or a voice note under the moon.' }))));
  let prev = null;
  for (let i = 0; i < vis.length; i++) {
    const m = vis[i], next = vis[i + 1];
    if (!prev || !sameDay(prev.createdAt, m.createdAt)) want.push(node('day:' + m.createdAt.slice(0, 10), () => h('div.mc-sep', null, h('span', { text: dayLabel(m.createdAt) }))));
    else if (new Date(m.createdAt) - new Date(prev.createdAt) > GAP_MS) want.push(node('gap:' + m.id, () => h('div.mc-sep.time', null, h('span', { text: clock(m.createdAt) }))));
    if (S.unreadMark === m.id) want.push(node('unread', () => h('div.mc-sep.unread', null, h('span', { text: 'New messages' }))));
    const joinPrev = prev && prev.senderId === m.senderId && sameDay(prev.createdAt, m.createdAt) && new Date(m.createdAt) - new Date(prev.createdAt) < GROUP_MS && !m.replyTo;
    const joinNext = next && next.senderId === m.senderId && sameDay(m.createdAt, next.createdAt) && new Date(next.createdAt) - new Date(m.createdAt) < GROUP_MS && !next.replyTo;
    const n = msgNode(m);
    n.classList.toggle('gs', !joinPrev); n.classList.toggle('ge', !joinNext);
    want.push(n);
    prev = m;
  }
  /* "Seen" / "Delivered" / "Sent" under my last message */
  const lastMine = [...vis].reverse().find(m => m.senderId === S.me.id);
  if (lastMine) {
    const st = statusOf(lastMine);
    const el = node('status', () => h('div.mc-status'));
    el.dataset.for = lastMine.id; el.className = 'mc-status ' + st.cls; el.replaceChildren(h('i', { html: st.icon }), h('span', { text: st.text }));
    if (st.cls === 'failed') el.onclick = () => retry(lastMine); else el.onclick = null;
    const at = want.indexOf(S.nodes.get(lastMine.id).el); want.splice(at + 1, 0, el);
  }
  if (S.typing) want.push(node('typing', () => { const a = h('span.mc-av.xs'); avatarInto(a, S.them, 24); return h('div.mc-row.them.gs.ge.mc-typing', null, a, h('div.mc-bubble.mc-dots', { 'aria-label': `${S.them.name} is typing` }, h('i'), h('i'), h('i'))); }));
  /* put the nodes in order, touching only what moved */
  const tl = E.timeline; let cur = tl.firstChild;
  for (const el of want) { if (el === cur) { cur = cur.nextSibling; continue; } tl.insertBefore(el, cur); }
  while (cur) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
  for (const [k, v] of S.nodes) if (!v.el.isConnected) { if (v.el.querySelectorAll) v.el.querySelectorAll('.mc-voice').forEach(x => x.destroy && x.destroy()); S.nodes.delete(k); }
  if (anchor && anchor.isConnected) s.scrollTop = anchor.offsetTop - anchorTop;
  else if (toBottom || wasBottom) scrollToBottom(false);
  E.older.hidden = !S.loadingOlder;
}
Object.defineProperty(E, 'older', { get: () => E.scroller.firstChild });
function node(key, make) { let n = S.nodes.get(key); if (!n) { n = { el: make(), sig: '' }; S.nodes.set(key, n); } return n.el; }
function msgNode(m) {
  const k = sig(m); let n = S.nodes.get(m.id);
  if (n && n.sig === k) return n.el;
  const el = buildMsg(m);
  let born = 0;
  if (n && n.el.isConnected) {
    const gs = n.el.classList.contains('gs'), ge = n.el.classList.contains('ge'); n.el.replaceWith(el); el.classList.toggle('gs', gs); el.classList.toggle('ge', ge); n.el.querySelectorAll('.mc-voice').forEach(x => x.destroy && x.destroy());
    /* a bubble redrawn while it is still arriving (sending → sent) carries on its entrance from where it was, instead of stopping or starting again */
    const age = n.born ? performance.now() - n.born : 1e9;
    if (age < 600 && !n.el.classList.contains('noanim')) { el.style.animationDelay = -Math.round(age) + 'ms'; born = n.born; } else el.classList.add('noanim');
  }
  else if (n || !S.animIds || !S.animIds.has(m.id)) el.classList.add('noanim');
  else born = performance.now();
  S.nodes.set(m.id, { el, sig: k, born });
  return el;
}
function statusOf(m) {
  if (m.status === 'sending') return { text: m.progress ? `Sending ${Math.round(m.progress * 100)}%` : 'Sending…', icon: I.clockI, cls: 'sending' };
  if (m.status === 'waiting') return { text: 'Waiting for connection…', icon: I.clockI, cls: 'sending' };
  if (m.status === 'failed') return { text: (m.error ? m.error + ' · ' : 'Not sent · ') + 'Tap to retry', icon: I.alert, cls: 'failed' };
  const r = S.receipts.get(S.them.id);
  if (r && r.readAt && r.readAt >= m.createdAt) return { text: 'Seen' + (sameDay(r.readAt, Date.now()) ? '' : ' ' + ago(r.readAt)), icon: I.checks, cls: 'seen' };
  if (r && r.deliveredAt && r.deliveredAt >= m.createdAt) return { text: 'Delivered', icon: I.checks, cls: 'delivered' };
  return { text: 'Sent', icon: I.check, cls: 'sent' };
}

/* one message */
const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;
function richText(t) {
  const out = []; let i = 0;
  for (const m of t.matchAll(URL_RE)) { if (m.index > i) out.push(t.slice(i, m.index)); out.push(h('a', { href: m[0], target: '_blank', rel: 'noopener noreferrer', text: m[0] })); i = m.index + m[0].length; }
  if (i < t.length) out.push(t.slice(i));
  return out;
}
const onlyEmoji = t => { if (!t || t.length > 16) return false; const s = t.replace(/\s/g, ''); return /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️)+$/u.test(s) && [...new Intl.Segmenter().segment(s)].length <= 3; };

function buildMsg(m) {
  const mine = m.senderId === S.me.id;
  const row = h('div.mc-row', { dataset: { id: m.id }, class: (mine ? 'me' : 'them') + (m.status ? ' ' + m.status : '') });
  if (!mine) { const a = h('span.mc-av.xs'); avatarInto(a, S.them, 24); row.append(a); }
  const col = h('div.mc-col');
  if (m.replyTo) {
    const r = S.msgs.get(m.replyTo);
    const who = mine ? (r && r.senderId === S.me.id ? 'You replied to yourself' : `You replied to ${S.them.name}`) : (r && r.senderId === S.me.id ? `${S.them.name} replied to you` : `${S.them.name} replied`);
    col.append(h('button.mc-quote', { type: 'button', onclick: e => { e.stopPropagation(); jumpTo(m.replyTo); } }, h('small', { text: who }),
      h('span', { text: !r ? 'Original message' : r.deletedAt ? 'Message unsent' : preview(r, null) })));
  }
  let bubble;
  if (m.kind === 'sticker') bubble = h('div.mc-sticker', { html: stickerSVG(m.meta && m.meta.sticker) });
  else if (m.kind === 'voice') {
    const a = m.attachments[0] || {};
    bubble = h('div.mc-bubble.voice', null, voicePlayer({ getUrl: () => urlOf(a.path), durationMs: a.durationMs || (m.meta && m.meta.durationMs), waveform: a.waveform, mine }));
  } else if (m.kind === 'image' || m.kind === 'doodle') {
    const atts = m.attachments || [], n = atts.length;
    const grid = h('div.mc-media.n' + Math.min(n, 4) + (m.kind === 'doodle' ? '.doodle' : ''));
    atts.slice(0, 4).forEach((a, i) => {
      const img = h('img', { alt: m.kind === 'doodle' ? 'Doodle' : 'Photo', loading: 'lazy', decoding: 'async', draggable: 'false' });
      const ph = h('button.mc-ph', { type: 'button', 'aria-label': m.kind === 'doodle' ? 'Open doodle' : 'Open photo', style: n === 1 && a.width ? { aspectRatio: `${a.width}/${a.height}` } : null }, img,
        i === 3 && n > 4 ? h('span.mc-more', { text: '+' + (n - 4) }) : null);
      urlOf(a.path).then(u => { if (!u) return; if (u.startsWith('blob:')) ph.classList.add('ok', 'now'); img.onload = () => ph.classList.add('ok'); img.src = u; }).catch(() => ph.classList.add('err'));
      ph.addEventListener('click', e => { e.stopPropagation(); if (!ph.dataset.long) openMediaOf(m, i); });
      grid.append(ph);
    });
    if (m.status === 'sending') grid.append(h('span.mc-up', { style: { '--p': m.progress || 0 } }));
    bubble = h('div.mc-mediawrap', null, grid);
    if (m.body) bubble.append(h('div.mc-bubble.cap', null, ...richText(m.body)));
  } else {
    const big = onlyEmoji(m.body);
    bubble = h('div.mc-bubble' + (big ? '.big' : ''), null, ...richText(m.body || ''));
  }
  bubble.classList.add('mc-b');
  col.append(bubble);
  const seenR = (S.reactSeen || (S.reactSeen = new Map())).get(m.id); S.reactSeen.set(m.id, new Set((m.reactions || []).map(r => r.emoji)));
  if (m.reactions && m.reactions.length) {
    const agg = new Map(); m.reactions.forEach(r => { const a = agg.get(r.emoji) || { n: 0, mine: false }; a.n++; if (r.userId === S.me.id) a.mine = true; agg.set(r.emoji, a); });
    col.append(h('div.mc-reacts', null, ...[...agg].map(([e, a]) => h('button.mc-react' + (a.mine ? '.mine' : '') + (seenR && !seenR.has(e) ? '.new' : ''), { type: 'button', 'aria-label': `${e} reaction${a.mine ? ', yours: tap to remove' : ''}`, onclick: ev2 => { ev2.stopPropagation(); react(m, a.mine ? null : e); } },
      h('span', { text: e }), a.n > 1 ? h('small', { text: String(a.n) }) : null))));
  }
  const flags = [];
  if (m.editedAt) flags.push(h('span', { text: 'Edited' }));
  if (m.pinnedAt) flags.push(h('span', { html: I.pin, title: 'Pinned' }));
  if (S.favs.has(m.id)) flags.push(h('span.fav', { html: I.starFill, title: 'Starred' }));
  if (flags.length) col.append(h('div.mc-flags', null, ...flags));
  row.append(col);
  if (!coarse && m.status !== 'sending') row.append(h('div.mc-acts', null,
    h('button.mc-ib.sm', { type: 'button', 'aria-label': 'React', html: I.smile, onclick: e => { e.stopPropagation(); openActions(m, row, true); } }),
    h('button.mc-ib.sm', { type: 'button', 'aria-label': 'Reply', html: I.reply, onclick: e => { e.stopPropagation(); setReply(m); } }),
    h('button.mc-ib.sm', { type: 'button', 'aria-label': 'More', html: I.more, onclick: e => { e.stopPropagation(); openActions(m, row); } })));
  row.title = clock(m.createdAt) + (m.editedAt ? ' · edited' : '');
  return row;
}
/* photos I just sent keep showing from this device's memory, so they do not blink when the server confirms them */
const localPreview = new Map();
async function urlOf(path) { if (!path) return null; if (path.startsWith('blob:')) return path; if (localPreview.has(path)) return localPreview.get(path); return be.mediaUrl(path); }
function openMediaOf(m, i) {
  const items = (m.attachments || []).map(a => ({ path: a.path, download: a.originalPath || a.path, width: a.width, height: a.height, kind: m.kind, caption: m.body || '' }));
  openViewer(items, i, { getUrl: urlOf, getBlob: p => p.startsWith('blob:') ? fetch(p).then(r => r.blob()) : be.mediaBlob(p), parent: E.layer });
}

/* ---------------------------------------------------------------- touch: long-press for actions, swipe right to reply, double-tap to love */
function initGestures() {
  let lp = null, sw = null, lastTap = { id: null, t: 0 };
  const rowOf = e => e.target.closest && e.target.closest('.mc-row[data-id]');
  E.timeline.addEventListener('pointerdown', e => {
    const row = rowOf(e); if (!row || e.button > 0 || e.target.closest('.mc-voice,.mc-quote,.mc-react,.mc-acts,a')) return;
    const m = S.msgs.get(row.dataset.id); if (!m || m.status === 'sending') return;
    const x0 = e.clientX, y0 = e.clientY;
    if (e.pointerType !== 'mouse') {
      lp = { row, m, x0, y0, t: setTimeout(() => { lp = null; if (navigator.vibrate) navigator.vibrate(8); const ph = e.target.closest('.mc-ph'); if (ph) { ph.dataset.long = '1'; setTimeout(() => delete ph.dataset.long, 500); } openActions(m, row); }, 430) };
      sw = { row, m, x0, y0, dx: 0, on: false };
    }
  });
  E.timeline.addEventListener('pointermove', e => {
    if (lp && Math.hypot(e.clientX - lp.x0, e.clientY - lp.y0) > 9) { clearTimeout(lp.t); lp = null; }
    if (!sw) return;
    const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
    if (!sw.on) { if (Math.abs(dy) > 12) { sw = null; return; } if (dx > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) { sw.on = true; sw.row.classList.add('swiping'); } else return; }
    sw.dx = clamp(dx, 0, 84); sw.row.style.setProperty('--sw', sw.dx + 'px'); sw.row.classList.toggle('ready', sw.dx > 56);
  });
  const up = e => {
    if (lp) { clearTimeout(lp.t); lp = null; }
    if (sw && sw.on) { const s = sw; s.row.classList.remove('swiping', 'ready'); s.row.style.setProperty('--sw', '0px'); if (s.dx > 56) { if (navigator.vibrate) navigator.vibrate(6); setReply(s.m); } }
    sw = null;
  };
  E.timeline.addEventListener('pointerup', up); E.timeline.addEventListener('pointercancel', up);
  /* double-tap (or double-click) a message: a heart */
  E.timeline.addEventListener('click', e => {
    const row = rowOf(e); if (!row || e.target.closest('button,a,.mc-voice')) return;
    const n = performance.now();
    if (lastTap.id === row.dataset.id && n - lastTap.t < 320) { const m = S.msgs.get(row.dataset.id); if (m && !m.status) { const mineHeart = (m.reactions || []).find(r => r.userId === S.me.id && r.emoji === '❤️'); react(m, mineHeart ? null : '❤️'); if (!mineHeart) burst(row, '❤️'); } lastTap = { id: null, t: 0 }; }
    else lastTap = { id: row.dataset.id, t: n };
  });
  E.timeline.addEventListener('contextmenu', e => { const row = rowOf(e); if (!row) return; e.preventDefault(); const m = S.msgs.get(row.dataset.id); if (m && m.status !== 'sending') openActions(m, row); });
}
function burst(row, emo) {
  if (RM) return;
  const b = row.querySelector('.mc-b'); if (!b) return;
  const r = b.getBoundingClientRect(), pr = root.getBoundingClientRect();
  const f = h('span.mc-burst', { text: emo, style: { left: (r.left - pr.left + r.width / 2) + 'px', top: (r.top - pr.top + r.height / 2) + 'px' } });
  E.layer.append(f); setTimeout(() => f.remove(), 900);
}

/* ---------------------------------------------------------------- the actions sheet: reactions + reply, copy, edit, pin, star, unsend */
function openActions(m, row, reactOnly = false) {
  closeLayers();
  const mine = m.senderId === S.me.id, myR = (m.reactions || []).find(r => r.userId === S.me.id);
  const scrim = h('div.mc-scrim.on.mc-act-scrim');
  const reacts = h('div.mc-reactbar', { role: 'group', 'aria-label': 'React' },
    ...QUICK.map((e, i) => h('button.mc-rq' + (myR && myR.emoji === e ? '.on' : ''), { type: 'button', 'aria-label': 'React ' + e, style: { '--i': i }, text: e,
      onclick: () => { done(); react(m, myR && myR.emoji === e ? null : e); if (!(myR && myR.emoji === e)) burst(row, e); } })),
    h('button.mc-rq.plus', { type: 'button', 'aria-label': 'Choose any emoji', html: I.plus, onclick: () => { done(); openEmoji(E.layer, row.querySelector('.mc-b'), e => { react(m, e); burst(row, e); }, { title: 'React with any emoji' }); } }));
  const item = (icon, text, fn, cls = '') => h('button.mc-mi' + cls, { type: 'button', onclick: () => { done(); fn(); } }, h('span', { text }), h('i', { html: icon }));
  const items = [];
  if (!m.deletedAt && m.status !== 'failed') items.push(item(I.reply, 'Reply', () => setReply(m)));
  if (m.body) items.push(item(I.copy, 'Copy', () => copy(m.body)));
  if (mine && m.kind === 'text' && !m.status) items.push(item(I.edit, 'Edit', () => setEdit(m)));
  if (!m.status) items.push(item(I.pin, m.pinnedAt ? 'Unpin' : 'Pin', () => pin(m, !m.pinnedAt)));
  if (!m.status) items.push(item(S.favs.has(m.id) ? I.starFill : I.star, S.favs.has(m.id) ? 'Remove star' : 'Star', () => fav(m, !S.favs.has(m.id))));
  if ((m.kind === 'image' || m.kind === 'doodle') && m.attachments.length) items.push(item(I.download, 'Save', () => openMediaOf(m, 0)));
  if (mine && (m.status === 'failed' || m.status === 'waiting')) items.push(item(I.retry, 'Try again', () => retry(m)), item(I.trash, 'Delete', () => dropLocal(m), '.danger'));
  else if (mine && !m.status) items.push(item(I.trash, 'Unsend', () => unsend(m), '.danger'));
  const when = h('p.mc-mi-when', { text: `${dayLabel(m.createdAt)}, ${clock(m.createdAt)}${m.editedAt ? ' · edited' : ''}${mine && !m.status ? ' · ' + statusOf(m).text : ''}` });
  const menu = h('div.mc-menu', { role: 'menu' }, when, ...(reactOnly ? [] : items));
  const box = h('div.mc-actbox' + (mine ? '.me' : ''), null, reacts, menu);
  row.classList.add('mc-sel');
  E.layer.append(scrim, box);
  /* computers: next to the message; phones: a sheet at the bottom with the message lifted above it */
  const pr = root.getBoundingClientRect(), r = (row.querySelector('.mc-b') || row).getBoundingClientRect();
  if (innerWidth >= 720) {
    const bw = 300, left = mine ? clamp(r.right - pr.left - bw, 12, pr.width - bw - 12) : clamp(r.left - pr.left, 12, pr.width - bw - 12);
    box.style.left = left + 'px'; box.style.width = bw + 'px';
    const below = r.bottom - pr.top + 8, hBox = reactOnly ? 64 : 64 + 44 * items.length + 40;
    if (below + hBox < pr.height - 16) box.style.top = below + 'px'; else box.style.top = Math.max(12, r.top - pr.top - hBox - 8) + 'px';
  } else box.classList.add('sheet');
  requestAnimationFrame(() => box.classList.add('on'));
  function done() { row.classList.remove('mc-sel'); box.classList.remove('on'); scrim.remove(); setTimeout(() => box.remove(), 220); }
  /* only a tap that starts on the backdrop closes it: lifting the finger after the long-press that opened the menu does not */
  let armed = false; scrim.addEventListener('pointerdown', () => { armed = true; });
  scrim.addEventListener('click', () => { if (armed) done(); });
  box.done = done;
  const first = box.querySelector('button'); first && first.focus({ preventScroll: true });
}
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { toast('Could not copy on this browser'); } }

/* ---------------------------------------------------------------- layers */
function closeLayers() { if (!E.layer) return; $$('.mc-actbox', E.layer).forEach(b => b.done && b.done()); E.layer.replaceChildren(); $$('.mc-row.mc-sel', root).forEach(r => r.classList.remove('mc-sel')); }
function closeTopLayer() {
  const kids = [...E.layer.children].filter(k => !k.classList.contains('mc-burst'));
  if (!kids.length) { if (E.info.classList.contains('on')) { closeInfo(); return true; } if (E.searchBox && E.searchBox.isConnected) { closeSearch(); return true; } return false; }
  const top = kids[kids.length - 1];
  if (top.done) top.done(); else { const sc = kids.filter(k => k.classList.contains('mc-scrim')); top.remove(); sc.forEach(s => s.remove()); }
  return true;
}

/* ======================================================================= actions */
function upsert(m, { partial = false } = {}) {
  /* a message I sent comes back from the server: it replaces its optimistic copy */
  if (m.clientId) for (const [id, x] of S.msgs) if (id !== m.id && x.clientId === m.clientId && x.senderId === m.senderId) {
    /* the bubble on screen becomes the confirmed one in place: it does not animate in a second time */
    const tn = S.nodes.get(id); S.nodes.delete(id); if (tn && !S.nodes.has(m.id)) S.nodes.set(m.id, { el: tn.el, sig: '', born: tn.born });
    (x.attachments || []).forEach((a, i) => { const b = (m.attachments || [])[i]; if (b && a.path && a.path.startsWith('blob:')) localPreview.set(b.path, a.path); });
    S.msgs.delete(id); S.outbox.delete(m.clientId); if (S.unreadMark === id) S.unreadMark = m.id;
  }
  const old = S.msgs.get(m.id);
  if (old && partial) m = { ...old, ...m, attachments: m.deletedAt ? [] : old.attachments, reactions: m.deletedAt ? [] : old.reactions };
  S.msgs.set(m.id, m);
  if (m.pinnedAt && !m.deletedAt) S.pins.set(m.id, m); else S.pins.delete(m.id);
  return !old;
}
function onRemoteMessage(m, o = {}) {
  if (!S || !S.conv || m.convId !== S.conv.id) return;
  const isNew = upsert(m, o);
  if (isNew) { sortOrder(); (S.animIds || (S.animIds = new Set())).add(m.id); }
  const fromThem = m.senderId !== S.me.id;
  if (isNew && fromThem) {
    S.typing = false;
    const below = !atBottom(160);
    if (below) { S.newBelow++; E.jump.hidden = false; E.jump.lastChild.textContent = S.newBelow > 1 ? `${S.newBelow} new` : 'New message'; }
    if (!prefs.get('mute', false) && (!S.open || document.hidden || below || E.shell.dataset.view !== 'chat')) chime();
    markDelivered();
  }
  render(); renderHeader(); renderSidebar(); renderPins(); markSeen(); updateBadge();
}
function onReceipt(r) { if (!S) return; S.receipts.set(r.userId, { ...(S.receipts.get(r.userId) || {}), ...r }); render(); updateBadge(); }
function onTyping(u, on) {
  if (!S || u !== S.them.id) return;
  clearTimeout(S.typingT); S.typing = on;
  if (on) S.typingT = setTimeout(() => { S.typing = false; render(); renderHeader(); renderSidebar(); }, 6000);
  const b = atBottom(); render(); if (b) scrollToBottom(true); renderHeader(); renderSidebar();
}
function onPresence(ids) { if (!S) return; S.online = new Set(ids); if (!S.online.has(S.them.id) && S.typing) { S.typing = false; render(); } renderHeader(); renderSidebar(); }

async function resync() {
  if (!S || !S.conv || S.windowed) return;
  try {
    const s = S, fresh = await be.messages(S.conv.id, { limit: PAGE });
    if (S !== s) return;
    fresh.forEach(m => upsert(m)); sortOrder();
    (await be.receipts(S.conv.id)).forEach(r => S.receipts.set(r.userId, r));
    render(); renderSidebar(); renderPins(); markDelivered(); markSeen(); updateBadge();
  } catch (e) { /* the next reconnect tries again */ }
}

/* receipts: delivered as soon as this device has the message; seen when the conversation is in front of her at the bottom */
function latestTheirs() { for (let i = S.order.length - 1; i >= 0; i--) { const m = S.msgs.get(S.order[i]); if (m.senderId !== S.me.id) return m; } return null; }
function markDelivered() {
  const m = latestTheirs(); if (!m) return;
  const r = S.receipts.get(S.me.id); if (r && r.deliveredAt && r.deliveredAt >= m.createdAt) return;
  S.receipts.set(S.me.id, { ...(r || {}), userId: S.me.id, deliveredAt: m.createdAt });
  be.mark(S.conv.id, { delivered: m.createdAt }).catch(() => {});
}
function markSeen() {
  if (!S || !S.conv || !S.open || document.hidden || E.shell.dataset.view !== 'chat' || !atBottom(140) || S.windowed) return;
  const m = latestTheirs(); if (!m) return;
  const r = S.receipts.get(S.me.id); if (r && r.readAt && r.readAt >= m.createdAt) { updateBadge(); return; }
  clearTimeout(S.readT);
  S.readT = setTimeout(() => {
    S.receipts.set(S.me.id, { ...(S.receipts.get(S.me.id) || {}), userId: S.me.id, readAt: m.createdAt, deliveredAt: m.createdAt });
    be.mark(S.conv.id, { read: m.createdAt, delivered: m.createdAt }).catch(() => {}); updateBadge();
  }, 350);
}

/* scrolling: older messages load when she nears the top; the "new" pill and the seen receipt follow the bottom */
let scrollRaf = 0;
function onScroll() {
  cancelAnimationFrame(scrollRaf);
  scrollRaf = requestAnimationFrame(() => {
    const s = E.scroller;
    if (s.scrollTop < 260 && S.hasMore && !S.loadingOlder) loadOlder();
    const far = s.scrollHeight - s.scrollTop - s.clientHeight > 420;
    if (far || S.windowed) { E.jump.hidden = false; if (!S.newBelow) E.jump.lastChild.textContent = ''; }
    else if (atBottom(140)) { E.jump.hidden = true; S.newBelow = 0; markSeen(); }
  });
}
async function loadOlder() {
  if (!S.order.length) { S.hasMore = false; return; }
  S.loadingOlder = true; E.older.hidden = false; E.older.replaceChildren(h('i.mc-skel'), h('i.mc-skel.me'), h('i.mc-skel'));
  try {
    const first = S.msgs.get(S.order[0]);
    const older = await be.messages(S.conv.id, { before: first.createdAt, limit: PAGE });
    S.hasMore = older.length === PAGE;
    older.forEach(m => upsert(m)); sortOrder();
    S.loadingOlder = false; render({ keep: 'anchor' });
  } catch (e) { S.loadingOlder = false; E.older.hidden = true; }
  return S.hasMore;
}
async function jumpTo(id) {
  closeLayers();
  for (let k = 0; k < 40 && !S.msgs.has(id) && S.hasMore; k++) { if (!(await loadOlder()) && !S.msgs.has(id)) break; }
  const n = S.nodes.get(id);
  if (!n || !n.el.isConnected) { toast('That message is no longer here'); return; }
  n.el.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' });
  n.el.classList.remove('flash'); void n.el.offsetWidth; n.el.classList.add('flash');
}
function reloadLatest() { S.windowed = false; scrollToBottom(true); }

/* ---------------------------------------------------------------- sending */
async function send({ kind, body = null, files = [], meta = {} }) {
  if (!S || !S.conv) return;
  const clientId = uid(), now = new Date().toISOString();
  const shown = files.filter(f => !f.variant || f.variant === 'display');
  const temp = { id: 'tmp-' + clientId, clientId, convId: S.conv.id, senderId: S.me.id, kind, body, replyTo: S.reply ? S.reply.id : null, meta,
    createdAt: now, editedAt: null, deletedAt: null, pinnedAt: null, attachments: shown.map((f, i) => ({ id: 'a' + i, kind: f.kind, path: URL.createObjectURL(f.blob), width: f.width, height: f.height, durationMs: f.durationMs, waveform: f.waveform, position: i })),
    reactions: [], status: 'sending', progress: 0 };
  S.msgs.set(temp.id, temp); sortOrder(); (S.animIds || (S.animIds = new Set())).add(temp.id);
  setReply(null); stopTyping();
  render({ toBottom: true }); renderSidebar();
  const draft = { clientId, kind, body, replyTo: temp.replyTo, meta, files };
  S.outbox.set(clientId, { temp, draft });
  const s = S;
  if (be.mode === 'supabase') await outbox.put({ profileId: S.me.id, convId: S.conv.id, clientId, createdAt: now, draft });
  if (S === s) await deliver(clientId);
}
/* messages left unsent by an earlier visit (closed page, no connection) come back as they were, and are sent again */
async function restoreOutbox() {
  const s = S, items = await outbox.list(S.me.id, S.conv.id);
  if (S !== s) return;
  for (const it of items) {
    if (S.outbox.has(it.clientId)) continue;
    if ([...S.msgs.values()].some(m => m.clientId === it.clientId && m.senderId === S.me.id && !String(m.id).startsWith('tmp-'))) { outbox.remove(S.me.id, it.clientId); continue; }
    const d = it.draft, shown = (d.files || []).filter(f => !f.variant || f.variant === 'display');
    const temp = { id: 'tmp-' + d.clientId, clientId: d.clientId, convId: S.conv.id, senderId: S.me.id, kind: d.kind, body: d.body, replyTo: d.replyTo, meta: d.meta || {},
      createdAt: it.createdAt, editedAt: null, deletedAt: null, pinnedAt: null, reactions: [], status: 'waiting', progress: 0,
      attachments: shown.map((f, i) => ({ id: 'a' + i, kind: f.kind, path: URL.createObjectURL(f.blob), width: f.width, height: f.height, durationMs: f.durationMs, waveform: f.waveform, position: i })) };
    S.msgs.set(temp.id, temp); S.outbox.set(d.clientId, { temp, draft: d });
  }
  if (items.length) { sortOrder(); render({ toBottom: true }); renderSidebar(); }
  for (const it of items) if (S === s && S.outbox.has(it.clientId)) await deliver(it.clientId);
}
function deliver(clientId) {
  const s = S, o = s && s.outbox.get(clientId); if (!o || o.busy) return;
  return (o.going = deliverNow(s, o, clientId));
}
async function deliverNow(s, o, clientId) {
  const t = o.temp;
  if (navigator.onLine === false) { t.status = 'waiting'; render(); return; }       /* sent the moment the connection is back */
  o.busy = true; t.status = 'sending'; t.progress = 0; t.error = null; render();
  try {
    const m = await be.send(s.conv.id, o.draft, p => { t.progress = p; if (S !== s) return; const el = S.nodes.get(t.id); if (el) { const up = el.el.querySelector('.mc-up'); if (up) up.style.setProperty('--p', p); } const st = S.nodes.get('status'); if (st && st.el.dataset.for === t.id) st.el.lastChild.textContent = `Sending ${Math.round(p * 100)}%`; });
    s.outbox.delete(clientId);
    if (be.mode === 'supabase') outbox.remove(s.me.id, clientId);
    if (S !== s) return;                                                      /* the chat was closed while this was on its way: saved, nothing to draw */
    (S.animIds || (S.animIds = new Set())).add(m.id);
    upsert(m); sortOrder(); render(); renderSidebar(); renderPins();
    t.attachments.forEach(a => setTimeout(() => { for (const [k, v] of localPreview) if (v === a.path) localPreview.delete(k); URL.revokeObjectURL(a.path); }, 60e3));
  } catch (e) {
    o.busy = false;
    if (e.locked || S !== s) { t.status = 'waiting'; if (be.mode === 'supabase') outbox.put({ profileId: s.me.id, convId: s.conv.id, clientId, createdAt: t.createdAt, draft: o.draft }); return; }   /* sent after the code */
    console.error(e);
    if (e.permanent) { t.status = 'failed'; t.error = /too large|cannot be sent/i.test(e.message) ? e.message : null; toast(e.message && e.message.length < 90 ? e.message : 'Message not sent. Tap it to try again.'); }
    else { t.status = navigator.onLine === false ? 'waiting' : 'failed'; if (navigator.onLine !== false) toast('Message not sent yet. It will try again.'); }
    if (be.mode === 'supabase') outbox.put({ profileId: S.me.id, convId: S.conv.id, clientId, createdAt: t.createdAt, draft: o.draft });   /* keeps which files already reached storage */
    render();
  }
}
function retry(m) { if (m.clientId && S.outbox.has(m.clientId)) deliver(m.clientId); }
function retryOutbox() { if (!S) return; for (const [k, o] of S.outbox) if (o.temp.status === 'failed' || o.temp.status === 'waiting') deliver(k); }
setInterval(() => { if (S && S.outbox.size && navigator.onLine !== false && !document.hidden) for (const [k, o] of S.outbox) if (!o.busy && o.temp.status !== 'failed') deliver(k); }, 15000);
function dropLocal(m) { S.outbox.delete(m.clientId); if (be.mode === 'supabase') outbox.remove(S.me.id, m.clientId); S.msgs.delete(m.id); S.nodes.delete(m.id); sortOrder(); render(); }

async function react(m, emoji) {
  if (m.status) return;
  const prevR = m.reactions;
  m.reactions = (m.reactions || []).filter(r => r.userId !== S.me.id).concat(emoji ? [{ userId: S.me.id, emoji }] : []);
  render();
  try { const fresh = await be.react(m.id, emoji); if (fresh) { upsert(fresh); render(); } } catch (e) { m.reactions = prevR; render(); toast('The reaction did not go through'); }
}
async function pin(m, on) {
  try { const fresh = await be.pin(m.id, on); if (fresh) upsert(fresh); render(); renderPins(); toast(on ? 'Pinned' : 'Unpinned'); } catch (e) { toast('Could not pin that message'); }
}
async function fav(m, on) {
  try { S.favs = await be.favorite(m.id, on); render(); toast(on ? 'Starred' : 'Star removed'); } catch (e) { toast('Could not star that message'); }
}
async function unsend(m) {
  const keep = { ...m };
  m.deletedAt = new Date().toISOString(); render(); renderSidebar();
  try { const fresh = await be.unsend(m.id); if (fresh) upsert(fresh); render(); renderSidebar(); renderPins(); }
  catch (e) { S.msgs.set(m.id, keep); render(); toast('Could not unsend'); }
}
async function saveEdit(m, body) {
  const old = m.body; m.body = body; m.editedAt = new Date().toISOString(); render();
  try { const fresh = await be.edit(m.id, body); if (fresh) upsert(fresh); render(); renderSidebar(); }
  catch (e) { m.body = old; render(); toast('Could not save the edit'); }
}

/* ---------------------------------------------------------------- pins bar */
const pinsSorted = () => [...S.pins.values()].filter(m => !m.deletedAt).sort((a, b) => (b.pinnedAt || '').localeCompare(a.pinnedAt || ''));
function renderPins() {
  if (!E.pinBar) return;
  const ps = pinsSorted(); E.pinBar.hidden = !ps.length; if (!ps.length) return;
  const i = (S.pinI || 0) % ps.length, m = ps[i];
  E.pinBar.replaceChildren(h('i', { html: I.pin }), h('span', null, h('small', { text: ps.length > 1 ? `Pinned message ${i + 1} of ${ps.length}` : 'Pinned message' }), h('b', { text: preview(m, null) })));
}

/* ======================================================================= the composer */
function buildComposer() {
  E.ctx = h('div.mc-ctx', { hidden: true });
  E.tray = h('div.mc-tray', { hidden: true });
  E.input = h('textarea.mc-field', { rows: '1', maxlength: '4000', placeholder: 'Message…', 'aria-label': 'Message', enterkeyhint: coarse ? 'enter' : 'send' });
  E.fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  E.sendB = h('button.mc-send', { type: 'button', 'aria-label': 'Record a voice message', html: I.mic, dataset: { icon: 'mic' } });
  const emojiB = h('button.mc-ib.mc-cbtn', { type: 'button', 'aria-label': 'Emoji', html: I.smile });
  const imgB = h('button.mc-ib.mc-cbtn.mc-opt', { type: 'button', 'aria-label': 'Send photos', html: I.image, onclick: () => E.fileIn.click() });
  const doodleB = h('button.mc-ib.mc-cbtn.mc-opt', { type: 'button', 'aria-label': 'Draw a doodle', html: I.pen, onclick: openDoodleStudio });
  const stickB = h('button.mc-ib.mc-cbtn.mc-opt', { type: 'button', 'aria-label': 'Stickers', html: I.sticker, onclick: () => openStickers(stickB) });
  E.cbar = h('div.mc-cbar', null, h('div.mc-pillbox', null, emojiB, E.input, imgB, doodleB, stickB), E.sendB);
  E.cwrap = h('div.mc-cwrap', null, E.cbar);
  const el = h('footer.mc-compose', null, E.ctx, E.tray, E.cwrap, E.fileIn);

  emojiB.onclick = () => openEmoji(E.layer, emojiB, e => insertText(e), { title: 'Emoji', keepOpen: !coarse });
  E.fileIn.onchange = () => { addImages([...E.fileIn.files]); E.fileIn.value = ''; };
  E.input.addEventListener('input', () => { grow(); updateSendBtn(); if (E.input.value.trim() && !S.editing) typingPing(); else if (!E.input.value.trim()) stopTyping(); saveDraft(); });
  E.input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !coarse) { e.preventDefault(); submit(); }
    else if (e.key === 'ArrowUp' && !E.input.value && !S.editing) { const m = [...S.order].reverse().map(id => S.msgs.get(id)).find(x => x.senderId === S.me.id && x.kind === 'text' && !x.deletedAt && !x.status); if (m) { e.preventDefault(); setEdit(m); } }
  });
  E.input.addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); addImages(fs); } });
  E.input.addEventListener('blur', () => stopTyping());
  E.input.addEventListener('focus', () => { setTimeout(() => { if (atBottom(260)) scrollToBottom(false); }, 260); });
  E.sendB.addEventListener('click', () => { if (E.sendB.classList.contains('on')) submit(); else startVoice(); });
  const d = prefs.get('draft', ''); if (d) { E.input.value = d; requestAnimationFrame(() => { grow(); updateSendBtn(); }); }
  return el;
}
function grow() { const t = E.input; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 22 * 6 + 18) + 'px'; }
function updateSendBtn() {
  const has = !!E.input.value.trim() || S && S.files.length > 0 || S && S.editing;
  E.sendB.classList.toggle('on', !!has);
  const icon = has ? (S && S.editing ? 'check' : 'send') : 'mic';
  if (E.sendB.dataset.icon !== icon) { E.sendB.dataset.icon = icon; E.sendB.innerHTML = I[icon]; }
  E.sendB.setAttribute('aria-label', has ? (S && S.editing ? 'Save the edit' : 'Send') : 'Record a voice message');
  E.cbar.classList.toggle('typing', !!E.input.value.trim());
}
function insertText(t) {
  const el = E.input, a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, a) + t + el.value.slice(b); el.selectionStart = el.selectionEnd = a + t.length;
  grow(); updateSendBtn(); saveDraft(); if (!coarse) el.focus();
}
let draftT = 0; function saveDraft() { clearTimeout(draftT); draftT = setTimeout(() => { if (!S || !S.editing) prefs.set('draft', E.input.value); }, 400); }

async function submit() {
  if (!S || !S.conv) return;
  const body = E.input.value.replace(/\s+$/g, '').replace(/^\s*\n/g, '');
  if (S.editing) {
    const m = S.editing; setEdit(null, true);
    if (body.trim() && body !== m.body) saveEdit(m, body.trim());
    return;
  }
  if (S.files.length) {
    const files = [];
    S.files.filter(f => f.ready).forEach((f, i) => {
      files.push({ blob: f.blob, kind: 'image', variant: 'display', position: i, width: f.width, height: f.height, mime: f.mime });
      /* the photo exactly as picked, kept beside the lighter copy shown in the chat (cloud only; not for huge or unusual files) */
      if (be.mode === 'supabase' && f.original && f.original.size <= 25 * 1048576 && /^image\/(jpeg|png|webp|gif|heic|heif)$/.test(f.original.type) && f.original.size !== f.blob.size)
        files.push({ blob: f.original, kind: 'image', variant: 'original', position: i, mime: f.original.type });
    });
    if (S.files.some(f => !f.ready)) { toast('Photos are still being prepared…'); return; }
    clearTray(); E.input.value = ''; grow(); updateSendBtn(); prefs.set('draft', '');
    send({ kind: 'image', body: body.trim() || null, files });
    return;
  }
  if (!body.trim()) return;
  E.input.value = ''; grow(); updateSendBtn(); prefs.set('draft', '');
  send({ kind: 'text', body: body.trim() });
  if (coarse) E.input.focus();
}

/* replying and editing */
function setReply(m) {
  if (!S) return;
  if (m && S.editing) setEdit(null, true);
  S.reply = m || null;
  if (!m) { if (!S.editing) E.ctx.hidden = true; return; }
  E.ctx.hidden = false;
  E.ctx.replaceChildren(h('i', { html: I.reply }), h('div', null, h('small', { text: m.senderId === S.me.id ? 'Replying to yourself' : `Replying to ${S.them.name}` }), h('span', { text: preview(m, null) })),
    h('button.mc-ib.sm', { type: 'button', 'aria-label': 'Cancel reply', html: I.close, onclick: () => setReply(null) }));
  E.input.focus();
}
function setEdit(m, keepText = false) {
  if (!S) return;
  if (m) { S.reply = null; S.editing = m; S.preEdit = E.input.value; E.input.value = m.body || ''; }
  else { S.editing = null; if (!keepText) E.input.value = S.preEdit || ''; else E.input.value = S.preEdit || ''; S.preEdit = ''; }
  E.ctx.hidden = !m;
  if (m) E.ctx.replaceChildren(h('i', { html: I.edit }), h('div', null, h('small', { text: 'Editing message' }), h('span', { text: m.body || '' })),
    h('button.mc-ib.sm', { type: 'button', 'aria-label': 'Cancel editing', html: I.close, onclick: () => setEdit(null) }));
  grow(); updateSendBtn(); if (m) { E.input.focus(); E.input.setSelectionRange(E.input.value.length, E.input.value.length); }
}

/* typing: a ping every few seconds while she types, and an explicit stop */
let typingSent = 0, typingStopT = 0;
function typingPing() {
  if (!S || !S.conv) return;
  const n = Date.now();
  if (n - typingSent > 2500) { typingSent = n; be.typing(S.conv.id, true); }
  clearTimeout(typingStopT); typingStopT = setTimeout(stopTyping, 3500);
}
function stopTyping() { if (!S || !S.conv || !typingSent) return; typingSent = 0; clearTimeout(typingStopT); be.typing(S.conv.id, false); }

/* photos: picked, pasted or dropped; made smaller and turned upright here before they are sent */
async function addImages(list) {
  if (!S || !list.length) return;
  const room = 10 - S.files.length; if (room <= 0) { toast('Up to 10 photos at a time'); return; }
  for (const f of list.slice(0, room)) {
    const item = { id: uid(), ready: false, url: URL.createObjectURL(f), original: f };
    S.files.push(item); renderTray();
    compressImage(f).then(r => { Object.assign(item, r, { ready: true }); renderTray(); }).catch(() => { S.files = S.files.filter(x => x !== item); renderTray(); toast('That photo could not be read'); });
  }
  if (list.length > room) toast('Up to 10 photos at a time');
  updateSendBtn();
}
function renderTray() {
  E.tray.hidden = !S.files.length;
  E.tray.replaceChildren(...S.files.map(f => h('div.mc-thumb' + (f.ready ? '' : '.busy') + (f.shown ? '' : (f.shown = true, '.new')), null, h('img', { src: f.url, alt: 'Photo to send' }),
    h('button.mc-thumb-x', { type: 'button', 'aria-label': 'Remove this photo', html: I.close, onclick: () => { S.files = S.files.filter(x => x !== f); URL.revokeObjectURL(f.url); renderTray(); updateSendBtn(); } }))),
    S.files.length < 10 ? h('button.mc-thumb.add', { type: 'button', 'aria-label': 'Add more photos', html: I.plus, onclick: () => E.fileIn.click() }) : null);
  updateSendBtn();
}
function clearTray() { S.files.forEach(f => setTimeout(() => URL.revokeObjectURL(f.url), 30e3)); S.files = []; renderTray(); }

/* voice */
function startVoice() {
  if (!voiceSupported()) { toast('Voice messages need a newer browser on this device'); return; }
  stopTyping();
  E.cwrap.classList.add('rec');
  const host = h('div.mc-recbox'); E.cwrap.replaceChildren(host);
  const back = () => { E.cwrap.classList.remove('rec'); E.cwrap.replaceChildren(E.cbar); };
  startRecorder(host, {
    onDone: rec => recordingPreview(host, rec, {
      onSend: r => { back(); send({ kind: 'voice', files: [{ blob: r.blob, kind: 'voice', variant: 'display', position: 0, mime: r.mime, durationMs: r.durationMs, waveform: r.waveform }], meta: { durationMs: Math.round(r.durationMs) } }); },
      onDelete: back,
    }),
    onCancel: why => { back(); if (why === 'too-short') toast('Hold on a little longer to record'); },
    onError: msg => { back(); toast(msg); },
  });
}

/* doodles */
async function openDoodleStudio() {
  const { openDoodle } = await import('./doodle.js');
  const d = openDoodle({ onSend: r => {
    const files = [{ blob: r.blob, kind: 'doodle', variant: 'display', position: 0, width: r.width, height: r.height, mime: r.mime }];
    if (be.mode === 'supabase' && r.drawing) files.push({ blob: new Blob([JSON.stringify(r.drawing)], { type: 'application/json' }), kind: 'drawing', variant: 'source', position: 0, mime: 'application/json' });
    send({ kind: 'doodle', files });
  } });
  d.mount(E.layer);
}

/* stickers */
function openStickers(anchor) {
  const scrim = h('div.mc-scrim');
  const box = h('div.mc-pop.mc-stickers', { role: 'dialog', 'aria-label': 'Stickers' }, h('div.mc-sheet-grip'), h('p.mc-pop-title', { text: 'Stickers' }),
    h('div.mc-stk-grid', null, ...STICKERS.map(s => h('button.mc-stk', { type: 'button', 'aria-label': s.label, html: stickerSVG(s.id), onclick: () => { done(); send({ kind: 'sticker', meta: { sticker: s.id } }); } }))));
  E.layer.append(scrim, box);
  if (innerWidth >= 720) { const r = anchor.getBoundingClientRect(), pr = root.getBoundingClientRect(); box.style.left = Math.max(12, Math.min(r.left - pr.left - 200, pr.width - 380)) + 'px'; box.style.bottom = (pr.bottom - r.top + 10) + 'px'; }
  else box.classList.add('sheet');
  requestAnimationFrame(() => { scrim.classList.add('on'); box.classList.add('on'); });
  function done() { scrim.classList.remove('on'); box.classList.remove('on'); setTimeout(() => { scrim.remove(); box.remove(); }, 240); }
  scrim.onclick = done; box.done = done;
}

/* ======================================================================= search */
function openSearch() {
  if (E.searchBox && E.searchBox.isConnected) { E.searchIn.focus(); return; }
  E.searchIn = h('input.mc-input', { type: 'search', placeholder: 'Search this conversation', 'aria-label': 'Search messages', enterkeyhint: 'search' });
  const res = h('ul.mc-results', { role: 'list' });
  E.searchBox = h('div.mc-searchbox', null, h('div.mc-searchbar', null, h('i', { html: I.search }), E.searchIn, h('button.mc-link', { type: 'button', text: 'Done', onclick: closeSearch })), res);
  E.main.append(E.searchBox); requestAnimationFrame(() => E.searchBox.classList.add('on')); E.searchIn.focus();
  let t = 0;
  E.searchIn.addEventListener('input', () => {
    clearTimeout(t); const q = E.searchIn.value;
    t = setTimeout(async () => {
      if (!q.trim()) { res.replaceChildren(); return; }
      res.replaceChildren(h('li.mc-res-none', { text: 'Searching…' }));
      try {
        const found = await be.search(S.conv.id, q);
        if (!found.length) { res.replaceChildren(h('li.mc-res-none', { text: 'No messages found' })); return; }
        res.replaceChildren(...found.map(m => h('li', null, h('button.mc-res', { type: 'button', onclick: () => { closeSearch(); if (!S.msgs.has(m.id)) { upsert(m); } jumpTo(m.id); } },
          h('small', { text: `${m.senderId === S.me.id ? 'You' : S.them.name} · ${dayLabel(m.createdAt)} ${clock(m.createdAt)}` }), h('span', null, ...highlight(m.body || '', q))))));
      } catch (e) { res.replaceChildren(h('li.mc-res-none', { text: 'Search is not available right now' })); }
    }, 220);
  });
}
function highlight(t, q) {
  const i = t.toLowerCase().indexOf(q.trim().toLowerCase()); if (i < 0) return [t];
  const s = Math.max(0, i - 40), pre = (s ? '…' : '') + t.slice(s, i);
  return [pre, h('mark', { text: t.slice(i, i + q.trim().length) }), t.slice(i + q.trim().length, i + q.trim().length + 80)];
}
function closeSearch() { if (!E.searchBox) return; const b = E.searchBox; E.searchBox = null; b.classList.remove('on'); setTimeout(() => b.remove(), 220); }

/* ======================================================================= details: theme, sounds, pins, stars, media, profile */
async function openInfo(focus) {
  const pl = presenceLine();
  const av = h('span.mc-av.xl'); avatarInto(av, S.them, 88);
  const walls = h('div.mc-walls', { role: 'radiogroup', 'aria-label': 'Conversation theme' }, ...WALLS.map(w => h('button.mc-wallsw', { type: 'button', role: 'radio', 'aria-checked': String(E.shell.dataset.wall === w.id), dataset: { w: w.id }, 'aria-label': w.name },
    h('i'), h('span', { text: w.name }))));
  walls.addEventListener('click', async e => {
    const b = e.target.closest('.mc-wallsw'); if (!b) return;
    E.shell.dataset.wall = b.dataset.w; walls.querySelectorAll('.mc-wallsw').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    try { S.conv = { ...S.conv, ...(await be.updateConversation(S.conv.id, { wallpaper: b.dataset.w })) }; } catch (err) { toast('The theme could not be saved'); applyWall(); }
  });
  const muted = prefs.get('mute', false);
  const soundB = h('button.mc-row-btn', { type: 'button', 'aria-pressed': String(!muted) }, h('i', { html: muted ? I.bellOff : I.bell }), h('span', { text: 'Message sounds' }), h('b', { text: muted ? 'Off' : 'On' }));
  soundB.onclick = () => { const m = !prefs.get('mute', false); prefs.set('mute', m); soundB.setAttribute('aria-pressed', String(!m)); soundB.firstChild.innerHTML = m ? I.bellOff : I.bell; soundB.lastChild.textContent = m ? 'Off' : 'On'; if (!m) chime(); };
  const pinsL = h('ul.mc-mini', { role: 'list' }), favL = h('ul.mc-mini', { role: 'list' }), media = h('div.mc-gallery');
  const sec = (title, ...kids) => h('section.mc-isec', null, h('h4', { text: title }), ...kids);
  const body = h('div.mc-info-body', null,
    h('div.mc-info-who', null, av, h('h3', { text: S.them.name }), h('p', { text: pl.text, class: pl.cls })),
    sec('Theme', walls),
    sec('Notifications', soundB),
    sec('Pinned', pinsL), sec('Starred by you', favL), sec('Photos and doodles', media),
    sec('This chat', h('p.mc-mode', { text: be.mode === 'supabase' ? 'Every message, photo, voice note and doodle is saved in your private cloud database. Only your two linked devices can read it.' : 'Preview mode: messages are kept in this browser only and are not sent to the other person’s device. Connect Supabase to make it real (see CHAT_SETUP.md).' }),
      be.mode === 'supabase' ? h('button.mc-row-btn', { type: 'button', onclick: openDevices }, h('i', { html: I.swap }), h('span', { text: 'Devices' }), h('b', { text: 'Link another' })) : null,
      h('button.mc-row-btn', { type: 'button', onclick: switchProfile }, h('i', { html: I.swap }), h('span', { text: 'Switch profile' }))));
  E.info.replaceChildren(h('header.mc-info-head', null, h('b', { text: 'Details' }), h('div.mc-grow'), h('button.mc-ib', { type: 'button', 'aria-label': 'Close details', html: I.close, onclick: closeInfo })), body);
  E.info.classList.add('on'); E.shell.classList.add('info');
  if (focus === 'settings') walls.querySelector('[aria-checked="true"]')?.focus();
  const mini = (m, onClick) => h('li', null, h('button.mc-mini-i', { type: 'button', onclick: onClick }, h('small', { text: `${m.senderId === S.me.id ? 'You' : S.them.name} · ${dayLabel(m.createdAt)}` }), h('span', { text: preview(m, null) })));
  const ps = pinsSorted(); pinsL.replaceChildren(...(ps.length ? ps.map(m => mini(m, () => { if (innerWidth < 900) closeInfo(); jumpTo(m.id); })) : [h('li.mc-mini-none', { text: 'Pin a message to keep it at the top.' })]));
  favL.replaceChildren(h('li.mc-mini-none', { text: 'Loading…' }));
  (async () => {
    const ids = [...S.favs].slice(-50).reverse(), list = [];
    for (const id of ids) { const m = S.msgs.get(id) || await be.message(id).catch(() => null); if (m && !m.deletedAt) list.push(m); }
    favL.replaceChildren(...(list.length ? list.map(m => mini(m, () => { if (innerWidth < 900) closeInfo(); if (!S.msgs.has(m.id)) { upsert(m); sortOrder(); render(); } jumpTo(m.id); })) : [h('li.mc-mini-none', { text: 'Star messages you want to find again.' })]));
  })();
  try {
    const ms = await be.media(S.conv.id), items = [];
    ms.forEach(m => m.attachments.forEach(a => items.push({ path: a.path, width: a.width, height: a.height, kind: m.kind, caption: m.body || '' })));
    media.replaceChildren(...(items.length ? items.slice(0, 60).map((it, i) => { const img = h('img', { alt: it.kind === 'doodle' ? 'Doodle' : 'Photo', loading: 'lazy' }); urlOf(it.path).then(u => { img.src = u; }).catch(() => {}); return h('button.mc-gal-i', { type: 'button', 'aria-label': 'Open', onclick: () => openViewer(items, i, { getUrl: urlOf, getBlob: p => be.mediaBlob(p), parent: E.layer }) }, img); })
      : [h('p.mc-mini-none', { text: 'Photos and doodles you share will gather here.' })]));
  } catch (e) { media.replaceChildren(h('p.mc-mini-none', { text: 'Could not load shared media.' })); }
}
function closeInfo() { E.info.classList.remove('on'); E.shell.classList.remove('info'); }

function openProfileEditor() {
  const scrim = h('div.mc-scrim');
  const av = h('span.mc-av.xl'); avatarInto(av, S.me, 88);
  const name = h('input.mc-input', { type: 'text', maxlength: '40', value: S.me.name || '', 'aria-label': 'Your name' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  let blob = null;
  file.onchange = async () => { const f = file.files[0]; if (!f) return; try { const r = await compressImage(f, 512, 0.88); blob = r.blob; av.replaceChildren(h('img', { src: URL.createObjectURL(blob), alt: '' })); } catch (e) { toast('That photo could not be read'); } };
  const save = h('button.mc-pill.mc-primary', { type: 'button', text: 'Save' });
  const box = h('div.mc-pop.mc-profile', { role: 'dialog', 'aria-label': 'Your profile' }, h('div.mc-sheet-grip'), h('p.mc-pop-title', { text: 'Your profile' }),
    h('div.mc-prof-row', null, av, h('button.mc-pill', { type: 'button', text: 'Change photo', onclick: () => file.click() })), name, file,
    h('div.mc-auth-row', null, save, h('button.mc-link', { type: 'button', text: 'Cancel', onclick: () => done() })));
  E.layer.append(scrim, box); box.classList.add('sheet', 'center');
  requestAnimationFrame(() => { scrim.classList.add('on'); box.classList.add('on'); });
  function done() { scrim.classList.remove('on'); box.classList.remove('on'); setTimeout(() => { scrim.remove(); box.remove(); }, 240); }
  scrim.onclick = done; box.done = done;
  save.onclick = async () => {
    save.disabled = true;
    try { const p = await be.updateProfile({ name: name.value.trim() || S.me.name, avatarBlob: blob }); S.me = p; S.profiles.set(p.id, p); renderSidebar(); S.nodes.clear(); render(); done(); toast('Saved'); }
    catch (e) { toast('Could not save your profile'); save.disabled = false; }
  };
}

/* the devices linked to me, a one-time link for another one, and unlinking */
async function openDevices() {
  const scrim = h('div.mc-scrim'), list = h('ul.mc-mini', { role: 'list' }, h('li.mc-mini-none', { text: 'Loading…' })), out = h('div.mc-linkout');
  const make = h('button.mc-pill.mc-primary', { type: 'button', text: 'Link another device' });
  const box = h('div.mc-pop.mc-profile', { role: 'dialog', 'aria-label': 'Devices' }, h('div.mc-sheet-grip'), h('p.mc-pop-title', { text: 'Your devices' }),
    list, out, h('div.mc-auth-row', null, make, h('button.mc-link', { type: 'button', text: 'Close', onclick: () => done() })));
  E.layer.append(scrim, box); box.classList.add('sheet', 'center');
  requestAnimationFrame(() => { scrim.classList.add('on'); box.classList.add('on'); });
  function done() { scrim.classList.remove('on'); box.classList.remove('on'); setTimeout(() => { scrim.remove(); box.remove(); }, 240); }
  scrim.onclick = done; box.done = done;
  async function load() {
    try {
      const ds = await be.devices();
      list.replaceChildren(...ds.map(d => h('li', null, h('div.mc-mini-i', null, h('small', { text: d.current ? 'This device' : `Last here ${ago(d.lastActiveAt)}` }), h('span', { text: d.label })),
        d.current ? null : h('button.mc-link', { type: 'button', text: 'Remove', onclick: async () => { try { await be.removeDevice(d.id); toast('Device removed'); load(); } catch (e) { toast(e.message); } } }))));
    } catch (e) { list.replaceChildren(h('li.mc-mini-none', { text: 'Could not load your devices' })); }
  }
  load();
  make.onclick = async () => {
    make.disabled = true;
    try {
      const link = await be.deviceLink();
      const field = h('input.mc-input', { type: 'text', readonly: true, value: link, 'aria-label': 'One-time link' });
      out.replaceChildren(h('p', { text: 'Open this link once on the new phone or computer. It works one time, for 30 minutes, and only for you.' }), field,
        h('div.mc-auth-row', null, h('button.mc-pill', { type: 'button', text: 'Copy', onclick: () => copy(link) }),
          navigator.share ? h('button.mc-pill', { type: 'button', text: 'Share', onclick: () => navigator.share({ title: 'Our Little Universe', url: link }).catch(() => {}) }) : null));
      field.addEventListener('focus', () => field.select());
    } catch (e) { toast(e.message || 'Could not make a link'); }
    make.disabled = false;
  };
}

function switchProfile() {
  closeInfo();
  if (S && S.unsub) { S.unsub(); }
  S = null;
  showPick();
}

/* ---------------------------------------------------------------- toast */
let toastT = 0;
function toast(t) {
  if (!E.toast) return;
  E.toast.textContent = t; E.toast.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => E.toast.classList.remove('on'), 2600);
}

/* a hook for automated tests on this computer only (never on the live site) */
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__moonchat = { get S() { return S; }, get be() { return be; }, send, configured };
