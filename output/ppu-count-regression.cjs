const {chromium}=require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),assert=require('node:assert/strict');
const fixture=JSON.parse(fs.readFileSync('output/post-production-fixture.json'));
fixture.formData.ppuDenominator='1000';fixture.packagingLevels=fixture.packagingLevels.slice(0,2);
Object.assign(fixture.packagingLevels[0],{units:1000,cpoRequiredQty:1000,customLevelName:'Individual Units'});
Object.assign(fixture.packagingLevels[1],{units:10,unitsRefId:fixture.packagingLevels[0].id,cpoRequiredQty:100,customLevelName:'Cases'});
fixture.selectedPpuLevelId=fixture.packagingLevels[0].id;
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{for(const width of [1536,390]){
 const ctx=await browser.newContext({viewport:{width,height:1000}});await ctx.addInitScript(f=>{if(!sessionStorage.getItem('ppuCountQA')){localStorage.setItem('jdi_draft_v1',JSON.stringify(f));localStorage.setItem('jdi_section_not_required','{}');sessionStorage.setItem('ppuCountQA','1')}},fixture);
 await ctx.route('**/server/**',r=>r.fulfill({json:r.request().url().includes('/auth/me')?{user:{authenticated:true,domainAllowed:true,appAccessAllowed:true,packagingDatabaseAccessAllowed:true}}:[]}));
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.PPU_QA_URL||'http://127.0.0.1:5182/app/');
 const table=page.getByRole('table',{name:'Project cost summary',exact:true});await table.waitFor();
 const cells=name=>table.getByRole('row').filter({has:page.getByText(name,{exact:true})}).getByRole('cell').allTextContents();
 const verify=async()=>{assert.equal((await cells('Individual Units'))[1],'1,000');assert.equal((await cells('Cases'))[1],'100')};await verify();
 // Reproduce a quote with an independently overridden pricing denominator.
 const samples=page.getByRole('region',{name:'Pricing and Samples',exact:true});await samples.getByRole('button',{name:'Use Manual',exact:true}).click();
 const input=samples.getByText('PPU Denominator',{exact:true}).locator('..').locator('input');await input.fill('100');await input.press('Tab');await verify();
 const baseline=await cells('Totals');const saved=await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('jdi_draft_v1'));return {levels:d.packagingLevels,form:d.formData}});
 const group=page.getByRole('group',{name:'View PPU by packaging level'});
 for(const level of ['Cases','Individual Units','Cases']){await group.getByRole('button',{name:level,exact:true}).click();await verify();assert.equal((await cells('Totals'))[3],baseline[3]);}
 const unitPpu=(await cells('Individual Units'))[4];await group.getByRole('button',{name:'Individual Units',exact:true}).click();const money=s=>Number(s.replace(/[$,]/g,''));assert(Math.abs(money(unitPpu)-money((await cells('Individual Units'))[4])*10)<.06);
 await page.waitForTimeout(200);assert.deepEqual(await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('jdi_draft_v1'));return {levels:d.packagingLevels,form:d.formData}}),saved);
 await table.scrollIntoViewIfNeeded();await page.screenshot({path:`output/ppu-count-${width}.png`});assert.deepEqual(errors,[]);console.log(`PASS ${width}px: 1,000 units / 100 cases with denominator 100; repeated view changes preserve counts, source data and cost, while PPU scales correctly.`);await ctx.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
