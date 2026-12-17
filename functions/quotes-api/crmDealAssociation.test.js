const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const {readCrmDeal}=require('./crmDealAssociation');
const response=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>data});
test('validates the actual Deal ID and preserves association fields',async()=>{
  const deal={id:'123',Account_Name:{id:'456'},Contact_Name:{id:'789'},Deal_Name:'Real deal'};
  assert.equal(await readCrmDeal(async url=>{assert.match(url,/\/Deals\/123\?/);return response(200,{data:[deal]});},'https://crm',{},'123'),deal);
});
test('account IDs, missing deals and mismatched responses are rejected',async()=>{
  for(const result of [response(400,{code:'INVALID_DATA'}),response(204),response(200,{data:[]}),response(200,{data:[{id:'456'}]})]){
    await assert.rejects(readCrmDeal(async()=>result,'https://crm',{},'123'),e=>e.code==='CRM_DEAL_INVALID'&&e.status===422);
  }
  await assert.rejects(readCrmDeal(()=>{throw Error('Must not fetch');},'',{},'not-an-id'),e=>e.code==='CRM_DEAL_INVALID');
});
test('permission, temporary and unreadable responses have distinct errors',async()=>{
  for(const [status,code] of [[401,'CRM_DEAL_ACCESS_DENIED'],[403,'CRM_DEAL_ACCESS_DENIED'],[429,'CRM_DEAL_LOOKUP_FAILED'],[503,'CRM_DEAL_LOOKUP_FAILED']]){
    await assert.rejects(readCrmDeal(async()=>response(status), 'https://crm',{},'123'),e=>e.code===code);
  }
  await assert.rejects(readCrmDeal(async()=>{throw Error('network');},'',{},'123'),e=>e.status===502);
  await assert.rejects(readCrmDeal(async()=>({...response(200),json:async()=>{throw Error('bad json');}}),'',{},'123'),e=>e.status===502);
});

const sdkPath=require.resolve('zcatalyst-sdk-node');
require.cache[sdkPath]={id:sdkPath,filename:sdkPath,loaded:true,exports:{initialize:()=>({
  userManagement:()=>({getCurrentUser:async()=>({email_id:'qa@jdidistribution.com'})}),
  connections:()=>({getConnectionCredentials:async()=>({headers:{Authorization:'mock'}})})
})}};
const app=require('./index'),realFetch=global.fetch;
let server;
const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>{global.fetch=realFetch;server.close();});
test('invalid deal stops CRM sync before user lookup or any writes, including legacy fallback',async()=>{
  const base=await ready;
  for(const ids of [{crmDealId:'456',crmAccountId:'456'},{crmAccountId:'456'}]){
    const calls=[];
    global.fetch=async(url,options)=>{calls.push({url,method:options?.method||'GET'});return response(400,{code:'INVALID_DATA',message:'invalid id'});};
    const res=await realFetch(base+'/crm/push-quote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...ids,salesRepresentative:'Justin Jordan',customerName:'Buyer'})});
    assert.equal(res.status,422);
    const body=await res.json();assert.equal(body.code,'CRM_DEAL_INVALID');assert.match(body.error,/Select the actual deal/);
    assert.equal(calls.length,1);assert.equal(calls[0].method,'GET');assert.match(calls[0].url,/\/Deals\/456\?/);
  }
});
