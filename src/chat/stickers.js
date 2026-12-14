/* Original stickers for this chat: small lunar and sunflower drawings (SVG, constant markup). A sticker message stores only its id. */
const T = "font-family:Caveat,'Segoe Script',cursive;font-weight:500";
const shadow = '<ellipse cx="60" cy="110" rx="30" ry="4.5" fill="rgba(0,0,0,.22)"/>';
export const STICKERS = [
  { id: 'moon-heart', label: 'Moon with a heart', svg: `${shadow}<defs><radialGradient id="sm1" cx=".35" cy=".3"><stop offset="0" stop-color="#fffbe9"/><stop offset="1" stop-color="#d9d4f5"/></radialGradient></defs>
    <path d="M74 18a42 42 0 1 0 26 66A34 34 0 1 1 74 18z" fill="url(#sm1)" stroke="#a79fe0" stroke-width="2"/>
    <path d="M66 74s-11-6.6-11-14.4a6.2 6.2 0 0 1 11-3.9 6.2 6.2 0 0 1 11 3.9C77 67.4 66 74 66 74z" fill="#ff7193"/>
    <circle cx="44" cy="52" r="2.6" fill="#4b4370"/><path d="M38 66q6 5 12 0" stroke="#4b4370" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <circle cx="36" cy="60" r="3.6" fill="#ffb3c4" opacity=".7"/>` },
  { id: 'sunflower', label: 'Sunflower', svg: `${shadow}<path d="M60 70v38" stroke="#4f8f3a" stroke-width="5" stroke-linecap="round"/><path d="M60 92c-10-2-17-8-19-16 9 0 16 5 19 16zM60 98c9-3 15-9 16-17-8 1-14 6-16 17z" fill="#62a84a"/>
    ${Array.from({ length: 14 }, (_, i) => `<ellipse cx="60" cy="24" rx="7.5" ry="17" fill="${i % 2 ? '#ffc42e' : '#ffb000'}" transform="rotate(${i * 360 / 14} 60 48)"/>`).join('')}
    <circle cx="60" cy="48" r="16" fill="#6b3c16"/><circle cx="60" cy="48" r="16" fill="none" stroke="#8a5122" stroke-width="3" stroke-dasharray="2 3"/>
    <circle cx="54.5" cy="45" r="2.2" fill="#fff4d6"/><circle cx="65.5" cy="45" r="2.2" fill="#fff4d6"/><path d="M54 52q6 5 12 0" stroke="#fff4d6" stroke-width="2.2" fill="none" stroke-linecap="round"/>` },
  { id: 'star-wink', label: 'Winking star', svg: `${shadow}<path d="M60 10l13.6 27.6 30.4 4.4-22 21.4 5.2 30.3L60 79.4 32.8 93.7 38 63.4 16 42l30.4-4.4z" fill="#ffd75e" stroke="#f0a92b" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="50" cy="50" r="3.2" fill="#5a3b12"/><path d="M64 50q4.5-3.5 9 0" stroke="#5a3b12" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    <path d="M51 61q9 7 18 0" stroke="#5a3b12" stroke-width="2.8" fill="none" stroke-linecap="round"/><circle cx="43" cy="58" r="4" fill="#ff9e7a" opacity=".55"/><circle cx="77" cy="58" r="4" fill="#ff9e7a" opacity=".55"/>` },
  { id: 'cake', label: 'Birthday cake', svg: `${shadow}<rect x="26" y="58" width="68" height="44" rx="9" fill="#fbe3ea"/><path d="M26 70c6 6 11 6 17 0s11-6 17 0 11 6 17 0 11-6 17 0V64a6 6 0 0 0-6-6H32a6 6 0 0 0-6 6z" fill="#ff8fb1"/>
    <rect x="26" y="86" width="68" height="5" fill="#f4c2d0"/><rect x="56" y="34" width="8" height="24" rx="3" fill="#a59bf0"/><path d="M60 18c5 6 5 10 0 14-5-4-5-8 0-14z" fill="#ffbf3c"/>
    <circle cx="40" cy="80" r="2" fill="#fff"/><circle cx="62" cy="96" r="2" fill="#fff"/><circle cx="80" cy="79" r="2" fill="#fff"/>` },
  { id: 'good-night', label: 'Good night', svg: `${shadow}<path d="M70 14a36 36 0 1 0 24 58A29 29 0 1 1 70 14z" fill="#e8e5ff" stroke="#9b93dc" stroke-width="2"/>
    <path d="M40 48q4 3 8 0M56 52q4 3 8 0" stroke="#4b4370" stroke-width="2.4" fill="none" stroke-linecap="round"/><text x="78" y="30" style="${T}" font-size="15" fill="#c9c3ff">z z</text>
    <text x="60" y="104" text-anchor="middle" style="${T}" font-size="22" fill="#fff" stroke="#3a3466" stroke-width="5" paint-order="stroke">good night</text>` },
  { id: 'miss-you', label: 'Miss you', svg: `${shadow}<path d="M30 78a18 18 0 0 1 2-36 24 24 0 0 1 45-6 20 20 0 0 1 15 39z" fill="#f3f1ff" stroke="#b6aef0" stroke-width="2.5"/>
    <circle cx="48" cy="58" r="2.6" fill="#4b4370"/><circle cx="70" cy="58" r="2.6" fill="#4b4370"/><path d="M52 68q7-5 14 0" stroke="#4b4370" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M45 65q-1 5 1 8" stroke="#8ec7ff" stroke-width="3" fill="none" stroke-linecap="round"/>
    <text x="60" y="104" text-anchor="middle" style="${T}" font-size="22" fill="#fff" stroke="#3a3466" stroke-width="5" paint-order="stroke">miss you</text>` },
  { id: 'love-letter', label: 'Love letter', svg: `${shadow}<rect x="20" y="36" width="80" height="56" rx="8" fill="#fff6e4" stroke="#e3c58f" stroke-width="2.5"/><path d="M22 40l38 30 38-30" fill="none" stroke="#e3c58f" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M60 80s-12-7.2-12-15.6a6.6 6.6 0 0 1 12-4.1 6.6 6.6 0 0 1 12 4.1C72 72.8 60 80 60 80z" fill="#ff5f86"/>` },
  { id: 'coffee', label: 'Coffee for you', svg: `${shadow}<path d="M30 52h52v26a20 20 0 0 1-20 20H50a20 20 0 0 1-20-20z" fill="#f7ede4" stroke="#c99f7f" stroke-width="2.5"/>
    <path d="M82 58h6a10 10 0 0 1 0 20h-6" fill="none" stroke="#c99f7f" stroke-width="5"/><ellipse cx="56" cy="53" rx="25" ry="5" fill="#8a5a3c"/>
    <path d="M56 42s-8-4.8-8-10.4a4.4 4.4 0 0 1 8-2.8 4.4 4.4 0 0 1 8 2.8C64 37.2 56 42 56 42z" fill="#ff7c9c"/><circle cx="48" cy="74" r="2.2" fill="#6a4a36"/><circle cx="64" cy="74" r="2.2" fill="#6a4a36"/><path d="M51 82q5 4 10 0" stroke="#6a4a36" stroke-width="2.2" fill="none" stroke-linecap="round"/>` },
  { id: 'planet-love', label: 'Planet with a heart ring', svg: `${shadow}<defs><linearGradient id="sm2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9adff"/><stop offset="1" stop-color="#6e63d8"/></linearGradient></defs>
    <ellipse cx="60" cy="58" rx="50" ry="13" fill="none" stroke="#ffd36a" stroke-width="4" transform="rotate(-16 60 58)"/>
    <circle cx="60" cy="56" r="28" fill="url(#sm2)"/><path d="M14 66a50 13 -16 0 0 92-27" fill="none" stroke="#ffd36a" stroke-width="4" transform="rotate(0)"/>
    <path d="M100 30s-6-3.6-6-7.8a3.3 3.3 0 0 1 6-2 3.3 3.3 0 0 1 6 2c0 4.2-6 7.8-6 7.8z" fill="#ff6f93"/><circle cx="50" cy="52" r="2.6" fill="#2e2870"/><circle cx="66" cy="52" r="2.6" fill="#2e2870"/><path d="M52 62q6 5 12 0" stroke="#2e2870" stroke-width="2.4" fill="none" stroke-linecap="round"/>` },
  { id: 'shooting-star', label: 'Make a wish', svg: `${shadow}<path d="M16 84L66 44" stroke="url(#sm3)" stroke-width="9" stroke-linecap="round"/><defs><linearGradient id="sm3" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9a8cff" stop-opacity="0"/><stop offset="1" stop-color="#d9d2ff"/></linearGradient></defs>
    <path d="M80 18l7.6 15.4 17 2.5-12.3 12 2.9 16.9L80 56.8l-15.2 8 2.9-16.9-12.3-12 17-2.5z" fill="#fff1b8" stroke="#ffcf4a" stroke-width="2.5" stroke-linejoin="round"/>
    <text x="60" y="104" text-anchor="middle" style="${T}" font-size="22" fill="#fff" stroke="#3a3466" stroke-width="5" paint-order="stroke">make a wish</text>` },
  { id: 'happy-birthday', label: 'Happy birthday', svg: `${shadow}<path d="M40 26c0 12 6 22 14 22s14-10 14-22-6-18-14-18-14 6-14 18z" fill="#ff8fb1"/><path d="M68 32c0 11 5 20 12 20s12-9 12-20-5-16-12-16-12 5-12 16z" fill="#a59bf0"/>
    <path d="M54 48q-2 10 4 20M80 52q2 8-6 16" stroke="#d8d4ee" stroke-width="1.6" fill="none"/>
    <text x="60" y="92" text-anchor="middle" style="${T}" font-size="25" fill="#fff" stroke="#3a3466" stroke-width="5" paint-order="stroke">happy</text>
    <text x="60" y="110" text-anchor="middle" style="${T}" font-size="21" fill="#ffd36a" stroke="#3a3466" stroke-width="5" paint-order="stroke">birthday</text>` },
  { id: 'proud', label: 'So proud of you', svg: `${shadow}<circle cx="60" cy="48" r="30" fill="#ffe08a" stroke="#f2b440" stroke-width="2.5"/>
    <path d="M47 44q4-4 8 0M65 44q4-4 8 0" stroke="#5a3b12" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M48 56q12 12 24 0z" fill="#5a3b12"/>
    <path d="M28 30l-8-8M92 30l8-8M60 12V4" stroke="#ffcf4a" stroke-width="3" stroke-linecap="round"/>
    <text x="60" y="104" text-anchor="middle" style="${T}" font-size="21" fill="#fff" stroke="#3a3466" stroke-width="5" paint-order="stroke">so proud of you</text>` },
];
export const stickerSVG = id => {
  const s = STICKERS.find(x => x.id === id);
  return s ? `<svg viewBox="0 0 120 120" role="img" aria-label="${s.label}">${s.svg}</svg>` : '';
};
