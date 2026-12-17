const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const [name, viewport, scale] of [['desktop', { width: 1920, height: 1080 }, 1], ['laptop', { width: 1536, height: 864 }, 1.25]]) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/server/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(route.request().url().includes('/auth/me') ? { user: { authenticated: true, domainAllowed: true, appAccessAllowed: true, packagingDatabaseAccessAllowed: true, name: 'Layout Review' } } : { data: [] }) }));
      await page.goto('https://jdi-pricing-tool-914416811.development.catalystserverless.com/app/index.html');
      const purchasing = page.getByRole('region', { name: 'Purchasing and Materials', exact: true });
      await purchasing.waitFor();
      const expected = ['Packaging Materials', 'Testing', 'Raw Material', 'Inventory Handling', 'Pricing and Samples'];
      const sections = await purchasing.locator('section[aria-label]').evaluateAll(elements => elements.map(element => element.getAttribute('aria-label')));
      assert.deepEqual(sections, expected);
      for (const title of ['Testing', 'Raw Material', 'Inventory Handling']) {
        const section = purchasing.locator(`section[aria-label="${title}"]`);
        const toggle = section.getByRole('button', { name: title, exact: true });
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        assert.equal(await section.getByRole('button', { name: 'Required', exact: true }).count(), 1);
      }
      const tests = purchasing.locator('#section-testing tbody tr');
      const initialCount = await tests.count();
      await purchasing.getByRole('button', { name: 'Add Test', exact: true }).click();
      assert.equal(await tests.count(), initialCount + 1);
      await tests.last().getByTitle('Remove', { exact: true }).click();
      const mainToggle = purchasing.getByRole('button', { name: 'Purchasing and Materials', exact: true });
      await mainToggle.click();
      assert.equal(await purchasing.locator('section').count(), 0);
      await mainToggle.click();
      assert.equal(await purchasing.locator('section[aria-label]').count(), 5);
      const dimensions = await purchasing.locator('section[aria-label]').evaluateAll(elements => elements.map(element => ({ label: element.getAttribute('aria-label'), left: element.getBoundingClientRect().left, width: element.getBoundingClientRect().width })));
      assert(dimensions.every(value => Math.abs(value.left - dimensions[0].left) < 1 && Math.abs(value.width - dimensions[0].width) < 1));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
      assert.deepEqual(errors, []);
      await purchasing.scrollIntoViewIfNeeded();
      await purchasing.screenshot({ path: `output/hosted-purchasing-collapse-${name}.png` });
      console.log(JSON.stringify({ viewport: name, sections, aligned: true, collapseAndEdit: 'passed', pageOverflow: false, errors }));
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
