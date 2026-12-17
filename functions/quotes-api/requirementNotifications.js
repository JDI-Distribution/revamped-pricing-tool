"use strict";
const crypto=require('node:crypto');
const {internalEmail,registerMailingList}=require('./requirementMailingList');
const delivered=new Map(),inflight=new Set();
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
function requirementsOf(snapshot){
 let value=snapshot?.kind==='bulk'?snapshot.bulkWorksheet?.requirements:snapshot?.formData?.projectRequirements;
 if(typeof value==='string'){try{value=JSON.parse(value);}catch{value=null;}}
 return value?.version===1&&Array.isArray(value.items)?value:{version:1,items:[]};
}
function comparable(value){
 const keys=['id','title','category','owner','dueDate','status','notes','referenceUrl','inputValue','uom','sourceNote','product','configuration'];
 return JSON.stringify((value?.items||[]).map(item=>Object.fromEntries(keys.map(key=>[key,typeof item[key]==='string'?item[key]:'']))));
}
function groupRequirements(items,requestedIds){
 const ids=new Set(requestedIds),groups=new Map();
 for(const [index,item] of items.entries()){
  if(!ids.has(item.id))continue;
  if(!internalEmail(item.owner))throw fail('Assign a valid @jdidistribution.com owner email to every requested input.');
  const owner=item.owner.trim().toLowerCase();groups.set(owner,[...(groups.get(owner)||[]),{...item,number:index+1}]);
 }
 if(!groups.size)throw fail('No outstanding assigned inputs were selected.');
 if(groups.size>20)throw fail('Notify up to 20 owners at a time.');
 return groups;
}
function notificationText(items,{name,customer,link,requester}){
 return [`You have been assigned the following project inputs.`,`Project: ${name}`,customer?`Customer: ${customer}`:'',`Requested by: ${requester}`,'',...items.map(item=>[
  `${item.number}. ${item.title}`,`Category: ${item.category}`,item.product?`Product / material: ${item.product}`:'',item.configuration?`Packaging configuration: ${item.configuration}`:'',item.uom?`Unit of measure: ${item.uom}`:'',item.dueDate?`Due: ${item.dueDate}`:'',item.sourceNote?`Source / reference: ${item.sourceNote}`:'',item.notes?`Notes: ${item.notes}`:'',/^https?:\/\//i.test(item.referenceUrl||'')?`Supporting link: ${item.referenceUrl}`:'',
 ].filter(Boolean).join('\n')),'',`Enter your assigned inputs: ${link}`,'This private entry link expires in 14 days and opens only your assigned inputs. Save values in the entry form. It does not provide access to quote pricing or change quote costs.'].filter(Boolean).join('\n\n');
}
function registerRequirementNotifications(app,{catalyst,decodeQuoteData,publicAppOrigin}){
 registerMailingList(app,{catalyst});
 const responses=require('./requirementResponses').createService({catalyst,decodeQuoteData,publicAppOrigin,readRequirements:requirementsOf});
 app.get('/quotes/:id/requirements/responses',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{return res.json({responses:await responses.responses(req,req.params.id)});}catch(error){return res.status(error.status||503).json({error:error.status?error.message:'Could not refresh received inputs.'});}
 });
 app.post('/quotes/:id/requirements/requests',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{
   const {requirements,ids}=req.body||{},loaded=await responses.quote(req,req.params.id);
   if(!requirements||!Array.isArray(ids)||ids.length>500||comparable(loaded.saved)!==comparable(requirements))throw fail('Save the quote before preparing owner entry links.',409);
   return res.json({links:await responses.prepare(req,loaded.row,groupRequirements(loaded.saved.items,ids))});
  }catch(error){return res.status(error.status||503).json({error:error.status?error.message:'Could not prepare owner entry links.'});}
 });
 app.post('/quotes/:id/requirements/notify',async(req,res)=>{
  let lock;
  res.setHeader('Cache-Control','no-store');
  try{
   if(!/^\d+$/.test(req.params.id))throw fail('Save this quote before notifying owners.');
   const {requirements,ids}=req.body||{};
   if(!requirements||!Array.isArray(requirements.items)||requirements.items.length>500||!Array.isArray(ids)||ids.length>500)throw fail('Invalid requirement selection.');
   const sdk=catalyst.initialize(req),row=await sdk.datastore().table('Quotes').getRow(req.params.id);
   const snapshot=decodeQuoteData(row.quote_data),saved=requirementsOf(snapshot);
   if(comparable(saved)!==comparable(requirements))throw fail('Save the quote to persist the selected inputs, owners and details, then notify owners.',409);
   const groups=groupRequirements(saved.items,ids);
   const sender=String(req.jdiUser?.email||'').trim().toLowerCase();
   if(!internalEmail(sender))throw fail('Sign in with a valid JDI email address to send owner notifications.',503);
   const candidate=crypto.createHash('sha256').update(`${sender}:${req.params.id}:${comparable(saved)}:${JSON.stringify(ids)}`).digest('hex');
   if(inflight.has(candidate))throw fail('These owner notifications are already being sent.',409);
   lock=candidate;inflight.add(lock);
   const results=[];
   for(const [owner,items] of groups){
    const key=crypto.createHash('sha256').update(`${sender}:${req.params.id}:${owner}:${JSON.stringify(items)}`).digest('hex');
    if((delivered.get(key)||0)>Date.now()){results.push({owner,success:true,alreadySent:true});continue;}
    try{
     const [entryLink]=await responses.prepare(req,row,new Map([[owner,items]]),req.body.tokens||{});
     await sdk.email().sendMail({from_email:sender,to_email:[owner],reply_to:[sender],subject:`Inputs needed: ${String(row.quote_name||'Pricing project').replace(/[\r\n]/g,' ').slice(0,160)}`,html_mode:false,content:notificationText(items,{name:row.quote_name,customer:snapshot.kind==='bulk'?snapshot.bulkWorksheet?.customer:snapshot.customer?.customer,link:entryLink.url,requester:req.jdiUser?.name||req.jdiUser?.email||'JDI Pricing'})});
     delivered.set(key,Date.now()+10*60*1000);results.push({owner,success:true});
    }catch{results.push({owner,success:false,error:`Catalyst Mail did not accept this notification from ${sender}. Verify this sender address and the Mail configuration before retrying.`});}
   }
   for(const [key,expiry] of delivered)if(expiry<Date.now())delivered.delete(key);
   res.json({results});
  }catch(error){res.status(error.status||500).json({error:error.status?error.message:'Unable to send owner notifications. No quote or CRM data was changed.'});}
  finally{if(lock)inflight.delete(lock);}
 });
}
module.exports={registerRequirementNotifications,requirementsOf,comparable,groupRequirements,notificationText};
