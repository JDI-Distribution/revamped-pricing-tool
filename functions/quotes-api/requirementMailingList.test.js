const {test,after,beforeEach}=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {TABLE,initialContacts,validateContact,registerMailingList}=require('./requirementMailingList');
let rows,reads,writes,failRead=false;
const table={getPagedRows:async()=>{reads++;if(failRead)throw Error('unavailable');return {data:rows,more_records:false};},insertRow:async row=>{if(rows.some(r=>r.email===row.email))throw Error('DUPLICATE_VALUE unique column');const saved={ROWID:'99',...row};rows.push(saved);writes++;return saved;},updateRow:async row=>{writes++;rows=rows.map(r=>r.ROWID===row.ROWID?row:r);return row;},deleteRow:async id=>{writes++;rows=rows.filter(r=>r.ROWID!==id);return true;}};
const app=express();app.use(express.json());app.use((req,res,next)=>{req.jdiUser={email:'qa@jdidistribution.com'};next();});
registerMailingList(app,{catalyst:{initialize:(req,options)=>{assert.equal(options.scope,'admin');return {datastore:()=>({table:name=>{assert.equal(name,TABLE);return table;}})};}}});
let server;const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>server.close());beforeEach(()=>{rows=initialContacts.map((item,index)=>({ROWID:String(index+1),contact_name:item.name,email:item.email}));reads=0;writes=0;failRead=false;delete process.env.JDI_REQUIREMENTS_FROM_EMAIL;});
const request=async(path='',method='GET',body)=>{const response=await fetch(`${await ready}/requirements/owners${path}`,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});return {status:response.status,body:await response.json()};};
test('loads all 14 provided contacts without app-user lookup, implicit writes or mail configuration',async()=>{
 const result=await request();assert.equal(result.status,200);assert.equal(result.body.owners.length,14);assert.equal(new Set(result.body.owners.map(item=>item.email)).size,14);assert.equal(result.body.notificationsEnabled,true);assert.equal(reads,1);assert.equal(writes,0);
 assert.equal(initialContacts.find(item=>item.email==='justin.jordan@jdidistribution.com').name,'Justin Jordan');assert.equal(initialContacts.at(-1).email,'itsupport@jdidistribution.com');assert.equal(result.body.senderEmail,'qa@jdidistribution.com');
});
test('adds, edits and removes shared contacts; removed contacts do not reappear on read',async()=>{
 let result=await request('','POST',{name:' New Owner ',email:'New.Owner@jdidistribution.com'});assert.equal(result.status,201);assert.equal(result.body.owner.email,'new.owner@jdidistribution.com');const id=result.body.owner.id;
 result=await request('/'+id,'PUT',{name:'Updated Owner',email:'updated.owner@jdidistribution.com'});assert.equal(result.status,200);assert.equal(result.body.owner.name,'Updated Owner');
 result=await request('/'+id,'DELETE');assert.equal(result.status,200);result=await request();assert.equal(result.body.owners.length,14);assert.equal(writes,3);assert.equal(result.body.owners.some(row=>row.id===id),false);
});
test('normalizes email and rejects invalid names, external addresses, bad IDs and duplicates',async()=>{
 assert.deepEqual(validateContact({name:' Owner ',email:'OWNER@jdidistribution.com'}),{contact_name:'Owner',email:'owner@jdidistribution.com'});
 for(const value of [{name:'',email:initialContacts[0].email},{name:'Owner',email:'bad@example.com'},{name:'Owner\nInjected',email:initialContacts[0].email}])assert.equal((await request('','POST',value)).status,400);
 assert.equal((await request('/invalid','PUT',initialContacts[0])).status,400);assert.equal((await request('/invalid','DELETE')).status,400);assert.equal((await request('','POST',initialContacts[0])).status,409);assert.equal(writes,0);
});
test('reports list read failure rather than silently substituting app users or reseeding contacts',async()=>{
 failRead=true;assert.equal((await request()).status,503);assert.equal(writes,0);
});
test('loads subsequent contact pages using the SDK continuation token without per-contact reads',async()=>{
 const original=table.getPagedRows;let calls=0;
 try{
  table.getPagedRows=async options=>{calls++;assert.equal(options.maxRows,200);if(calls===1)return {data:rows.slice(0,7),next_token:'second-page'};assert.equal(options.nextToken,'second-page');return {data:rows.slice(7)};};
  const result=await request();assert.equal(result.status,200);assert.equal(result.body.owners.length,14);assert.equal(calls,2);assert.equal(writes,0);
 }finally{table.getPagedRows=original;}
});
