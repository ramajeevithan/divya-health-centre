// Playwright config for the Divya Health Centre parity suite.
// BASE_URL env var selects the site under test (default: local static server).
const { defineConfig } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8901';

module.exports = defineConfig({
  testDir: './tests',
  globalSetup: './support/global-setup.js',
  // React apps are compiled in-browser by Babel standalone; allow generous time.
  timeout: 90000,
  expect: { timeout: 10000 },
  workers: 2,
  use: {
    baseURL: BASE_URL,
    headless: true,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  reporter: [['list'], ['json', { outputFile: 'results.json' }]],
});
