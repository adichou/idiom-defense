export const i_icon = (name: string, size = 20): string => {
  const paths: Record<string, string> = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    back: '<path d="m14 5-7 7 7 7"/>',
    settings:
      '<path d="m9 3-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
    heart:
      '<path d="M20 5c-3-3-7-1-8 1-1-2-5-4-8-1-4 4 1 9 8 15 7-6 12-11 8-15Z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="m9 5 10 7-10 7Z"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    refresh: '<path d="M19 8A8 8 0 1 0 20 15M19 3v5h-5"/>',
    flag: '<path d="M5 21V3c6-4 8 4 14 0v10c-6 4-8-4-14 0"/>',
    volume: '<path d="m12 4-6 5H3v6h3l6 5ZM16 8q5 4 0 8m3-11q8 7 0 14"/>',
    book: '<path d="M3 4c4-2 7 0 9 2 2-2 5-4 9-2v15c-4-2-7 0-9 2-2-2-5-4-9-2ZM12 6v15"/>',
    leaf: '<path d="M20 3C9 2 2 6 5 15c9 5 15-2 15-12ZM4 21 16 8"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.flag}</svg>`;
};

export const i_landscape = `<svg class="landscape" viewBox="0 0 750 390" fill="none" aria-hidden="true">
<circle cx="562" cy="93" r="44" fill="#c8322b" opacity=".85"/>
<path d="M0 240 91 150 147 192 249 73 363 218 445 143 554 227 652 144 750 202V390H0Z" fill="#d7ddcd"/>
<path d="m0 298 112-112 83 76 116-122 154 140 89-61 196 116v55H0Z" fill="#b9c9b6"/>
<path d="m0 345 144-97 105 48 145-68 142 76 113-47 101 59v74H0Z" fill="#7e9c89"/>
<path d="M0 367c142-71 192 43 345-13 148-54 193 18 405-1v37H0Z" fill="#f5efe0"/>
<path d="M365 390c-45-30 19-34 2-56-18-23-77-18-73-42" stroke="#ede5d2" stroke-width="27"/>
<g stroke="#36594b" stroke-width="3"><path d="M100 294v-78m0 23-20-20m20 39 24-29m-24 48-28-16"/><path d="m74 220 12-24 13 16 15-28 18 43-31 9Z" fill="#36594b"/>
<path d="M650 306v-62m-1 21-20-11m21 32 23-18"/><path d="m620 251 15-25 12 9 17-22 19 44-32 9Z" fill="#36594b"/></g>
<g transform="translate(430 230)"><path d="M-39 30h133l-14-7-19-37H6L-15 23Z" fill="#2c4a50"/><path d="M-15 27h88v53h-88Z" fill="#f0e8d4"/><path d="M-21 43H80v7H-21Z" fill="#b25d48"/><path d="M1 31v49m52-49v49" stroke="#725743" stroke-width="7"/><path d="M18 80V52h19v28" fill="#2c4a50"/><path d="M-31 81H91v9H-31Z" fill="#847d63"/><path d="M-9 12H64" stroke="#8a9d89" stroke-width="3"/></g>
<path d="m273 106 9 3 8-6m35 40 9 2 9-6m-73-3 6 2 7-4" stroke="#6e7c6e" stroke-width="2"/>
<g transform="translate(185 285)"><rect width="69" height="85" rx="8" fill="#f5efe0" stroke="#36594b" stroke-width="3"/><rect x="-7" y="-7" width="30" height="19" rx="4" fill="#36594b"/><text x="8" y="7" text-anchor="middle" fill="#f5efe0" font-size="12">Lv.1</text><text x="35" y="49" text-anchor="middle" fill="#36594b" font-size="29" font-family="serif">关羽</text><path d="M18 65h34" stroke="#c4a36b" stroke-width="2"/></g>
</svg>`;
