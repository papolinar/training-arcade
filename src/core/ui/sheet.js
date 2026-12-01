/**
 * Settings sheet. On the app home it shows All games; inside a game it adds a
 * This game tab with per-game overrides. Every change applies immediately.
 */
import { h, clear } from '../dom.js';
import { button } from './button.js';
import { openModal } from './modal.js';

/**
 * @param {{
 *   settings: ReturnType<import('../settings.js').createSettings>,
 *   themeOptions: {value:string,label:string}[],
 *   game?: any, world?: any,
 *   onExport: () => Promise<string>, onImport: (file: File) => Promise<string>,
 *   onAction?: (def: any) => void, onClose?: Function,
 * }} opts
 */
export function openSettingsSheet({ settings, themeOptions, game = null, world = null, onExport, onImport, onAction, onClose }) {
  let tab = game ? 'game' : 'global';
  const body = h('div', { class: 'sheet-body', style: { display: 'grid', gap: '18px' } });
  const tabs = game
    ? h('div', { class: 'tabs', role: 'tablist' },
      tabButton('game', 'This game'),
      tabButton('global', 'All games'))
    : null;

  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title', 'data-testid': 'settings-sheet' },
    h('header', null,
      h('h2', { id: 'sheet-title' }, game ? `${game.title} settings` : 'Settings'),
      button({ icon: 'close', variant: 'secondary square', ariaLabel: 'Close settings', testid: 'settings-close', onClick: () => modal.close() })),
    tabs,
    body);

  const modal = openModal(sheet, { onClose });
  render();
  return modal;

  function tabButton(id, label) {
    return h('button', {
      type: 'button', role: 'tab', 'data-testid': `tab-${id}`, 'aria-selected': String(tab === id),
      onclick: () => { tab = id; render(); },
    }, label);
  }

  function render() {
    tabs?.querySelectorAll('[role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.testid === `tab-${tab}`)));
    clear(body);
    if (tab === 'game') {
      for (const def of settings.gameDefs(game)) body.append(row(def, 'game'));
    } else {
      for (const def of settings.globalDefs) body.append(row(def, 'global'));
      body.append(backupRow());
    }
  }

  function optionsFor(def) {
    return def.key === 'theme' ? themeOptions : def.options ?? [];
  }

  function currentValue(def, scope) {
    return scope === 'game' ? settings.resolve(def.key, game) : settings.resolve(def.key, null);
  }

  function write(def, scope, value) {
    if (scope === 'game') settings.setGame(game.id, def.key, value);
    else settings.setGlobal(def.key, value);
    render();
  }

  function row(def, scope) {
    const value = currentValue(def, scope);
    const label = h('span', { class: 'label' }, def.label);
    const wrap = h('div', { class: 'setting', 'data-testid': `setting-${def.key}` }, label);

    if (def.hint) label.append(h('span', { class: 'hint' }, def.hint));
    if (game && def.content && settings.pendingForNextWorld(game, world).includes(def.key)) {
      label.append(h('span', { class: 'pending', 'data-testid': `pending-${def.key}` }, 'Applies to your next world'));
    }
    if (scope === 'game' && def.overridable) {
      if (settings.isOverridden(game.id, def.key)) {
        label.append(h('button', {
          type: 'button', class: 'link', 'data-testid': `use-global-${def.key}`,
          onclick: () => { settings.clearOverride(game.id, def.key); render(); },
        }, 'Use all-games setting'));
      } else {
        label.append(h('span', { class: 'hint' }, '(all-games setting)'));
      }
    }
    if (scope === 'global' && game && def.overridable && settings.isOverridden(game.id, def.key)) {
      label.append(h('span', { class: 'hint' }, `${game.title} uses its own setting`));
    }

    wrap.append(control(def, scope, value));
    return wrap;
  }

  function control(def, scope, value) {
    switch (def.type) {
      case 'select': {
        const options = optionsFor(def);
        if (options.length <= 4) {
          return h('div', { class: 'seg', role: 'group', 'aria-label': def.label },
            options.map((opt) => h('button', {
              type: 'button', 'aria-pressed': String(opt.value === value), 'data-value': String(opt.value),
              onclick: () => write(def, scope, opt.value),
            }, opt.label)));
        }
        const select = h('select', { 'aria-label': def.label, onchange: () => write(def, scope, options[select.selectedIndex].value) },
          options.map((opt) => h('option', { selected: opt.value === value }, opt.label)));
        return select;
      }
      case 'toggle':
        return h('div', { class: 'toggle-row' },
          h('span', null, value ? 'On' : 'Off'),
          h('button', {
            type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(Boolean(value)), 'aria-label': def.label,
            onclick: () => write(def, scope, !value),
          }));
      case 'range': {
        const input = h('input', {
          type: 'range', min: def.min, max: def.max, step: def.step ?? 1, value, 'aria-label': def.label,
          onchange: () => write(def, scope, Number(input.value)),
        });
        return input;
      }
      case 'action':
        // Closes the sheet first so the action (e.g. Rhythm calibration) gets the whole screen.
        return button({
          label: def.buttonLabel ?? def.label, variant: 'secondary small', testid: `action-${def.key}`,
          onClick: () => { modal.close(); onAction?.(def); },
        });
      case 'text': {
        // Grown-up field in the settings sheet only; games never focus native inputs.
        const input = h('input', {
          type: 'text', value, maxlength: def.maxLength ?? 40, autocomplete: 'off', autocapitalize: 'words',
          spellcheck: 'false', 'aria-label': def.label, 'data-testid': `input-${def.key}`,
          onchange: () => {
            const clean = input.value.replace(/\s+/g, ' ').trim().slice(0, def.maxLength ?? 40);
            if (clean !== value) write(def, scope, clean);
          },
        });
        return input;
      }
      default:
        throw new Error(`Unknown setting type "${def.type}" for ${def.key}`);
    }
  }

  function backupRow() {
    const status = h('p', { class: 'status', role: 'status', 'data-testid': 'backup-status' });
    const report = (promise) => promise.then(
      (msg) => { status.className = 'status'; status.textContent = msg; },
      (err) => { status.className = 'status error'; status.textContent = err.message; },
    );
    const file = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true, 'data-testid': 'import-file',
      onchange: () => { if (file.files[0]) report(onImport(file.files[0])); file.value = ''; },
    });
    return h('div', { class: 'setting' },
      h('span', { class: 'label' }, 'Backup', h('span', { class: 'hint' }, 'Settings and worlds, as a file')),
      h('div', { class: 'row' },
        button({ label: 'Export', variant: 'secondary small', testid: 'export', onClick: () => report(onExport()) }),
        button({ label: 'Import', variant: 'secondary small', testid: 'import', onClick: () => file.click() })),
      file,
      status);
  }
}
