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
  const vp = page.viewportSize();
  const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y), x1 = Math.min(vp.width, box.x + box.width), y1 = Math.min(vp.height, box.y + box.height);
  if (x1 - x0 < 8 || y1 - y0 < 8) return true; // nothing of it is on screen
  const png = PNG.sync.read(await page.screenshot({ clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, timeout: 30000 }));
  const d = png.data, n = d.length / 4, count = new Map();
  for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4; count.set(k, (count.get(k) || 0) + 1); }
  return Math.max(...count.values()) / n > 0.985;
}

// Press a button the way a person does: a real mouse click or finger tap at the spot where it shows.
// (Not Playwright's element click, which would hide a button that a person can't actually hit.)
async function press(page, loc, touch) {
  await expect(loc).toBeVisible();
  const b = await loc.boundingBox(), vp = page.viewportSize();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  if (x < 0 || y < 0 || x > vp.width || y > vp.height) throw new Error(`button is off screen at ${Math.round(x)},${Math.round(y)} (screen ${vp.width}x${vp.height}): ${await loc.innerText().catch(() => '')}`);
  // a button behind the header or the bottom bar can't be pressed by a person either
  const cover = await loc.evaluate((el, [x, y]) => {
    const e = document.elementFromPoint(x, y);
    if (!e || el.contains(e) || e.contains(el)) return null;
    const c = e.closest('.wrap,#jumps,dialog,#tour,.tour');
    return c && !c.contains(el) ? (c.id || c.className) : null;
  }, [x, y]);
  if (cover) throw new Error(`button is hidden behind ${cover} at ${Math.round(x)},${Math.round(y)}: ${await loc.innerText().catch(() => '')}`);
  if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
}

module.exports = { watchErrors, isBlank, press, expect };
