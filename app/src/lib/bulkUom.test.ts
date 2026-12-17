import {describe,it,expect} from "vitest";
import {BULK_UOMS,bulkUomView,bulkTierViews} from "./bulkUom";
import {bulkLine,blankBulkWorksheet,calculateBulkTier,bulkCsv,simplifyBulkWorksheet,updateBulkTierPricing} from "./bulkPricing";
import {bulkPdfErrors,allBulkPdfOptions} from "./bulkPdfSelection";
const fixture=()=>{const line=bulkLine();Object.assign(line.product,{sku:"UOM",landedCost:"2.4",moq:"10",formats:[{id:"case",name:"Case",pounds:"10",incrementPackages:"1",structure:[{id:"bag",name:"Bag",pounds:"1",units:""},{id:"case",name:"Case",pounds:"",units:"10"}]}]});line.formatId="case";Object.assign(line.tiers[0],{quantity:"1000",quantityEntry:"units",margin:"20",landedCost:"2"});line.charges=[{id:"f",description:"Freight",basis:"per_lb",amount:".1"}];return line;};
describe("project UOM",()=>{
  it("converts all quantity and rate views without changing saved inputs, totals or pricing mode",()=>{
    const line=fixture(),before=JSON.stringify(line),r=calculateBulkTier(line,line.tiers[0]);
    for(const unit of BULK_UOMS){const view=bulkUomView(line,unit);expect(view.quantity(r.quantity)*view.rate(r.sellPerLb)).toBeCloseTo(r.revenue,8);expect(Number(view.storeRate(view.rateInput("2.4")))).toBeCloseTo(2.4,12);expect(Number(view.storeQuantity(view.quantityInput("1000")))).toBeCloseTo(1000,9);expect(JSON.stringify(line)).toBe(before);}
    expect(r.revenue).toBe(2625);expect(r.totalCost).toBe(2100);
  });
  it("uses each SKU's individual and outer weights independently",()=>{
    const a=fixture(),b=fixture();b.product.formats[0].structure![0].pounds=".34375";b.product.formats[0].structure![1].units="6";b.product.formats[0].pounds="2.0625";
    expect(bulkUomView(a,"units").quantity(1000)).toBe(1000);expect(bulkUomView(b,"units").quantity(151305)).toBe(440160);expect(bulkUomView(b,"packages").quantity(151305)).toBe(73360);expect(bulkUomView(b,"units").rate(3.85)).toBeCloseTo(1.3234375,10);
  });
  it("converts edits back to the original cost and price units and keeps zero and blank distinct",()=>{
    const line=fixture(),view=bulkUomView(line,"kg");const tier=updateBulkTierPricing(line.tiers[0],{sellPrice:view.storeRate("10"),landedCost:view.storeRate("5")});
    expect(calculateBulkTier(line,tier).sellPerLb).toBeCloseTo(4.53592);expect(view.rate(calculateBulkTier(line,tier).sellPerLb)).toBeCloseTo(10);expect(tier.pricingMode).toBe("price");expect(view.rateInput("0")).toBe("0");expect(view.rateInput(null)).toBe("");expect(view.storeRate("")).toBe("");
  });
  it("retains legacy defaults across saves and exports explicit UOM columns",()=>{
    const line=fixture(),w=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),displayUom:"units",lines:[line]})));expect(w.displayUom).toBe("units");expect(w.lines[0]).toEqual(line);const csv=bulkCsv(w);expect(csv).toContain('"Quantity UOM"');expect(csv).toContain('"Cost UOM"');expect(csv).toContain('"Selling price UOM"');expect(csv).not.toContain('"Quantity (lb)"');expect(csv).toContain('"per lb"');
    expect(simplifyBulkWorksheet({...w,displayUom:undefined}).displayUom).toBeUndefined();
  });
  it("does not invent unit conversion for by-weight SKUs and blocks customer export in unresolved UOMs",()=>{
    const line=fixture();line.product.formats=[];line.formatId="";line.tiers[0].quantityEntry="lb";line.tiers[0].sellUom=undefined;
    const w={...blankBulkWorksheet(),displayUom:"units" as const,lines:[line]};expect(bulkUomView(line,"units").valid).toBe(false);expect(bulkUomView(line,"g").valid).toBe(true);expect(bulkPdfErrors(w,allBulkPdfOptions(w))).toHaveLength(1);expect(bulkPdfErrors(w,allBulkPdfOptions(w),"preliminary")).toEqual([]);
  });
  it("shows minimum and package adjustments in the project UOM",()=>{
    const line=fixture(),view=bulkUomView(line,"g"),r=calculateBulkTier(line,{...line.tiers[0],quantity:"11",quantityEntry:"lb"});expect(view.errors(r.errors).join(" ")).not.toMatch(/ lb\b/);expect(view.quantity(r.suggestedQuantity)).toBe(9071.84);
  });
});

