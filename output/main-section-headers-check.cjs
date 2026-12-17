const { chromium } = require('C:/Users/JDID Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({ headless:true, channel:'chrome' });
 try {
  for (const [name,viewport,scale] of [['desktop',{width:1920,height:1080},1],['laptop',{width:1536,height:864},1.25],['mobile',{width:390,height:844},1]]) {
   const context=await browser.newContext({viewport,deviceScaleFactor:scale});
   const page=await context.newPage();
   const errors=[]; page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/server/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(route.request().url().includes('/auth/me')?{user:{authenticated:true,domainAllowed:true,appAccessAllowed:true,packagingDatabaseAccessAllowed:true,name:'Header Review'}}:{data:[]})}));
   await page.goto('http://127.0.0.1:5174/app/');
   const headers=page.locator('[data-main-section-header]');
   await headers.first().waitFor();
   assert.equal(await headers.count(),7);
   const styles=await headers.evaluateAll(elements=>elements.map(el=>{const h=el.querySelector('h2');const cs=getComputedStyle(h);const hs=getComputedStyle(el);return {title:h.textContent,font:cs.fontSize,weight:cs.fontWeight,line:cs.lineHeight,color:cs.color,padding:hs.padding,background:hs.backgroundColor};}));
   assert.deepEqual(styles.map(s=>s.title),['Project Inputs and Schedule','Purchasing and Materials','Production','Post-Production','Distribution','Additional Costs and Fees','Economics and Summary']);
   const {title,...base}=styles[0];
   styles.forEach(({title,...style})=>assert.deepEqual(style,base));
   for(let i=0;i<6;i++) {
    const toggle=headers.nth(i).locator('h2 button');
    await toggle.click(); assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    if(i===1) assert.equal(await page.locator('#section-cpo section').count(),0);
    await toggle.click(); assert.equal(await toggle.getAttribute('aria-expanded'),'true');
   }
   const overlaps=await headers.evaluateAll(elements=>elements.some(el=>{const h=el.querySelector('h2').getBoundingClientRect();return [...el.children].filter(c=>c.tagName!=='H2').some(c=>{const r=c.getBoundingClientRect();return h.right>r.left&&h.left<r.right&&h.bottom>r.top&&h.top<r.bottom;});}));
   assert.equal(overlaps,false);
   if(name!=='mobile') assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
   assert.deepEqual(errors,[]);
   for(let i=0;i<7;i++) {
    await headers.nth(i).evaluate(el=>{el.scrollIntoView({block:'center'});});
    await headers.nth(i).screenshot({path:`output/main-header-${name}-${i}.png`});
   }
   console.log(JSON.stringify({viewport:name,styles,collapse:'passed',overlap:false,errors}));
   await context.close();
  }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
