"use strict";
const crypto=require('node:crypto'),zlib=require('node:zlib');
const {internalEmail}=require('./requirementMailingList');
const TABLE='Requirement_Requests',PREFIX='jdi:requirements:v2:';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const email=value=>String(value||'').trim().toLowerCase();
function key(){const value=process.env.JDI_REQUIREMENTS_ENCRYPTION_KEY;if(!/^[a-f0-9]{64}$/i.test(value||''))throw fail('Private input entry is not configured yet.',503);return Buffer.from(value,'hex');}
function pack(value){const nonce=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(),nonce),encrypted=Buffer.concat([cipher.update(zlib.gzipSync(JSON.stringify(value))),cipher.final()]);const stored=PREFIX+Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString('base64');if(Buffer.byteLength(stored)>9500)throw fail('These responses are too long. Shorten the values or notes and try again.',413);return stored;}
function unpack(value){if(typeof value!=='string'||!value.startsWith(PREFIX))throw fail('This request link is invalid or has expired.',410);const bytes=Buffer.from(value.slice(PREFIX.length),'base64'),decipher=crypto.createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(12,28));return JSON.parse(zlib.gunzipSync(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()])).toString());}
function storedRequest(row){const request=unpack(row.request_data);if(request.quoteId!==String(row.quote_id)||request.owner!==email(row.owner_email)||request.tokenHash!==row.token_hash||request.expiresAt!==row.expires_at)throw fail('This request link is invalid or has expired.',410);return request;}
const hasValue=value=>typeof value==='string'&&value.trim()!=='';
function currentItems(saved,request){return saved.items.filter(item=>email(item.owner)===request.owner&&request.items.some(input=>input.id===item.id));}
function createService({catalyst,decodeQuoteData,readRequirements,publicAppOrigin}){
 const sdk=req=>catalyst.initialize(req,{scope:'admin'});
 const query=async(req,where)=>{const result=await sdk(req).zcql().executeZCQLQuery(`SELECT ROWID, token_hash, quote_id, owner_email, request_data, expires_at FROM ${TABLE} WHERE ${where} LIMIT 100`);return result.map(row=>row[TABLE]);};
 const quote=async(req,id)=>{if(!/^\d+$/.test(String(id)))throw fail('Invalid quote.');const row=await sdk(req).datastore().table('Quotes').getRow(id);return {row,saved:readRequirements(decodeQuoteData(row.quote_data))};};
 const link=(req,token)=>`${publicAppOrigin(req)}/app/#/requirements-response?request=${token}`;
 async function load(req,token){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail('This request link is invalid or has expired.',410);
  const row=(await query(req,`token_hash = '${hash(token)}'`))[0];
  if(!row||!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=Date.now())throw fail('This request link is invalid or has expired.',410);
  let request;try{request=storedRequest(row);}catch(error){if(error.status===503)throw error;throw fail('This request link is invalid or has expired.',410);}const {saved}=await quote(req,row.quote_id),items=currentItems(saved,request);
  if(!items.length)throw fail('These inputs are no longer assigned to this request. Ask for a new link.',410);
  return {row,request,items};
 }
 const publicView=({row,request,items})=>({projectName:request.projectName,owner:request.owner,expiresAt:row.expires_at,revision:request.revision,items:items.map(item=>({id:item.id,title:item.title,category:item.category,uom:item.uom||'',product:item.product||'',configuration:item.configuration||'',dueDate:item.dueDate||'',notes:item.notes||'',value:request.responses[item.id]?.value||'',source:request.responses[item.id]?.source||'',receivedAt:request.responses[item.id]?.receivedAt||''}))});
 async function prepare(req,quoteRow,groups,tokens={}){
  const links=[];
  for(const [assignedOwner,assignedItems] of groups){
   const group={owner:assignedOwner,items:assignedItems};
   const owner=email(group.owner);if(!internalEmail(owner)||owner.length>254)throw fail('Assign a valid JDI owner email.');
   const supplied=tokens[owner];
   if(supplied){try{const existing=await load(req,supplied);if(existing.row.quote_id===String(quoteRow.ROWID)&&existing.request.owner===owner&&group.items.every(item=>existing.items.some(input=>input.id===item.id))){links.push({owner,url:link(req,supplied),token:supplied,expiresAt:existing.row.expires_at,count:group.items.length});continue;}}catch{/* Prepare a fresh, current request below. */}}
   const key=hash(`${quoteRow.ROWID}:${owner}`),previous=(await query(req,`request_key = '${key}'`))[0];let old=null;if(previous){try{old=storedRequest(previous);}catch(error){if(error.status===503)throw error;}}
   const token=crypto.randomBytes(32).toString('hex'),expiresAt=new Date(Date.now()+14*86400000).toISOString();
   const responses=Object.fromEntries(group.items.filter(item=>old?.responses[item.id]).map(item=>[item.id,old.responses[item.id]]));
   const data={owner,quoteId:String(quoteRow.ROWID),tokenHash:hash(token),expiresAt,projectName:quoteRow.quote_name,items:group.items.map(item=>({id:item.id})),responses,revision:(old?.revision||0)+1};
   const record={request_key:key,token_hash:hash(token),quote_id:String(quoteRow.ROWID),owner_email:owner,request_data:pack(data),expires_at:expiresAt};
   const table=sdk(req).datastore().table(TABLE);
   if(previous)await table.updateRow({ROWID:previous.ROWID,...record});else await table.insertRow(record);
   links.push({owner,url:link(req,token),token,expiresAt,count:group.items.length});
  }
  return links;
 }
 async function responses(req,id){
  const {saved}=await quote(req,id),rows=await query(req,`quote_id = '${id}'`),values={};
  for(const row of rows){let request;try{request=storedRequest(row);}catch(error){if(error.status===503)throw error;continue;}for(const item of currentItems(saved,request)){const response=request.responses[item.id];if(response&&hasValue(response.value))Object.defineProperty(values,item.id,{value:{...response,owner:request.owner},enumerable:true,writable:true,configurable:true});}}
  return values;
 }
 async function save(req,body){
  const loaded=await load(req,body.token),{row,request,items}=loaded;
  if(body.revision!==request.revision)throw fail('These inputs changed in another window. Reload the request before saving again.',409);
  if(!Array.isArray(body.inputs)||body.inputs.length>500)throw fail('Invalid input values.');
  const ids=new Set(items.map(item=>item.id)),seen=new Set();
  for(const input of body.inputs){
   if(!input||typeof input.id!=='string')throw fail('Invalid input value.');
   if(!ids.has(input.id)||seen.has(input.id))throw fail('Only the inputs assigned to this request may be changed.');seen.add(input.id);
   if(typeof input.value!=='string'||input.value.length>2000||typeof input.source!=='string'||input.source.length>1000)throw fail('Enter a value of up to 2,000 characters and a source of up to 1,000 characters.');
   request.responses={...request.responses,[input.id]:{value:input.value.trim(),source:input.source.trim(),receivedAt:hasValue(input.value)?new Date().toISOString():''}};
  }
  request.revision++;
  // Write only the request row. Pricing, quote snapshots, approval and CRM are untouched.
  await sdk(req).datastore().table(TABLE).updateRow({ROWID:row.ROWID,request_data:pack(request)});
  return publicView({...loaded,request});
 }
 return {quote,prepare,responses,load,publicView,save};
}
function registerPublicResponses(app,dependencies){
 const service=createService(dependencies),handle=action=>async(req,res)=>{
  res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});
  try{if(!req.is('application/json'))throw fail('Submit input values as JSON.',415);return res.json(await action(req));}catch(error){return res.status(error.status||500).json({error:error.status?error.message:'Could not open or save these inputs. Please try again.'});}
 };
 app.post('/requirements/response/read',handle(async req=>service.publicView(await service.load(req,req.body?.token))));
 app.post('/requirements/response/save',handle(req=>service.save(req,req.body||{})));
}
module.exports={TABLE,pack,unpack,currentItems,createService,registerPublicResponses};
