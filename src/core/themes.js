/**
 * Themes are plain objects of CSS custom properties (plus optional extras later:
 * decorators, a sound pack). Core UI and games read tokens only, never raw colours.
 *
 * @typedef {{id:string, name:string, tokens:Record<string,string>, sounds?:object}} Theme
 */

/** Tokens every theme must define, so no screen ends up unstyled. */
export const REQUIRED_TOKENS = [
  '--bg', '--paper', '--rule', '--rule-strong', '--margin',
  '--ink', '--ink-soft', '--surface', '--surface-line', '--shadow',
  '--accent', '--accent-deep', '--accent-ink', '--secondary', '--secondary-deep', '--secondary-ink',
  '--good', '--miss', '--out', '--scrim',
  '--rule-top', '--rule-mid', '--guide-fill', '--guide-dash', '--demo', '--demo-halo', '--demo-dot', '--demo-edge',
  '--rank-gold', '--rank-blue', '--rank-teal', '--rank-orange', '--rank-grey', '--sticker-ink',
  '--font-read', '--font-display', '--radius', '--radius-btn', '--border',
];

export function createThemes() {
  const themes = new Map();
  let current = null;

  function registerTheme(theme) {
    const missing = REQUIRED_TOKENS.filter((t) => !(t in (theme?.tokens ?? {})));
    if (missing.length) throw new Error(`Theme "${theme?.id}" is missing tokens: ${missing.join(', ')}`);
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
    const meta = root.ownerDocument?.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme.tokens['--bg'];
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
