import {bulkSummary,type BulkWorksheet} from './bulkPricing';
import {bulkTierViews} from './bulkUom';
import {bulkPdfErrors,selectedBulkPdfOptions} from './bulkPdfSelection';
import {resolveBrand} from './brands';
import {apiUrl} from './api';
import {fetchApi} from './readCache';
import {buildBulkPricingPdf} from './generateBulkPricingPdf';
export type BulkCrmRecord={id:string;name:string;data:Record<string,unknown>};
export function bulkCrmPayload(worksheet:BulkWorksheet,record:BulkCrmRecord){
 const details=worksheet.customerDetails||{},dealId=details.crmDealId||String(record.data.crmDealId||'');
 if(!dealId)throw new Error('Associate a CRM deal with this quote before sending it to CRM.');
 const errors=bulkPdfErrors(worksheet,selectedBulkPdfOptions(worksheet),'customer');
 if(errors.length)throw new Error(errors.join(' '));
 const summary=bulkSummary(worksheet),approval=worksheet.quoteApproval;
 return {customerName:worksheet.customer,contactName:worksheet.contact,phone:details.phone||'',email:details.email||'',crmDealId:dealId,crmAccountId:details.crmAccountId||record.data.crmAccountId||'',crmContactId:details.crmContactId||record.data.crmContactId||'',crmQuoteId:record.data.crmQuoteId||'',quoteId:record.id,quoteName:record.name,quoteVersion:record.data.quoteVersion||1,quoteFamilyKey:record.data.quoteFamilyKey||`bulk|${record.id}`,productName:worksheet.lines.map(line=>line.product.name||line.product.sku).join(' / '),productSku:worksheet.lines.map(line=>line.product.sku).filter(Boolean).join(' / '),salesRepresentative:details.salesRep||'Justin Jordan',brand:resolveBrand(worksheet.brandId).label,projectType:'Bulk',pdfDownloadUrlFieldApiName:'PDF_Download_URL',approvalStatus:approval?.status||'Draft',approvalChangeRequested:approval?.syncPending===true,approvalDate:approval?.decidedAt,approvalBy:approval?.decidedBy,approvalByEmail:approval?.decidedByEmail,approvalByCrmUserId:approval?.decidedByCrmUserId,totalRevenue:summary.revenue,ourCost:summary.cost,marginPercent:summary.margin,
 lineItems:summary.lines.map(({line,tier,result})=>{
  if(!result||!tier)throw new Error('Select a quantity tier for every SKU.');
  const views=bulkTierViews(line,tier,worksheet.displayUom||'lb'),quantity=views.quantity.displayQuantity(result.quantity);
  // CRM's existing endpoint requires quantity >= 1. Sub-unit orders are one lot,
  // with the precise ordered quantity and UOM retained in the description.
  const crmQuantity=quantity>=1?quantity:1;
  return {productCode:'PROCESS',description:`${line.product.sku} ${line.product.name} - ${quantity} ${views.quantity.label}; ${views.sell.sellingRate(result)} USD / ${views.sell.rateUnit}${quantity<1?'; 1 order lot':''}`,quantity:crmQuantity,unitPrice:result.revenue/crmQuantity,total:result.revenue};
 })};
}
const base64=(bytes:Uint8Array)=>{let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);};
/** Same CRM endpoints as Customer project; retain identity before any PDF follow-up. */
export async function sendBulkCrm(worksheet:BulkWorksheet,record:BulkCrmRecord,onIdentity:(record:BulkCrmRecord)=>void,{fetcher=fetchApi,buildPdf=buildBulkPricingPdf}={}){
 const payload=bulkCrmPayload(worksheet,record);
 // Generate/validate customer output before any external CRM write.
 const pdf=await buildPdf({...worksheet,title:record.name},selectedBulkPdfOptions(worksheet),'customer');
 const response=await fetcher(apiUrl('/crm/push-quote'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),result=await response.json();
 if(!response.ok||!result.success||!result.quoteId)throw new Error(result.error||'Failed to push to CRM');
 const next={...record,data:{...record.data,...(result.approval?{bulkWorksheet:{...worksheet,quoteApproval:{...worksheet.quoteApproval,...result.approval,syncPending:false}}}:{}),crmDealId:payload.crmDealId,crmAccountId:payload.crmAccountId,crmContactId:payload.crmContactId,crmDealName:worksheet.customerDetails?.dealName||record.data.crmDealName||'',crmQuoteId:String(result.quoteId),crmQuoteNumber:String(result.quoteNumber||result.quoteId),sentToCrm:true,quoteAuditLog:[...(Array.isArray(record.data.quoteAuditLog)?record.data.quoteAuditLog:[]),{id:crypto.randomUUID(),action:result.operation==='updated'?'crm_updated':'sent_to_crm',timestamp:new Date().toISOString(),crmQuoteId:String(result.quoteId)}]}};
 onIdentity(next);
 const linked=await fetcher(apiUrl(`/quotes/${record.id}`),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({quote_name:record.name,quote_data:JSON.stringify(next.data)})});
 if(!linked.ok)throw new Error('CRM quote saved, but its link could not be saved back to the worksheet. The link is retained in this draft; retry to update the same CRM quote.');
 if(result.operation!=='updated'&&result.quoteEventType==='First Quote'&&result.dealStageUpdate?.success===false)throw new Error('CRM quote saved, but the Deal stage did not update. Retry to update the same CRM quote.');
 if(result.approvalStatusUpdate?.success===false)throw new Error('CRM quote saved, but approval fields did not update. Retry to update the same CRM quote.');
 const upload=await fetcher(apiUrl('/crm/upload-quote-pdf'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quoteId:result.quoteId,quoteNumber:next.data.crmQuoteNumber,productName:payload.productName,productSku:payload.productSku,customerName:worksheet.customer,pdfDownloadUrlFieldApiName:'PDF_Download_URL',quotePdf:{filename:pdf.filename,contentType:'application/pdf',base64:base64(new Uint8Array(pdf.doc.output('arraybuffer'))),fieldApiName:'Quote_PDF'}})}),uploaded=await upload.json();
 if(!upload.ok||!uploaded.success)throw new Error(`CRM quote saved, but PDF upload failed: ${uploaded.error||uploaded.quotePdfAttachment?.message||'Please retry.'}`);
 return {record:next,operation:result.operation==='updated'?'updated':'created'};
}
