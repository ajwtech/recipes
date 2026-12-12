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
  await expect(page.locator('html')).toHaveAttribute('data-world', /./);
  const w = await world(page);
  if (/^error/.test(w)) throw new Error('3D view failed to start: ' + w + ' | ' + errors.join(' | '));
  await expect(page.locator('#title')).not.toBeEmpty();
  await page.waitForTimeout(800); // let the 3D view settle
  return errors;
}

// The visible box of the main view, or null if it has none.
const stageBox = page => page.locator('#stage').boundingBox();
const screenBox = page => page.evaluate(() => { const e = document.querySelector('.screen') || document.querySelector('#stage'); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const settled = page => page.waitForFunction(() => !document.querySelector('.screen.moving'), null, { timeout: 8000 });
const world = page => page.evaluate(() => document.documentElement.dataset.world);

async function openCook(page, touch) {
  await press(page, page.locator('#jumps [data-jump]', { hasText: /dinner/i }).first(), touch);
  await expect(page.locator('#sub')).toContainText(/step \d+ of \d+/);
  await page.waitForTimeout(300); await settled(page);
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
  // where things are, for the log
  console.log(info.project.name, JSON.stringify(await page.evaluate(() => {
    const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
    const st = document.querySelector('#stage').getBoundingClientRect(), at = document.elementFromPoint(st.x + st.width / 2, Math.max(st.y, 0) + 40);
    return { world: document.documentElement.dataset.world, vp: [innerWidth, innerHeight], wrap: r('.wrap'), css3: r('.css3'), screen: r('.screen'), stage: r('#stage'), jumps: r('#jumps'), hitAtStage: at && (at.className || at.tagName) };
  })));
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
    await page.waitForTimeout(300); await settled(page);
    await expect(page.locator('#title'), label).not.toBeEmpty();
    const box = await stageBox(page);
    expect(box && box.height > 40, `${label}: main view has a size`).toBeTruthy();
    // the view has something in it (text, a button or a picture), and is on screen
    const filled = await page.evaluate(() => { const st = document.querySelector('#stage'); return !!st && (st.innerText.trim().length > 0 || !!st.querySelector('button,img,svg')); });
    expect(filled, `${label}: main view is empty`).toBe(true);
    // one picture check is enough here (each one is slow with the 3D view drawn in software); the load test checks too
    if (i === 0) expect(await isBlank(page, box), `${label}: main view is blank`).toBe(false);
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

test('cook and prep steps fit on screen with no scrolling', async ({ page }, info) => {
  const errors = await open(page);
  test.skip((await world(page)) !== 'on', 'flat page scrolls like a normal page');
  const touch = isPhone(info.project);
  const fits = async label => {
    await page.waitForTimeout(450); await settled(page);
    const s = await screenBox(page);
    const bar = await page.locator('#jumps').boundingBox();
    const vh = page.viewportSize().height, bottom = bar && bar.y > vh / 2 ? bar.y : vh;
    const head = await page.locator('.wrap').boundingBox(), top = head ? head.y + head.height : 0;
    expect(s.y, `${label}: top of the screen is under the header`).toBeGreaterThanOrEqual(top - 2);
    expect(s.y + s.height, `${label}: needs scrolling (screen ${Math.round(s.height)}px, room ${Math.round(bottom - top)}px)`).toBeLessThanOrEqual(bottom + 2);
  };
  await openCook(page, touch);
  const total = +(await page.locator('#sub').innerText()).match(/of (\d+)/)[1];
  for (let k = 1; k <= total; k++) { await fits(`cook step ${k}`); if (k < total) await press(page, page.locator('[data-cv="1"]'), touch); }

  await press(page, page.locator('#jumps [data-jump]', { hasText: /prep/i }).first(), touch);
  await expect(page.locator('#title')).toContainText(/Prep/);
  for (let k = 0; k < 6; k++) { await fits(`prep step ${k + 1}`); await press(page, page.locator('[data-pv="1"]'), touch); }
  expect(errors).toEqual([]);
});

test('3D view: after zooming out, tapping the current station takes you back in', async ({ page }, info) => {
  const errors = await open(page);
  test.skip((await world(page)) !== 'on', 'needs the 3D view');
  const touch = isPhone(info.project);
  const view = () => page.evaluate(() => window.KL_WORLD && window.KL_WORLD.view);
  expect(await view()).toBe('station');
  // zoom all the way out to the room view (mouse wheel; on a phone the same call a pinch makes)
  if (touch) await page.evaluate(() => window.KL_WORLD.setView('room'));
  else {
    const vp = page.viewportSize();
    await page.mouse.move(vp.width / 2, vp.height * 0.6);
    for (let i = 0; i < 60 && (await view()) !== 'room'; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(60); }
  }
  await expect.poll(view).toBe('room');
  await page.waitForTimeout(1800); // the fly out
  const here = page.locator('.wlab.here');
  await expect(here).toBeVisible();
  // wait for the labels to stop moving (they spread out after the fly) before pressing one
  let last = null;
  for (let i = 0; i < 20; i++) { const b = await here.boundingBox(); if (last && b && Math.abs(b.x - last.x) < 1 && Math.abs(b.y - last.y) < 1) break; last = b; await page.waitForTimeout(200); }
  await press(page, here, touch);
  await expect.poll(view, { timeout: 5000 }).toBe('station');
  await page.waitForTimeout(1500);
  // and the page buttons work again once back in
  const chip = page.locator('#jumps [data-jump]', { hasText: /dinner/i }).first();
  await press(page, chip, touch);
  await expect(page.locator('#sub')).toContainText(/step \d+ of/);
  expect(errors).toEqual([]);
});

test('3D view: tapping another station goes there', async ({ page }, info) => {
  const errors = await open(page);
  test.skip((await world(page)) !== 'on', 'needs the 3D view');
  const touch = isPhone(info.project);
  await page.evaluate(() => window.KL_WORLD.setView('room'));
  await page.waitForTimeout(1800);
  const target = page.locator('.wlab[data-station="prep"]');
  await press(page, target, touch);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'prep');
  await expect.poll(() => page.evaluate(() => window.KL_WORLD.view), { timeout: 5000 }).toBe('station');
  expect(errors).toEqual([]);
});
