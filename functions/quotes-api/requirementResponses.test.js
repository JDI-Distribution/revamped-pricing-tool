process.env.JDI_REQUIREMENTS_ENCRYPTION_KEY='11'.repeat(32);
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createService,unpack}=require('./requirementResponses');
const {requirementsOf}=require('./requirementNotifications');
function fixture(){
 const items=[{id:'a',title:'Input A',category:'Labor',owner:'owner@jdidistribution.com',uom:'hours'},{id:'b',title:'Input B',category:'Labor',owner:'owner@jdidistribution.com'},{id:'private',title:'Other owner input',category:'Labor',owner:'other@jdidistribution.com'}];
 const snapshot={formData:{projectRequirements:JSON.stringify({version:1,items})},secretPricing:{price:9999}},requests=[],writes=[];
 const sdk={zcql:()=>({executeZCQLQuery:async sql=>{const match=sql.match(/WHERE (request_key|token_hash|quote_id) = '([^']+)'/);return requests.filter(row=>match&&row[match[1]]===match[2]).map(row=>({Requirement_Requests:row}));}}),datastore:()=>({table:name=>name==='Quotes'?{getRow:async id=>({ROWID:id,quote_name:'Generic project',quote_data:snapshot})}:{insertRow:async row=>{const next={ROWID:String(requests.length+1),...row};requests.push(next);writes.push({table:name,row:next});return next;},updateRow:async row=>{const index=requests.findIndex(value=>value.ROWID===row.ROWID);requests[index]={...requests[index],...row};writes.push({table:name,row});return requests[index];}}})};
 const service=createService({catalyst:{initialize:()=>sdk},decodeQuoteData:value=>value,readRequirements:requirementsOf,publicAppOrigin:()=> 'https://example.com'});
 const prepare=()=>service.prepare({}, {ROWID:'777',quote_name:'Generic project'},new Map([['owner@jdidistribution.com',items.slice(0,2)]]));
 return {items,snapshot,requests,writes,service,prepare};
}
test('recipient capability exposes only assigned inputs without quote prices, other owners or plaintext token storage',async()=>{
 const f=fixture(),[link]=await f.prepare(),view=f.service.publicView(await f.service.load({},link.token));
 assert.equal(view.items.length,2);assert.equal(JSON.stringify(view).includes('secretPricing'),false);assert.equal(JSON.stringify(view).includes('Other owner'),false);assert.equal(JSON.stringify(view).includes('9999'),false);assert.equal(JSON.stringify(f.requests).includes(link.token),false);assert.match(link.url,/requirements-response\?request=/);
 await assert.rejects(f.service.load({},'bad'),{status:410});
});
test('saves only assigned response values; zero is received, blank remains missing, and no quote/CRM writes occur',async()=>{
 const f=fixture(),before=JSON.stringify(f.snapshot),[link]=await f.prepare();let view=f.service.publicView(await f.service.load({},link.token));
 view=await f.service.save({}, {token:link.token,revision:view.revision,inputs:[{id:'a',value:'0',source:'Supplier'},{id:'b',value:' ',source:''}]});
 assert.equal(view.items[0].value,'0');assert.ok(view.items[0].receivedAt);assert.equal(view.items[1].value,'');assert.equal(view.items[1].receivedAt,'');
 const receipts=await f.service.responses({},'777');assert.equal(receipts.a.value,'0');assert.equal(receipts.b,undefined);assert.equal(JSON.stringify(f.snapshot),before);assert.ok(f.writes.every(write=>write.table==='Requirement_Requests'));
 await assert.rejects(f.service.save({}, {token:link.token,revision:view.revision,inputs:[{id:'private',value:'1',source:''}]}),{status:400});
 await assert.rejects(f.service.save({}, {token:link.token,revision:0,inputs:[]}),{status:409});
});
test('reassignment removes access and stale receipts; expired and replaced links cannot be used',async()=>{
 const f=fixture(),[first]=await f.prepare();let request=f.service.publicView(await f.service.load({},first.token));await f.service.save({}, {token:first.token,revision:request.revision,inputs:[{id:'a',value:'10',source:''}]});
 const [second]=await f.prepare();await assert.rejects(f.service.load({},first.token),{status:410});assert.equal(f.service.publicView(await f.service.load({},second.token)).items[0].value,'10');
 f.items[0].owner='other@jdidistribution.com';f.items[1].owner='other@jdidistribution.com';f.snapshot.formData.projectRequirements=JSON.stringify({version:1,items:f.items});await assert.rejects(f.service.load({},second.token),{status:410});assert.deepEqual(await f.service.responses({},'777'),{});
 f.requests[0].expires_at='2000-01-01T00:00:00.000Z';assert.ok(unpack(f.requests[0].request_data).responses.a);await assert.rejects(f.service.load({},second.token),{status:410});
});
test('stored request contents are encrypted and tampering cannot forge received inputs',async()=>{
 const f=fixture(),[link]=await f.prepare(),stored=f.requests[0].request_data;
 assert.equal(stored.includes('Generic project'),false);assert.equal(stored.includes('owner@jdidistribution.com'),false);
 const marker='jdi:requirements:v2:',bytes=Buffer.from(stored.slice(marker.length),'base64');bytes[bytes.length-1]^=1;f.requests[0].request_data=marker+bytes.toString('base64');
 await assert.rejects(f.service.load({},link.token),{status:410});assert.deepEqual(await f.service.responses({},'777'),{});
});
