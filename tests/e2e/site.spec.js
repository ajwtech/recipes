// The recipe site: home, a recipe page and a batch page.
const { test } = require('@playwright/test');
const { watchErrors, expect } = require('./helpers');

for (const [name, path] of [['home', ''], ['recipe page', 'sausage-broccoli-pasta/'], ['batch page', 'batches/creamy-italian-trattoria/']]) {
  test(`${name} loads with no errors`, async ({ page }) => {
    const errors = watchErrors(page);
    const r = await page.goto(path);
    expect(r.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
  });
}

test('home lists every recipe with calories and protein', async ({ page }) => {
  await page.goto('');
  const fs = require('fs'), path = require('path');
  const data = path.join(__dirname, '..', '..', 'data');
  const slugs = fs.readdirSync(data).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
  for (const s of slugs) await expect(page.locator(`a[href*="${s}/"]`).first(), s).toBeAttached();
  await expect(page.locator('body')).toContainText(/cal/i);
  await expect(page.locator('body')).toContainText(/protein/i);
});
