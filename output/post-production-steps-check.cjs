const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const local = 'http://127.0.0.1:5180/app/';
const metrics = async page => page.evaluate(() => Object.fromEntries(['Total Project Cost','Total Project Price','Cost PPU'].map(title => {
 const element=[...document.querySelectorAll('div')].find(el=>!el.children.length&&el.textContent.trim()===title&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
 return [title, element?.parentElement.lastElementChild.textContent];
})));
const mockApi = async(context,state) => context.route('**/server/**',async route=>{
 const req=route.request();const path=new URL(req.url()).pathname;let result=[];
 if(path.endsWith('/auth/me')) result={user:{authenticated:true,domainAllowed:true,appAccessAllowed:true,packagingDatabaseAccessAllowed:true,name:'Step QA'}};
 else if(path.endsWith('/quotes')&&req.method()==='POST') {const payload=req.postDataJSON();state.saved={id:'774',quote_name:payload.quote_name,quote_data:JSON.parse(payload.quote_data)};result={id:'774'};}
 else if(path.endsWith('/quotes/774')) result=state.saved;
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try {
  let fixture;
  for(const [name,viewport,scale] of [['desktop',{width:1920,height:1080},1],['laptop',{width:1536,height:864},1.25],['mobile',{width:390,height:844},1]]) {
   const context=await browser.newContext({viewport,deviceScaleFactor:scale});const state={};await mockApi(context,state);
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(local);await page.getByRole('tablist',{name:'Packaging steps'}).waitFor();
   if(!fixture) fixture=await page.evaluate(()=>{
    const draft=JSON.parse(localStorage.getItem('jdi_draft_v1'));
    const base=draft.packagingLevels[0];
    draft.packagingLevels=[
     {...base,id:'pump',customLevelName:'10 g Pump',packagingType:'10 g Pump',units:1000,unitsRefId:undefined,cpoRequiredQty:1000,journeyRole:'unit',department:'Primary Packaging',fillRatePerMin:12,labelsSelected:true,labelEnabled:true,decorationMethod:'applied_label',labelTypeName:'Pump label',labelApplyRate:20,tabsEnabled:false},
     {...base,id:'carton',customLevelName:'Retail Carton',packagingType:'Retail Carton',units:10,unitsRefId:'pump',cpoRequiredQty:100,journeyRole:'carton',department:'Secondary Packout',fillRatePerMin:6,labelsSelected:false,labelEnabled:false,decorationMethod:'none',labelApplyRate:0,tabsEnabled:true,tabTypeName:'Security tab',tabApplyRate:15},
     {...base,id:'shipper',customLevelName:'Master Shipper',packagingType:'Master Shipper',units:6,unitsRefId:'carton',cpoRequiredQty:17,journeyRole:'master_shipper',department:'Warehouse/Palletization',fillRatePerMin:3,labelsSelected:false,labelEnabled:false,decorationMethod:'none',labelApplyRate:0,tabsEnabled:false},
    ];
    draft.formData.ppuDenominator='1000';draft.selectedPpuLevelId='pump';draft.moqRows=[];draft.coPackingProcesses=[];draft.saveState={};draft.projectType='standard';draft.whatIfPpus={};
    return draft;
   });
   await page.addInitScript(()=>{const pending=sessionStorage.getItem('postProductionSeed');if(pending){localStorage.setItem('jdi_draft_v1',pending);localStorage.setItem('jdi_section_not_required',JSON.stringify({'section-processes':true}));sessionStorage.removeItem('postProductionSeed');}});
   await page.evaluate(fixture=>sessionStorage.setItem('postProductionSeed',JSON.stringify(fixture)),fixture);
   await page.reload();const section=page.locator('#section-packaging-summary');
   const tablist=section.getByRole('tablist',{name:'Packaging steps'});await tablist.waitFor();
   const before=await metrics(page);
   const panel=section.getByRole('tabpanel');
   assert.equal(await panel.getAttribute('data-packaging-step-id'),'pump');
   assert.equal(await panel.locator('[data-packaging-process]').count(),2);
   assert.equal(await panel.getByText('Pump label',{exact:true}).count(),1);
   assert.equal(await panel.getByLabel('Filling & packing speed').inputValue(),'12.00');
   await tablist.getByRole('tab').nth(1).click();
   assert.equal(await panel.getAttribute('data-packaging-step-id'),'carton');
   assert.equal(await panel.locator('[data-packaging-process]').count(),2);
   assert.equal(await panel.locator('[data-packaging-process="label"]').count(),0);
   assert.equal(await panel.getByText('Security tab',{exact:true}).count(),1);
   assert.equal(await panel.getByLabel('Packing & assembly speed').inputValue(),'6.00');
   assert.deepEqual(await metrics(page),before);
   await panel.getByLabel('Physical action',{exact:true}).fill('Pack 10 pumps into a retail carton');
   await panel.getByLabel('Packing & assembly speed').click();await panel.getByLabel('Packing & assembly speed').fill('8');await panel.getByLabel('Packing & assembly speed').press('Enter');console.log('Edited rate',await page.evaluate(()=>JSON.parse(localStorage.getItem('jdi_draft_v1')).packagingLevels.map(x=>({id:x.id,rate:x.fillRatePerMin}))));
   await panel.getByLabel('Responsible department').selectOption('Quality');
   await panel.getByRole('button',{name:'Labor and schedule',exact:true}).click();
   await panel.getByLabel('Wage rate').click();await panel.getByLabel('Wage rate').fill('32');await panel.getByLabel('Wage rate').press('Enter');
   await panel.getByRole('button',{name:'Calculation details',exact:true}).click();
   assert.equal(await panel.getByText('Cost before manual charges',{exact:true}).count(),1);
   await tablist.getByRole('tab').nth(0).click();
   assert.equal(await panel.getByLabel('Filling & packing speed').inputValue(),'12.00');
   await tablist.getByRole('tab').nth(0).press('ArrowRight');
   assert.equal(await panel.getAttribute('data-packaging-step-id'),'carton');
   assert.equal(await panel.getByLabel('Packing & assembly speed').inputValue(),'8.00');
   assert.equal(await panel.getByLabel('Physical action').inputValue(),'Pack 10 pumps into a retail carton');
   await panel.getByRole('button',{name:'Next packaging step'}).click();
   assert.equal(await panel.getAttribute('data-packaging-step-id'),'shipper');
   assert.equal(await panel.locator('[data-packaging-process]').count(),1);
   await panel.getByLabel('Packing & assembly speed').click();await panel.getByLabel('Packing & assembly speed').fill('0');await panel.getByLabel('Packing & assembly speed').press('Enter');
   assert(await panel.getByText(/Step waste still applies/).isVisible());
   const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('jdi_draft_v1')));
   assert.equal(stored.packagingLevels[0].fillRatePerMin,12);assert.equal(stored.packagingLevels[1].fillRatePerMin,8);assert.equal(stored.packagingLevels[1].department,'Quality');assert.equal(stored.packagingLevels[1].wageRate,32);assert.equal(stored.packagingLevels[2].fillRatePerMin,0);
   await page.reload();await tablist.waitFor();await tablist.getByRole('tab').nth(1).click();
   assert.equal(await panel.getByLabel('Packing & assembly speed').inputValue(),'8.00');
   if(name==='desktop') {
    await page.getByRole('button',{name:'Save New',exact:true}).first().click();
    await page.locator('.fixed.inset-0').filter({has:page.getByRole('heading',{name:'Save New Quote',exact:true})}).getByRole('button',{name:'Save New',exact:true}).click();
    await page.waitForFunction(()=>location.hash.includes('quoteId=774'));
    assert.equal(state.saved.quote_data.packagingLevels[1].fillRatePerMin,8);
    await page.evaluate(()=>localStorage.clear());await page.goto(local+'#/?quoteId=774');await tablist.waitFor();await tablist.getByRole('tab').nth(1).click();
    assert.equal(await panel.getByLabel('Physical action').inputValue(),'Pack 10 pumps into a retail carton');
   }
   // Narrow screenshots also verify that the workspace itself does not force horizontal scrolling.
   const bounds=await section.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));assert(bounds.scroll<=bounds.width+1);
   if(name!=='mobile') assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
   assert.deepEqual(errors,[]);
   await section.evaluate(el=>{el.scrollIntoView({block:'start'});window.scrollBy(0,-100);});
   await section.screenshot({path:`output/post-production-steps-${name}.png`});
   console.log(JSON.stringify({viewport:name,selectionDoesNotChangeTotals:true,perStepEdits:true,labelAndTabAssociation:true,keyboard:true,zeroSpeedWaste:true,reload:true,save:name==='desktop'?'passed':'covered on desktop',overflow:false,errors,before}));
   await context.close();
  }
  fs.writeFileSync('output/post-production-fixture.json',JSON.stringify(fixture));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
