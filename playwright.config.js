// End-to-end checks, run against the built site served from this folder.
// The site lives under /recipes/ on GitHub Pages, so the server serves this
// repo at http://localhost:4173/recipes/ the same way.
const { defineConfig, devices } = require('@playwright/test');

// Software WebGL, so the 3D kitchen runs on a CI machine with no GPU.
const gl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 6_000 },
  retries: 0,
  workers: process.env.CI ? 3 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['github']] : 'list',
  use: {
    baseURL: 'http://localhost:4173/recipes/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node tests/serve.js',
    url: 'http://localhost:4173/recipes/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 860 }, launchOptions: { args: gl } } },
    { name: 'android', use: { ...devices['Pixel 7'], launchOptions: { args: gl } } },
    { name: 'android-small', use: { ...devices['Galaxy S9+'], viewport: { width: 360, height: 780 }, launchOptions: { args: gl } } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
  ],
});
