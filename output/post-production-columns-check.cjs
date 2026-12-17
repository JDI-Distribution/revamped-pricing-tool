const { chromium }=require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('assert/strict');const fs=require('fs');
const url='http://127.0.0.1:5180/app/';
const fixture=JSON.parse(fs.readFileSync('output/post-production-fixture.json','utf8'));
(async()=>{const browser=await chromium.launch({headless:true,channel:'chrome'});try{
 for(const [name,viewport,scale] of [['desktop',{width:1920,height:1080},1],['laptop',{width:1536,height:864},1.25],['mobile',{width:390,height:844},1]]){
  const context=await browser.newContext({viewport,deviceScaleFactor:scale});let record;const errors=[];
  await context.addInitScript(fixture=>{if(!sessionStorage.getItem('seededColumns')){localStorage.setItem('jdi_draft_v1',JSON.stringify(fixture));localStorage.setItem('jdi_section_not_required',JSON.stringify({'section-processes':true}));sessionStorage.setItem('seededColumns','yes');}},fixture);
  await context.route('**/server/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;let body=[];if(path.endsWith('/auth/me'))body={user:{authenticated:true,domainAllowed:true,appAccessAllowed:true,packagingDatabaseAccessAllowed:true,name:'Columns QA'}};else if(path.endsWith('/packaging-costs'))body={data:[{id:'pump-20',itemName:'20 g Pump',category:'Primary Packaging',subcategory:'Pumps',vendor:'QA',landedCostEa:0.035,description:'20 gram pump'}]};else if(path.endsWith('/quotes')&&req.method()==='POST'){const payload=req.postDataJSON();record={id:'775',quote_name:payload.quote_name,quote_data:JSON.parse(payload.quote_data)};body={id:'775'};}else if(path.endsWith('/quotes/775')){if(req.method()==='PUT'){const payload=req.postDataJSON();record={...record,quote_name:payload.quote_name||record.quote_name,quote_data:payload.quote_data?JSON.parse(payload.quote_data):record.quote_data};}body=record;}await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
  const section=page.locator('#section-packaging-summary');const columns=section.locator('[data-packaging-step-id]');await columns.first().waitFor();assert.equal(await columns.count(),3);
  const pump=columns.nth(0),carton=columns.nth(1),shipper=columns.nth(2);
  const multiply=String.fromCharCode(215);
  assert.equal(await pump.getByLabel('Physical action',{exact:true}).inputValue(),'Apply Pump label to 10 g Pump');
  assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),`Apply Security tab to Retail Carton; then Pack 10 ${multiply} 10 g Pump into Retail Carton`);
  assert.equal(await shipper.getByLabel('Physical action',{exact:true}).inputValue(),`Pack 6 ${multiply} Retail Carton into Master Shipper`);
  const dimensions=await columns.evaluateAll(elements=>elements.map(el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width};}));assert(dimensions.every(r=>Math.abs(r.y-dimensions[0].y)<1));assert(dimensions[1].x>=dimensions[0].x+dimensions[0].w);
  const top=section.getByRole('region',{name:'Scroll Post-Production step columns horizontally',exact:true});const body=section.getByRole('region',{name:'Post-Production step columns',exact:true});
  await top.waitFor({state:'visible'});await top.evaluate(el=>{el.scrollLeft=el.scrollWidth;});await page.waitForFunction(()=>{const top=document.querySelector('[aria-label="Scroll Post-Production step columns horizontally"]'),body=document.querySelector('[aria-label="Post-Production step columns"]');return top.scrollLeft>0&&Math.abs(top.scrollLeft-body.scrollLeft)<1;},{},{timeout:5000}).catch(async e=>{console.log(await page.evaluate(()=>[...document.querySelectorAll('[aria-label*=\"Post-Production step columns\"]')].map(x=>({label:x.getAttribute('aria-label'),left:x.scrollLeft,width:x.scrollWidth,client:x.clientWidth}))));throw e;});await body.evaluate(el=>{el.scrollLeft=0;});await page.waitForFunction(()=>document.querySelector('[aria-label="Scroll Post-Production step columns horizontally"]').scrollLeft<=1,{},{timeout:5000}).catch(async e=>{console.log('After reset',await top.evaluate(x=>({left:x.scrollLeft,width:x.scrollWidth,client:x.clientWidth})),await body.evaluate(x=>({left:x.scrollLeft,width:x.scrollWidth,client:x.clientWidth})));throw e;});
  console.log('Scrolling passed',name);
  const edit=async(input,value)=>{await input.click();await input.fill(String(value));await input.press('Enter');};
  await edit(carton.getByLabel('Packing & assembly speed'),8);assert.equal(await pump.locator('[data-packaging-process]').first().getAttribute('data-packaging-process'),'label');assert.equal(await pump.locator('[data-packaging-process=packing]').count(),0);await pump.getByRole('button',{name:'Labor and schedule',exact:true}).click();assert.equal(await pump.getByLabel('Additional handling speed').inputValue(),'12.00');await pump.getByRole('button',{name:'Labor and schedule',exact:true}).click();assert.deepEqual(await pump.getByLabel('Responsible department').locator('option').allTextContents(),['Production','Retail Packaging','Warehouse/Palletization','Custom']);assert.equal(await pump.getByLabel('Responsible department').inputValue(),'Retail Packaging');
  await carton.getByLabel('Physical action',{exact:true}).click();await carton.getByLabel('Physical action',{exact:true}).press('ControlOrMeta+A');await carton.getByLabel('Physical action',{exact:true}).pressSequentially('Keep this custom carton action');assert(await carton.locator('span').filter({hasText:/^Custom$/}).isVisible());
  const matrix=page.locator('[aria-label="Packaging component matrix"]');const row=matrix.locator('tr').filter({has:page.getByRole('rowheader',{name:'Number of Units',exact:true})});
  await edit(row.locator('td').nth(1).locator('input'),12);
  assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),'Keep this custom carton action');
  await matrix.locator('tr').filter({has:page.getByRole('rowheader',{name:'Component',exact:true})}).locator('td').first().getByRole('button').click();
  if(name==='mobile')await page.getByRole('button',{name:/20 g Pump/}).dispatchEvent('click');else await page.getByRole('button',{name:/20 g Pump/}).click();
  assert.equal(await pump.getByLabel('Physical action',{exact:true}).inputValue(),'Apply Pump label to 20 g Pump');
  assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),'Keep this custom carton action');
  if(name!=='mobile'){
  await page.getByRole('button',{name:'Save New',exact:true}).first().click();await page.locator('.fixed.inset-0').filter({has:page.getByRole('heading',{name:'Save New Quote',exact:true})}).getByRole('button',{name:'Save New',exact:true}).click();await page.waitForFunction(()=>location.hash.includes('quoteId=775'));
  assert.equal(record.quote_data.packagingLevels[1].actionDescription,'Keep this custom carton action');
  await page.evaluate(()=>localStorage.clear());await page.goto(url+'#/?quoteId=775');await columns.first().waitFor();
  assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),'Keep this custom carton action');
  } else {await page.reload();await columns.first().waitFor();assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),'Keep this custom carton action');}
  await carton.getByRole('button',{name:'Use auto-generated action',exact:true}).click();assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),`Apply Security tab to Retail Carton; then Pack 12 ${multiply} 20 g Pump into Retail Carton`);
  if(name!=='mobile')await Promise.all([page.waitForResponse(response=>response.url().endsWith('/quotes/775')&&response.request().method()==='PUT'),page.getByRole('button',{name:'Save',exact:true}).first().click()]);
  await page.reload();await columns.first().waitFor();assert.equal(await carton.getByLabel('Physical action',{exact:true}).inputValue(),`Apply Security tab to Retail Carton; then Pack 12 ${multiply} 20 g Pump into Retail Carton`);
  assert.equal(await carton.locator('[data-packaging-process="tab"]').count(),1);assert.equal(await pump.locator('[data-packaging-process="label"]').count(),1);assert.equal(await shipper.locator('[data-packaging-process="label"]').count(),0);
  assert((await section.evaluate(el=>el.scrollWidth-el.clientWidth))<=1);if(name!=='mobile')assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  assert.deepEqual(errors,[]);
  await body.evaluate(el=>{el.scrollLeft=0;});await section.evaluate(el=>{el.scrollIntoView({block:'start'});window.scrollBy(0,-100);});await section.screenshot({path:`output/post-production-columns-${name}.png`});
  console.log(JSON.stringify({viewport:name,columns:3,sideBySide:true,scrollSync:true,contextNames:true,manualOverridePreserved:true,resetToAuto:true,saveReload:true,isolatedRates:true,errors}));await context.close();
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
