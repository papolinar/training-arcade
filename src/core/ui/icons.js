/** Line icons (24×24, stroke = currentColor). Our own drawings. */
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5"/><circle cx="12" cy="12" r="6.4"/>'),
  home: svg('<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'),
  back: svg('<path d="M15 5 8 12l7 7"/>'),
  skip: svg('<path d="M5 6l7 6-7 6zM13 6l7 6-7 6z"/>'),
  again: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4v4.5h4.5"/>'),
  next: svg('<path d="M4 12h15"/><path d="M13 6l6 6-6 6"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  undo: svg('<path d="M9 5 4 10l5 5"/><path d="M4 10h10a6 6 0 0 1 0 12h-3"/>'),
  clear: svg('<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/>'),
  check: svg('<path d="M4.5 12.5l5 5L19.5 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  backspace: svg('<path d="M9 5h11v14H9l-6-7z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/>'),
  hint: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  eraser: svg('<path d="M14 4.5l5.5 5.5-9 9H6l-2.5-2.5z"/><path d="M9.5 9l5.5 5.5"/><path d="M10.5 19H20"/>'),
};
