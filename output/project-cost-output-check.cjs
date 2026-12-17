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
      ? { user: { authenticated: true, domainAllowed: true, appAccessAllowed: true, packagingDatabaseAccessAllowed: true, name: 'Output Preview' } }
      : { data: [] }),
  }));
  await page.goto('http://127.0.0.1:5173/app/');
  const output = page.locator('#output-window');
  await output.getByText('Project Cost Summary', { exact: true }).waitFor();

  const readSummaryValues = () => page.evaluate(() => {
    const output = document.getElementById('output-window');
    const totalCells = output ? [...output.querySelectorAll('tbody tr')].at(-1)?.querySelectorAll('td') : [];
    const economics = output ? [...output.querySelectorAll('[class*="uppercase"]')]
      .map(label => ({ label: label.textContent?.trim(), value: label.nextElementSibling?.textContent?.trim() })) : [];
    const economicValue = label => economics.find(item => item.label === label)?.value || '';
    return {
      projectUnits: totalCells?.[1]?.textContent?.trim() || '',
      unit: totalCells?.[2]?.textContent?.trim() || '',
      totalCost: totalCells?.[3]?.textContent?.trim() || '',
      costPpu: totalCells?.[4]?.textContent?.trim() || '',
      projectPrice: economicValue('TOTAL PROJECT PRICE'),
    };
  });
  const initialValues = await readSummaryValues();
  const levelButtons = output.getByRole('group', { name: 'View PPU by packaging level' }).getByRole('button');
  const levelCount = await levelButtons.count();
  if (levelCount > 1) {
    await levelButtons.nth(levelCount - 1).click();
    await page.waitForTimeout(250);
  }
  const switchedValues = await readSummaryValues();

  const before = await page.evaluate(() => {
    const output = document.getElementById('output-window');
    const main = document.getElementById('main-sections');
    const summary = output?.querySelector('table');
    return {
      summaryInOutput: Boolean(summary),
      summaryInMain: main ? [...main.querySelectorAll('span')].some(element => element.textContent?.trim() === 'Project Cost Summary' && element.getClientRects().length > 0) : false,
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      summaryOverflow: summary ? summary.scrollWidth > summary.parentElement.clientWidth : false,
      summaryHeaders: summary ? [...summary.querySelectorAll('thead th')].map(cell => cell.textContent.trim()) : [],
      hasEconomics: Boolean(output?.textContent.includes('Project Economics')),
      ppuLevelCount: output?.querySelectorAll('[aria-label="View PPU by packaging level"] button').length || 0,
      ppuLevelStates: output ? [...output.querySelectorAll('[aria-label="View PPU by packaging level"] button')].map(button => ({
        label: button.textContent.trim(),
        pressed: button.getAttribute('aria-pressed'),
        className: button.className,
        style: button.getAttribute('style'),
        background: getComputedStyle(button).backgroundColor,
      })) : [],
      outputWidth: output ? Math.round(output.getBoundingClientRect().width) : 0,
      mainWidth: main ? Math.round(main.getBoundingClientRect().width) : 0,
      outputLeft: output ? Math.round(output.getBoundingClientRect().left) : 0,
      mainRight: main ? Math.round(main.getBoundingClientRect().right) : 0,
    };
  });

  await page.screenshot({ path: `output/project-cost-output-${name}.png` });
  await page.evaluate(() => window.scrollTo(0, 1600));
  await page.waitForTimeout(100);
  const stickyTop = await output.locator(':scope > div').evaluate(element => Math.round(element.getBoundingClientRect().top));
  await context.close();
  return { ...before, initialValues, switchedValues, stickyTop, errors };
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const standard = await inspect(browser, '1920', { width: 1920, height: 1080 }, 1);
  const laptop = await inspect(browser, 'laptop-125', { width: 1536, height: 864 }, 1.25);
  await browser.close();
  console.log(JSON.stringify({ standard, laptop }, null, 2));
  const headers = ['Line Item', 'Project Units', 'Unit', 'Total Cost', 'Cost PPU'];
  const failed = [standard, laptop].some(result => result.errors.length || !result.summaryInOutput || result.summaryInMain || result.pageOverflow || result.summaryOverflow || !result.hasEconomics || result.ppuLevelCount < 2 || result.initialValues.totalCost !== result.switchedValues.totalCost || result.initialValues.projectPrice !== result.switchedValues.projectPrice || result.initialValues.projectUnits === result.switchedValues.projectUnits || result.initialValues.unit === result.switchedValues.unit || result.initialValues.costPpu === result.switchedValues.costPpu || headers.some((header, index) => result.summaryHeaders[index] !== header) || result.outputLeft < result.mainRight || result.stickyTop < 60);
  if (failed) process.exitCode = 1;
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
