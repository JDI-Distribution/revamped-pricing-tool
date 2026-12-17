const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try {
  for(const [name,viewport,scale] of [['desktop',{width:1920,height:1080},1],['laptop',{width:1536,height:864},1.25]]) {
   const context=await browser.newContext({viewport,deviceScaleFactor:scale});
   const page=await context.newPage(); const errors=[];let record=null;let saved=null;
   page.on('pageerror',error=>errors.push(error.message));page.on('console',msg=>{if(msg.type()==='error')console.log('Browser console:',msg.text());});
   await context.route('**/server/**',async route=>{
    const request=route.request();const path=new URL(request.url()).pathname;let body=[];
    if(path.endsWith('/auth/me')) body={user:{authenticated:true,domainAllowed:true,appAccessAllowed:true,packagingDatabaseAccessAllowed:true,name:'Distribution QA',email:'qa@example.com'}};
    else if(path.endsWith('/quotes')&&request.method()==='POST') {saved=request.postDataJSON();record={id:'991',quote_name:saved.quote_name,quote_data:JSON.parse(saved.quote_data)};body={id:'991'};}
    else if(path.endsWith('/quotes/991')) body=record;
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   });
   await page.goto('http://127.0.0.1:5174/app/');
   const section=page.locator('#section-palletization');await section.waitFor();
   const metric=async title=>page.evaluate(title=>{const el=[...document.querySelectorAll('div')].find(el=>!el.children.length&&el.textContent.trim()===title&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);if(!el)throw Error('Missing metric '+title);return Number(el.parentElement.lastElementChild.textContent.replace(/[^0-9.-]/g,''));},title);
   const waitMetric = async (title, expected) => page.waitForFunction(({title,expected}) => {
    const el=[...document.querySelectorAll('div')].find(el=>!el.children.length&&el.textContent.trim()===title&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
    return el && Math.abs(Number(el.parentElement.lastElementChild.textContent.replace(/[^0-9.-]/g,''))-expected)<0.02;
   },{title,expected},{timeout:5000});
   const baseCost=await metric('Total Project Cost');const basePrice=await metric('Total Project Price');
   const edit=async(input,value)=>{await input.fill(String(value));await input.press('Tab');};
   await section.getByRole('button',{name:'Add Manual Charge'}).click();
   let charge=section.locator('[data-distribution-charge]').nth(0);
   await charge.getByLabel('Description',{exact:true}).fill('Staging');
   await edit(charge.getByLabel('Fixed Cost ($)',{exact:true}),100);
   await edit(charge.getByLabel('Markup (%)',{exact:true}),20);
   await waitMetric('Total Project Cost',baseCost+100);
   await waitMetric('Total Project Price',basePrice+120);
   await section.getByRole('button',{name:'Add Manual Charge'}).click();
   charge=section.locator('[data-distribution-charge]').nth(1);
   await charge.getByLabel('Description',{exact:true}).fill('Unit handling');
   await charge.getByLabel('Charge Basis',{exact:true}).selectOption('per_unit');
   await charge.getByLabel('Display As',{exact:true}).selectOption('separate');
   await edit(charge.getByLabel('Cost per Finished Unit ($)',{exact:true}),0.02);
   await edit(charge.getByLabel('Markup (%)',{exact:true}),50);
   console.log('Cost check', await metric('Total Project Cost'), baseCost);
   await waitMetric('Total Project Cost',baseCost+232);
   await waitMetric('Total Project Price',basePrice+318);
   assert(await page.getByText('Distribution - Unit handling',{exact:true}).count()>0);
   await charge.getByLabel('Display As',{exact:true}).selectOption('included');
   assert.equal(await page.getByText('Distribution - Unit handling',{exact:true}).count(),0);
   console.log('Cost check', await metric('Total Project Cost'), baseCost);
   await waitMetric('Total Project Cost',baseCost+232);
   await charge.getByLabel('Display As',{exact:true}).selectOption('separate');
   // The whole section collapses without dropping its costs.
   await section.getByRole('button',{name:'Distribution',exact:true}).click();
   assert.equal(await section.locator('[data-distribution-charge]').count(),0);
   console.log('Cost check', await metric('Total Project Cost'), baseCost);
   await waitMetric('Total Project Cost',baseCost+232);
   await section.getByRole('button',{name:'Distribution',exact:true}).click();
   // Confirm draft recovery.
   await page.reload();await section.getByRole('button',{name:'Add Manual Charge'}).waitFor();
   assert.equal(await section.locator('[data-distribution-charge]').count(),2);
   assert.equal(await section.getByLabel('Description',{exact:true}).nth(1).inputValue(),'Unit handling');
   // Save through the real UI into a test-only API and reopen that saved payload.
   await page.getByRole('button',{name:'Save New',exact:true}).first().click();
   await page.getByRole('heading',{name:'Save New Quote',exact:true}).waitFor();
   await page.locator('.fixed.inset-0').filter({has:page.getByRole('heading',{name:'Save New Quote',exact:true})}).getByRole('button',{name:'Save New',exact:true}).click();
   await page.waitForFunction(()=>location.hash.includes('quoteId=991'));
   assert.equal(JSON.parse(saved.quote_data).formData.distributionCharges.length,2);
   await page.evaluate(()=>localStorage.clear());
   await page.goto('http://127.0.0.1:5174/app/#/?quoteId=991');
   await section.getByLabel('Description',{exact:true}).nth(1).waitFor();
   assert.equal(await section.getByLabel('Description',{exact:true}).nth(1).inputValue(),'Unit handling');
   console.log('Cost check', await metric('Total Project Cost'), baseCost);
   await waitMetric('Total Project Cost',baseCost+232);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
   assert.deepEqual(errors,[]);
   await section.scrollIntoViewIfNeeded();await section.screenshot({path:`output/distribution-${name}.png`});
   console.log(JSON.stringify({viewport:name,costDelta:232,sellingDelta:318,displaySwitch:'passed',collapse:'passed',saveReload:'passed',errors}));
   if(name==='desktop') {
    await page.goto('http://127.0.0.1:5174/app/#/quote');
    await page.getByRole('button',{name:/Preview & Export/}).waitFor();
    assert(await page.getByText('Distribution - Unit handling',{exact:false}).count()>0);
    await page.getByRole('button',{name:'.xlsx',exact:true}).click();
    console.log((await page.locator('body').innerText()).slice(-5000));await page.screenshot({path:'output/distribution-export-debug.png'});throw Error('Export diagnostic');
    await page.getByRole('button',{name:/Preview & Export/}).click();
    const download=page.getByRole('button',{name:'Download',exact:true});await download.waitFor();
    const pdfDownload=page.waitForEvent('download');await download.click();
    await (await pdfDownload).saveAs('output/distribution-export.pdf');
    console.log('PDF and XLSX exports generated with Distribution charges.');
   }
   await context.close();
  }
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
