import {WEIGHT_FACTORS_TO_GRAMS} from "./weightUnits";
import type {BulkFormat} from "./bulkPricing";
import type {PackagingCostItem} from "./packagingCostDatabase";
export interface BulkPackagingComponent {id:string;itemName:string;category:string;subcategory:string;vendor:string;moq:string;landedCostEa:number;description:string;modifiedAt?:string}
export type BulkFillUnit="lb"|"oz"|"g"|"kg"|"units";
export interface BulkPackagingLabel { enabled:boolean; amount:string|null; perContainer:string; status?:"estimated"|"confirmed"; note?:string }
export interface BulkPackagingLevel {label?:BulkPackagingLabel;fillQuantity?:string;fillUom?:BulkFillUnit;unitWeight?:string;unitWeightUom?:Exclude<BulkFillUnit,"units">;id:string;name:string;pounds:string;units:string;category?:string;subcategory?:string;component?:BulkPackagingComponent;includeCost?:boolean}
export function selectBulkPackagingComponent(level:BulkPackagingLevel,item:PackagingCostItem):BulkPackagingLevel {
  const {id,itemName,category,subcategory,vendor,moq,landedCostEa,description,modifiedAt}=item;
  return {...level,name:itemName,category,subcategory,component:{id,itemName,category,subcategory,vendor,moq,landedCostEa,description,...(modifiedAt?{modifiedAt}:{})}};
}
const positive=(s:string)=>s.trim()!==""&&Number.isFinite(Number(s))&&Number(s)>0&&Number(s)<=1e10?Number(s):NaN;
export function bulkFillPounds(level:BulkPackagingLevel){
  if(!level.fillUom)return positive(level.pounds);
  const amount=positive(level.fillQuantity??"");
  return level.fillUom==="units"?amount*positive(level.unitWeight??"")*WEIGHT_FACTORS_TO_GRAMS[level.unitWeightUom||"lb"]/WEIGHT_FACTORS_TO_GRAMS.lb:amount*WEIGHT_FACTORS_TO_GRAMS[level.fillUom]/WEIGHT_FACTORS_TO_GRAMS.lb;
}
export function updateBulkFill(level:BulkPackagingLevel,patch:Partial<BulkPackagingLevel>):BulkPackagingLevel{
  let next={...level,...patch};
  if(patch.fillUom&&patch.fillUom!==(level.fillUom||"lb")){
    const pounds=bulkFillPounds(level);
    next=patch.fillUom==="units"?{...next,fillQuantity:"1",unitWeight:Number.isFinite(pounds)?String(pounds):"",unitWeightUom:"lb"}:{...next,fillQuantity:Number.isFinite(pounds)?String(pounds*WEIGHT_FACTORS_TO_GRAMS.lb/WEIGHT_FACTORS_TO_GRAMS[patch.fillUom]):""};
  }
  if(patch.unitWeightUom&&patch.unitWeightUom!==(level.unitWeightUom||"lb")&&level.unitWeight?.trim())next.unitWeight=String(Number(level.unitWeight)*WEIGHT_FACTORS_TO_GRAMS[level.unitWeightUom||"lb"]/WEIGHT_FACTORS_TO_GRAMS[patch.unitWeightUom]);
  const pounds=bulkFillPounds(next);return {...next,pounds:Number.isFinite(pounds)?String(pounds):""};
}
export function bulkIndividualPounds(format?:BulkFormat){return format?bulkPackagingWeights(bulkPackagingLevels(format))[0]:NaN;}
export function bulkPackagingLevels(format:BulkFormat):BulkPackagingLevel[]{
  return format.structure??[{id:`${format.id}-base`.slice(0,80),name:format.name,pounds:format.pounds,units:""}];
}
export function bulkPackagingWeights(levels:BulkPackagingLevel[]){
  const weights:number[]=[];
  levels.forEach((level,i)=>{const count=positive(level.units);const weight=i===0?bulkFillPounds(level):Number.isInteger(count)?weights[i-1]*count:NaN;weights.push(weight>0&&weight<=1e10?weight:NaN);});
  return weights;
}
export function bulkPackagingErrors(format:BulkFormat):string[]{
  if(!format.structure)return [];
  const levels=format.structure,weights=bulkPackagingWeights(levels);
  if(!levels.length||levels.length>12)return ["Use between 1 and 12 packaging levels."];
  const errors:string[]=[];
  if(levels.some(l=>!l.id||!l.name.trim())||new Set(levels.map(l=>l.id)).size!==levels.length)errors.push("Name each packaging level and use unique level IDs.");
  if(weights.some(w=>!Number.isFinite(w)))errors.push("Enter net fill and its UOM (with weight per unit for unit counts) in the first level and whole units from the previous level for each outer container.");
  const expected=weights.at(-1)!;
  if(Number.isFinite(expected)&&Math.abs(Number(format.pounds)-expected)>Math.max(1e-10,Math.abs(expected)*1e-12))errors.push("The order package weight must match the final packaging level.");
  return errors;
}
export function setBulkPackagingLevels(format:BulkFormat,levels:BulkPackagingLevel[]):BulkFormat{
  const weight=bulkPackagingWeights(levels).at(-1);
  return {...format,structure:levels,pounds:weight!==undefined&&Number.isFinite(weight)?String(weight):""};
}
export function bulkPackagingCounts(format:BulkFormat,pounds:number){
  return bulkPackagingWeights(bulkPackagingLevels(format)).map(weight=>pounds>0&&Number.isFinite(weight)?Math.max(1,Math.ceil(pounds/weight-1e-9)):NaN);
}
