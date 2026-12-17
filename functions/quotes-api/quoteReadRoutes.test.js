const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const sdkPath=require.resolve('zcatalyst-sdk-node');
let signedIn=true,fail=false,queries=[];
const rows=[{Quotes:{ROWID:'56569000000131005',quote_name:'Saved',quote_data:'{"kind":"bulk","bulkWorksheet":{"lines":[]}}'}},{Quotes:{ROWID:'56569000000131004',quote_name:'Broken',quote_data:'bad'}}];
require.cache[sdkPath]={id:sdkPath,filename:sdkPath,loaded:true,exports:{initialize:()=>({userManagement:()=>({getCurrentUser:async()=>signedIn?{email_id:'audit@jdidistribution.com',first_name:'Audit'}:null}),zcql:()=>({executeZCQLQuery:async sql=>{queries.push(sql);if(fail)throw new Error('You have exhausted the free tier allowance for Datastore - Fetch.');return rows;}})})}};
const app=require('./index');
let server;
const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>server.close());
test('authenticated paged route gets snapshots with one SELECT; legacy names and access control still work',async()=>{
  const base=await ready;queries=[];let response=await fetch(base+'/quotes?includeData=1&limit=50');assert.equal(response.status,200);let body=await response.json();assert.equal(body.items.length,2);assert.equal(body.nextCursor,null);assert.equal(body.items[0].quote_data.kind,'bulk');assert.ok(body.items[1].quote_data_error);assert.equal(queries.length,1);
  response=await fetch(base+'/quotes');body=await response.json();assert.ok(Array.isArray(body));assert.equal(body[0].quote_name,'Saved');assert.ok(!('quote_data' in body[0]));
  let count=queries.length;response=await fetch(base+'/bulk-products');assert.equal(response.status,404);response=await fetch(base+'/bulk-products/old',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(response.status,404);assert.equal(queries.length,count);
  const before=queries.length;signedIn=false;response=await fetch(base+'/quotes?includeData=1');assert.equal(response.status,401);assert.equal(queries.length,before);signedIn=true;
  response=await fetch(base+'/quotes?includeData=1&after=oops');assert.equal(response.status,400);assert.equal(queries.length,before);
  fail=true;response=await fetch(base+'/quotes?includeData=1');assert.equal(response.status,503);assert.equal(response.headers.get('retry-after'),'300');assert.equal((await response.json()).code,'DATASTORE_QUOTA_EXCEEDED');
});
