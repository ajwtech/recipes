// Kitchen Live (kitchen/), in its demo household.
const { test } = require('@playwright/test');
const { watchErrors, isBlank, press, expect } = require('./helpers');

const isPhone = p => /android|iphone/.test(p.name);
const usesChromium = p => p.use.browserName !== 'webkit' && p.use.defaultBrowserType !== 'webkit';

test.beforeEach(async ({ page }) => {
  // skip the guided tour that plays on a first visit
  await page.addInitScript(() => { try { localStorage.setItem('wk_demo_toured', '1'); } catch (e) {} });
});

async function open(page) {
  const errors = watchErrors(page);
  await page.goto('kitchen/');
  await expect(page.locator('#title')).not.toBeEmpty();
  await expect(page.locator('html')).toHaveAttribute('data-world', /./);
  await page.waitForTimeout(800); // let the 3D view settle
  return errors;
}

// The visible box of the main view, or null if it has none.
const stageBox = page => page.locator('#stage').boundingBox();
const screenBox = page => page.evaluate(() => { const e = document.querySelector('.screen') || document.querySelector('#stage'); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const world = page => page.evaluate(() => document.documentElement.dataset.world);

async function openCook(page, touch) {
  await press(page, page.locator('#jumps [data-jump]', { hasText: /dinner/i }).first(), touch);
  await expect(page.locator('#sub')).toContainText(/step \d+ of \d+/);
  await page.waitForTimeout(900);
  // start from step 1
  for (let i = 0; i < 12 && !/step 1 of/.test(await page.locator('#sub').innerText()); i++) await press(page, page.locator('[data-cv="-1"]'), touch);
  await expect(page.locator('#sub')).toContainText('step 1 of');
}

test('loads with no errors, and the middle of the page shows', async ({ page }, info) => {
  const errors = await open(page);
  const w = await world(page);
  if (usesChromium(info.project)) expect(w, 'the 3D kitchen should run on Chromium').toBe('on');
  expect(w).not.toMatch(/^error/);
  const box = await stageBox(page);
  expect(box && box.width > 150 && box.height > 80, 'main view has a real size').toBeTruthy();
  // what is drawn where the main view sits must not be one flat colour (the "black middle" bug)
  expect(await isBlank(page, box), 'main view is blank').toBe(false);
  // the main view is on top: a tap in its middle lands on the page, not on the 3D canvas
  const hit = await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e ? !!e.closest('#stage, .screen') : false; }, { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 60) });
  expect(hit, 'main view is not covered').toBe(true);
  expect(errors).toEqual([]);
});

test('every jump chip opens a view that shows', async ({ page }, info) => {
  const errors = await open(page);
  const touch = isPhone(info.project);
  const n = await page.locator('#jumps button').count();
  expect(n).toBeGreaterThan(3);
  for (let i = 0; i < n; i++) {
    const chip = page.locator('#jumps button').nth(i);
    const label = (await chip.innerText()).trim();
    await press(page, chip, touch);
    await page.waitForTimeout(900);
    await expect(page.locator('#title'), label).not.toBeEmpty();
    const box = await stageBox(page);
    expect(box && box.height > 40, `${label}: main view has a size`).toBeTruthy();
    expect(await isBlank(page, box), `${label}: main view is blank`).toBe(false);
  }
  expect(errors).toEqual([]);
});

test('cook view: Next and Back move one step and keep your place', async ({ page }, info) => {
  const errors = await open(page);
  const touch = isPhone(info.project);
  await openCook(page, touch);
  const total = +(await page.locator('#sub').innerText()).match(/of (\d+)/)[1];
  expect(total).toBeGreaterThan(1);

  const before = await screenBox(page);
  await press(page, page.locator('[data-cv="1"]'), touch);
  // watch the view for a moment: it must not slide away and come back
  let drift = 0;
  for (let t = 0; t < 10; t++) { await page.waitForTimeout(60); const b = await screenBox(page); drift = Math.max(drift, Math.abs(b.x - before.x), Math.abs(b.y - before.y)); }
  await expect(page.locator('#sub')).toContainText('step 2 of');
  expect(drift, 'the view stays put on Next').toBeLessThan(6);

  await press(page, page.locator('[data-cv="-1"]'), touch);
  await expect(page.locator('#sub')).toContainText('step 1 of');
  expect(errors).toEqual([]);
});

test('cook view: each step shows only the bags it uses', async ({ page }, info) => {
  const errors = await open(page);
  const touch = isPhone(info.project);
  await openCook(page, touch);
  const total = +(await page.locator('#sub').innerText()).match(/of (\d+)/)[1];
  for (let k = 1; k <= total; k++) {
    await expect(page.locator('#sub')).toContainText(`step ${k} of`);
    expect(await page.locator('.kit .bub:not(.hot)').count(), `step ${k}: a bag the step doesn't use is showing`).toBe(0);
    if (k < total) await press(page, page.locator('[data-cv="1"]'), touch);
  }
  expect(errors).toEqual([]);
});

test('phone: cook and prep steps fit on screen with no scrolling', async ({ page }, info) => {
  test.skip(!isPhone(info.project), 'phone sizes only');
  const errors = await open(page);
  test.skip((await world(page)) !== 'on', 'flat page scrolls like a normal page');
  const touch = true;
  const fits = async label => {
    await page.waitForTimeout(450);
    const s = await screenBox(page);
    const bar = await page.locator('#jumps').boundingBox();
    const vh = page.viewportSize().height, bottom = bar && bar.y > vh / 2 ? bar.y : vh;
    expect(s.y, `${label}: top of the screen is cut off`).toBeGreaterThanOrEqual(-2);
    expect(s.y + s.height, `${label}: needs scrolling (screen ${Math.round(s.height)}px, room ${Math.round(bottom - Math.max(0, s.y))}px)`).toBeLessThanOrEqual(bottom + 2);
  };
  await openCook(page, touch);
  const total = +(await page.locator('#sub').innerText()).match(/of (\d+)/)[1];
  for (let k = 1; k <= total; k++) { await fits(`cook step ${k}`); if (k < total) await press(page, page.locator('[data-cv="1"]'), touch); }

  await press(page, page.locator('#jumps [data-jump]', { hasText: /prep/i }).first(), touch);
  await expect(page.locator('#title')).toContainText(/Prep/);
  for (let k = 0; k < 6; k++) { await fits(`prep step ${k + 1}`); await press(page, page.locator('[data-pv="1"]'), touch); }
  expect(errors).toEqual([]);
});
