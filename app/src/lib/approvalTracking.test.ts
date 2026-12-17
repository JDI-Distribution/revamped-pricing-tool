import {describe,it,expect} from 'vitest';
import {draftApproval,recordApproval,unrequestedCustomerApproval} from './approvalTracking';
import {blankBulkWorksheet,bulkSummary,simplifyBulkWorksheet} from './bulkPricing';
import {allBulkPdfOptions,bulkPdfErrors} from './bulkPdfSelection';

const user={name:'Review User',email:'review.user@example.com'},at='2026-11-16T18:30:00Z';
const fixture=()=>{const w=blankBulkWorksheet(),line=w.lines[0];Object.assign(line.product,{sku:'TEST',name:'Product',landedCost:'2',costStatus:'confirmed'});Object.assign(line.tiers[0],{quantity:'10',margin:'20'});line.charges=[{id:'setup',description:'Setup',basis:'fixed',amount:'6',status:'confirmed'}];return w;};
describe('optional Bulk approval and recipe metadata',()=>{
  it('records explicit decisions with the reviewer and timestamp',()=>{
    expect(recordApproval('Approved',user,at)).toEqual({status:'Approved',decidedAt:at,decidedBy:user.name,decidedByEmail:user.email,decidedByCrmUserId:''});
    expect(recordApproval('Pending',user,at).decidedAt).toBe(at);
    expect(recordApproval('Rejected',{email:user.email},at).decidedBy).toBe(user.email);
  });
  it('clears decision identity when explicitly returning to an undecided status',()=>{
    expect(recordApproval('Draft',user,at)).toEqual(draftApproval());
    expect(recordApproval('Not requested',user,at).decidedBy).toBe('');
    expect(unrequestedCustomerApproval().status).toBe('Not requested');
  });
  it('does not assign approvals to older worksheets or revive archived approval metadata',()=>{
    const w=fixture();w.pricingApproval={by:'Legacy reviewer',at,reference:'Historical',snapshot:'old'};
    const before=JSON.stringify(w),loaded=simplifyBulkWorksheet(w);
    expect(loaded.quoteApproval).toBeUndefined();expect(loaded.customerApproval).toBeUndefined();
    expect(loaded.lines[0].recipe).toBeUndefined();draftApproval();unrequestedCustomerApproval();
    expect(JSON.stringify(w)).toBe(before);
  });
  it('round-trips approval records and per-SKU recipes without changing pricing',()=>{
    const w=fixture(),before=bulkSummary(w);
    w.quoteApproval=recordApproval('Approved',user,at);w.customerApproval=recordApproval('Pending',user,at);
    w.lines[0].recipe={id:'a_1786992664513',name:'Sprinkle recipe'};
    const loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify(w))),after=bulkSummary(loaded);
    expect(loaded.quoteApproval).toEqual(w.quoteApproval);expect(loaded.customerApproval).toEqual(w.customerApproval);expect(loaded.lines[0].recipe).toEqual(w.lines[0].recipe);
    expect(after.cost).toBe(before.cost);expect(after.revenue).toBe(32.5);expect(after.profit).toBe(before.profit);
  });
  it('does not let approval tracking turn pending costs into zero or bypass export validation',()=>{
    const w=fixture();w.lines[0].charges.push({id:'freight',description:'Pending freight',basis:'fixed',amount:null});
    const errors=bulkPdfErrors(w,allBulkPdfOptions(w),'customer');expect(errors.length).toBeGreaterThan(0);
    w.quoteApproval=recordApproval('Approved',user,at);w.customerApproval=recordApproval('Approved',user,at);
    expect(bulkPdfErrors(w,allBulkPdfOptions(w),'customer')).toEqual(errors);expect(w.lines[0].charges.at(-1)!.amount).toBeNull();expect(bulkSummary(w).economicsReady).toBe(false);
  });
});
