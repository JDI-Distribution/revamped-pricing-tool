import type {ProjectRequirements} from './projectRequirements';
import type {BulkCustomerDetails} from './bulkCustomer';
import type {QuoteApprovalState} from "./ProjectContext";
import type {CustomerApprovalState} from "./approvalTracking";
import {BULK_UOMS,bulkTierViews,bulkUomView} from "./bulkUom";
import { resolveBrand, type BrandId } from "./brands";
import {WEIGHT_FACTORS_TO_GRAMS} from "./weightUnits";
import {bulkIndividualPounds,bulkPackagingErrors,bulkPackagingLevels,bulkPackagingWeights,bulkPackagingCounts,type BulkPackagingLevel} from "./bulkPackaging";
import { bulkNetPounds, bulkPack, type BulkQuantityBasis, type BulkRfp, type BulkPricingApproval } from "./bulkLegacyCompat";

export type BulkInputStatus = "estimated" | "confirmed";
export type BulkQuantityUnit="lb"|"oz"|"g"|"kg"|"packages"|"units";
export interface BulkFormat { id:string; name:string; pounds:string; incrementPackages:string; structure?:BulkPackagingLevel[] }
export interface BulkProduct { id:string; sku:string; name:string; landedCost:string; costStatus?:BulkInputStatus; costNote?:string; moq:string; formats:BulkFormat[]; modifiedAt?:string }
export interface BulkTier { id:string; quantity:string; margin:string; landedCost?:string; sellPrice?:string; costUom?:BulkQuantityUnit; sellUom?:BulkQuantityUnit; pricingMode?:"margin"|"price"; quantityEntry?:BulkQuantityUnit; quantityBasis?:BulkQuantityBasis }
export interface BulkLabor { hoursPerShift?:string; workingDays?:string; minimumHours?:string; throughput:string; efficiencyBuffer:string; operators:string; machines:string }
export interface BulkCharge { kind?:"label"|"other"; labor?:BulkLabor; id:string; description:string; basis:"fixed"|"per_lb"|"per_package"|"per_unit"|"per_filled_unit"; amount:string|null; status?:BulkInputStatus; note?:string; rateUom?:BulkQuantityUnit; weightUom?:BulkQuantityUnit; unitsPerItem?:string; unitWeightLb?:string; enabled?:boolean }
export interface BulkLine { recipe?:{id:string;name:string}; uoms?:Partial<Record<"landedCost"|"minimum"|"detailQuantity"|"detailRate"|"chargeQuantity"|"packagingWeight",BulkQuantityUnit>>; id:string; product:BulkProduct; formatId:string; tiers:BulkTier[]; selectedTierId:string; charges:BulkCharge[]; rfp?:BulkRfp; legacyInputs?:{rfp:BulkRfp;product:BulkProduct;tiers:BulkTier[];charges:BulkCharge[]} }
// Old metadata is retained for round trips, but has no workflow or export authority.
export interface BulkWorksheet { customerDetails?:BulkCustomerDetails; requirements?:ProjectRequirements; quoteApproval?:QuoteApprovalState; customerApproval?:CustomerApprovalState; version:1; displayUom?:BulkQuantityUnit; summaryUom?:BulkQuantityUnit; summaryRateUom?:BulkQuantityUnit; catalogUom?:BulkQuantityUnit; brandId?:BrandId; title:string; customer:string; contact:string; notes:string; lines:BulkLine[]; pricingApproval?:BulkPricingApproval }
export const bulkId=()=>crypto.randomUUID();
export const blankBulkFormat=():BulkFormat=>({id:bulkId(),name:"",pounds:"",incrementPackages:"1"});
export const blankBulkProduct=():BulkProduct=>({id:bulkId(),sku:"",name:"",landedCost:"",costStatus:"estimated",moq:"0",formats:[]});
export function bulkLine(product=blankBulkProduct()):BulkLine {const tier={id:bulkId(),quantity:"",margin:"0",quantityEntry:"lb" as const,sellUom:"lb" as const};return {id:bulkId(),uoms:{landedCost:"lb",minimum:"lb"},product:structuredClone(product),formatId:product.formats[0]?.id||"",tiers:[tier],selectedTierId:tier.id,charges:[]};}
export const blankBulkWorksheet=():BulkWorksheet=>({version:1,brandId:"jdi",title:"Bulk pricing",customer:"",contact:"",notes:"",lines:[bulkLine()]});
const number=(v:unknown):number=>typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=1e10?Number(v):NaN;
const missing=(v:unknown)=>v===null||v===undefined||typeof v==="string"&&v.trim()==="";
export const bulkCostStatus=(status?:BulkInputStatus)=>status==="confirmed"?"Confirmed":"Estimated";

