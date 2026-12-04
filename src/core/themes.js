/**
 * Themes are plain objects: CSS custom properties (`tokens`), a rank-sticker shape
 * (`sticker`, SVG markup in a 100×100 box) and an optional sound pack (`sounds`,
 * same shape as `SFX` in core/audio.js). Core UI and games read tokens only, never raw colours.
 *
 * @typedef {{face:string, ring:string}} StickerShape
 * @typedef {{id:string, name:string, tokens:Record<string,string>, sticker:StickerShape, sounds?:object}} Theme
 */

/** Tokens every theme must define, so no screen ends up unstyled. */
export const REQUIRED_TOKENS = [
  '--bg', '--paper', '--rule', '--rule-strong', '--margin',
  '--ink', '--ink-soft', '--surface', '--surface-line', '--shadow',
  '--accent', '--accent-deep', '--accent-ink', '--secondary', '--secondary-deep', '--secondary-ink',
  '--good', '--grade-good', '--miss', '--out', '--extra', '--scrim',
  '--rule-top', '--rule-mid', '--guide-fill', '--guide-dash', '--demo', '--demo-halo', '--demo-dot', '--demo-edge',
  '--rank-gold', '--rank-blue', '--rank-teal', '--rank-orange', '--rank-grey', '--sticker-ink',
  '--font-read', '--font-display', '--radius', '--radius-btn', '--border',
  '--frame-bg', '--btn-bevel', '--soft', '--radius-pill', '--radius-small', '--radius-knob',
  '--sticker-tilt', '--sparkle', '--sparkle-display',
];

/**
 * Tokens the practice areas (the Writing sheet) draw with. They are the same in
 * every theme so tracing looks and scores the same whatever the frame looks like.
 */
export const PRACTICE_TOKENS = [
  '--paper', '--margin', '--ink', '--rule', '--rule-strong', '--rule-top', '--rule-mid',
  '--guide-fill', '--guide-dash', '--demo', '--demo-halo', '--demo-dot', '--demo-edge',
  '--miss', '--out', '--extra', '--grade-good', '--font-read',
];

const DEFS_ID = 'arc-theme-defs';
export const STICKER_FACE_ID = 'arc-sticker-face';
export const STICKER_RING_ID = 'arc-sticker-ring';

export function createThemes() {
  const themes = new Map();
  let current = null;

  function registerTheme(theme) {
    const missing = REQUIRED_TOKENS.filter((t) => !(t in (theme?.tokens ?? {})));
    if (missing.length) throw new Error(`Theme "${theme?.id}" is missing tokens: ${missing.join(', ')}`);
    if (!theme.sticker?.face || !theme.sticker?.ring) throw new Error(`Theme "${theme.id}" is missing its sticker shape`);
    themes.set(theme.id, theme);
  }

  /**
   * @param {string} id
   * @param {HTMLElement} root
   * @returns {Theme}
   */
  function applyTheme(id, root) {
    const theme = themes.get(id) ?? themes.values().next().value;
    if (!theme) throw new Error('No themes registered');
    if (current?.id === theme.id) return theme;
    for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(name, value);
    root.dataset.theme = theme.id;
    const doc = root.ownerDocument;
    if (doc) {
      const meta = doc.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = theme.tokens['--bg'];
      writeStickerDefs(doc, theme.sticker);
    }
    current = theme;
    return theme;
  }

  return {
    registerTheme,
    applyTheme,
    list: () => [...themes.values()].map(({ id, name }) => ({ value: id, label: name })),
    get current() { return current; },
  };
}

/**
 * Stickers draw their shape with `<use href="#arc-sticker-face">`, so swapping these
 * shared definitions reshapes every sticker already on screen.
 */
function writeStickerDefs(doc, sticker) {
  let defs = doc.getElementById(DEFS_ID);
  if (!defs) {
    defs = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.id = DEFS_ID;
    defs.setAttribute('aria-hidden', 'true');
    defs.setAttribute('width', '0');
    defs.setAttribute('height', '0');
    defs.style.position = 'absolute';
    doc.body.prepend(defs);
  }
  defs.innerHTML = `<defs><g id="${STICKER_FACE_ID}">${sticker.face}</g><g id="${STICKER_RING_ID}">${sticker.ring}</g></defs>`;
}

/**
 * Reads token values for canvas drawing (canvases can't use var()).
 * @param {Record<string, string>} names e.g. { paper: '--paper' }
 * @param {Element} [el]
 * @returns {Record<string, string>} same keys, resolved values
 */
export function readTokens(names, el = document.documentElement) {
  const style = getComputedStyle(el);
  return Object.fromEntries(Object.entries(names).map(([key, token]) => {
    const value = style.getPropertyValue(token).trim();
    if (!value) throw new Error(`Theme token ${token} is not set`);
    return [key, value];
  }));
}

/** WCAG relative luminance of a `#rrggbb` colour. */
export function luminance(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Expected #rrggbb, got ${hex}`);
  const channels = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two `#rrggbb` colours (1 to 21). */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
