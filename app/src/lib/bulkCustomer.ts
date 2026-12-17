import type {BulkWorksheet} from './bulkPricing';
import {apiUrl} from './api';
import {fetchApi} from './readCache';

export interface BulkCustomerDetails {
 customerId?:string;dealName?:string;phone?:string;email?:string;salesRep?:string;
 crmDealId?:string;crmAccountId?:string;crmContactId?:string;
}
export function bulkCustomerDetails(worksheet:BulkWorksheet){
 return {customerId:'',dealName:'',phone:'',email:'',salesRep:'Justin Jordan',crmDealId:'',crmAccountId:'',crmContactId:'',...worksheet.customerDetails};
}
/** Optional metadata adapter; old account/contact fields remain authoritative. */
export function restoreBulkCustomerDetails(worksheet:BulkWorksheet,legacy:Record<string,unknown>={},dealName?:unknown):BulkWorksheet {
 if(worksheet.customerDetails)return worksheet;
 const details:BulkCustomerDetails={};
 for(const key of ['customerId','phone','email','salesRep'] as const)if(typeof legacy[key]==='string'&&legacy[key])details[key]=legacy[key];
 if(typeof dealName==='string'&&dealName)details.dealName=dealName;
 return Object.keys(details).length?{...worksheet,customerDetails:details}:worksheet;
}
type Fetcher=(input:RequestInfo|URL,init?:RequestInit)=>Promise<Response>;
/** Bounded, read-only CRM lookups; usable URL values survive lookup failures. */
export async function loadBulkCrmCustomer(params:URLSearchParams,fetcher:Fetcher=fetchApi){
 const text=(v:unknown)=>typeof v==='string'?v.trim():'';
 let customer=params.get('company')||'',contact=params.get('contactName')||'';
 const details:BulkCustomerDetails={customerId:params.get('customerId')||'',dealName:params.get('crmDealName')||'',phone:params.get('phone')||'',email:params.get('email')||'',salesRep:params.get('salesRep')||'',crmDealId:params.get('crmDealId')||'',crmAccountId:params.get('crmAccountId')||'',crmContactId:params.get('crmContactId')||params.get('contactId')||''};
 const warnings:string[]=[];
 const get=async(path:string)=>{const response=await fetcher(apiUrl(path));const body=await response.json();if(!response.ok||!body.data)throw new Error('CRM lookup unavailable');return body.data as Record<string,unknown>;};
 if(details.crmDealId){try{
  const data=await get(`/crm/deal-contact?dealId=${encodeURIComponent(details.crmDealId)}`);
  customer=text(data.accountName)||customer;contact=text(data.contactName)||contact;
  details.dealName=text(data.dealName)||details.dealName;details.customerId=text(data.accountNumber)||details.customerId;
  details.phone=text(data.phone)||details.phone;details.email=text(data.email)||details.email;
  details.crmAccountId=text(data.accountId)||details.crmAccountId;details.crmContactId=text(data.contactId)||details.crmContactId;
  details.salesRep=text(data.salesRep)||text(data.ownerName)||details.salesRep;
 }catch{warnings.push('The CRM deal details could not be loaded.');}}
 if(details.crmContactId){try{
  const data=await get(`/crm/contact?contactId=${encodeURIComponent(details.crmContactId)}`);
  customer=text(data.company)||customer;contact=text(data.contactName)||contact;
  details.customerId=text(data.customerId)||details.customerId;details.phone=text(data.phone)||details.phone;details.email=text(data.email)||details.email;
  details.crmAccountId=text(data.accountId)||details.crmAccountId;details.crmContactId=text(data.contactId)||details.crmContactId;
  details.salesRep=details.salesRep||text(data.salesRep);
 }catch{warnings.push('The CRM contact details could not be loaded.');}}
 details.salesRep=details.salesRep||'Justin Jordan';
 return {customer,contact,customerDetails:details,warning:warnings.length?`${warnings.join(' ')} Available launch details were retained; review the fields below.`:''};
}
