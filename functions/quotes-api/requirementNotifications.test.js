process.env.JDI_REQUIREMENTS_ENCRYPTION_KEY='11'.repeat(32);
const {test,after,beforeEach}=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {registerRequirementNotifications,requirementsOf,notificationText}=require('./requirementNotifications');
const item={id:'catalog:a',title:'Monthly support hours',category:'Labor and account support',owner:'julia.wolfe@jdidistribution.com',dueDate:'2027-01-05',status:'Open',notes:'Please use the current program.',referenceUrl:'https://example.com/ref',uom:'hr',sourceNote:'Support workbook'};
let items,snapshot,sent,reads,failOwner,userEmail;
let requests=[];
const requestTable={insertRow:async row=>{const saved={...row,ROWID:String(requests.length+1)};requests.push(saved);return saved;},updateRow:async row=>{requests=requests.map(value=>value.ROWID===row.ROWID?{...value,...row}:value);return row;}};
const sdk={zcql:()=>({executeZCQLQuery:async sql=>requests.filter(row=>{const match=sql.match(/WHERE (request_key|token_hash|quote_id) = '([^']+)'/);return match&&row[match[1]]===match[2];}).map(row=>({Requirement_Requests:row}))}),datastore:()=>({table:name=>name==='Requirement_Requests'?requestTable:{getPagedRows:async()=>({data:[{ROWID:'1',contact_name:'Julia Wolfe',email:item.owner}],more_records:false}),getRow:async id=>{reads.push(id);return {ROWID:id,quote_name:'Project QA',quote_data:snapshot};}}}),email:()=>({sendMail:async mail=>{sent.push(mail);if(mail.to_email[0]===failOwner)throw Error('SMTP rejected');}}),userManagement:()=>({getAllUsers:async()=>{throw Error('App users must not be queried');}})};
const app=express();app.use(express.json());app.use((req,res,next)=>{req.jdiUser={email:userEmail,name:'QA'};next();});
registerRequirementNotifications(app,{catalyst:{initialize:()=>sdk},decodeQuoteData:value=>value,publicAppOrigin:()=> 'https://pricing.example.com'});
let server;const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>server.close());
beforeEach(()=>{items=[{...item}];snapshot={customer:{customer:'Buyer'},formData:{projectRequirements:JSON.stringify({version:1,items})}};sent=[];reads=[];requests=[];failOwner='';userEmail='qa@jdidistribution.com';process.env.JDI_REQUIREMENTS_FROM_EMAIL='verified@jdidistribution.com';});
const notify=async(id,body={requirements:{version:1,items},ids:items.map(item=>item.id)})=>{const response=await fetch(`${await ready}/quotes/${id}/requirements/notify`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,body:await response.json()};};
test('owner lookup reads the shared mailing list and supports the same snapshots for both pricing modes',async()=>{
 const response=await fetch(`${await ready}/requirements/owners`);assert.equal(response.status,200);assert.deepEqual((await response.json()).owners,[{id:'1',email:item.owner,name:'Julia Wolfe'}]);
 assert.deepEqual(requirementsOf({kind:'bulk',bulkWorksheet:{requirements:{version:1,items}}}),{version:1,items});
});
test('sends a numbered per-owner request with a quote deep link and reply-to; never writes quotes or CRM',async()=>{
 const result=await notify('101');assert.equal(result.status,200);assert.deepEqual(result.body.results,[{owner:item.owner,success:true}]);assert.equal(reads.length,1);assert.equal(sent.length,1);
 const mail=sent[0];assert.equal(mail.from_email,'qa@jdidistribution.com');assert.deepEqual(mail.reply_to,['qa@jdidistribution.com']);assert.equal(mail.html_mode,false);assert.match(mail.content,/1\. Monthly support hours/);assert.match(mail.content,/2027-01-05/);assert.match(mail.content,/Support workbook/);assert.match(mail.content,/\/app\/#\/requirements-response\?request=[a-f0-9]{64}/);
 const retry=await notify('101');assert.equal(retry.body.results[0].alreadySent,true);assert.equal(sent.length,1);
});
test('rejects unsaved changes, SQL-like IDs and external owners before sending',async()=>{
 let result=await notify('102',{requirements:{version:1,items:[{...item,owner:'other@jdidistribution.com'}]},ids:[item.id]});assert.equal(result.status,409);assert.equal(sent.length,0);
 result=await notify('1%20OR%201');assert.equal(result.status,400);
 items[0].owner='outsider@example.com';snapshot.formData.projectRequirements=JSON.stringify({version:1,items});result=await notify('103');assert.equal(result.status,400);assert.equal(sent.length,0);
});
test('uses only the authenticated sender and reports partial failures without hiding successful deliveries',async()=>{
 userEmail='invalid@example.com';let result=await notify('104');assert.equal(result.status,503);assert.equal(sent.length,0);
 userEmail='qa@jdidistribution.com';delete process.env.JDI_REQUIREMENTS_FROM_EMAIL;items.push({...item,id:'second',owner:'deborah.blevins@jdidistribution.com'});snapshot={kind:'bulk',bulkWorksheet:{customer:'Bulk Buyer',requirements:{version:1,items}}};failOwner=items[1].owner;
 result=await notify('104');assert.equal(result.status,200);assert.deepEqual(result.body.results.map(r=>r.success),[true,false]);assert.match(sent[0].content,/requirements-response\?request=/);
 failOwner='';await notify('104');assert.equal(sent.length,3,'retry sends only the previously failed owner');
});
test('plain-text notifications include tracking details and ignore unsafe supporting links',()=>{
 const text=notificationText([{...item,number:3,product:'SKU1',configuration:'Case',referenceUrl:'javascript:alert(1)'}],{name:'QA',link:'https://example.com',requester:'QA'});assert.match(text,/3\. Monthly/);assert.match(text,/Product \/ material: SKU1/);assert.doesNotMatch(text,/javascript:/);
});

test('all needed items assigned to the same owner are included in one email, with one entry link',async()=>{
 items.push({...item,id:'second',title:'Another input'}, {...item,id:'third',title:'A third input'});snapshot.formData.projectRequirements=JSON.stringify({version:1,items});
 const result=await notify('109');assert.equal(result.status,200);assert.equal(sent.length,1);assert.equal(result.body.results.length,1);assert.match(sent[0].content,/Monthly support hours/);assert.match(sent[0].content,/Another input/);assert.match(sent[0].content,/A third input/);assert.equal((sent[0].content.match(/requirements-response\?request=/g)||[]).length,1);
 const tokenHash=requests[0].token_hash;await notify('109');assert.equal(sent.length,1);assert.equal(requests[0].token_hash,tokenHash,'duplicate-send protection must not invalidate the previously emailed link');
});

test('ignores client sender overrides and keeps duplicate suppression separate for each signed-in sender',async()=>{
 userEmail=' First.Sender@jdidistribution.com ';
 let result=await notify('111',{requirements:{version:1,items},ids:[item.id],from_email:'spoofed@jdidistribution.com',sender:'spoofed@jdidistribution.com'});
 assert.equal(result.status,200);assert.equal(sent[0].from_email,'first.sender@jdidistribution.com');
 userEmail='second.sender@jdidistribution.com';result=await notify('111');
 assert.equal(result.body.results[0].alreadySent,undefined);assert.equal(sent.length,2);assert.equal(sent[1].from_email,userEmail);
 assert.deepEqual(sent[1].reply_to,[userEmail]);
});
