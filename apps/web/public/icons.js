// One outline icon family (24×24, 2px stroke, round joins) — docs/DESIGN_SYSTEM.md §10.3.
// Drawn for this project in the Lucide style; no third-party or Yandex assets.
const wrap = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  home: wrap('<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9v11a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9"/>'),
  recipes: wrap('<path d="M3 11h18"/><path d="M5 11v5a5 5 0 0 0 5 5h4a5 5 0 0 0 5-5v-5"/><path d="M9 3.5c-.7.8-.7 1.7 0 2.5M12 3c-.7.8-.7 1.7 0 2.5M15 3.5c-.7.8-.7 1.7 0 2.5"/>'),
  plan: wrap('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h2M14 14h2M8 17.5h2"/>'),
  basket: wrap('<path d="M4.5 10h15l-1.5 8.6a2 2 0 0 1-2 1.4H8a2 2 0 0 1-2-1.4L4.5 10Z"/><path d="m8.5 10 3.5-6 3.5 6"/><path d="M10 14v2.5M14 14v2.5"/>'),
  expenses: wrap('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M16 15h2"/><path d="M6 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/>'),
  catalog: wrap('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'),
  finance: wrap('<path d="M5 20V13M10 20V8M15 20v-9M20 20V4"/>'),
  pin: wrap('<path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 0 1 13 0c0 5.6-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>'),
  search: wrap('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  chevron: wrap('<path d="m9 5 7 7-7 7"/>'),
  list: wrap('<path d="M3.5 5h2l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.5-1.1L21 8H6.6"/><circle cx="10" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/>'),
  chef: wrap('<path d="M7 14.5a4 4 0 0 1-.6-7.9 5.5 5.5 0 0 1 11.2 0A4 4 0 0 1 17 14.5"/><path d="M7 14.5V20h10v-5.5"/><path d="M7 17h10"/>'),
  clock: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  user: wrap('<circle cx="12" cy="8" r="4"/><path d="M4.5 21c1.4-3.7 4.2-5.5 7.5-5.5s6.1 1.8 7.5 5.5"/>'),
  receipt: wrap('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  check: wrap('<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 10"/>'),
  alert: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>'),
  info: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>'),
  sync: wrap('<path d="M20 11a8 8 0 0 0-14.6-4.5L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.6 4.5L21 15"/><path d="M21 20v-5h-5"/>'),
  logout: wrap('<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  lock: wrap('<rect x="4" y="10.5" width="16" height="10.5" rx="3"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>'),
  server: wrap('<rect x="3" y="4" width="18" height="7" rx="2.5"/><rect x="3" y="13" width="18" height="7" rx="2.5"/><path d="M7 7.5h.01M7 16.5h.01"/>'),
  back: wrap('<path d="m15 5-7 7 7 7"/>'),
  copy: wrap('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  phone: wrap('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  plus: wrap('<path d="M12 5v14M5 12h14"/>'),
  heart: wrap('<path d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.9 4 7.2 4c2 0 3.4 1.1 4.8 2.9C13.4 5.1 14.8 4 16.8 4c3.3 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20Z"/>'),
  close: wrap('<path d="M6 6l12 12M18 6 6 18"/>'),
  star: wrap('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5Z"/>'),
  spark: wrap('<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6.5 6.5 2 2M15.5 15.5l2 2M17.5 6.5l-2 2M8.5 15.5l-2 2"/>'),
  download: wrap('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>'),
};

// Product mark: rounded yellow square with a geometric basket (independent identity, §15.2).
export const BRAND_MARK = `<svg class="brand-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <rect class="brand-mark-bg" width="48" height="48" rx="14"/>
  <path d="M12 21h24l-2.6 13.2A3 3 0 0 1 30.5 36.6h-13a3 3 0 0 1-2.9-2.4L12 21Z" class="brand-mark-line" stroke-linejoin="round"/>
  <path d="m18 21 6-9 6 9" class="brand-mark-line" stroke-linecap="round" stroke-linejoin="round"/>
  <circle class="brand-mark-dot" cx="24" cy="28.5" r="2.4"/>
</svg>`;

// Home hero illustration: paper bag with baguette, greens and tomatoes (own vector art, no photos).
export const HERO_ART = `<svg class="hero-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
  <path class="hero-bread" d="M112 12c7-6 17-2 15 8l-12 52-20-4 10-50c1-3 3-5 7-6Z"/>
  <path class="hero-bread-cut" d="M113 26l8 3M110 38l8 3M107 50l8 3"/>
  <circle class="hero-leaf" cx="62" cy="40" r="15"/><circle class="hero-leaf" cx="80" cy="32" r="14"/><circle class="hero-leaf-2" cx="96" cy="42" r="12"/>
  <circle class="hero-tomato" cx="58" cy="60" r="12"/><circle class="hero-tomato" cx="84" cy="58" r="13"/><circle class="hero-tomato" cx="104" cy="64" r="10"/>
  <path class="hero-bag" d="M46 62h86l-6 56H52Z"/>
  <path class="hero-bag-fold" d="M46 62h86l-2 10H48Z"/>
</svg>`;
