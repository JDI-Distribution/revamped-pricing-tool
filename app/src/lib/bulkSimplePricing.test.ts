import {describe,it,expect} from "vitest";
import {blankBulkWorksheet,bulkLine,calculateBulkTier,calculateBulkCharge,changeBulkQuantityEntry,bulkTierQuantityFromPounds,bulkCsv,bulkSummary,simplifyBulkWorksheet,updateBulkTierPricing,type BulkQuantityUnit} from "./bulkPricing";
import {allBulkPdfOptions,bulkPdfErrors} from "./bulkPdfSelection";
function fixture(){const l=bulkLine();Object.assign(l.product,{sku:"BULK",landedCost:"2",moq:"0",formats:[{id:"case",name:"Case",pounds:"2.0625",incrementPackages:"2"}]});l.formatId="case";Object.assign(l.tiers[0],{quantity:"4",quantityEntry:"packages",margin:"20"});return l;}
describe("simple Bulk pricing",()=>{
  it("supports weight UOMs without packaging and preserves the existing pounds default",()=>{
    const l=fixture();l.product.formats=[];l.formatId="";
    for(const [quantity,quantityEntry] of [["1","lb"],["16","oz"],["453.592","g"],["0.453592","kg"]] as const){const r=calculateBulkTier(l,{...l.tiers[0],quantity,quantityEntry});expect(r.valid).toBe(true);expect(r.quantity).toBeCloseTo(1,12);expect(r.totalCost).toBeCloseTo(2,12);expect(r.revenue).toBeCloseTo(2.5,12);}
    expect(calculateBulkTier(l,{...l.tiers[0],quantity:"1",quantityEntry:undefined}).quantity).toBe(1);
  });
  it("converts the current physical quantity when switching UOM while retaining tier cost and held price",()=>{
    const l=fixture();Object.assign(l.tiers[0],{quantity:"8.25",quantityEntry:"lb",landedCost:"1.5",pricingMode:"price",sellPrice:"4"});const before=calculateBulkTier(l,l.tiers[0]);
    for(const unit of ["oz","g","kg","packages","lb"] as BulkQuantityUnit[]){l.tiers[0]={...l.tiers[0],...changeBulkQuantityEntry(l,l.tiers[0],unit)};const r=calculateBulkTier(l,l.tiers[0]);expect(r.quantity).toBeCloseTo(before.quantity,10);expect(r.revenue).toBeCloseTo(before.revenue,10);expect(r.landedTotal).toBeCloseTo(before.landedTotal!,10);expect(l.tiers[0].landedCost).toBe("1.5");expect(l.tiers[0].pricingMode).toBe("price");}
  });
  it("converts kilograms directly to grams without a spurious decimal tail or price change",()=>{
    const l=fixture();l.product.formats=[];l.formatId="";Object.assign(l.tiers[0],{quantity:"1",quantityEntry:"kg"});const before=calculateBulkTier(l,l.tiers[0]);const tier={...l.tiers[0],...changeBulkQuantityEntry(l,l.tiers[0],"g")};expect(tier.quantity).toBe("1000");expect(calculateBulkTier(l,tier).quantity).toBe(before.quantity);expect(calculateBulkTier(l,tier).revenue).toBe(before.revenue);
  });
  it("applies package adjustments in the chosen weight UOM instead of treating the suggested pounds as kilograms",()=>{
    const l=fixture();Object.assign(l.tiers[0],{quantity:"1",quantityEntry:"kg"});const r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(false);const entered=bulkTierQuantityFromPounds(l,l.tiers[0],r.suggestedQuantity);const adjusted=calculateBulkTier(l,{...l.tiers[0],quantity:String(entered)});expect(adjusted.valid).toBe(true);expect(adjusted.quantity).toBeCloseTo(r.suggestedQuantity,12);expect(adjusted.packages%2).toBeCloseTo(0,10);
  });
  it("retains entered UOMs through save/reopen and labels independent rate units in exports",()=>{
    const l=fixture();l.product.formats=[];l.formatId="";Object.assign(l.tiers[0],{quantity:"16",quantityEntry:"oz"});const w=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),lines:[l]})));expect(w.lines[0].tiers[0].quantityEntry).toBe("oz");expect(bulkSummary(w).quantity).toBe(1);expect(bulkCsv(w)).toContain('"16","oz"');
  });
  it("prices each quantity tier from its own optional landed cost and leaves other tiers unchanged",()=>{
    const l=fixture(),tier={...l.tiers[0],id:"discount",quantity:"8",landedCost:"1.5"};l.tiers.push(tier);
    expect(calculateBulkTier(l,l.tiers[0]).totalCost).toBe(16.5);let r=calculateBulkTier(l,tier);expect(r.quantity).toBe(16.5);expect(r.landedCost).toBe("1.5");expect(r.landedCostOverride).toBe(true);expect(r.landedTotal).toBe(24.75);expect(r.revenue).toBe(30.9375);expect(r.costPerPackage).toBe(3.09375);
    l.product.landedCost="3";expect(calculateBulkTier(l,l.tiers[0]).totalCost).toBe(24.75);expect(calculateBulkTier(l,tier).totalCost).toBe(24.75);
  });
  it("clears a tier override back to the SKU rate and distinguishes explicit zero from a missing cost",()=>{
    const l=fixture();l.tiers[0].landedCost="0";let r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.landedTotal).toBe(0);expect(r.revenue).toBe(0);
    l.tiers[0].landedCost="";r=calculateBulkTier(l,l.tiers[0]);expect(r.landedCostOverride).toBe(false);expect(r.landedTotal).toBe(16.5);
    l.product.landedCost="";expect(calculateBulkTier(l,l.tiers[0]).incomplete).toBe(true);l.tiers[0].landedCost="1";expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(true);
  });
  it("keeps a manual selling price held when tier costs change, and rejects invalid tier costs",()=>{
    const l=fixture();l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"4"});l.tiers[0]=updateBulkTierPricing(l.tiers[0],{landedCost:"3"});let r=calculateBulkTier(l,l.tiers[0]);expect(l.tiers[0].pricingMode).toBe("price");expect(r.sellPerLb).toBe(4);expect(r.margin).toBe(25);
    for(const landedCost of ["-1","Infinity","NaN","1e300"]){expect(calculateBulkTier(l,{...l.tiers[0],landedCost}).valid).toBe(false);}
    l.tiers[0]=updateBulkTierPricing(l.tiers[0],{margin:"20"});r=calculateBulkTier(l,l.tiers[0]);expect(r.sellPerLb).toBe(3.75);
  });
  it("saves overrides and exports the actual per-tier base costs instead of repeating the SKU default",()=>{
    const l=fixture();l.tiers[0].landedCost="1.5";const w=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),lines:[l]})));expect(w.lines[0].tiers[0].landedCost).toBe("1.5");const csv=bulkCsv(w);expect(csv).toContain('"Base landed product cost","per lb","1.5","8.25","12.3750"');expect(csv).toContain('Quantity-tier rate');expect(csv).toContain('Landed cost source');
  });
  it("reconciles pounds, fractional package weights, per-package prices and totals without intermediate rounding",()=>{
    const l=fixture(),r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.quantity).toBe(8.25);expect(r.packages).toBe(4);expect(r.totalCost).toBe(16.5);expect(r.costPerPackage).toBe(4.125);expect(r.sellPerLb).toBe(2.5);expect(r.sellPerPackage).toBe(5.15625);expect(r.sellPerPackage*r.packages).toBe(r.revenue);
  });
  it("switches entry units transparently without changing pricing authority or total pounds",()=>{
    const l=fixture();l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"4"});const before=calculateBulkTier(l,l.tiers[0]);l.tiers[0]={...l.tiers[0],...changeBulkQuantityEntry(l,l.tiers[0],"lb")};expect(l.tiers[0].quantity).toBe("8.25");expect(calculateBulkTier(l,l.tiers[0]).revenue).toBe(before.revenue);expect(l.tiers[0].pricingMode).toBe("price");l.tiers[0]={...l.tiers[0],...changeBulkQuantityEntry(l,l.tiers[0],"packages")};expect(l.tiers[0].quantity).toBe("4");
  });
  it("suggests package adjustments without silently increasing quantity",()=>{
    const l=fixture();l.tiers[0].quantity="3";const r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(false);expect(r.quantity).toBe(6.1875);expect(r.packages).toBe(3);expect(r.suggestedQuantity).toBe(8.25);expect(l.tiers[0].quantity).toBe("3");
    l.product.moq="10";expect(calculateBulkTier(l,l.tiers[0]).suggestedQuantity).toBe(12.375);
  });
  it("offers the order minimum even without a packaging format",()=>{
    const l=fixture();l.product.formats=[];l.formatId="";l.product.moq="100";Object.assign(l.tiers[0],{quantity:"10.5",quantityEntry:"lb"});const r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(false);expect(r.suggestedQuantity).toBe(100);expect(r.quantity).toBe(10.5);
  });
  it("applies fixed and all variable charge bases separately to each tier",()=>{
    const l=fixture();l.charges=[{id:"f",description:"Setup",basis:"fixed",amount:"10"},{id:"w",description:"Freight",basis:"per_lb",amount:".5"},{id:"p",description:"Labels",basis:"per_package",amount:".1",unitsPerItem:"2"},{id:"u",description:"Custom item",basis:"per_unit",amount:".2",unitWeightLb:"1"}];
    let r=calculateBulkTier(l,l.tiers[0]);expect(r.chargeDetails.map(d=>d.total)).toEqual([10,4.125,.8,1.8]);expect(r.charges).toBeCloseTo(16.725);
    const tier={...l.tiers[0],id:"larger",quantity:"8"};r=calculateBulkTier(l,tier);expect(r.chargeDetails.map(d=>d.count)).toEqual([1,16.5,16,17]);expect(r.chargeDetails[0].total).toBe(10);
  });
  it("distinguishes pending amounts from confirmed zero and exposes known costs without a made-up margin",()=>{
    const l=fixture();l.charges=[{id:"p",description:"Freight pending",basis:"fixed",amount:null,status:"estimated"}];let r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(false);expect(r.incomplete).toBe(true);expect(r.chargeDetails[0].total).toBeNull();expect(r.knownCostSubtotal).toBe(16.5);expect(Number.isNaN(r.revenue)).toBe(true);expect(Number.isNaN(r.margin)).toBe(true);
    l.charges[0].amount="0";l.charges[0].status="confirmed";r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.chargeDetails[0].total).toBe(0);expect(r.revenue).toBe(20.625);
  });
  it("does not convert a blank landed cost to zero even if status says Confirmed",()=>{
    const l=fixture();l.product.landedCost="";l.product.costStatus="confirmed";l.charges=[{id:"fixed",description:"Known setup",basis:"fixed",amount:"26"}];const r=calculateBulkTier(l,l.tiers[0]);expect(r.landedTotal).toBeNull();expect(r.knownCostSubtotal).toBe(26);expect(r.incomplete).toBe(true);
    l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"4"});const manual=calculateBulkTier(l,l.tiers[0]);expect(manual.revenue).toBe(33);expect(Number.isNaN(manual.margin)).toBe(true);
  });
  it("excludes disabled pending costs and preserves their settings",()=>{
    const l=fixture();l.charges=[{id:"p",description:"Pending",basis:"fixed",amount:null,enabled:false}];expect(calculateBulkCharge(l,l.tiers[0],l.charges[0]).total).toBe(0);expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(true);expect(l.charges[0].amount).toBeNull();
  });
  it("calculates $26 at 20% gross margin as $32.50 and holds the last-edited price field",()=>{
    const l=fixture();l.product.landedCost="0";l.charges=[{id:"fixed",description:"Known cost",basis:"fixed",amount:"26"}];let r=calculateBulkTier(l,l.tiers[0]);expect(r.revenue).toBe(32.5);expect(r.margin).toBe(20);
    l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"4"});l.charges[0].amount="27";r=calculateBulkTier(l,l.tiers[0]);expect(r.revenue).toBe(33);expect(r.margin).toBeCloseTo(6/33*100);
    l.tiers[0]=updateBulkTierPricing(l.tiers[0],{margin:"20"});expect(calculateBulkTier(l,l.tiers[0]).revenue).toBe(33.75);
  });
  it("allows Estimated pricing without approval and exports the same cost breakdown with pending labels",()=>{
    const l=fixture(),w={...blankBulkWorksheet(),lines:[l]};expect(bulkPdfErrors(w,allBulkPdfOptions(w))).toEqual([]);expect(bulkCsv(w)).toContain('Estimated');
    l.charges=[{id:"pending",description:"Supplier pending",basis:"fixed",amount:null,note:"Awaiting quote"}];const csv=bulkCsv(w);expect(csv).toContain('known-cost subtotal');expect(csv).toContain('"Supplier pending","Fixed cost for this quantity","","1","","Pending","Awaiting quote"');expect(bulkPdfErrors(w,allBulkPdfOptions(w),"preliminary")).toEqual([]);expect(bulkPdfErrors(w,allBulkPdfOptions(w)).join()).toContain('amount pending');
  });
  it("keeps selected-tier totals separate and preserves old saved worksheets without status fields",()=>{
    const l=fixture();delete l.product.costStatus;delete l.tiers[0].quantityEntry;l.tiers[0].quantity="8.25";l.tiers.push({id:"b",quantity:"16.5",margin:"10"});l.selectedTierId="b";const w={...blankBulkWorksheet(),lines:[l]},before=JSON.stringify(w),loaded=simplifyBulkWorksheet(JSON.parse(before));expect(JSON.stringify(w)).toBe(before);expect(loaded.lines).toEqual(w.lines);expect(bulkSummary(loaded).quantity).toBe(16.5);expect(bulkSummary(loaded).cost).toBe(33);
  });
});