describe("whole named order containers",()=>{
  it("rounds 55.75 / 99.4167 / 397.9167 containers up without adding product or changing selling totals",()=>{
    const line=fixture();line.product.formats[0].structure![1].name="9x5x5 shipper";line.product.formats[0].structure![1].units="12";line.product.formats[0].pounds="12";
    for(const [units,count] of [[669,56],[1193,100],[4775,398]]){
      const tier={...line.tiers[0],quantity:String(units)},r=calculateBulkTier(line,tier),view=bulkUomView(line,"packages");
      expect(r.packages).toBe(count);expect(r.partialPackage).toBe(true);expect(r.quantity).toBe(units);expect(r.totalCost).toBeCloseTo(units*2.1);expect(r.revenue).toBeCloseTo(units*2.1/.8);expect(r.sellPerPackage*r.packages).toBeCloseTo(r.revenue);expect(r.costPerPackage*r.packages).toBeCloseTo(r.totalCost);expect(view.displayQuantity(r.quantity)).toBe(count);expect(view.packageName).toBe("9x5x5 shipper");expect(view.sellingRate(r)).toBe(r.sellPerPackage);
      const edited={...tier,sellPrice:view.storeSellingRate("50",r),pricingMode:"price" as const};expect(calculateBulkTier(line,edited).revenue).toBeCloseTo(count*50);expect(calculateBulkTier(line,edited).quantity).toBe(units);
    }
  });
  it("does not round a complete container up due to floating-point noise",()=>{const line=fixture(),r=calculateBulkTier(line,{...line.tiers[0],quantity:"1000.000000000001"});expect(r.packages).toBe(100);expect(r.partialPackage).toBe(false);});
});

describe("independent local UOM preferences",()=>{
  it("converts quantity, landed cost and selling price independently without changing the model",()=>{
    const line=fixture(),tier=line.tiers[0];tier.quantityEntry="units";tier.costUom="kg";tier.sellUom="oz";const before=calculateBulkTier(line,tier),raw=JSON.stringify(line),views=bulkTierViews(line,tier);
    expect(views.quantity.displayQuantity(before.quantity)).toBe(1000);expect(views.cost.rate(Number(tier.landedCost))).toBeCloseTo(4.40924884);expect(views.sell.sellingRate(before)).toBeCloseTo(before.sellPerLb/16);expect(JSON.stringify(line)).toBe(raw);
    const next={...tier,costUom:"g" as const,sellUom:"packages" as const};const after=calculateBulkTier(line,next);expect(after.totalCost).toBe(before.totalCost);expect(after.revenue).toBe(before.revenue);expect(after.margin).toBe(before.margin);
    const w=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),lines:[{...line,tiers:[next]}]})));expect(w.lines[0].tiers[0].costUom).toBe("g");expect(w.lines[0].tiers[0].sellUom).toBe("packages");expect(bulkCsv(w)).toContain('"g","Case"');
  });
  it("new SKUs accept by-weight landed cost even when an older worksheet used units globally",()=>{const line=bulkLine();expect(line.uoms?.landedCost).toBe("lb");expect(bulkTierViews(line,line.tiers[0],"units").cost.valid).toBe(true);});
});
