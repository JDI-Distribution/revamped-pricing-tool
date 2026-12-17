const {test,after}=require('node:test'),assert=require('node:assert/strict');
const sdkPath=require.resolve('zcatalyst-sdk-node');
let current={email_id:'qa@jdidistribution.com',role_details:{role_name:'User'}};
require.cache[sdkPath]={id:sdkPath,filename:sdkPath,loaded:true,exports:{initialize:()=>({userManagement:()=>({getCurrentUser:async()=>current})})}};
const app=require('./index');let server;
const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>server.close());
test('auth/me exposes admin capability only for authenticated allowed Catalyst admins',async()=>{
 const url=(await ready)+'/auth/me';
 let response=await fetch(url);assert.equal(response.status,200);assert.equal((await response.json()).user.isAdmin,false);
 current={email_id:'qa@jdidistribution.com',role_details:{role_name:'Admin'}};
 response=await fetch(url);assert.equal(response.status,200);assert.equal((await response.json()).user.isAdmin,true);
 current={email_id:'outsider@example.com',role_details:{role_name:'Admin'}};
 response=await fetch(url);assert.equal(response.status,403);assert.equal((await response.json()).user.isAdmin,false);
 current=null;response=await fetch(url);assert.equal(response.status,401);assert.equal((await response.json()).user,null);
});
test('shared mailing-list reads and writes require an authenticated pricing-tool user',async()=>{
 current=null;
 for(const method of ['GET','POST','PUT','DELETE']){
  const path=['PUT','DELETE'].includes(method)?'/requirements/owners/1':'/requirements/owners';
  const response=await fetch((await ready)+path,{method});assert.equal(response.status,401);
 }
 for(const [path,method] of [['/quotes/777/requirements/responses','GET'],['/quotes/777/requirements/requests','POST']])assert.equal((await fetch((await ready)+path,{method})).status,401);
 const portal=await fetch((await ready)+'/requirements/response/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'invalid'})});assert.equal(portal.status,410);
 const wrongType=await fetch((await ready)+'/requirements/response/read',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'token=invalid'});assert.equal(wrongType.status,415);
 const tooLarge=await fetch((await ready)+'/requirements/response/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'invalid',padding:'x'.repeat(600000)})});assert.equal(tooLarge.status,413);
 current={email_id:'outsider@example.com',role_details:{role_name:'User'}};
 const response=await fetch((await ready)+'/requirements/owners');assert.equal(response.status,403);
});
