const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function inspect(browser, name, viewport, deviceScaleFactor) {
  const context = await browser.newContext({ viewport, deviceScaleFactor });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/server/**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(route.request().url().includes('/auth/me')
      ? { user: { authenticated: true, domainAllowed: true, appAccessAllowed: true, packagingDatabaseAccessAllowed: true, name: 'Layout Preview' } }
      : { data: [] }),
  }));
  await page.goto('http://127.0.0.1:5173/app/');
  await page.locator('#section-project-info').waitFor();

  const result = await page.evaluate(() => {
    const expectedSidebar = [
      'Project Inputs and Schedule',
      'Purchasing and Materials',
      'Production',
      'Post-Production',
      'Distribution',
      'Additional Costs and Fees',
      'Economics and Summary',
    ];
    const sidebar = document.getElementById('sidebar');
    const labels = sidebar ? [...sidebar.querySelectorAll('button')].map(button => button.textContent.trim().replace(/\s+/g, ' ')) : [];
    const main = document.getElementById('main-sections');
    return {
      sidebarLabels: labels,
      sidebarMatches: expectedSidebar.every((label, index) => labels[index] === label),
      hasProjectSetup: Boolean(document.querySelector('#section-project-info [aria-label="Project Setup"]')),
      purchasingTitle: [...document.querySelectorAll('#section-cpo *')].some(element => element.textContent.trim() === 'Purchasing and Materials'),
      projectSetupInPurchasing: Boolean(document.querySelector('#section-cpo [aria-label="Project Setup"]')),
      packagingMaterials: Boolean(document.querySelector('#section-cpo [aria-label="Packaging Materials"]')),
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      mainWidth: main ? Math.round(main.getBoundingClientRect().width) : 0,
    };
  });

  await page.locator('[aria-label="Project Setup"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `output/review-doc-${name}-project-setup.png` });
  await page.locator('#section-cpo').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `output/review-doc-${name}-purchasing.png` });
  await context.close();
  return { ...result, errors };
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const standard = await inspect(browser, '1920', { width: 1920, height: 1080 }, 1);
  const laptop = await inspect(browser, 'laptop-125', { width: 1536, height: 864 }, 1.25);
  await browser.close();
  console.log(JSON.stringify({ standard, laptop }, null, 2));
  const failures = [standard, laptop].some(result => result.errors.length || !result.sidebarMatches || !result.hasProjectSetup || !result.purchasingTitle || result.projectSetupInPurchasing || !result.packagingMaterials || result.pageOverflow);
  if (failures) process.exitCode = 1;
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
