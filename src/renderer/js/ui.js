// Shared interface behaviour: dialogs, and keyboard and screen-reader support for
// controls built from plain elements. Presentation only; it never changes app data.
(function () {
  'use strict';

  function dialog({ title, message = '', ok = 'OK', cancel = null, danger = false, input = null }) {
    return new Promise(resolve => {
      const box = document.createElement('dialog');
      box.className = 'ui-dialog';
      const add = (tag, text) => { const el = document.createElement(tag); el.textContent = text; box.appendChild(el); return el; };
      const id = 'uiDialog' + Date.now();
      const heading = add('h2', title);
      heading.id = id;
      box.setAttribute('aria-labelledby', id);
      if (message) { const p = add('p', message); p.id = id + 'Text'; box.setAttribute('aria-describedby', p.id); }
      let field = null;
      if (input) {
        const label = add('label', input.label || title);
        field = add('input', ''); field.type = 'text'; field.id = id + 'Field'; label.htmlFor = field.id;
        field.value = input.value || ''; field.readOnly = !!input.readOnly;
      }
      const row = add('div', ''); row.className = 'ui-actions';
      const button = (text, cls, value) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = text; b.className = cls; b.onclick = () => done(value());
        row.appendChild(b); return b;
      };
      const no = input ? null : false;
      const back = document.activeElement;
      let finished = false;
      function done(value) {
        if (finished) return;
        finished = true; box.close(); box.remove();
        if (back?.isConnected) back.focus?.({ preventScroll: true });
        resolve(value);
      }
      if (cancel) button(cancel, 'btn', () => no);
      const yes = button(ok, 'btn-filled' + (danger ? ' danger' : ''), () => (field ? field.value.trim() : true));
      box.addEventListener('cancel', e => { e.preventDefault(); done(no); });
      box.addEventListener('mousedown', e => {
        const r = box.getBoundingClientRect();
        if (e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) done(no);
      });
      // Keys pressed here must not reach the app's shortcuts (Enter sends a verse live).
      box.addEventListener('keydown', e => {
        e.stopPropagation();
        if (field && e.key === 'Enter') { e.preventDefault(); done(field.value.trim()); }
      });
      document.body.appendChild(box);
      box.showModal();
      if (field) { field.focus(); field.select(); } else yes.focus();
    });
  }

  // The first line becomes the title, the rest the explanation.
  const split = text => {
    const [first, ...rest] = String(text ?? '').split('\n');
    const cut = rest.length ? -1 : first.search(/[.?!] \S/);
    return cut > 0 && first.length > 60
      ? { title: first.slice(0, cut + 1), message: first.slice(cut + 2) }
      : { title: first, message: rest.join('\n').trim() };
  };
  window.UI = {
    dialog,
    alert: text => dialog(split(text)),
    confirm: (text, options = {}) => dialog({ ...split(text), ok: 'Continue', cancel: 'Cancel', ...options }),
    prompt: (title, value = '', options = {}) => dialog({ title, ok: 'Save', cancel: 'Cancel', ...options, input: { label: options.label || title, value, readOnly: options.readOnly } }),
    /** Message under one field; an empty text clears it, and so does typing. */
    fieldError(field, text) {
      const id = `${field.id}Error`;
      document.getElementById(id)?.remove();
      field.classList.toggle('is-invalid', !!text);
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
      if (!text) return;
      const note = Object.assign(document.createElement('div'), { id, className: 'field-error', textContent: text });
      note.setAttribute('role', 'alert');
      field.after(note);
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', id);
      field.addEventListener('input', () => window.UI.fieldError(field, ''), { once: true });
    },
    /** Placeholder rows while content loads. */
    skeleton: (rows = 4) => Array.from({ length: rows }, (_, i) => `<div class="skeleton" style="width:${[92, 74, 86, 60][i % 4]}%"></div>`).join(''),
  };

  // ── Keyboard and screen readers ─────────────────────────────────────────
  const BUTTONS = '.go-live-btn, .status-pill, .mode-badge, .web-menu-item, .ctx-item, .ctx-i, .theme-swatch, .media-cat, .upload-zone, #srcToggleWrap, .cswatch, .cpick';
  const TABS = '.search-tab, .mod-tab, .ins-tab, .sidebar-item, .nav-item, .theme-cat-item';
  const ROWS = '.queue-item, .verse-row:not(.placeholder), .song-list-item, .song-slide-row, .media-row, .pres-list-item, .pres-lib-thumb, .theme-grid-thumb, .slide-card, .sb-item, .s-item, .genius-result, .transcript-item, .slide-item, .swrap';
  const SWITCHES = '.toggle, .remote-toggle';
  const ALL = [BUTTONS, TABS, ROWS, SWITCHES].join(',');

  const selected = el => String(el.classList.contains('active'));
  function describe(el) {
    if (el.matches('button, a, input, select, textarea, summary')) return;
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    if (!el.hasAttribute('role')) el.setAttribute('role', el.matches(SWITCHES) ? 'switch' : el.matches(TABS) ? 'tab' : 'button');
    if (el.getAttribute('role') === 'tab') {
      el.setAttribute('aria-selected', selected(el));
      if (el.parentElement && !el.parentElement.hasAttribute('role')) el.parentElement.setAttribute('role', 'tablist');
    } else if (el.matches(ROWS)) el.setAttribute('aria-current', selected(el));
  }
  function name(el) {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return;
    if (el.matches('input, select, textarea')) {
      if (el.type === 'hidden' || el.labels?.length) return;
      const near = el.closest('.form-group, .ig, .prow, .meta-field, .toggle-row, .clock-row, .irow')?.querySelector('label, .form-label, .il, .plabel, .meta-label, .toggle-name, .clock-row-label');
      const text = el.title || near?.textContent.trim() || el.placeholder;
      if (text) el.setAttribute('aria-label', text);
    } else if (el.title && !/[\p{L}\d]{2}/u.test(el.textContent)) {
      el.setAttribute('aria-label', el.title.replace(/\s*\((?:Ctrl|Cmd|⌘|Enter|Left|Right)[^)]*\)$/i, ''));
    }
  }
  const NAMED = 'button, [role="button"], input, select, textarea';
  function scan(root) {
    if (root.nodeType !== 1 || !root.isConnected) return;
    // Icons written as <i data-icon="…"> in content added later
    if (window.hydrateIcons) {
      if (root.matches('[data-icon]')) { window.hydrateIcons(root.parentElement); return; }
      if (root.querySelector('[data-icon]')) window.hydrateIcons(root);
    }
    if (root.matches(ALL)) describe(root);
    if (root.matches(NAMED)) name(root);
    root.querySelectorAll(ALL).forEach(describe);
    root.querySelectorAll(NAMED).forEach(name);
  }

  // Enter and Space work on these controls only after reaching them with Tab. After a mouse
  // click the keys keep their usual job, such as Enter sending the chosen verse live.
  let byTab = false;
  let reached = null;
  document.addEventListener('keydown', e => {
    byTab = e.key === 'Tab';
    const el = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && el === reached && el.matches?.(ALL) && !el.matches('button, a, input, select, textarea')) {
      e.preventDefault(); e.stopImmediatePropagation(); el.click();
    }
  }, true);
  document.addEventListener('mousedown', () => { byTab = false; reached = null; }, true);
  document.addEventListener('focusin', e => { reached = byTab ? e.target : null; });

  function start() {
    scan(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'attributes') {
          if (m.target.getAttribute('role') === 'tab') m.target.setAttribute('aria-selected', selected(m.target));
          else if (m.target.hasAttribute('aria-current')) m.target.setAttribute('aria-current', selected(m.target));
        } else m.addedNodes.forEach(scan);
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
