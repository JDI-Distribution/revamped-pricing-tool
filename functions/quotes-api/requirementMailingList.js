"use strict";
const TABLE='Requirement_Mailing_List';
const initialContacts=[
 ['Justin Jordan','justin.jordan@jdidistribution.com'],['Caitlyn Abatecola','caitlyn.abatecola@jdidistribution.com'],['Jennifer Postema','jennifer.postema@jdidistribution.com'],['Yug Patel','yug.patel@jdidistribution.com'],['Julia Wolfe','julia.wolfe@jdidistribution.com'],['Lainey Moore','lainey.moore@jdidistribution.com'],['Stephanie Summers','stephanie.summers@jdidistribution.com'],['Adrianna Toro','adrianna.toro@jdidistribution.com'],['Manny Lopez','manny.lopez@jdidistribution.com'],['Greg Portnoy','greg.portnoy@jdidistribution.com'],['David Orona','david.orona@jdidistribution.com'],['Candice Graham','candice.graham@jdidistribution.com'],['Deborah Blevins','deborah.blevins@jdidistribution.com'],['IT Support','itsupport@jdidistribution.com'],
].map(([name,email])=>({name,email}));
const internalEmail=value=>typeof value==='string'&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@jdidistribution\.com$/i.test(value.trim());
const fail=message=>Object.assign(new Error(message),{status:400});
function validateContact(value){
 if(typeof value?.name!=='string'||!value.name.trim()||value.name.trim().length>120||/[\x00-\x1f]/.test(value.name))throw fail('Enter a contact name of up to 120 characters.');
 if(!internalEmail(value.email)||value.email.trim().length>254)throw fail('Enter a valid @jdidistribution.com email address.');
 return {contact_name:value.name.trim(),email:value.email.trim().toLowerCase()};
}
const contact=row=>({id:String(row.ROWID),name:row.contact_name,email:row.email});
function registerMailingList(app,{catalyst}){
 // These routes are behind requireJdiUser. Keep the shared address book private to
 // the authenticated app API rather than granting browser roles direct table access.
 const table=req=>catalyst.initialize(req,{scope:'admin'}).datastore().table(TABLE);
 const error=(res,err)=>{
  const duplicate=/duplicate|unique/i.test([err?.message,err?.code,err?.error_code].join(' '));
  return res.status(err.status|| (duplicate?409:503)).json({error:err.status?err.message:duplicate?'That email is already in the mailing list.':'The mailing list could not be updated or loaded. Please try again.'});
 };
 app.get('/requirements/owners',async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
   const owners=[];let nextToken;
   for(let page=0;page<20;page++){
    const result=await table(req).getPagedRows({maxRows:200,...(nextToken?{nextToken}:{})});
    owners.push(...result.data.map(contact));
    if(!result.next_token){if(result.more_records)throw Error('Missing mailing list page token');owners.sort((a,b)=>a.name.localeCompare(b.name)||a.email.localeCompare(b.email));return res.json({owners,notificationsEnabled:internalEmail(req.jdiUser?.email),senderEmail:internalEmail(req.jdiUser?.email)?req.jdiUser.email.trim().toLowerCase():null});}
    if(result.next_token===nextToken)throw Error('Invalid mailing list page');
    nextToken=result.next_token;
   }
   throw Error('Mailing list read limit');
  }catch(err){return error(res,err);}
 });
 app.post('/requirements/owners',async(req,res)=>{
  try{const input=validateContact(req.body);return res.status(201).json({owner:contact(await table(req).insertRow(input))});}catch(err){return error(res,err);}
 });
 app.put('/requirements/owners/:id',async(req,res)=>{
  try{if(!/^\d+$/.test(req.params.id))throw fail('Invalid mailing list contact.');const input=validateContact(req.body);return res.json({owner:contact(await table(req).updateRow({ROWID:req.params.id,...input}))});}catch(err){return error(res,err);}
 });
 app.delete('/requirements/owners/:id',async(req,res)=>{
  try{if(!/^\d+$/.test(req.params.id))throw fail('Invalid mailing list contact.');await table(req).deleteRow(req.params.id);return res.json({success:true});}catch(err){return error(res,err);}
 });
}
module.exports={TABLE,initialContacts,internalEmail,validateContact,registerMailingList};
