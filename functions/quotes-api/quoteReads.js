"use strict";
const {BULK_PRODUCT_PREFIX}=require('./bulkCatalog');
function quotePageOptions(query={}){
  const limit=Number(query.limit||100),after=String(query.after||'');
  if(!Number.isInteger(limit)||limit<1||limit>100||after&&!/^\d{1,30}$/.test(after)){
    const error=new Error('Invalid quote page. Use a limit from 1 to 100 and a numeric cursor.');error.status=400;throw error;
  }
  return {limit,after,includeData:query.includeData==='1'};
}
async function readQuotePage(execute,query,decode){
  const {limit,after,includeData}=quotePageOptions(query),started=Date.now();
  const rows=await execute(`SELECT ROWID, quote_name, ${includeData?'quote_data, ':''}CREATEDTIME, MODIFIEDTIME FROM Quotes${after?` WHERE ROWID < ${after}`:''} ORDER BY ROWID DESC LIMIT ${limit+1}`);
  const visible=(rows||[]).slice(0,limit);
  const list=visible.map(r=>r.Quotes).filter(r=>r&&!String(r.quote_name||'').startsWith(BULK_PRODUCT_PREFIX)).map(r=>{
    const item={id:r.ROWID,quote_name:r.quote_name,created_at:r.CREATEDTIME,modified_at:r.MODIFIEDTIME};
    if(includeData){try{item.quote_data=decode(r.quote_data);}catch{item.quote_data=null;item.quote_data_error='This saved snapshot could not be decoded. The other saved quotes are still available.';}}
    return item;
  });
  console.info(JSON.stringify({event:'datastore_read',route:'/quotes',includeData,rowsReturned:rows?.length||0,elapsedMs:Date.now()-started}));
  return {items:list,nextCursor:rows?.length>limit?String(visible.at(-1).Quotes.ROWID):null};
}
function isDatastoreQuotaError(error){
  const message=[error?.message,error?.data?.message,error?.context?.message].filter(Boolean).join(' ');
  return /datastore\s*-?\s*fetch|database read|datastore.*select/i.test(message)&&/exhausted.*(?:free tier|allowance)|free tier.*(?:exhaust|limit.*reach)|allowance.*exhaust/i.test(message);
}
function sendReadError(res,error){
  if(isDatastoreQuotaError(error))return res.set('Retry-After','300').status(503).json({code:'DATASTORE_QUOTA_EXCEEDED',error:'Catalyst database read allowance is exhausted. An account administrator must restore database access. Repeated refreshes will not resolve this.'});
  return res.status(error.status||500).json({error:error.message||'Could not read saved data.'});
}
module.exports={quotePageOptions,readQuotePage,isDatastoreQuotaError,sendReadError};
