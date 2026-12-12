// Hey Chef's kitchen tool and the meal photos in Kitchen Live (kitchen/), in the demo household.
const fs = require('fs');
const path = require('path');
const { test } = require('@playwright/test');
const { watchErrors, expect } = require('./helpers');

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'page logic, one browser is enough');
  await page.addInitScript(() => { try { localStorage.setItem('wk_demo_toured', '1'); } catch (e) {} });
});

async function open(page) {
  const errors = watchErrors(page);
  await page.goto('kitchen/');
  await expect(page.locator('#title')).not.toBeEmpty();
  await page.waitForFunction(() => window.KL_VOICE && window.KL_VOICE.days().length > 0);
  return errors;
}

// The command list Chef is told about, read from the Apps Script it runs on.
function chefCommands() {
  const gs = fs.readFileSync(path.join(__dirname, '../../kitchen/kitchen-sheet.gs'), 'utf8');
  const start = gs.indexOf('Commands it understands');
  const end = gs.indexOf('"mark it done" ticks off', start);
  expect(start).toBeGreaterThan(0);
  const text = gs.slice(start, end).replace(/^[^:]*:/, '').replace(/',\s*\n\s*'/g, ' ').replace(/\.\s*-?\s*$/, '');
  return text.replace(/\\'/g, "'").split(';').map(s => s.replace(/[.']+\s*$/, '').trim()).filter(Boolean);
}

test('every command Chef is told about is one the page understands', async ({ page }) => {
  const errors = await open(page);
  const cmds = chefCommands();
  expect(cmds.length).toBeGreaterThan(15);
  const day = (await page.evaluate(() => window.KL_VOICE.days()))[0];
  const said = cmds.map(c => c.replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, day));
  await page.evaluate(() => window.KL_VOICE.act(['prep day']));
  const missed = await page.evaluate(list => list.filter(c => !window.KL_VOICE.cmd(c)), said);
  expect(missed, 'commands the page does not understand').toEqual([]);
  expect(errors).toEqual([]);
});

test('Chef can mark another night cooked with the kitchen commands', async ({ page }) => {
  const errors = await open(page);
  const days = await page.evaluate(() => window.KL_VOICE.days());
  const day = days[1]; // a night that isn't tonight, and isn't the last one (ticking the last night opens the week's recap)
  await page.evaluate(d => window.KL_VOICE.act(['cook ' + d]), day);
  await expect(page.locator('.head')).not.toContainText(/cooked/i);
  await page.evaluate(d => window.KL_VOICE.act(['cook ' + d, 'mark it done']), day);
  // open that night again: the page now says it's cooked (it may move on to the next thing, like moving meat to the fridge)
  await page.evaluate(d => window.KL_VOICE.act(['cook ' + d]), day);
  await expect(page.locator('.head')).toContainText(/cooked/i);
  expect(errors).toEqual([]);
});

test('Chef sees the proposed batch, marked as not approved', async ({ page }) => {
  await open(page);
  const proposed = await page.evaluate(() => JSON.parse(document.getElementById('data').textContent).proposed || []);
  const ctx = await page.evaluate(() => window.KL_VOICE.context());
  for (const b of proposed) expect(ctx).toContain('Proposed batch, not approved yet');
  expect(ctx.length).toBeLessThanOrEqual(3200);
});

test('meal photos load, and the page shows them without errors', async ({ page, request }) => {
  const errors = await open(page);
  const recipes = await page.evaluate(() => JSON.parse(document.getElementById('data').textContent).recipes || {});
  const urls = Object.values(recipes).flatMap(r => [r.photo, r.thumb]).filter(Boolean);
  expect(urls.length, 'recipes with photos').toBeGreaterThan(0);
  for (const u of urls) {
    const r = await request.get(new URL(u, page.url()).href);
    expect(r.status(), u).toBe(200);
    expect(r.headers()['content-type'] || '', u).toMatch(/image/);
  }
  const bad = await page.evaluate(() => [...document.querySelectorAll('img.ph, img.cthumb')].filter(i => i.complete && !i.naturalWidth).map(i => i.src));
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});