/** Flatten earlier extended snapshots to ordinary charges; archive original data unchanged.
 * Annual allocations retain the selected cadence as a fixed charge. Forecast alternatives
 * and old approval metadata do not contribute to current calculations or exports.
 */
export function simpleBulkLine(line:BulkLine):BulkLine {
  if(!line.rfp)return line;
  const old=line.rfp,pack=bulkPack(old),scenario=old.scenarios.find(s=>s.id===old.selectedScenarioId);
  const charges:BulkCharge[]=old.costs.map(c=>{
    let rate=c.amount===null?NaN:c.amount;
    if(c.status==="pending")rate=NaN;
    if(c.quantityBasis==="purchased"){
      const y=number(old.manufacturingYieldPct),fill=number(old.fillOveragePct);
      rate=c.basis==="per_lb"&&y>0&&y<=100&&fill>=0?rate*(1+fill/100)/(y/100):NaN;
    }
    if(c.basis==="per_year"){const cadence=number(scenario?.ordersPerYear);rate=cadence>0&&Number.isInteger(cadence)?rate/cadence:NaN;}
    return {id:c.id,description:c.description,amount:Number.isFinite(rate)?String(rate):null,
      basis:c.basis==="per_lb"?"per_lb":c.basis==="per_unit"||c.basis==="per_case"?"per_unit":"fixed",
      unitWeightLb:c.basis==="per_case"?String(pack.lbPerCase):c.customWeightLb??String(pack.lbPerUnit),unitsPerItem:c.multiplier??"1",
      enabled:c.enabled&&c.treatment!=="included_landed"&&(old.costingView!=="direct"||c.treatment!=="burdened"),
      status:c.status==="verified"?"confirmed":"estimated",note:[c.scope,c.source,c.sourceDate,c.owner,`Previous basis: ${c.basis}`,c.quantityBasis==="purchased"?`Effective rate includes stored fill overage ${old.fillOveragePct}% and manufacturing yield ${old.manufacturingYieldPct}%`:"",c.treatment==="included_landed"?"Already included in landed cost; do not add again":"",c.basis==="per_year"?`${scenario?.ordersPerYear||"Unknown"} orders/year used for this fixed charge`:""].filter(Boolean).join("; ")};
  });
  const baseIndex=old.costs.findIndex((c,i)=>charges[i].enabled&&c.view==="plant"&&c.basis==="per_lb"&&c.quantityBasis==="finished"&&c.treatment==="incremental"),base=baseIndex>=0?charges[baseIndex]:null;
  return {...line,rfp:undefined,legacyInputs:line.legacyInputs??structuredClone({rfp:old,product:line.product,tiers:line.tiers,charges:line.charges}),
    product:{...line.product,landedCost:base?.amount??(base?"":"0"),costStatus:base?.status??"confirmed",costNote:base?.note??"Component costs are listed separately in additional charges."},
    charges:charges.filter((_,i)=>i!==baseIndex),tiers:line.tiers.map(t=>({...t,quantity:String(bulkNetPounds(old,t.quantity,t.quantityBasis)),quantityEntry:"lb",quantityBasis:undefined}))};
}
export function bulkProductErrors(product:BulkProduct,allowPending=false):string[] {
  const errors:string[]=[];
  if(!product.sku.trim())errors.push("Enter a SKU or product name.");
  if(!(allowPending&&missing(product.landedCost))&&!(number(product.landedCost)>=0))errors.push("Enter a landed cost per lb of zero or more.");
  if(!(number(product.moq)>=0))errors.push("Enter an order minimum of zero or more pounds.");
  if(product.formats.some(f=>!f.name.trim()||!(number(f.pounds)>0)||!(number(f.incrementPackages)>=1)||!Number.isInteger(number(f.incrementPackages))))errors.push("Each packaging format needs a name, pounds per package, and a whole-number package increment.");
  product.formats.forEach(f=>errors.push(...bulkPackagingErrors(f)));
  return errors;
}
export function updateBulkTierPricing(tier:BulkTier,patch:Partial<BulkTier>):BulkTier {return {...tier,...patch,pricingMode:patch.sellPrice!==undefined?"price":patch.margin!==undefined?"margin":tier.pricingMode};}
function bulkQuantityFactor(line:BulkLine,unit:BulkQuantityUnit="lb"){
  const factor=unit==="units"?bulkIndividualPounds(line.product.formats.find(f=>f.id===line.formatId)):unit==="packages"?number(line.product.formats.find(f=>f.id===line.formatId)?.pounds):["lb","oz","g","kg"].includes(unit)?WEIGHT_FACTORS_TO_GRAMS[unit]/WEIGHT_FACTORS_TO_GRAMS.lb:NaN;
  return factor>0?factor:NaN;
}
export function bulkTierPounds(line:BulkLine,tier:BulkTier) {
  const unit=tier.quantityEntry||"lb";
  if(unit==="lb")return number(tier.quantity);
  if(unit==="packages"||unit==="units")return number(tier.quantity)*bulkQuantityFactor(line,unit);
  return Number.isFinite(bulkQuantityFactor(line,unit))?number(tier.quantity)*WEIGHT_FACTORS_TO_GRAMS[unit]/WEIGHT_FACTORS_TO_GRAMS.lb:NaN;
}
export function bulkTierQuantityFromPounds(line:BulkLine,tier:BulkTier,pounds:number){
  const unit=tier.quantityEntry||"lb";
  if(unit==="lb")return pounds;
  return unit==="packages"||unit==="units"?pounds/bulkQuantityFactor(line,unit):Number.isFinite(bulkQuantityFactor(line,unit))?pounds*WEIGHT_FACTORS_TO_GRAMS.lb/WEIGHT_FACTORS_TO_GRAMS[unit]:NaN;
}
export function bulkPackageName(line:BulkLine) {
  const format=line.product.formats.find(f=>f.id===line.formatId);
  return format?bulkPackagingLevels(format).at(-1)?.name.trim()||format.name.trim()||"container":"container";
}
export function changeBulkQuantityEntry(line:BulkLine,tier:BulkTier,entry:BulkQuantityUnit):Partial<BulkTier> {
  const pounds=bulkTierPounds(line,tier),factor=bulkQuantityFactor(line,entry);
  const previous=tier.quantityEntry||"lb";
  const converted=entry!=="packages"&&entry!=="units"&&previous!=="packages"&&previous!=="units"?number(tier.quantity)*(WEIGHT_FACTORS_TO_GRAMS[previous]/WEIGHT_FACTORS_TO_GRAMS[entry]):bulkTierQuantityFromPounds(line,{...tier,quantityEntry:entry},pounds);
  return {quantityEntry:entry,quantity:missing(tier.quantity)||!Number.isFinite(pounds)||!Number.isFinite(factor)?"":String(converted)};
}
export function calculateBulkCharge(inputLine:BulkLine,inputTier:BulkTier,charge:BulkCharge) {
  const line=simpleBulkLine(inputLine),tier=inputLine.rfp?line.tiers.find(t=>t.id===inputTier.id)??inputTier:inputTier;
  if(charge.enabled===false)return {count:0,items:0,total:0 as number|null,error:"",pending:false,labor:undefined as {elapsedHours:number;operatorHours:number;output:number;standardHours:number;shiftDays:number;weeks:number}|undefined};
  const pounds=bulkTierPounds(line,tier),rate=number(charge.amount),unitsPerItem=number(charge.unitsPerItem??"1");
  let pending=missing(charge.amount);
  let items=1,count=1,error="";
  if(!charge.description.trim())error="Enter a description for this charge.";
  if(!pending&&!(rate>=0))error="Enter a non-negative rate, or leave it blank for pending.";
  if(charge.basis==="per_lb")count=items=pounds;
  else if(charge.basis==="per_package"||charge.basis==="per_unit"||charge.basis==="per_filled_unit"){
    const weight=charge.basis==="per_package"?number(line.product.formats.find(f=>f.id===line.formatId)?.pounds):charge.basis==="per_filled_unit"?bulkIndividualPounds(line.product.formats.find(f=>f.id===line.formatId)):number(charge.unitWeightLb);
    if(!(weight>0))error=charge.basis==="per_package"?"Select a packaging format with a weight for per-package costs.":charge.basis==="per_filled_unit"?"Define net fill weight in the packaging structure for per-unit costs.":"Enter pounds per item for custom-weight costs.";
    if(!(unitsPerItem>0))error="Units per package or item must be greater than zero.";
    items=weight>0&&pounds>0?Math.max(1,Math.ceil(pounds/weight-1e-9)):0;count=items*unitsPerItem;
  }else if(charge.basis!=="fixed")error="Select a valid cost basis.";
  let labor:{elapsedHours:number;operatorHours:number;output:number;standardHours:number;shiftDays:number;weeks:number}|undefined;
  if(charge.labor){
    const l=charge.labor,speed=number(l.throughput),buffer=number(l.efficiencyBuffer),operators=number(l.operators),machines=number(l.machines);
    pending=pending||['throughput','efficiencyBuffer','operators','machines'].some(k=>missing(l[k as keyof BulkLabor]));
    if(charge.basis==='fixed')error='Choose an output basis for labor.';
    if(!missing(l.throughput)&&!(speed>0))error='Labor throughput must be greater than zero.';
    if(!missing(l.efficiencyBuffer)&&!(buffer>=0&&buffer<100))error='Efficiency buffer must be from 0% to less than 100%.';
    if(!missing(l.operators)&&!(operators>=1&&Number.isInteger(operators)))error='Enter a whole operator count of at least 1.';
    if(!missing(l.machines)&&!(machines>=1&&Number.isInteger(machines)))error='Enter a whole machine count of at least 1.';
    const minimum=missing(l.minimumHours)?0:number(l.minimumHours);
    if(!(minimum>=0))error='Minimum labor hours must be zero or more.';
    const output=count,standardHours=output/(speed*60*machines*(1-buffer/100))*operators;
    count=Math.max(standardHours,minimum);
    const elapsedHours=count/operators,shift=number(l.hoursPerShift),days=number(l.workingDays);
    labor={elapsedHours,operatorHours:count,output,standardHours,shiftDays:shift>0&&shift<=24?elapsedHours/shift:NaN,weeks:shift>0&&shift<=24&&days>=1&&days<=7&&Number.isInteger(days)?elapsedHours/shift/days:NaN};
  }
  let total=error||pending?null:rate*count;
  if(total!==null&&(!Number.isFinite(total)||!(count>=0))){error="Calculated cost is too large. Check the weight, rate, and multiplier.";total=null;}
  return {count,items,total,error,pending,labor};
}
export function calculateBulkTier(inputLine:BulkLine,inputTier:BulkTier) {
  const line=simpleBulkLine(inputLine),tier=inputLine.rfp?line.tiers.find(t=>t.id===inputTier.id)??inputTier:inputTier;
  const landedCostOverride=typeof tier.landedCost==="string"&&tier.landedCost.trim()!=="";
  const landedCost=landedCostOverride?tier.landedCost!:line.product.landedCost;
  const errors=bulkProductErrors({...line.product,landedCost},true),warnings:string[]=[],quantity=bulkTierPounds(line,tier),targetMargin=number(tier.margin),costPerLb=number(landedCost);
  const format=line.product.formats.find(f=>f.id===line.formatId);
  if(line.product.formats.length&&!format)errors.push("Select an available packaging format.");
  if(tier.quantityEntry==="units"&&!(bulkIndividualPounds(format)>0))errors.push("Define net fill weight in the packaging structure before entering units.");
  if(tier.quantityEntry==="packages"&&!format)errors.push("Select a packaging format before entering packages, or switch to pounds.");
  const increment=format?number(format.pounds)*number(format.incrementPackages):0,minimum=Math.max(0,number(line.product.moq)||0);
  const suggestedQuantity=increment>0?Math.ceil((Math.max(quantity||0,minimum,increment)-1e-8)/increment)*increment:Math.max(quantity||0,minimum);
  if(!(quantity>0))errors.push("Enter a quantity greater than zero pounds.");
  else {
    if(quantity+1e-8<minimum)errors.push(`Order minimum: ${minimum.toLocaleString()} lb.`);
    if(increment>0&&Math.abs(quantity/increment-Math.round(quantity/increment))>1e-7)warnings.push("Ordered quantity is not a whole packaging increment. Customer quantity is unchanged; container counts round up for planning and costing. This does not block CRM or PDF export.");
  }
  const priceDriven=tier.pricingMode==="price",manualPrice=number(tier.sellPrice);
  if(priceDriven?!(manualPrice>0):!(Number.isFinite(targetMargin)&&targetMargin<100))errors.push(priceDriven?"Enter a selling price per lb greater than zero.":"Gross margin must be a finite percentage below 100%; it is not markup.");
  const packagingCharges:BulkCharge[]=format?.structure?.flatMap((level,index)=>level.includeCost?[{
    id:`packaging-${format.id}-${level.id}`,description:`Packaging - ${level.component?.itemName||level.name}`,
    basis:"per_unit" as const,amount:level.component&&Number.isFinite(level.component.landedCostEa)?String(level.component.landedCostEa):null,
    unitWeightLb:String(bulkPackagingWeights(format.structure!)[index]),unitsPerItem:"1",status:"estimated" as const,
    note:level.component?`Packaging Cost Database ${level.component.id}${level.component.modifiedAt?` / ${level.component.modifiedAt}`:""}`:"Select a packaging database component.",
  }]:[])??[];
  const labelCharges:BulkCharge[]=format?.structure?.flatMap((level,index)=>level.label?[{
    id:`label-${format.id}-${level.id}`,description:`Labels - ${level.component?.itemName||level.name}`,
    basis:'per_unit' as const,amount:level.label.amount,unitsPerItem:level.label.perContainer,
    unitWeightLb:String(bulkPackagingWeights(format.structure!)[index]),enabled:level.label.enabled,
    status:level.label.status,kind:'label' as const,note:level.label.note,
  }]:[])??[];
  const chargeDetails=[...line.charges,...packagingCharges,...labelCharges].map(charge=>({charge,...calculateBulkCharge(line,tier,charge)}));
  chargeDetails.forEach(d=>{if(d.error)errors.push(`${d.charge.description||"Additional cost"}: ${d.error}`);});
  const landedPending=missing(landedCost),pendingCosts=[...(landedPending?["Landed product cost"]:[]),...chargeDetails.filter(d=>d.pending).map(d=>d.charge.description||"Additional cost")];
  const charges=chargeDetails.reduce((sum,d)=>sum+(d.total??0),0),landedTotal=landedPending||!Number.isFinite(costPerLb)?null:quantity*costPerLb;
  const knownCostSubtotal=(Number.isFinite(landedTotal)?landedTotal!:0)+charges,totalCost=knownCostSubtotal,incomplete=pendingCosts.length>0||chargeDetails.some(d=>d.error)||!Number.isFinite(costPerLb)&&!landedPending;
  const revenue=priceDriven?manualPrice*quantity:!incomplete&&Number.isFinite(targetMargin)&&targetMargin<100?totalCost/(1-targetMargin/100):NaN;
  const margin=incomplete?NaN:priceDriven?revenue>0?(revenue-totalCost)/revenue*100:NaN:targetMargin;
  if(!errors.length&&!incomplete&&(!Number.isFinite(totalCost)||!Number.isFinite(revenue)||!Number.isFinite(revenue/quantity)||!Number.isFinite(margin)))errors.push("Calculated pricing is too large. Check quantities, costs, and gross margin.");
  // Draft identity/order warnings do not prevent complete cost and revenue arithmetic.
  // Keep export validation separate and never derive margin from missing/invalid costs.
  const economicsReady=!incomplete&&quantity>0&&costPerLb>=0&&(priceDriven?manualPrice>0:Number.isFinite(targetMargin)&&targetMargin<100)&&Number.isFinite(totalCost)&&Number.isFinite(revenue)&&revenue>=0&&Number.isFinite(margin)&&Number.isFinite(revenue-totalCost);
  const packageEquivalent=format?quantity/number(format.pounds):0;
  const packages=format&&quantity>0?Math.max(1,Math.ceil(packageEquivalent-1e-9)):0;
  const partialPackage=packages>0&&packages-packageEquivalent>1e-8;
  return {errors,warnings,valid:!errors.length&&!incomplete,economicsReady,incomplete,pendingCosts,landedCost,landedCostOverride,landedPending,knownCostSubtotal,quantity,margin,format,suggestedQuantity,packages,packageEquivalent,partialPackage,landedTotal,charges,chargeDetails,totalCost,revenue,sellPerLb:revenue/quantity,profit:economicsReady?revenue-totalCost:NaN,costPerLb:quantity>0?knownCostSubtotal/quantity:NaN,costPerPackage:packages>0?knownCostSubtotal/packages:NaN,sellPerPackage:packages>0?revenue/packages:NaN,
    estimated:line.product.costStatus!=="confirmed"||chargeDetails.some(d=>d.charge.enabled!==false&&d.charge.status!=="confirmed")};
}
export function bulkSummary(worksheet:BulkWorksheet) {
  const lines=worksheet.lines.map(simpleBulkLine).map(line=>({line,tier:line.tiers.find(t=>t.id===line.selectedTierId)||line.tiers[0]})).map(({line,tier})=>({line,tier,result:tier?calculateBulkTier(line,tier):null})),valid=lines.length>0&&lines.every(i=>i.result?.valid);
  const economicsReady=lines.length>0&&lines.every(i=>i.result?.economicsReady);
  const totals=lines.reduce((sum,{result})=>result?.economicsReady?{quantity:sum.quantity+result.quantity,cost:sum.cost+result.totalCost,revenue:sum.revenue+result.revenue}:sum,{quantity:0,cost:0,revenue:0});
  return {lines,valid,economicsReady,...totals,knownCostSubtotal:lines.reduce((s,i)=>s+(i.result?.knownCostSubtotal??0),0),incomplete:lines.some(i=>i.result?.incomplete),profit:totals.revenue-totals.cost,margin:totals.revenue>0?(totals.revenue-totals.cost)/totals.revenue*100:0};
}
export function encodeBulkCsv(rows:(string|number)[][]) {return rows.map(row=>row.map(v=>`"${String(v).replace(/^[=+@\t\r-]/,"'$&").replace(/"/g,'""')}"`).join(",")).join("\r\n");}
export function bulkCsv(worksheet:BulkWorksheet) {
  const fmt=(n:number)=>Number.isFinite(n)?n.toFixed(4):"";
  const rows:(string|number)[][]=[["INTERNAL BULK WORKSHEET"],["SKU","Product","Packaging","Selected tier","Quantity","Landed cost rate","Additional known cost","Total cost / known-cost subtotal","Gross margin (%)","Selling price rate","Selling total","Order container count","Cost / order container","Sell / order container","Calculation status","Base cost status","Base source / note","Entered quantity","Quantity UOM","Net weight / container","Package increment","Order minimum","Issues","Landed cost source","Cost UOM","Selling price UOM","Net weight UOM","Order minimum UOM","Margin dollars"]];
  const breakdown:(string|number)[][]=[["COST BREAKDOWN - each quantity tier is an alternative, not cumulative"],["SKU","Quantity","Description","Basis","Rate (blank = pending)","Charged quantity","Known cost","Status","Source / note","Quantity UOM"]];
  const packaging:(string|number)[][]=[["PACKAGING STRUCTURE - counts for each alternative quantity tier"],["SKU","Quantity","Format","Level","Component","Units from previous level","Net weight / container","Required containers","Quantity UOM","Weight UOM"]];
  for(const inputLine of worksheet.lines){const line=simpleBulkLine(inputLine);for(const tier of line.tiers){
    const v=bulkTierViews(line,tier,worksheet.displayUom||"lb"),view=v.quantity,r=calculateBulkTier(line,tier),state=!view.valid||!v.cost.valid||!v.sell.valid?"INCOMPLETE - define packaging for selected UOM":r.incomplete?"INCOMPLETE - known-cost subtotal":r.valid?r.estimated?"Estimated":"Confirmed":"Invalid inputs";
    const quantity=Number.isFinite(view.displayQuantity(r.quantity))?String(view.displayQuantity(r.quantity)):"";
    rows.push([line.product.sku,line.product.name,r.format?bulkPackageName(line):"By weight",tier.id===line.selectedTierId?"Yes":"No",quantity,v.cost.rateInput(r.landedCost),fmt(r.charges),fmt(r.totalCost),fmt(r.margin),fmt(v.sell.sellingRate(r)),fmt(r.revenue),r.format&&Number.isFinite(r.packages)?String(r.packages):"",r.format?fmt(r.costPerPackage):"",r.format?fmt(r.sellPerPackage):"",state,bulkCostStatus(line.product.costStatus),line.product.costNote||"",quantity,view.label,r.format?v.weight.quantityInput(r.format.pounds):"",r.format?.incrementPackages||"",v.minimum.quantityInput(line.product.moq),[...view.errors(r.errors),...r.warnings,...r.pendingCosts.map(c=>`${c}: pending`)].join(" "),r.landedCostOverride?"Quantity tier":"SKU default",v.cost.rateUnit,v.sell.rateUnit,v.weight.label,v.minimum.label,fmt(r.profit)]);
    const baseCount=v.cost.displayQuantity(r.quantity),baseRate=v.cost.unit==="packages"&&r.landedTotal!==null?String(r.landedTotal/r.packages):v.cost.rateInput(r.landedCost);
    breakdown.push([line.product.sku,quantity,"Base landed product cost",`per ${v.cost.rateUnit}`,baseRate,Number.isFinite(baseCount)?String(baseCount):"",r.landedTotal===null?"":fmt(r.landedTotal),r.landedPending?"Pending":bulkCostStatus(line.product.costStatus),[r.landedCostOverride?"Quantity-tier rate":"",line.product.costNote].filter(Boolean).join("; "),view.label]);
    for(const d of r.chargeDetails.filter(d=>d.charge.enabled!==false)){const cv=v.charge(d.charge),count=d.charge.basis==="per_lb"&&!d.charge.labor?cv.displayQuantity(d.count):d.count,rate=d.charge.basis==="per_lb"&&!d.charge.labor?cv.unit==="packages"&&d.total!==null?String(d.total/count):cv.rateInput(d.charge.amount):d.charge.amount??"";
      breakdown.push([line.product.sku,quantity,d.charge.description,d.charge.labor?"Operator hours x hourly rate":d.charge.basis==="fixed"?"Fixed cost for this quantity":d.charge.basis==="per_lb"?`per ${cv.rateUnit}`:d.charge.basis,rate,Number.isFinite(count)?String(count):"",d.total===null?"":fmt(d.total),d.pending?"Pending":d.error||bulkCostStatus(d.charge.status),[d.charge.note,bulkLaborExplanation(d.charge,line)].filter(Boolean).join("; "),view.label]);}
    if(r.format?.structure){const levels=bulkPackagingLevels(r.format),weights=bulkPackagingWeights(levels),counts=bulkPackagingCounts(r.format,r.quantity);levels.forEach((l,i)=>packaging.push([line.product.sku,quantity,r.format!.name,i+1,l.name,i===0?"":l.units,Number.isFinite(weights[i])?String(v.weight.quantity(weights[i])):"",Number.isFinite(counts[i])?String(counts[i]):"",view.label,v.weight.label]));}
  }}
  return encodeBulkCsv([...rows,[],...breakdown,...(packaging.length>2?[[],...packaging]:[]),["Additional charges must exclude costs already included in landed cost. Gross margin is profit divided by revenue, not markup."]]);
}
// Retained for old internal callers; new Bulk UI uses selected packaging formats.
export function bulkUnitEconomics(line:BulkLine,r:ReturnType<typeof calculateBulkTier>) {const old=line.rfp??line.legacyInputs?.rfp,pack=old?bulkPack(old):null;return {costPerLb:r.costPerLb,sellPerLb:r.sellPerLb,costPerUnit:pack?r.costPerLb*pack.lbPerUnit:NaN,sellPerUnit:pack?r.sellPerLb*pack.lbPerUnit:NaN,costPerCase:pack?r.costPerLb*pack.lbPerCase:NaN,sellPerCase:pack?r.sellPerLb*pack.lbPerCase:NaN};}
export function simplifyBulkWorksheet(worksheet:BulkWorksheet):BulkWorksheet {return {...worksheet,...(worksheet.displayUom?{displayUom:BULK_UOMS.includes(worksheet.displayUom)?worksheet.displayUom:"lb" as BulkQuantityUnit}:{}),brandId:resolveBrand(worksheet.brandId).id,lines:worksheet.lines.map(simpleBulkLine).map(line=>{const formats=line.product.formats.filter(f=>f.name.trim()||f.pounds.trim()||(f.structure?.length??0)>0);return {...line,product:{...line.product,formats},formatId:formats.some(f=>f.id===line.formatId)?line.formatId:formats[0]?.id||""};})};}

