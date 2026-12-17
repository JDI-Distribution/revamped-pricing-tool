import {describe,it,expect} from "vitest";
import {updateBulkFill,bulkPackagingLevels,bulkPackagingWeights,bulkPackagingCounts,bulkPackagingErrors,setBulkPackagingLevels,selectBulkPackagingComponent} from "./bulkPackaging";
import {bulkLine,calculateBulkTier,changeBulkQuantityEntry,bulkTierQuantityFromPounds,blankBulkWorksheet,simplifyBulkWorksheet,bulkCsv} from "./bulkPricing";
import type {PackagingCostItem} from "./packagingCostDatabase";
const format=()=>({id:"case",name:"Case",pounds:"10",incrementPackages:"1"});
const levels=()=>[{id:"bag",name:"Bag",pounds:"1",units:""},{id:"case",name:"Case",pounds:"",units:"10"}];
describe("Bulk packaging structure",()=>{
  const item=(name:string,cost:number):PackagingCostItem=>({id:name,itemName:name,category:"Packaging",subcategory:"Containers",vendor:"Supplier",moq:"100",description:"Empty container",landedCostEa:cost,recentLandedCostEa:cost,averageLandedCostEa:cost,landedCostSampleCount:1,intakePackoutConfig:"",modifiedAt:"2026-11-09"});
  it("snapshots database selection without changing net weights, container counts, or pricing by default",()=>{
    const l=bulkLine(),bag=item("Bag",.13),selected=selectBulkPackagingComponent(levels()[0],bag);expect(selected.pounds).toBe("1");expect(selected.units).toBe("");bag.landedCostEa=99;expect(selected.component!.landedCostEa).toBe(.13);
    Object.assign(l.product,{sku:"Database",landedCost:"2",formats:[setBulkPackagingLevels(format(),[selected,levels()[1]])]});l.formatId="case";Object.assign(l.tiers[0],{quantity:"20",margin:"20"});expect(calculateBulkTier(l,l.tiers[0]).totalCost).toBe(40);
  });
  it("includes opted-in component costs once, follows structure changes and the selected format, and preserves zero",()=>{
    const l=bulkLine(),bag={...selectBulkPackagingComponent(levels()[0],item("Bag",.13)),includeCost:true},box={...selectBulkPackagingComponent(levels()[1],item("Case",.79)),includeCost:true};
    Object.assign(l.product,{sku:"Database",landedCost:"2",formats:[setBulkPackagingLevels(format(),[bag,box])]});l.formatId="case";Object.assign(l.tiers[0],{quantity:"20",margin:"20"});let r=calculateBulkTier(l,l.tiers[0]);expect(r.totalCost).toBeCloseTo(44.18);expect(r.chargeDetails.map(d=>d.count)).toEqual([20,2]);expect(l.charges).toHaveLength(0);expect(calculateBulkTier(l,l.tiers[0]).totalCost).toBe(r.totalCost);
    l.product.formats[0]=setBulkPackagingLevels(l.product.formats[0],[{...bag,pounds:"2"},box]);r=calculateBulkTier(l,l.tiers[0]);expect(r.totalCost).toBeCloseTo(42.09);expect(r.chargeDetails.map(d=>d.count)).toEqual([10,1]);
    l.product.formats.push({...format(),id:"other"});l.formatId="other";expect(calculateBulkTier(l,l.tiers[0]).totalCost).toBe(40);
    l.formatId="case";l.product.formats[0].structure![0].component!.landedCostEa=0;r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.chargeDetails[0].total).toBe(0);expect(r.totalCost).toBeCloseTo(40.79);
  });
  it("retains selected records and costing flags across save/reopen and surfaces missing selected costs as pending",()=>{
    const l=bulkLine(),bag={...selectBulkPackagingComponent(levels()[0],item("Bag",.13)),includeCost:true};Object.assign(l.product,{sku:"Saved",landedCost:"2",formats:[setBulkPackagingLevels(format(),[bag,levels()[1]])]});l.formatId="case";Object.assign(l.tiers[0],{quantity:"20",margin:"20"});const w=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),lines:[l]})));expect(w.lines[0].product.formats[0].structure![0]).toEqual(bag);expect(bulkCsv(w)).toContain('Packaging Cost Database Bag / 2026-11-09');
    w.lines[0].product.formats[0].structure![0].component=undefined;const r=calculateBulkTier(w.lines[0],w.lines[0].tiers[0]);expect(r.incomplete).toBe(true);expect(r.chargeDetails[0].total).toBeNull();
  });
  it("presents old single-weight formats without changing saved settings or prices",()=>{
    const f=format(),before=JSON.stringify(f);expect(bulkPackagingLevels(f)).toEqual([{id:"case-base",name:"Case",pounds:"10",units:""}]);expect(JSON.stringify(f)).toBe(before);
    const l=bulkLine();Object.assign(l.product,{sku:"Existing",landedCost:"2",formats:[f]});l.formatId="case";Object.assign(l.tiers[0],{quantity:"20",margin:"20"});expect(calculateBulkTier(l,l.tiers[0]).revenue).toBe(50);expect(simplifyBulkWorksheet({...blankBulkWorksheet(),lines:[l]}).lines[0].product.formats[0]).toEqual(f);
  });
  it("derives bag/case/pallet weights and counts, while applying existing charges just once",()=>{
    const f=setBulkPackagingLevels({...format(),name:"Pallet"},[...levels(),{id:"pallet",name:"Pallet",pounds:"",units:"40"}]);expect(bulkPackagingWeights(f.structure!)).toEqual([1,10,400]);expect(f.pounds).toBe("400");expect(bulkPackagingCounts(f,800)).toEqual([800,80,2]);
    const l=bulkLine();Object.assign(l.product,{sku:"Nested",landedCost:"2",formats:[f]});l.formatId=f.id;Object.assign(l.tiers[0],{quantity:"2",quantityEntry:"packages",margin:"20"});l.charges=[{id:"handling",description:"Handling",amount:".5",basis:"per_package"}];const r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(true);expect(r.quantity).toBe(800);expect(r.charges).toBe(1);expect(r.totalCost).toBe(1601);expect(r.costPerPackage).toBe(800.5);
  });
  it("retains fractional fill weights and whole case quantities at full precision",()=>{
    const f=setBulkPackagingLevels(format(),[{id:"unit",name:"Shaker",pounds:"0.34375",units:""},{id:"case",name:"Case",pounds:"",units:"6"}]);expect(f.pounds).toBe("2.0625");expect(bulkPackagingCounts(f,151305)).toEqual([440160,73360]);
    const l=bulkLine();Object.assign(l.product,{sku:"Fractional",landedCost:"3.85",formats:[f]});l.formatId=f.id;Object.assign(l.tiers[0],{quantity:"73360",quantityEntry:"packages",margin:"20"});const r=calculateBulkTier(l,l.tiers[0]);expect(r.quantity).toBe(151305);expect(r.sellPerPackage*r.packages).toBeCloseTo(r.revenue,6);
  });
  it("keeps incomplete structure weights blank, rejects fractional container counts and inconsistent totals",()=>{
    const missing=setBulkPackagingLevels(format(),[levels()[0],{...levels()[1],units:""}]);expect(missing.pounds).toBe("");expect(bulkPackagingErrors(missing).length).toBeGreaterThan(0);
    expect(bulkPackagingErrors({...format(),structure:[levels()[0],{...levels()[1],units:"2.5"}]}).length).toBeGreaterThan(0);
    expect(bulkPackagingErrors({...format(),pounds:"12",structure:levels()}).join()).toMatch(/final packaging level/);
  });
  it("offers an explicit package adjustment when structure changes rather than silently changing pounds",()=>{
    const f=setBulkPackagingLevels(format(),[{...levels()[0],pounds:"1.5"},levels()[1]]),l=bulkLine();Object.assign(l.product,{sku:"Changed",landedCost:"2",formats:[f]});l.formatId=f.id;Object.assign(l.tiers[0],{quantity:"20",margin:"20"});const r=calculateBulkTier(l,l.tiers[0]);expect(r.valid).toBe(false);expect(r.quantity).toBe(20);expect(r.suggestedQuantity).toBe(30);expect(l.tiers[0].quantity).toBe("20");
  });
  it("round trips level definitions and exports the selected format structure and container counts",()=>{
    const l=bulkLine();Object.assign(l.product,{sku:"BULK",landedCost:"2",formats:[setBulkPackagingLevels(format(),levels())]});l.formatId="case";Object.assign(l.tiers[0],{quantity:"20",margin:"20"});const w={...blankBulkWorksheet(),lines:[l]},loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify(w)));expect(loaded.lines[0].product.formats).toEqual(l.product.formats);const csv=bulkCsv(loaded);expect(csv).toContain('PACKAGING STRUCTURE');expect(csv).toContain('"BULK","20","Case","1","Bag","","1","20"');expect(csv).toContain('"BULK","20","Case","2","Case","10","10","2"');
  });
  it("preserves a partially entered structure even before its format name and outer count are completed",()=>{
    const l=bulkLine(),f=setBulkPackagingLevels({...format(),name:""},[levels()[0],{...levels()[1],units:""}]);Object.assign(l.product,{sku:"Draft",landedCost:"2",formats:[f]});l.formatId=f.id;const w={...blankBulkWorksheet(),lines:[l]},loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify(w)));expect(loaded.lines[0].formatId).toBe(f.id);expect(loaded.lines[0].product.formats[0].structure).toEqual(f.structure);expect(loaded.lines[0].product.formats[0].pounds).toBe("");expect(calculateBulkTier(loaded.lines[0],loaded.lines[0].tiers[0]).valid).toBe(false);
  });
});

