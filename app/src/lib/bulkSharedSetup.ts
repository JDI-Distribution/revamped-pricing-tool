import {bulkId,bulkTierPounds,type BulkLine,type BulkWorksheet} from './bulkPricing';

export interface BulkSharedSections {packaging:boolean;tiers:boolean;charges:boolean}
export const allBulkSharedSections:BulkSharedSections={packaging:true,tiers:true,charges:true};
/** Rates belong to a product and net order quantity, never to the copied source SKU. */
function matchingLandedCost(target:BulkLine,pounds:number):string|undefined {
 if(!Number.isFinite(pounds)||pounds<=0)return undefined;
 const matches=target.tiers.filter(tier=>{
  const value=bulkTierPounds(target,tier);
  return Number.isFinite(value)&&Math.abs(value-pounds)<=Math.max(1,Math.abs(pounds))*1e-10;
 });
 if(!matches.length)return undefined;
 const values=matches.map(t=>t.landedCost);
 return values.every(value=>value===values[0])?values[0]:undefined;
}

/** Copy worksheet inputs only. The existing Bulk engine remains authoritative. */
export function applyBulkSharedSetup(worksheet:BulkWorksheet,sourceId:string,sections:BulkSharedSections):BulkWorksheet {
 const source=worksheet.lines.find(line=>line.id===sourceId);
 if(!source||!Object.values(sections).some(Boolean)||worksheet.lines.length<2)return worksheet;
 return {...worksheet,lines:worksheet.lines.map(target=>{
  if(target.id===sourceId)return target;
  let next:BulkLine={...target};
  if(sections.packaging){
   const formats=source.product.formats.map(format=>({...structuredClone(format),id:bulkId(),...(format.structure?{structure:format.structure.map(level=>({...structuredClone(level),id:bulkId()}))}:{})}));
   const selected=source.product.formats.findIndex(f=>f.id===source.formatId);
   next={...next,product:{...target.product,formats},formatId:formats[selected]?.id||formats[0]?.id||'',uoms:{...target.uoms,packagingWeight:source.uoms?.packagingWeight}};
  }
  if(sections.tiers){
   const tiers=source.tiers.map(tier=>{
    const {landedCost:_sourceCost,...inputs}=structuredClone(tier);
    const copy={...inputs,id:bulkId()},landedCost=matchingLandedCost(target,bulkTierPounds(next,copy));
    return {...copy,...(landedCost!==undefined?{landedCost}:{})};
   });
   const selected=source.tiers.findIndex(t=>t.id===source.selectedTierId);
   next={...next,tiers,selectedTierId:tiers[selected]?.id||tiers[0]?.id||''};
  }
  if(sections.charges)next={...next,charges:source.charges.map(charge=>({...structuredClone(charge),id:bulkId()}))};
  return next;
 })};
}
