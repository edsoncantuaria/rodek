/* Pin shapes shared by both maps, the legend and the order panel, so one thing has one icon. */
export const PINS = {
  courier: (letter) =>
    `<path d="M0 0 C-14 -16 -16 -22 -16 -28 A16 16 0 1 1 16 -28 C16 -22 14 -16 0 0Z" fill="#d2380f" stroke="#ffffff" stroke-width="2.5"/><circle cx="0" cy="-28" r="9" fill="#ffffff"/>${
      letter
        ? `<text x="0" y="-22.5" text-anchor="middle" font-family="Overpass,sans-serif" font-weight="600" font-size="13" fill="#1a1d21">${letter}</text>`
        : ''
    }`,
  store: () =>
    '<rect x="-12" y="-24" width="24" height="24" rx="4" fill="#ffffff" stroke="#1a1d21" stroke-width="2"/><path d="M-6 -17h12M-6 -12h12M-6 -7h7" stroke="#1a1d21" stroke-width="2" stroke-linecap="round"/>',
  dest: () =>
    '<circle cx="0" cy="-14" r="14" fill="#ffffff" stroke="#1a1d21" stroke-width="2"/><circle cx="0" cy="-14" r="5.5" fill="#1a1d21"/>',
  cone: () =>
    '<path d="M0 -26 L13 0 H-13Z" fill="#7a5a00" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/><path d="M-5 -10h10" stroke="#ffffff" stroke-width="2.5"/>',
};
export const PIN_BOX = {
  courier: '-18 -46 36 48',
  store: '-16 -28 32 32',
  dest: '-16 -32 32 34',
  cone: '-16 -30 32 32',
};

/** Inline SVG of a pin at icon size (legend, order panel). */
export function pinIcon(kind, letter = '') {
  return `<svg viewBox="${PIN_BOX[kind]}" aria-hidden="true" focusable="false">${PINS[kind](letter)}</svg>`;
}
