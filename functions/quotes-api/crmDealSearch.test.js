const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const sdkPath=require.resolve('zcatalyst-sdk-node');
require.cache[sdkPath]={id:sdkPath,filename:sdkPath,loaded:true,exports:{initialize:()=>({userManagement:()=>({getCurrentUser:async()=>({email_id:'qa@jdidistribution.com',first_name:'QA'})}),connections:()=>({getConnectionCredentials:async()=>({headers:{Authorization:'mock'}})})})}};
const app=require('./index'),realFetch=global.fetch;let server;
const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>{global.fetch=realFetch;server.close();});
const response=(status,body)=>({ok:status>=200&&status<300,status,text:async()=>body?JSON.stringify(body):'',json:async()=>body});
test('explicit deal search ignores old account filters, escapes search text, and returns separate IDs',async()=>{
 const calls=[];global.fetch=async url=>{calls.push(url);return response(200,{data:[{id:'22',Deal_Name:'New deal',Account_Name:{id:'33',name:'New buyer'},Contact_Name:{id:'44',name:'Person'},Owner:{name:'Rep'}}],info:{more_records:true}});};
 const base=await ready,term='Salt & Sugar (2027)';const res=await realFetch(base+'/crm/search-deals?accountId=11&contactId=12&q='+encodeURIComponent(term));const body=await res.json();
 assert.equal(res.status,200);assert.equal(calls.length,1);assert.equal(new URL(calls[0]).searchParams.get('word'),term);assert.match(calls[0],/v8\/Deals\/search/);assert.equal(body.data[0].dealId,'22');assert.equal(body.data[0].accountId,'33');assert.equal(body.data[0].contactId,'44');assert.equal(body.more,true);
});
test('short search does not fetch; empty matches and CRM errors remain clear',async()=>{
 const base=await ready;let calls=0;global.fetch=async()=>{calls++;return response(204);};
 let res=await realFetch(base+'/crm/search-deals?q=a');assert.equal(res.status,400);assert.equal(calls,0);
 res=await realFetch(base+'/crm/search-deals?q=missing');assert.deepEqual((await res.json()).data,[]);
 global.fetch=async()=>response(403,{message:'CRM permissions denied'});res=await realFetch(base+'/crm/search-deals?q=denied');assert.equal(res.status,403);assert.equal((await res.json()).error,'CRM permissions denied');
});
test('existing CRM Quote is updated under the newly selected deal, without creating a duplicate',async()=>{
 const base=await ready,calls=[];global.fetch=async(url,options={})=>{const path=new URL(url).pathname,method=options.method||'GET';calls.push({path,method,body:options.body?JSON.parse(options.body):null});
   if(path.endsWith('/Deals/22')&&method==='GET')return response(200,{data:[{id:'22',Deal_Name:'New deal',Stage:'Quote Created',Account_Name:{id:'33'},Contact_Name:{id:'44'}}]});
   if(path.endsWith('/Quotes/99')&&method==='GET')return response(200,{data:[{id:'99',Subject:'Existing quote',Quote_Number:'Q-99',Deal_Name:{id:'11'}}]});
   if(path.endsWith('/Deals/22/Quotes'))return response(200,{data:[{id:'99'}]});
   if(method==='PUT')return response(200,{data:[{status:'success',details:{id:'99'}}]});
   throw Error('Unexpected CRM request: '+method+' '+path);
 };
 const res=await realFetch(base+'/crm/push-quote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({crmDealId:'22',crmAccountId:'33',crmContactId:'44',crmQuoteId:'99',quoteId:'777',quoteName:'Existing quote',customerName:'Buyer',crmProductId:'55',totalRevenue:32.5,ourCost:26,approvalStatus:'Draft',approvalByCrmUserId:'66'})});
 const body=await res.json();assert.equal(res.status,200);assert.equal(body.operation,'updated');assert.equal(body.quoteId,'99');const update=calls.find(c=>c.path==='/crm/v2/Quotes/99'&&c.method==='PUT');assert.deepEqual(update.body.data[0].Deal_Name,{id:'22'});assert.deepEqual(update.body.data[0].Account_Name,{id:'33'});assert.ok(!calls.some(c=>c.method==='POST'));assert.ok(!calls.some(c=>c.path.includes('/Deals/11')));
});