describe("Bulk fill UOM and individual quantity",()=>{
  it("converts fill UOM without changing net pounds and retains fractional fills",()=>{
    let level=updateBulkFill({id:"unit",name:"Shaker",pounds:"0.34375",units:""},{fillUom:"oz"});
    expect(Number(level.fillQuantity)).toBeCloseTo(5.5);expect(Number(level.pounds)).toBeCloseTo(.34375);
    level=updateBulkFill(level,{fillQuantity:"5.5"});expect(Number(level.pounds)).toBe(.34375);
    level=updateBulkFill(level,{fillUom:"g"});expect(Number(level.pounds)).toBeCloseTo(.34375);
    level=updateBulkFill(level,{fillUom:"units"});expect(level.fillQuantity).toBe("1");expect(Number(level.pounds)).toBeCloseTo(.34375);
    level=updateBulkFill(level,{unitWeightUom:"oz"});expect(Number(level.unitWeight)).toBeCloseTo(5.5);expect(Number(level.pounds)).toBeCloseTo(.34375);
    level=updateBulkFill(level,{fillQuantity:"2",unitWeight:"5.5"});expect(Number(level.pounds)).toBe(.6875);
    expect(updateBulkFill(level,{unitWeight:""}).pounds).toBe("");
  });
  it("keeps individual counts separate from outer packages, costs, adjustments and save/reopen",()=>{
    const l=bulkLine();l.product.sku="Units";l.product.landedCost="2";
    const base=updateBulkFill({id:"bag",name:"Bag",pounds:"1",units:""},{fillUom:"oz"});
    l.product.formats=[setBulkPackagingLevels(format(),[base,levels()[1]])];l.formatId="case";
    const t=l.tiers[0];Object.assign(t,{quantity:"1000",quantityEntry:"units",margin:"20"});
    let r=calculateBulkTier(l,t);expect(r.quantity).toBe(1000);expect(r.packages).toBe(100);expect(r.totalCost).toBe(2000);expect(r.revenue).toBe(2500);
    expect(changeBulkQuantityEntry(l,t,"packages").quantity).toBe("100");expect(changeBulkQuantityEntry(l,t,"lb").quantity).toBe("1000");
    l.product.formats[0].incrementPackages="3";r=calculateBulkTier(l,t);expect(r.valid).toBe(false);expect(bulkTierQuantityFromPounds(l,t,r.suggestedQuantity)).toBe(1020);
    const loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify({...blankBulkWorksheet(),lines:[l]})));expect(loaded.lines[0].tiers[0].quantityEntry).toBe("units");expect(loaded.lines[0].product.formats[0].structure![0].fillUom).toBe("oz");
    l.product.formats=[];expect(calculateBulkTier(l,t).valid).toBe(false);
  });
});
