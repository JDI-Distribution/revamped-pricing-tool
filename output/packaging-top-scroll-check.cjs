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
      ? { user: { authenticated: true, domainAllowed: true, appAccessAllowed: true, packagingDatabaseAccessAllowed: true, name: 'Matrix Preview' } }
      : { data: [] }),
  }));
  await page.goto('http://127.0.0.1:5174/app/');
  const matrix = page.locator('[aria-label="Packaging component matrix"]');
  await matrix.waitFor();

  const section = page.locator('[aria-label="Packaging Materials"]');
  const add = section.getByRole('button', { name: 'Add Packaging Component' });
  while (await matrix.locator('thead th').count() < 5) await add.click();

  const top = matrix.getByRole('region', { name: 'Scroll packaging steps horizontally' });
  const body = matrix.locator('table').locator('..');
  await top.waitFor({ state: 'visible' });
  const measure = () => matrix.evaluate(element => {
    const top = element.querySelector('[role=region]');
    const body = element.querySelector('table').parentElement;
    return { top: top.scrollLeft, body: body.scrollLeft, topMax: top.scrollWidth - top.clientWidth, bodyMax: body.scrollWidth - body.clientWidth };
  });
  await top.evaluate(element => { element.scrollLeft = element.scrollWidth; });
  await page.waitForFunction(() => {
    const top = document.querySelector('[aria-label="Scroll packaging steps horizontally"]');
    const body = document.querySelector('[aria-label="Packaging component matrix"] table').parentElement;
    return top.scrollLeft > 0 && Math.abs(top.scrollLeft - body.scrollLeft) <= 1;
  });
  const topToBody = await measure();
  await body.evaluate(element => { element.scrollLeft = 0; });
  await page.waitForFunction(() => document.querySelector('[aria-label="Scroll packaging steps horizontally"]').scrollLeft === 0);
  const bodyToTop = await measure();
  await add.click();
  await page.waitForFunction(previous => {
    const top = document.querySelector('[aria-label="Scroll packaging steps horizontally"]');
    return top.scrollWidth - top.clientWidth > previous;
  }, topToBody.topMax);
  const afterAdd = await measure();
  await matrix.getByRole('button', { name: 'Remove component', exact: true }).last().click();
  await page.waitForFunction(previous => {
    const top = document.querySelector('[aria-label="Scroll packaging steps horizontally"]');
    return top.scrollWidth - top.clientWidth < previous;
  }, afterAdd.topMax);
  const afterRemove = await measure();
  while (await matrix.locator('thead th').count() > 2) await matrix.getByRole('button', { name: 'Remove component', exact: true }).last().click();
  await top.waitFor({ state: 'hidden' });
  while (await matrix.locator('thead th').count() < 5) await add.click();
  await top.waitFor({ state: 'visible' });
  await page.setViewportSize({ width: viewport.width - 160, height: viewport.height });
  await page.waitForFunction(() => {
    const top = document.querySelector('[aria-label="Scroll packaging steps horizontally"]');
    const body = document.querySelector('[aria-label="Packaging component matrix"] table').parentElement;
    return Math.abs((top.scrollWidth - top.clientWidth) - (body.scrollWidth - body.clientWidth)) <= 1;
  });
  const afterResize = await measure();
  await page.setViewportSize(viewport);
  const syncPassed = [topToBody, bodyToTop, afterAdd, afterRemove, afterResize].every(value => Math.abs(value.topMax - value.bodyMax) <= 1 && Math.abs(value.top - value.body) <= 1);
  const result = await page.evaluate(() => {
    const section = document.querySelector('[aria-label="Packaging Materials"]');
    const matrix = document.querySelector('[aria-label="Packaging component matrix"]');
    const scroller = matrix?.querySelector('table')?.parentElement;
    const labels = matrix ? [...matrix.querySelectorAll('tbody th')].map(cell => cell.textContent.trim()) : [];
    const addButton = section ? [...section.querySelectorAll('button')].find(button => button.textContent.includes('Add Packaging Component')) : null;
    const editableFlag = section ? [...section.querySelectorAll('span')].find(span => span.textContent.trim() === 'Editable') : null;
    const buttonRect = addButton?.getBoundingClientRect();
    const flagRect = editableFlag?.getBoundingClientRect();
    const matrixRect = matrix?.getBoundingClientRect();
    return {
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      matrixInternalOverflow: scroller ? scroller.scrollWidth > scroller.clientWidth : false,
      componentCount: matrix ? matrix.querySelectorAll('thead th').length - 1 : 0,
      labels,
      inputLabelsHighlighted: [...matrix.querySelectorAll('tbody tr')].every(row => {
        const editable = !!row.querySelector('input, select, button');
        return row.querySelector('th').classList.contains('bg-red-50') === editable;
      }),
      hasLegacyPanel: document.body.textContent.includes('Selected Component Details'),
      moveLeftButtons: matrix ? matrix.querySelectorAll('[title="Move component left"]').length : 0,
      removeButtons: matrix ? matrix.querySelectorAll('[title="Remove component"]').length : 0,
      addInsideMatrix: Boolean(matrix && addButton && matrix.contains(addButton)),
      addAboveMatrix: Boolean(buttonRect && matrixRect && buttonRect.bottom <= matrixRect.top),
      addSharesFlagRow: Boolean(buttonRect && flagRect && Math.abs((buttonRect.top + buttonRect.height / 2) - (flagRect.top + flagRect.height / 2)) < 3),
    };
  });

  await section.scrollIntoViewIfNeeded();
  await section.screenshot({ path: `output/packaging-top-scroll-${name}.png` });
  await context.close();
  return { ...result, syncPassed, topToBody, bodyToTop, afterAdd, afterRemove, errors };
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const standard = await inspect(browser, '1920', { width: 1920, height: 1080 }, 1);
  const laptop = await inspect(browser, 'laptop-125', { width: 1536, height: 864 }, 1.25);
  await browser.close();
  console.log(JSON.stringify({ standard, laptop }, null, 2));
  const expected = ['Category', 'Subcategory', 'Component', 'Vendor', 'MOQ', 'Journey Stage', 'Department', 'Number of Units', 'Required Qty', 'PKG Costing', 'Extended Cost', 'Component Weight', 'Components', 'Label Type', 'Label Component', 'Label Cost / Unit', 'Tab Component', 'Tab Cost / Unit'];
  const failed = [standard, laptop].some(result => !result.syncPassed || !result.inputLabelsHighlighted || result.errors.length || result.pageOverflow || result.componentCount !== 4 || result.hasLegacyPanel || result.moveLeftButtons !== 4 || result.removeButtons !== 4 || result.addInsideMatrix || !result.addAboveMatrix || !result.addSharesFlagRow || expected.some((label, index) => result.labels[index] !== label));
  if (failed) process.exitCode = 1;
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
