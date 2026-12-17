const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('functions/quotes-api/index.js','utf8');
const normalizer=source.slice(source.indexOf('const normalizeCatalystUser ='),source.indexOf('const getSignedInCatalystUser ='));
const middleware=source.slice(source.indexOf('const requireJdiUser ='),source.indexOf('app.get("/crm/quote-pdf",'));
async function check(appUsers,packagingUsers,email,pricing,packaging){
 const context={JDI_EMAIL_DOMAIN:'@jdidistribution.com',APP_ACCESS_EMAILS:appUsers,PACKAGING_DB_ACCESS_EMAILS:packagingUsers,cleanBasicText:v=>String(v||'').trim()};vm.createContext(context);
 vm.runInContext(normalizer+'\nthis.user=normalizeCatalystUser('+JSON.stringify({email_id:email})+');',context);
 assert.equal(context.user.appAccessAllowed,pricing);assert.equal(context.user.packagingDatabaseAccessAllowed,packaging);
 context.getSignedInCatalystUser=async()=>context.user;vm.runInContext(middleware+'\nthis.guard=requireJdiUser;',context);
 for(const path of ['/quotes','/quotes/123','/crm/quote-status','/packaging-costs','/packaging-costs/audit']){
 let status=200,passed=false;const response={status(n){status=n;return this},json(){return this}};
 await context.guard({path},response,()=>{passed=true});
 const allowed=path.startsWith('/packaging-costs')?packaging:pricing;assert.equal(passed,allowed,path);assert.equal(status,allowed?200:403,path);
 }
}
(async()=>{await check([],['buyer@jdidistribution.com'],'buyer@jdidistribution.com',false,true);await check(['sales@jdidistribution.com'],['buyer@jdidistribution.com'],'buyer@jdidistribution.com',false,true);await check(['sales@jdidistribution.com'],['buyer@jdidistribution.com'],'sales@jdidistribution.com',true,true);await check([],['buyer@jdidistribution.com'],'buyer@example.com',false,false);console.log('PASS: packaging-only, pricing, and wrong-domain accounts; quote/CRM routes denied for packaging-only accounts.');})().catch(e=>{console.error(e);process.exitCode=1});
