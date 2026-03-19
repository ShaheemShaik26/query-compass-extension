// Basic Playwright scaffolding to run a browser and load the extension.
// Note: Playwright must be installed; running this will launch a browser and load the extension directory.

const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const extensionPath = path.resolve(__dirname, '..', '..');
  const userDataDir = path.join(extensionPath, '.tmp-user-data');
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  });
  const page = await context.newPage();
  await page.goto('https://www.google.com/search?q=greek+mythology');
  // Wait a bit for content script to inject
  await page.waitForTimeout(3000);
  console.log('Integration run complete — visually verify the Query Compass UI appears.');
  await context.close();
})();
