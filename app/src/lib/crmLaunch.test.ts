import { describe, expect, it } from "vitest";
import { isFreshCrmCreateLaunch,pricingWorkflowTarget,shouldShowPricingChoice } from "./crmLaunch";

describe('pricing workflow navigation',()=>{
 it('preserves CRM create parameters from the hash after choosing Customer project',()=>{
  const route=pricingWorkflowTarget('customer','','#/pricing-mode?source=crm&crmDealId=123&contactName=Julia+Wolfe&mode=create');
  expect(route).toBe('/customer-project?source=crm&crmDealId=123&contactName=Julia+Wolfe&mode=create');
  expect(isFreshCrmCreateLaunch('',`#${route}`)).toBe(true);
 });
 it('merges query locations with hash values taking priority and preserves edit/revise intent',()=>{
  const route=pricingWorkflowTarget('customer','?source=crm&mode=create&company=Buyer','#/pricing-mode?mode=edit&crmQuoteId=456');
  expect(route).toBe('/customer-project?source=crm&mode=edit&company=Buyer&crmQuoteId=456');
  expect(isFreshCrmCreateLaunch('',`#${route}`)).toBe(false);
 });
 it('keeps Bulk launch context too and leaves ordinary navigation free of query markers',()=>{
  expect(pricingWorkflowTarget('bulk','','#/pricing-mode?source=crm&crmDealId=123')).toBe('/bulk?source=crm&crmDealId=123');
  expect(pricingWorkflowTarget('customer','')).toBe('/customer-project');
  expect(pricingWorkflowTarget('bulk','')).toBe('/bulk');
 });
});

describe("isFreshCrmCreateLaunch", () => {
  it("recognizes a new quote launched from a CRM deal", () => {
    expect(isFreshCrmCreateLaunch("?source=crm&crmDealId=2612569000196092013")).toBe(true);
    expect(isFreshCrmCreateLaunch("", "#/?source=crm&crmDealId=2612569000196092013")).toBe(true);
  });

  it("does not blank quotes opened for editing or revision", () => {
    expect(isFreshCrmCreateLaunch("?source=crm&mode=edit&crmDealId=1")).toBe(false);
    expect(isFreshCrmCreateLaunch("", "#/?source=crm&mode=edit&crmDealId=1")).toBe(false);
    expect(isFreshCrmCreateLaunch("?source=crm&mode=revise&crmQuoteId=2")).toBe(false);
  });

  it("does not treat direct quote links as new CRM quotes", () => {
    expect(isFreshCrmCreateLaunch("?source=crm&quoteId=2")).toBe(false);
    expect(isFreshCrmCreateLaunch("?quoteId=2")).toBe(false);
  });
});

describe('CRM root entry pricing choice',()=>{
 it('always asks pricing type for new CRM launches, even with remembered Customer mode',()=>{
  for(const remembered of [false,true]){
   expect(shouldShowPricingChoice(false,remembered,'','#/?source=crm&crmDealId=123')).toBe(true);
   expect(shouldShowPricingChoice(false,remembered,'?source=crm&crmDealId=123')).toBe(true);
  }
 });
 it('bypasses the pricing picker for CRM edit/revise and saved quote links',()=>{
  for(const hash of ['#/?source=crm&mode=edit&crmQuoteId=5','#/?source=crm&mode=revise&crmDealId=4','#/?quoteId=9'])expect(shouldShowPricingChoice(false,false,'',hash)).toBe(false);
 });
 it('retains ordinary remembered mode behavior and explicit Pricing types navigation',()=>{
  expect(shouldShowPricingChoice(false,true,'','#/')).toBe(false);
  expect(shouldShowPricingChoice(false,false,'','#/')).toBe(true);
  expect(shouldShowPricingChoice(true,true,'','#/pricing-mode')).toBe(true);
 });
});