/** Audit text shared by internal views and exports; throughput is stored in the charge basis per minute. */
export function bulkLaborExplanation(charge:BulkCharge,line?:BulkLine){
  if(!charge.labor)return '';
  const l=charge.labor,view=line?bulkUomView(line,charge.rateUom||'lb'):undefined,basis=charge.basis==='per_lb'?view?.label||'lb':charge.basis==='per_package'?view?.packageName||'packages':charge.basis==='per_filled_unit'?'individual units':'custom items',speed=charge.basis==='per_lb'&&view&&l.throughput?view.quantity(Number(l.throughput)).toLocaleString('en-US',{maximumFractionDigits:8}):l.throughput;
  return `Labor: output / (${speed||'pending'} ${basis}/min x 60 x ${l.machines||'pending'} machines x (1 - ${l.efficiencyBuffer||'pending'}% buffer)) x ${l.operators||'pending'} operators x $${charge.amount??'pending'}/operator-hour. Throughput is per machine; operators are the total crew, not per machine.${l.minimumHours?` Minimum ${l.minimumHours} operator-hours applies to each tier.`:""}${l.hoursPerShift?` Shift: ${l.hoursPerShift} hours; ${l.workingDays||"pending"} working days/week.`:""}`;
}

/** Presentation only: never rebase an existing label charge or change its inclusion. */
export function isBulkLabelCharge(charge:BulkCharge){return !charge.labor&&(charge.kind==='label'||charge.kind!=='other'&&/\blabel(?:s|ing|ling)?\b/i.test(charge.description)&&! /\b(labor|labour|application|placement|movement)\b/i.test(charge.description));}
export function mergeBulkVisibleCharges(original:BulkCharge[],visible:BulkCharge[],labelsOnly:boolean){
  const kept=original.flatMap(c=>isBulkLabelCharge(c)===labelsOnly?(visible.find(v=>v.id===c.id)?[visible.find(v=>v.id===c.id)!]:[]):[c]);
  return [...kept,...visible.filter(c=>!original.some(o=>o.id===c.id))];
}
