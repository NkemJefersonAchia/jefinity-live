// Builds the phone remote as one self-contained page. The phone may only reach the
// remote-control server, so the shared theme and icons are written into the page.
const fs = require('fs');
const path = require('path');

const RENDERER = path.join(__dirname, '..', 'renderer');
let parts;

function load() {
  const theme = fs.readFileSync(path.join(RENDERER, 'css', 'theme.css'), 'utf8');
  const bg = [...theme.matchAll(/--bg:\s*([^;]+);/g)].map(m => m[1].trim());
  return {
    page: fs.readFileSync(path.join(__dirname, 'remote.html'), 'utf8'),
    fill: { THEME: theme, ICONS: fs.readFileSync(path.join(RENDERER, 'js', 'icons.js'), 'utf8'), BAR_LIGHT: bg[0], BAR_DARK: bg[1] },
  };
}

function buildRemotePage({ authRequired }) {
  parts = parts || load();
  const fill = { ...parts.fill, AUTH: String(!!authRequired), AUTH_HIDDEN: authRequired ? '' : ' hidden' };
  return parts.page.replace(/\{\{(\w+)\}\}/g, (all, key) => (key in fill ? fill[key] : all));
}

module.exports = { buildRemotePage };
