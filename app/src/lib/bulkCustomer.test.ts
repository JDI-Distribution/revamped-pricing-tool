import {describe,it,expect} from 'vitest';
import {bulkCustomerDetails,loadBulkCrmCustomer,restoreBulkCustomerDetails} from './bulkCustomer';
import {blankBulkWorksheet,simplifyBulkWorksheet} from './bulkPricing';
import {buildBulkQuoteSave} from './bulkQuoteSaving';
const reply=(data:unknown,status=200)=>new Response(JSON.stringify({data}),{status,headers:{'Content-Type':'application/json'}});
describe('Bulk customer information and CRM launch',()=>{
 it('loads deal/account/contact details and keeps the deal owner as sales representative with two bounded reads',async()=>{
  const calls:string[]=[];const result=await loadBulkCrmCustomer(new URLSearchParams('crmDealId=123&company=Old&contactName=Old+Contact'),async(input)=>{
   calls.push(String(input));return String(input).includes('deal-contact')?reply({accountName:'Deal company',dealName:'Deal project',accountNumber:'A-123',accountId:'88',contactId:'66',contactName:'Deal contact',salesRep:'Deal Owner'}):reply({company:'Buyer',contactName:'Contact Person',email:'contact@example.com',phone:'555',customerId:'A-124',contactId:'66',accountId:'88',salesRep:'Contact Owner'});
  });
  expect(calls).toEqual(['/server/quotes-api/crm/deal-contact?dealId=123','/server/quotes-api/crm/contact?contactId=66']);expect(result).toMatchObject({customer:'Buyer',contact:'Contact Person',customerDetails:{dealName:'Deal project',customerId:'A-124',email:'contact@example.com',phone:'555',salesRep:'Deal Owner',crmDealId:'123',crmAccountId:'88',crmContactId:'66'},warning:''});
 });
 it('supports contact-only launches and keeps URL-prefilled values when CRM is unavailable',async()=>{
  const contact=await loadBulkCrmCustomer(new URLSearchParams('contactId=7'),async()=>reply({company:'Contact Buyer',contactName:'Person',salesRep:'Contact Owner'}));expect(contact.customerDetails.salesRep).toBe('Contact Owner');expect(contact.customer).toBe('Contact Buyer');
  const params=new URLSearchParams('crmDealId=9&crmContactId=7&company=URL+Buyer&contactName=URL+Contact&email=buyer%40example.com&phone=123&crmDealName=URL+Deal&salesRep=URL+Rep&customerId=C-1');
  const result=await loadBulkCrmCustomer(params,async()=>reply(null,503));expect(result).toMatchObject({customer:'URL Buyer',contact:'URL Contact',customerDetails:{email:'buyer@example.com',phone:'123',dealName:'URL Deal',salesRep:'URL Rep',customerId:'C-1'}});expect(result.warning).toContain('retained');
 });
 it('does not fetch without a CRM record ID and never modifies the supplied URL parameters',async()=>{
  const params=new URLSearchParams('company=Buyer&contactName=Person'),before=params.toString();const result=await loadBulkCrmCustomer(params,async()=>{throw Error('Unexpected fetch');});expect(params.toString()).toBe(before);expect(result.customerDetails.salesRep).toBe('Justin Jordan');expect(result.warning).toBe('');
 });
 it('reads older worksheets without writing defaults and restores existing saved contact metadata when present',()=>{
  const w=blankBulkWorksheet();w.customer='Legacy Buyer';w.contact='Legacy Contact';const before=JSON.stringify(w);expect(bulkCustomerDetails(w).salesRep).toBe('Justin Jordan');expect(JSON.stringify(w)).toBe(before);expect(restoreBulkCustomerDetails(w)).toBe(w);
  const restored=restoreBulkCustomerDetails(w,{customerId:'LEG-1',phone:'555',email:'old@example.com',salesRep:'Legacy Rep'},'Legacy Deal');expect(restored.customer).toBe('Legacy Buyer');expect(restored.contact).toBe('Legacy Contact');expect(restored.customerDetails).toMatchObject({customerId:'LEG-1',email:'old@example.com',salesRep:'Legacy Rep',dealName:'Legacy Deal'});expect(restoreBulkCustomerDetails(restored,{email:'Other'})).toBe(restored);
 });
 it('round-trips complete Bulk details without changing pricing, approval, customer-project state, or source inputs',()=>{
  const w=blankBulkWorksheet();w.customer='Buyer';w.contact='Person';w.customerDetails={dealName:'Project',customerId:'C-1',phone:'555',email:'buyer@example.com',salesRep:'Custom Rep',crmDealId:'123',crmAccountId:'88',crmContactId:'66'};const before=JSON.stringify(w);
  for(const copy of [true,false]){const data=buildBulkQuoteSave(w,'Details',{},'QA',copy);expect(data.customer).toMatchObject({customer:'Buyer',name:'Person',email:'buyer@example.com',phone:'555',salesRep:'Custom Rep'});const loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify(data.bulkWorksheet)));expect(loaded.customerDetails).toEqual(w.customerDetails);expect(loaded.lines).toEqual(w.lines);expect(loaded.quoteApproval).toEqual(w.quoteApproval);expect(data.formData).toEqual({});}
  expect(JSON.stringify(w)).toBe(before);
 });
});
