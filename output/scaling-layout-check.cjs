const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function inspect(browser, name, viewport, deviceScaleFactor) {
  const context = await browser.newContext({ viewport, deviceScaleFactor });
  const page = await context.newPage();
  await page.route('**/server/**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(route.request().url().includes('/auth/me')
      ? { user: { authenticated: true, domainAllowed: true, appAccessAllowed: true, name: 'Layout Preview' } }
      : { data: [] }),
  }));
  await page.goto('http://127.0.0.1:5173/app/');
  await page.locator('#main-sections').waitFor();
  const result = await page.evaluate(() => {
    const rect = id => document.getElementById(id).getBoundingClientRect();
    const sidebar = rect('sidebar');
    const main = rect('main-sections');
    const output = rect('output-window');
    const scale = window.devicePixelRatio;
    return {
      devicePixelRatio: scale,
      css: {
        sidebarWidth: sidebar.width,
        gap: main.left - sidebar.right,
        mainLeft: main.left,
        mainWidth: main.width,
        outputWidth: output.width,
      },
      physical: {
        sidebarWidth: sidebar.width * scale,
        gap: (main.left - sidebar.right) * scale,
        mainLeft: main.left * scale,
        mainWidth: main.width * scale,
        outputWidth: output.width * scale,
      },
    };
  });
  await page.screenshot({ path: `output/layout-${name}.png` });
  if (name === '1920-125') {
    await page.locator('#section-lead-time').scrollIntoViewIfNeeded();
    await page.locator('#section-lead-time').screenshot({ path: 'output/project-info-lead-time-125.png' });
  }
  await context.close();
  return result;
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const standard = await inspect(browser, '1920-100', { width: 1920, height: 1080 }, 1);
  const scaled = await inspect(browser, '1920-125', { width: 1536, height: 864 }, 1.25);
  await browser.close();
  console.log(JSON.stringify({ standard, scaled }, null, 2));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
