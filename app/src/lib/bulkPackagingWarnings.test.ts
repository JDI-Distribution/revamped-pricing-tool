import {describe,it,expect,vi} from 'vitest';
import {blankBulkWorksheet,blankBulkFormat,calculateBulkTier,bulkCsv} from './bulkPricing';
import {bulkCrmPayload,sendBulkCrm} from './bulkCrm';
import {bulkPdfErrors,selectedBulkPdfOptions} from './bulkPdfSelection';
const fixture=()=>{
 const w=blankBulkWorksheet();w.customer='Buyer';w.customerDetails={crmDealId:'123'};
 const l=w.lines[0];Object.assign(l.product,{sku:'BKS450',name:'Product',landedCost:'2',moq:'0',costStatus:'confirmed'});
 const f=blankBulkFormat();Object.assign(f,{name:'11x8x6',pounds:'20',incrementPackages:'1'});l.product.formats=[f];l.formatId=f.id;
 Object.assign(l.tiers[0],{quantity:'36650',quantityEntry:'lb',pricingMode:'price',sellPrice:'8.49',sellUom:'lb'});
 l.charges=[{id:'p',description:'Container handling',basis:'per_package',amount:'1',status:'confirmed'}];return w;
};
describe('Bulk packaging increments are advisory',()=>{
 it('keeps the ordered weight, revenue and whole-container costing without blocking CRM/PDF',()=>{
  const w=fixture(),l=w.lines[0],before=JSON.stringify(w),r=calculateBulkTier(l,l.tiers[0]);
  expect(r.valid).toBe(true);expect(r.quantity).toBe(36650);expect(r.packages).toBe(1833);expect(r.packageEquivalent).toBe(1832.5);expect(r.charges).toBe(1833);expect(r.totalCost).toBe(75133);expect(r.revenue).toBeCloseTo(36650*8.49);expect(r.warnings).toHaveLength(1);
  expect(bulkPdfErrors(w,selectedBulkPdfOptions(w))).toEqual([]);expect(bulkCsv(w)).toContain('Ordered quantity is not a whole packaging increment');
  const p=bulkCrmPayload(w,{id:'777',name:'Saved',data:{crmQuoteId:'999'}});expect(p.lineItems[0].quantity).toBe(36650);expect(p.totalRevenue).toBeCloseTo(r.revenue);expect(p.crmQuoteId).toBe('999');expect(JSON.stringify(w)).toBe(before);
 });
 it('allows an off-increment container count and keeps valid whole increments quiet',()=>{
  const w=fixture(),l=w.lines[0];l.product.formats[0].incrementPackages='2';l.tiers[0].quantity='60';let r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.packages).toBe(3);expect(r.partialPackage).toBe(false);expect(r.warnings).toHaveLength(1);
  l.tiers[0].quantity='80';r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.warnings).toEqual([]);
 });
 it('still blocks pending costs, invalid prices and actual order minimum violations',()=>{
  for(const change of ['pending','price','minimum']){const w=fixture(),l=w.lines[0];if(change==='pending')l.product.landedCost='';if(change==='price')l.tiers[0].sellPrice='0';if(change==='minimum')l.product.moq='40000';expect(bulkPdfErrors(w,selectedBulkPdfOptions(w)).length).toBeGreaterThan(0);expect(()=>bulkCrmPayload(w,{id:'777',name:'Saved',data:{}})).toThrow();}
 });
 it('sends an existing CRM quote with exact customer quantity and retains the worksheet',async()=>{
  const w=fixture(),before=JSON.stringify(w);const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{if(String(input).endsWith('/crm/push-quote')){const p=JSON.parse(String(init?.body));expect(p.lineItems[0].quantity).toBe(36650);expect(p.crmQuoteId).toBe('999');return new Response(JSON.stringify({success:true,quoteId:'999',operation:'updated'}));}return new Response(JSON.stringify({success:true}));});
  await expect(sendBulkCrm(w,{id:'777',name:'Saved',data:{crmQuoteId:'999'}},()=>{},{fetcher,buildPdf:async()=>({doc:{output:()=>new Uint8Array([37,80,68,70]).buffer},filename:'Customer.pdf'}) as never})).resolves.toMatchObject({operation:'updated'});expect(fetcher).toHaveBeenCalledTimes(3);expect(JSON.stringify(w)).toBe(before);
 });
});
