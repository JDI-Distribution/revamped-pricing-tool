import type {BulkLine,BulkQuantityUnit,BulkTier,BulkCharge} from "./bulkPricing";
import {bulkIndividualPounds,bulkPackagingLevels} from "./bulkPackaging";
import {WEIGHT_FACTORS_TO_GRAMS} from "./weightUnits";
export const BULK_UOMS:BulkQuantityUnit[]=["lb","oz","g","kg","units","packages"];
export function bulkUomView(line:BulkLine,unit:BulkQuantityUnit="lb"){
  const format=line.product.formats.find(f=>f.id===line.formatId);
  const packageName=format?bulkPackagingLevels(format).at(-1)?.name.trim()||format.name.trim()||"container":"container";
  const label=unit==="packages"?packageName:unit;
  const factor=unit==="units"?bulkIndividualPounds(format):unit==="packages"?Number(format?.pounds):WEIGHT_FACTORS_TO_GRAMS[unit]/WEIGHT_FACTORS_TO_GRAMS.lb;
  const valid=Number.isFinite(factor)&&factor>0;
  const quantity=(pounds:number)=>valid?pounds/factor:NaN,rate=(perLb:number)=>valid?perLb*factor:NaN;
  const displayQuantity=(pounds:number)=>unit==="packages"&&pounds>0?Math.max(1,Math.ceil(quantity(pounds)-1e-9)):quantity(pounds);
  const text=(n:number)=>Number.isFinite(n)?String(n):"";
  return {unit,label,packageName,rateUnit:unit==="units"?"unit":unit==="packages"?packageName:unit,factor,valid,quantity,displayQuantity,rate,
    sellingRate:(result:{sellPerLb:number;sellPerPackage:number})=>unit==="packages"?result.sellPerPackage:rate(result.sellPerLb),
    storeSellingRate:(value:string,result:{quantity:number;packages:number})=>value.trim()===""?"":text(unit==="packages"?Number(value)*result.packages/result.quantity:Number(value)/factor),
    quantityInput:(value:string)=>value.trim()===""?"":text(displayQuantity(Number(value))),
    rateInput:(value:string|null|undefined)=>value==null||value.trim()===""?"":text(rate(Number(value))),
    storeQuantity:(value:string)=>value.trim()===""?"":text(Number(value)*factor),
    storeRate:(value:string)=>value.trim()===""?"":text(Number(value)/factor),
    errors:(errors:string[])=>errors.map(error=>error.startsWith("Order minimum:")&&valid?`Order minimum: ${quantity(Number(line.product.moq)).toLocaleString("en-US",{maximumFractionDigits:8})} ${label}.`:error.replace(/([\d,.]+) lb\b/g,(_,n)=>`${quantity(Number(n.replaceAll(",",""))).toLocaleString("en-US",{maximumFractionDigits:8})} ${unit}`).replaceAll("per lb",`per ${unit==="units"?"unit":unit==="packages"?"package":unit}`).replaceAll("zero pounds","zero "+label).replaceAll("pounds per package","net weight per package").replaceAll("net pounds","net fill weight").replaceAll("net product weight","net fill weight").replaceAll("Enter pounds per item","Enter net weight per item").replaceAll("zero or more pounds","zero or more "+label))};
}

export function bulkTierViews(line:BulkLine,tier:BulkTier,fallback:BulkQuantityUnit="lb"){
  return {quantity:bulkUomView(line,tier.quantityEntry||fallback),cost:bulkUomView(line,tier.costUom||line.uoms?.landedCost||fallback),sell:bulkUomView(line,tier.sellUom||fallback),minimum:bulkUomView(line,line.uoms?.minimum||fallback),weight:bulkUomView(line,line.uoms?.packagingWeight||"lb"),charge:(charge:BulkCharge)=>bulkUomView(line,charge.rateUom||fallback)};
}
