const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/server/**', route => {
    const body = route.request().url().includes('/auth/me')
      ? { user: { authenticated: true, domainAllowed: true, appAccessAllowed: true, packagingDatabaseAccessAllowed: true, name: 'Layout Preview', email: 'preview@jdidistribution.com' } }
      : { data: [] };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto('http://127.0.0.1:5173/app/');
  await page.locator('#section-cpo').waitFor();
  await page.screenshot({ path: 'output/sections-desktop.png' });
  await page.locator('#section-cpo').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/cpo-desktop.png' });
  const result = await page.evaluate(() => {
    const ids = ['section-project-info', 'section-cpo', 'section-raw-materials', 'section-inventory-handling', 'section-testing', 'section-processes', 'section-packaging-summary', 'section-palletization'];
    return {
      sections: ids.map(id => {
        const element = document.getElementById(id);
        if (!element) return { id, missing: true };
        const style = getComputedStyle(element);
        return { id, border: style.borderTopWidth, radius: style.borderTopLeftRadius, width: Math.round(element.getBoundingClientRect().width) };
      }),
      floatingOutputs: [...document.querySelectorAll('aside, div')].filter(element => {
        const style = getComputedStyle(element);
        return ['fixed', 'sticky'].includes(style.position) && /Outputs|Running Totals|Overage Rate and Raw Material Totals/.test(element.textContent || '');
      }).map(element => element.className),
    };
  });
  await page.locator('#section-raw-materials').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/sections-raw-materials.png' });
  await page.getByText('Production Sample Rate', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#section-cpo').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/cpo-mobile.png' });
  await page.locator('#section-project-info').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/sections-mobile.png' });
  console.log(JSON.stringify({ ...result, errors }, null, 2));
  await browser.close();
  if (errors.length || result.floatingOutputs.length || result.sections.some(section => section.missing || section.border !== '0px')) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
