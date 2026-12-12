const { expect } = require('@playwright/test');
const { PNG } = require('pngjs');

// Fail on any script error, console error, or broken same-site request.
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errors.push('console error: ' + m.text()); });
  page.on('response', r => { const u = new URL(r.url()); if (u.hostname === 'localhost' && r.status() >= 400 && !/favicon/.test(u.pathname)) errors.push(`HTTP ${r.status()} ${u.pathname}`); });
  return errors;
}

// True when a screenshot region is one flat colour (a blank or black panel).
async function isBlank(page, box) {
  const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.max(4, Math.min(box.width, 600)), height: Math.max(4, Math.min(box.height, 400)) };
  const png = PNG.sync.read(await page.screenshot({ clip }));
  const d = png.data, n = d.length / 4, count = new Map();
  for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4; count.set(k, (count.get(k) || 0) + 1); }
  return Math.max(...count.values()) / n > 0.985;
}

async function press(page, loc, touch) {
  if (touch) await loc.tap({ force: true }); else await loc.click();
}

module.exports = { watchErrors, isBlank, press, expect };
