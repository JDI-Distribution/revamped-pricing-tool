const {test,after}=require('node:test'),assert=require('node:assert/strict');
const {approvalPatch,CUSTOMER_STATUSES,normalizeInternal}=require('./crmApproval');
test('new/existing Draft quotes always become Quoting in progress',()=>{
 for(const customer of CUSTOMER_STATUSES)assert.equal(approvalPatch({Approval_Status:'Draft',Quote_Stage:customer},'Draft').fields.Quote_Stage,'Quoting in progress');
 assert.deepEqual(approvalPatch(null,'Draft').fields,{Approval_Status:'Draft',Quote_Stage:'Quoting in progress'});
});
test('explicit approval transitions set Ready to send; later sales states survive ordinary saves',()=>{
 for(const previous of ['Draft','Final Review','Rejected'])assert.deepEqual(approvalPatch({Approval_Status:previous,Quote_Stage:'Quoting in progress'},'Approved',true).fields,{Approval_Status:'Approved',Quote_Stage:'Ready to send'});
 for(const customer of CUSTOMER_STATUSES){const current={Approval_Status:'Approved',Quote_Stage:customer};assert.deepEqual(approvalPatch(current,'Draft',false).fields,{});assert.equal(approvalPatch(current,'Draft',false).customer,customer);}
 assert.equal(normalizeInternal('Final  Review'),'Final Review');
 assert.deepEqual(approvalPatch({Approval_Status:'Final Review',Quote_Stage:'Quoting in progress'},'Final Review',true).fields,{Approval_Status:'Final Review'});
});
test('internal rejection is distinct from customer rejection',()=>{
 assert.deepEqual(approvalPatch({Approval_Status:'Draft',Quote_Stage:'Quoting in progress'},'Rejected',true).fields,{Approval_Status:'Rejected'});
});
const sdkPath=require.resolve('zcatalyst-sdk-node');require.cache[sdkPath]={id:sdkPath,filename:sdkPath,loaded:true,exports:{initialize:()=>({userManagement:()=>({getCurrentUser:async()=>({email_id:'qa@jdidistribution.com'})}),connections:()=>({getConnectionCredentials:async()=>({headers:{Authorization:'mock'}})})})}};
const app=require('./index'),realFetch=global.fetch;let server;
const ready=new Promise(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`));});
after(()=>{global.fetch=realFetch;server.close();});
const reply=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
test('explicit approval endpoint updates status fields only; reads expose both classes',async()=>{
 const base=await ready,calls=[];let quote={id:'99',Approval_Status:'Draft',Quote_Stage:'Quoting in progress',Grand_Total:32.5};
 global.fetch=async(url,options={})=>{calls.push({url,options});if(options.method==='PUT'){const body=JSON.parse(options.body);assert.deepEqual(body.trigger,[]);assert.deepEqual(Object.keys(body.data[0]).sort(),['Approval_Status','Quote_Stage']);quote={...quote,...body.data[0]};return reply({data:[{status:'success',details:{id:'99'}}]});}return reply({data:[quote]});};
 let res=await realFetch(base+'/crm/quote-approval',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quoteId:'99',status:'Approved'})});assert.equal(res.status,200);let body=await res.json();assert.equal(body.internalApprovalStatus,'Approved');assert.equal(body.customerApprovalStatus,'Ready to send');assert.equal(calls.length,2);assert.equal(quote.Grand_Total,32.5);
 res=await realFetch(base+'/crm/quote-status?quoteId=99');body=await res.json();assert.equal(body.approval.status,'Approved');assert.equal(body.customerApprovalStatus,'Ready to send');
 const before=calls.length;res=await realFetch(base+'/crm/quote-approval',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quoteId:'99',status:'Made up'})});assert.equal(res.status,400);assert.equal(calls.length,before);
});
test('CRM failures do not report a successful decision',async()=>{
 const base=await ready;global.fetch=async(_url,options={})=>options.method==='PUT'?reply({data:[{status:'error',message:'Read only field'}]}):reply({data:[{id:'99',Approval_Status:'Draft'}]});
 const res=await realFetch(base+'/crm/quote-approval',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quoteId:'99',status:'Approved'})});assert.equal(res.status,422);assert.equal((await res.json()).success,false);
});
