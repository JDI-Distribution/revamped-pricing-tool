const {chromium}=require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),zlib=require('zlib'),assert=require('node:assert/strict');
const row=JSON.parse(fs.readFileSync('output/crm-owner-error-2026-12-07/link-repair-after.json','utf8'));
const source=JSON.parse(zlib.gunzipSync(Buffer.from(row.quote_data.slice(12),'base64')).toString());
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
const ctx=await browser.newContext({viewport:{width:1920,height:1080}});let writes=[];const searches=[],errors=[];
await ctx.addInitScript(()=>sessionStorage.setItem('jdi_pricing_mode','customer'));
await ctx.route('**/server/**',async r=>{const req=r.request(),u=new URL(req.url());if(req.method()!=='GET')writes.push(u.pathname);
if(u.pathname.endsWith('/auth/me'))return r.fulfill({json:{user:{authenticated:true,name:'QA',email:'qa@example.com',domainAllowed:true,appAccessAllowed:true,packagingDatabaseAccessAllowed:true}}});
if(u.pathname.endsWith('/quotes/777'))return r.fulfill({json:{id:'777',quote_name:row.quote_name,quote_data:source}});
if(u.pathname.endsWith('/crm/search-deals')){searches.push(u);return r.fulfill({json:{data:[{dealId:'123',accountId:'456',contactId:'',dealName:'QA real deal',stage:'Quote Created',accountName:'QA buyer',ownerName:'QA Owner'}]}});}
return r.fulfill({json:{data:[]}});});if(process.env.CRM_QA_ORIGIN){await ctx.route('**/app/',r=>r.fulfill({contentType:'text/html',body:fs.readFileSync('app/dist/index.html','utf8')}));await ctx.route('**/__catalyst/sdk/init.js',r=>r.fulfill({contentType:'application/javascript',body:'/* isolated auth mock */'}));}const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
await p.goto((process.env.CRM_QA_ORIGIN||'http://127.0.0.1:5192')+'/app/#/?quoteId=777');const picker=p.getByRole('button',{name:'Link CRM deal',exact:true});await picker.waitFor();await p.waitForTimeout(400);
const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('jdi_draft_v1')));const before=await draft();assert.equal(before.crmDealId,source.crmDealId);
await p.getByLabel('Deal Name',{exact:true}).fill('Display name only');await p.waitForTimeout(300);assert.equal((await draft()).crmDealId,source.crmDealId);
await p.evaluate(()=>window.scrollTo(0,450));await picker.click();const search=p.getByRole('textbox',{name:'Search CRM deals',exact:true});await search.fill('QA real deal');await p.waitForTimeout(200);assert.equal(searches.length,1);await p.getByRole('dialog',{name:'Choose CRM deal'}).getByRole('button',{name:'Search',exact:true}).click();await p.getByRole('button',{name:/QA real deal/}).click();assert.equal(searches.at(-1).searchParams.get('q'),'QA real deal');assert.ok(!searches.at(-1).searchParams.has('accountId'));await p.waitForTimeout(350);const after=await draft();
assert.equal(after.crmDealId,'123');assert.equal(after.crmAccountId,'456');assert.equal(after.crmContactId,'');assert.equal(after.crmDealName,'QA real deal');
assert.equal(searches[0].searchParams.get('accountId'),source.crmAccountId);
const omit=({crmDealId,crmAccountId,crmContactId,crmDealName,quoteRecord,saveState,...rest})=>rest;assert.deepEqual(omit(after),omit(before));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
await p.screenshot({path:'output/crm-deal-search-customer-desktop.png'});console.log('PASS customer deal picker: distinct IDs, clears stale contact, display text does not relink, all other inputs unchanged, no server writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});


