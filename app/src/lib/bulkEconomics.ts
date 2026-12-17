import {calculateBulkTier,updateBulkTierPricing,type BulkLine} from './bulkPricing';
export function applyBulkSkuMargin(line:BulkLine,margin:string):BulkLine {
 return {...line,tiers:line.tiers.map(tier=>updateBulkTierPricing(tier,{margin}))};
}
export function commonBulkSkuMargin(line:BulkLine):string {
 const values=line.tiers.map(tier=>tier.pricingMode==='price'?calculateBulkTier(line,tier).margin:Number(tier.margin.trim()||NaN));
 return values.length&&values.every(value=>Number.isFinite(value)&&Math.abs(value-values[0])<1e-8)?String(values[0]):'';
}
