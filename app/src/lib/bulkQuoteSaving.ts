import type {BulkWorksheet} from './bulkPricing';

export function buildBulkQuoteSave(worksheet:BulkWorksheet,name:string,previous:Record<string,unknown>,user:string,updateExisting:boolean){
  const prior=updateExisting?previous:{},bulkWorksheet={...worksheet,title:name.trim()};
  return {
    ...prior,kind:'bulk',schemaVersion:1,bulkWorksheet,quoteApproval:bulkWorksheet.quoteApproval,
    ...(worksheet.customerDetails?{crmDealId:worksheet.customerDetails.crmDealId||prior.crmDealId||'',crmAccountId:worksheet.customerDetails.crmAccountId||prior.crmAccountId||'',crmContactId:worksheet.customerDetails.crmContactId||prior.crmContactId||'',crmDealName:worksheet.customerDetails.dealName||prior.crmDealName||''}:{}),
    moqRows:[],columns:[],formData:{},
    customer:{...(prior.customer&&typeof prior.customer==='object'?prior.customer:{}),customer:worksheet.customer,name:worksheet.contact,...(worksheet.customerDetails?{customerId:worksheet.customerDetails.customerId||'',phone:worksheet.customerDetails.phone||'',email:worksheet.customerDetails.email||'',salesRep:worksheet.customerDetails.salesRep||'Justin Jordan'}:{})},
    createdBy:updateExisting?prior.createdBy||user:user,modifiedBy:user,savedBy:user,
    quoteAuditLog:[...(updateExisting&&Array.isArray(prior.quoteAuditLog)?prior.quoteAuditLog:[]),{id:crypto.randomUUID(),action:updateExisting?'updated':'created',timestamp:new Date().toISOString(),user,changes:['Bulk worksheet']}],
  };
}

/** Renaming changes only the baseline's title, leaving unsaved pricing changes dirty. */
export function renameBulkBaseline(snapshot:string,name:string){
  try{return JSON.stringify({...JSON.parse(snapshot),title:name});}catch{return snapshot;}
}
