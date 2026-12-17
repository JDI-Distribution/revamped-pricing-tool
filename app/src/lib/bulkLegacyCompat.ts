/** Compatibility-only schema for earlier saved extended worksheets.
 * These inputs are archived on load and flattened into ordinary Bulk costs.
 * There is no scenario, RFP, or approval workflow in the current tool.
 */
export type BulkQuantityBasis="lb"|"unit"|"case";
export interface BulkCostEntry {
  id:string;description:string;amount:number|null;basis:"per_lb"|"per_unit"|"per_case"|"per_order"|"one_time"|"per_year";
  view:"plant"|"outbound"|"allocated";treatment:"incremental"|"burdened"|"included_landed";
  scope:string;source:string;sourceDate:string;owner:string;status:"pending"|"estimate/historical"|"verified";
  quantityBasis:"finished"|"purchased";enabled:boolean;customWeightLb?:string;multiplier?:string;
}
export interface BulkRfp {
  unitsPerCase:string;netWeight:string;netWeightUom:"oz"|"lb";grossCaseWeightLb:string;costBasis:string;costingView:"direct"|"burdened";
  manufacturingYieldPct:string;fillOveragePct:string;costs:BulkCostEntry[];
  scenarios:{id:string;name:string;volume:string;basis:BulkQuantityBasis;ordersPerYear:string}[];selectedScenarioId:string;
}
export interface BulkPricingApproval {by:string;at:string;reference:string;snapshot:string}
const number=(s:string)=>s.trim()&&Number.isFinite(Number(s))?Number(s):NaN;
export function bulkPack(old:BulkRfp){const unitsPerCase=number(old.unitsPerCase),lbPerUnit=number(old.netWeight)/(old.netWeightUom==="oz"?16:1);return {unitsPerCase,lbPerUnit,lbPerCase:unitsPerCase*lbPerUnit};}
export function bulkNetPounds(old:BulkRfp,quantity:string,basis:BulkQuantityBasis="lb"){const p=bulkPack(old);return number(quantity)*(basis==="case"?p.lbPerCase:basis==="unit"?p.lbPerUnit:1);}
