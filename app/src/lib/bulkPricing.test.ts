import { describe, expect, it } from "vitest";
import { updateBulkTierPricing, bulkLine, blankBulkFormat, blankBulkProduct, simplifyBulkWorksheet, bulkSummary, bulkCsv, calculateBulkTier, type BulkWorksheet } from "./bulkPricing";
const line = () => {
  const product = blankBulkProduct();Object.assign(product,{sku:"SALT",name:"Salt",landedCost:"2",moq:"100"});product.formats=[blankBulkFormat()];Object.assign(product.formats[0],{name:"Bag",pounds:"25",incrementPackages:"1"});
  const result=bulkLine(product);Object.assign(result.tiers[0],{quantity:"100",margin:"20"});return result;
};
describe("Bulk economics",()=>{
  it("preserves the worksheet brand and defaults older worksheets to JDI",()=>{
    const w={version:1,title:"Legacy",customer:"",contact:"",notes:"",lines:[line()]} as BulkWorksheet;
    expect(simplifyBulkWorksheet(w).brandId).toBe("jdi");
    for(const brandId of ["bakell","brewglitter","pfg"] as const)expect(simplifyBulkWorksheet({...w,brandId}).brandId).toBe(brandId);
  });
  it("prices by weight with only a SKU, landed cost, MOQ quantity and margin",()=>{
    const l=bulkLine();l.product.sku="BULK";l.product.landedCost="2";Object.assign(l.tiers[0],{quantity:"100.5",margin:"20"});
    const result=calculateBulkTier(l,l.tiers[0]);expect(result.valid).toBe(true);expect(result.sellPerLb).toBe(2.5);expect(result.quantity).toBe(100.5);
  });
  it("preserves every saved MOQ and configured package while removing empty legacy placeholders",()=>{
    const l=line();l.tiers.push({id:"second",quantity:"500",margin:"15"},{id:"third",quantity:"1000",margin:"10"});l.selectedTierId="third";
    l.product.formats.push(blankBulkFormat());const w={version:1,title:"Saved",customer:"",contact:"",notes:"",lines:[l]} as BulkWorksheet;
    const migrated=simplifyBulkWorksheet(w);expect(migrated.lines[0].tiers).toEqual(l.tiers);expect(migrated.lines[0].selectedTierId).toBe("third");expect(migrated.lines[0].product.formats).toHaveLength(1);expect(migrated.lines[0].formatId).toBe(l.formatId);
    expect(l.product.formats).toHaveLength(2);
  });
  it("uses gross margin, not markup",()=>{const l=line(),r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.totalCost).toBe(200);expect(r.sellPerLb).toBe(2.5);expect(r.revenue).toBe(250);expect(r.profit/r.revenue).toBeCloseTo(.2);});
  it("includes fixed and per-pound charges once in each alternative tier",()=>{const l=line();l.charges=[{id:"f",description:"Freight",basis:"fixed",amount:"50"},{id:"label",description:"Label",basis:"per_lb",amount:".5"}];const r=calculateBulkTier(l,l.tiers[0]);expect(r.charges).toBe(100);expect(r.totalCost).toBe(300);expect(r.revenue).toBe(375);expect(calculateBulkTier(l,{id:"large",quantity:"200",margin:"20"}).charges).toBe(150);});
  it("enforces MOQ and package increments without silently increasing quantities",()=>{const l=line();l.product.moq="110";const r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(false);expect(r.quantity).toBe(100);expect(r.suggestedQuantity).toBe(125);l.product.formats[0].incrementPackages="2";expect(calculateBulkTier(l,l.tiers[0]).suggestedQuantity).toBe(150);});
  it.each(["", "100", "101", "NaN", "Infinity"])("rejects invalid target margin %s",margin=>{const l=line();l.tiers[0].margin=margin;expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(false);});
  it("holds a manually entered price while deriving margin, then switches back when margin is edited",()=>{
    const l=line();l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"4"});
    let r=calculateBulkTier(l,l.tiers[0]);expect(r.sellPerLb).toBe(4);expect(r.margin).toBe(50);expect(r.revenue).toBe(400);
    l.product.landedCost="3";r=calculateBulkTier(l,l.tiers[0]);expect(r.sellPerLb).toBe(4);expect(r.margin).toBe(25);
    l.tiers[0]=updateBulkTierPricing(l.tiers[0],{margin:"40"});r=calculateBulkTier(l,l.tiers[0]);expect(r.sellPerLb).toBe(5);expect(r.margin).toBe(40);
  });
  it.each(["", "0", "-1", "NaN", "Infinity"])("rejects invalid manual selling price %s",sellPrice=>{
    const l=line();l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice});expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(false);
  });
  it("reports below-cost pricing and supports a negative margin without hiding the loss",()=>{
    const l=line();l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"1"});let r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.margin).toBe(-100);expect(r.profit).toBe(-100);
    l.tiers[0]=updateBulkTierPricing(l.tiers[0],{margin:"-25"});r=calculateBulkTier(l,l.tiers[0]);expect(r.sellPerLb).toBe(1.6);expect(r.margin).toBe(-25);
  });
  it("applies labeling rate times labels per package to every MOQ independently",()=>{
    const l=line();l.charges=[{id:"label",description:"Labels",basis:"per_package",amount:".5",unitsPerItem:"2"}];
    const r=calculateBulkTier(l,l.tiers[0]);expect(r.chargeDetails[0].items).toBe(4);expect(r.chargeDetails[0].count).toBe(8);expect(r.charges).toBe(4);expect(r.revenue).toBe(255);
    expect(calculateBulkTier(l,{id:"large",quantity:"500",margin:"20"}).charges).toBe(20);
  });
  it("rounds custom weight units up and excludes disabled costs without losing their settings",()=>{
    const l=line();l.charges=[{id:"unit",description:"Apply",basis:"per_unit",amount:".1",unitWeightLb:"3",unitsPerItem:"2"}];
    let r=calculateBulkTier(l,l.tiers[0]);expect(r.chargeDetails[0].items).toBe(34);expect(r.charges).toBeCloseTo(6.8);
    l.charges[0].enabled=false;r=calculateBulkTier(l,l.tiers[0]);expect(r.charges).toBe(0);expect(l.charges[0].unitWeightLb).toBe("3");
  });
  it("validates the packaging or custom unit weight required by per-item costs",()=>{
    const l=line();l.product.formats=[];l.formatId="";l.charges=[{id:"x",description:"Label",basis:"per_package",amount:"1"}];expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(false);
    l.charges[0].basis="per_unit";expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(false);l.charges[0].unitWeightLb="1e-320";expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(false);
  });
  it("exports the computed margin for a manual price instead of a stale target",()=>{
    const l=line();l.tiers[0]=updateBulkTierPricing(l.tiers[0],{sellPrice:"4"});const w={version:1,title:"Bulk",customer:"",contact:"",notes:"",lines:[l]} as BulkWorksheet;
    expect(bulkCsv(w)).toContain('"50.0000","4.0000","400.0000"');expect(bulkSummary(w).margin).toBe(50);
  });
  it.each(["", "-5", "Infinity", "1e300"])("rejects invalid cost %s",cost=>{const l=line();l.product.landedCost=cost;expect(calculateBulkTier(l,l.tiers[0]).valid).toBe(false);});
  it("totals only the selected tier for each independently priced SKU",()=>{const a=line(),b=line();a.tiers.push({id:"large",quantity:"200",margin:"0"});a.selectedTierId="large";b.product.landedCost="3";const w={version:1,title:"Bulk",customer:"",contact:"",notes:"",lines:[a,b]} as BulkWorksheet;const r=bulkSummary(w);expect(r.quantity).toBe(300);expect(r.cost).toBe(700);expect(r.revenue).toBe(775);expect(r.margin).toBeCloseTo(75/775*100);});
  it("preserves product snapshots and protects CSV cells from formulas",()=>{const p=line().product,l=bulkLine(p);p.landedCost="99";expect(l.product.landedCost).toBe("2");l.product.sku="=CMD()";l.tiers[0].quantity="100";const csv=bulkCsv({version:1,title:"Bulk",customer:"",contact:"",notes:"",lines:[l]});expect(csv).toContain('"\'=CMD()"');});
});
