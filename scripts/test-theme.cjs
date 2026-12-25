'use strict';
// The interface takes its colours from css/theme.css, and text colours reach WCAG AA (4.5:1).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'src', 'renderer');
const read = f => fs.readFileSync(path.join(R, f), 'utf8');
const css = read('css/theme.css');
const vars = s => Object.fromEntries([...s.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const at = css.indexOf('@media (prefers-color-scheme: dark)');
const light = vars(css.slice(0, at)), dark = { ...light, ...vars(css.slice(at, css.indexOf('@media (prefers-reduced-transparency'))) };

function rgba(v) {
  if (v[0] === '#') return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)).concat(1);
  return v.match(/[\d.]+/g).map(Number);
}
const over = (f, b) => { const [r, g, bl, a] = rgba(f), B = rgba(b); return '#' + [r, g, bl].map((c, i) => Math.round(c * a + B[i] * (1 - a)).toString(16).padStart(2, '0')).join(''); };
const lum = h => rgba(h).slice(0, 3).map(c => c / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

for (const [name, t] of [['light', light], ['dark', dark]]) {
  test(`${name}: small text reaches 4.5:1 on every surface`, () => {
    for (const bg of ['bg', 'surface', 'surface-inset', 'surface-raised', 'bar'])
      for (const fg of ['label', 'label-secondary-small', 'accent-text', 'success-text', 'warning-text', 'danger-text', 'purple-text'])
        assert.ok(ratio(over(t[fg], t[bg]), t[bg]) >= 4.5, `${fg} on ${bg}: ${ratio(over(t[fg], t[bg]), t[bg]).toFixed(2)}`);
  });
  test(`${name}: coloured text on its own tint, and white on filled buttons`, () => {
    for (const c of ['accent', 'success', 'warning', 'danger', 'purple']) for (const s of ['surface', 'bg']) {
      const bg = over(t[`${c}-tint`], t[s]);
      assert.ok(ratio(t[`${c}-text`], bg) >= 4.5, `${c} on tint over ${s}: ${ratio(t[`${c}-text`], bg).toFixed(2)}`);
    }
    for (const c of ['accent-fill', 'accent-fill-hover', 'success-fill', 'danger-fill', 'danger-fill-hover']) assert.ok(ratio(t['on-accent'], t[c]) >= 4.5, c);
  });
}

const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g;
const styleOf = html => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
test('style sheets contain no hardcoded colours', () => {
  for (const f of fs.readdirSync(path.join(R, 'css')).filter(f => f !== 'theme.css')) assert.deepEqual(read('css/' + f).replace(/\/\*[\s\S]*?\*\//g, '').match(COLOR) || [], [], f);
  for (const f of fs.readdirSync(R).filter(f => f.endsWith('.html') && !f.startsWith('projection'))) assert.deepEqual(styleOf(read(f)).replace(/\/\*[\s\S]*?\*\//g, '').match(COLOR) || [], [], f);
});
test('every variable used is defined, and every window loads the theme', () => {
  const local = /^(page-scroll|row-gap|live-timer|timer|preview-blink|pdf)/;
  for (const f of fs.readdirSync(R).filter(f => f.endsWith('.html') && !f.startsWith('projection'))) {
    const s = read(f);
    assert.match(s, /css\/theme\.css/, f);
    for (const m of s.matchAll(/var\(--([\w-]+)/g)) assert.ok(m[1] in light || local.test(m[1]), `${f}: --${m[1]}`);
  }
  for (const f of ['css/app.css', 'css/components.css', 'css/sermon-audio.css', 'css/recording-branding.css', 'js/app.js']) for (const m of read(f).matchAll(/var\(--([\w-]+)/g)) assert.ok(m[1] in light || local.test(m[1]), `${f}: --${m[1]}`);
});
test('no interface text below 12 px in style sheets', () => {
  const all = [...fs.readdirSync(path.join(R, 'css')).map(f => read('css/' + f)), ...fs.readdirSync(R).filter(f => f.endsWith('.html') && !f.startsWith('projection')).map(f => styleOf(read(f)))].join('\n');
  assert.deepEqual([...all.matchAll(/font-size:\s*([\d.]+)px/g)].filter(m => +m[1] < 12).map(m => m[0]), []);
});
test('slides keep their own colours: a saved or default slide colour is never an interface token', () => {
  for (const f of ['theme-designer.html', 'presentation-editor.html']) assert.deepEqual(read(f).match(/\b\w+\.(?:color|\w*Color\d?|bg|bgFill|textBg|shapeFill|shapeBorder)\s*\|\|\s*'var\([^']*'/g) || [], [], f);
});
test('phone remote: shared theme, own colours nowhere, zoom allowed, same commands', () => {
  const src = fs.readFileSync(path.join(R, '../remote/remote.html'), 'utf8'), page = require('../src/remote/page').buildRemotePage({ authRequired: true });
  assert.deepEqual(src.match(COLOR) || [], []);
  assert.doesNotMatch(page, /\{\{\w+\}\}|user-scalable=no|maximum-scale/);
  for (const m of src.matchAll(/var\(--([\w-]+)/g)) assert.ok(m[1] in light, m[1]);
  for (const c of ['present', 'present-song', 'present-media', 'present-current', 'presentation-prev', 'presentation-next', 'clear']) assert.ok(src.includes(`cmd('${c}'`), c);
});