describe("generic Bulk per-unit charges",()=>{
  it("uses individual packaging counts for freight across quantity UOMs and retains saved charges",()=>{
    const l=fixture();l.product.formats[0]={id:"case",name:"Case",pounds:"10",incrementPackages:"1",structure:[{id:"unit",name:"Bag",pounds:"1",units:""},{id:"case",name:"Case",pounds:"",units:"10"}]};
    l.charges=[{id:"shipping",description:"Shipping",basis:"per_filled_unit",amount:".25"}];
    for(const [quantity,quantityEntry] of [["1000","units"],["100","packages"],["1000","lb"],["16000","oz"]] as const){
      const t={...l.tiers[0],quantity,quantityEntry},r=calculateBulkTier(l,t);expect(r.valid).toBe(true);expect(r.chargeDetails[0].count).toBe(1000);expect(r.charges).toBe(250);expect(r.totalCost).toBe(2250);
    }
    const loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),lines:[l]})));expect(loaded.lines[0].charges).toEqual(l.charges);expect(bulkCsv(loaded)).toContain('per_filled_unit');
  });
  it("requires a defined unit weight and keeps pending, zero, multipliers and exclusions distinct",()=>{
    const l=fixture(),t=l.tiers[0],c={id:"shipping",description:"Shipping",basis:"per_filled_unit" as const,amount:null as string|null};
    expect(calculateBulkCharge(l,t,c).pending).toBe(true);expect(calculateBulkCharge(l,t,c).total).toBeNull();
    expect(calculateBulkCharge(l,t,{...c,amount:"0"}).total).toBe(0);
    expect(calculateBulkCharge(l,t,{...c,amount:"2",unitsPerItem:"3"}).total).toBe(24);
    expect(calculateBulkCharge(l,t,{...c,enabled:false}).total).toBe(0);
    l.product.formats=[];expect(calculateBulkCharge(l,t,{...c,amount:"2"}).error).toContain("packaging structure");
  });
});
