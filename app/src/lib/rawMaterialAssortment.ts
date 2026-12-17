import type {CoPackingState, PackagingLevel, ProjectFormData} from './types';
import {toGrams} from './weightUnits';
import {sampleRequirementBreakdown, type SampleRequirementField} from './sampleRequirements';

export type AssortmentStatus = 'Estimated' | 'Confirmed' | 'Pending';
export interface AssortmentMaterial {
  id: string; sku: string; name: string; pieces: string; netWeight: string; weightUnit: string;
  price: string; priceUnit: string; status?: AssortmentStatus;
}
export interface RawMaterialAssortment {
  version: 1; mode: 'single' | 'assortment'; levelId: string; rows: AssortmentMaterial[];
  sampleAssignments?: Partial<Record<SampleRequirementField, string>>;
}
export type AssortmentLevel = Pick<PackagingLevel, 'id' | 'units'> & Partial<PackagingLevel>;
export const emptyAssortment = (): RawMaterialAssortment => ({version:1, mode:'single', levelId:'', rows:[]});
export function readAssortment(raw?: string): RawMaterialAssortment {
  if (!raw) return emptyAssortment();
  try { const value = JSON.parse(raw); if (value?.version === 1 && Array.isArray(value.rows)) return {...value, mode:value.mode==='assortment'?'assortment':'single'}; } catch { /* Preserve invalid metadata as an unresolved active draft. */ }
  return {...emptyAssortment(), mode:'assortment'};
}
export const assortmentActive = (raw?: string) => readAssortment(raw).mode === 'assortment';
export const finiteInput = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
const positive = (value: unknown) => finiteInput(value) && Number(value) > 0;
const near = (a:number,b:number) => Math.abs(a-b) <= Math.max(1e-7,Math.abs(b)*1e-8);
const massUnits = new Set(['mg','g','kg','oz','lb','lbs']);
export const assortmentLevelName = (level: AssortmentLevel) => level.customTypeName || level.packagingType || level.customLevelName || level.packagingLevel || 'Packaging level';

/** Exact equivalent counts for material allocation. Packaging procurement still rounds independently. */
export function assortmentLevelQuantities(levels: AssortmentLevel[], baseUnits:number) {
  const counts:number[]=[];
  levels.forEach((level,index)=>{
    if(index===0){counts.push(baseUnits);return;}
    const ref=level.unitsRefId?levels.findIndex(l=>l.id===level.unitsRefId):index-1;
    const divisor=level.unitsRefId?level.units:level.perOuter;
    if(ref>=0&&ref<index&&positive(divisor)) counts.push(counts[ref]/Number(divisor));
    else {
      const original=levels[0]?.cpoRequiredQty || levels[0]?.units || baseUnits;
      counts.push(original>0&&(level.cpoRequiredQty||level.units)>0?(level.cpoRequiredQty||level.units)*baseUnits/original:0);
    }
  });
  return counts;
}

/** The only assortment costing engine. Callers supply their already-chargeable grams; no waste is added here. */
export function calculateAssortment({config,levels,baseUnits,unitWeightG,chargeableGrams,samples={},rateOverride}: {
  config:RawMaterialAssortment; levels:AssortmentLevel[]; baseUnits:number; unitWeightG:number;
  chargeableGrams:number; samples?:Partial<Record<SampleRequirementField,number>>; rateOverride?:string;
}) {
  const errors:string[]=[],counts=assortmentLevelQuantities(levels,baseUnits),index=levels.findIndex(l=>l.id===config.levelId);
  const count=index>=0?counts[index]:0,level=index>=0?levels[index]:undefined;
  if(!level)errors.push('Select an existing packaging level for one complete assortment.');
  if(!positive(baseUnits)||!positive(count))errors.push('Enter a positive packaging count for the selected assortment.');
  if(count>0&&!near(count,Math.round(count)))errors.push('The order contains a partial assortment; check the packaging count.');
  if(!positive(unitWeightG))errors.push('Enter the net fill weight of the smallest quoted unit.');
  if(!finiteInput(chargeableGrams)||chargeableGrams<0)errors.push('Required material weight is invalid.');
  if(!config.rows.length)errors.push('Add at least one raw material to the assortment.');
  const seen=new Set<string>();
  const rows=config.rows.map((row,i)=>{
    const issues:string[]=[];
    if(!row.id||seen.has(row.id))issues.push('Row identifier must be unique.');seen.add(row.id);
    if(!row.sku?.trim()&&!row.name?.trim())issues.push('Enter a SKU or material name.');
    if(!positive(row.pieces)||!Number.isInteger(Number(row.pieces)))issues.push('Pieces must be a positive whole number.');
    if(!positive(row.netWeight)||!massUnits.has(row.weightUnit))issues.push('Enter a positive net weight and a mass unit.');
    const grams=positive(row.pieces)&&positive(row.netWeight)&&massUnits.has(row.weightUnit)?Number(row.pieces)*toGrams(Number(row.netWeight),row.weightUnit):0;
    const pricePresent=finiteInput(row.price)&&Number(row.price)>=0&&massUnits.has(row.priceUnit);
    if(!pricePresent)issues.push('Landed price is pending or invalid; an explicit zero is allowed.');
    if(row.status==='Pending')issues.push('Landed price is marked Pending.');
    const rate=pricePresent&&row.status!=='Pending'?Number(row.price)/toGrams(1,row.priceUnit):null;
    issues.forEach(issue=>errors.push(`Material ${i+1}: ${issue}`));
    return {row,grams,rate,extendedCost:rate===null?null:grams*rate,issues,requiredGrams:0,orderCost:null as number|null,specificSampleGrams:0};
  });
  const pieces=rows.reduce((sum,r)=>sum+(positive(r.row.pieces)?Number(r.row.pieces):0),0),netGrams=rows.reduce((sum,r)=>sum+r.grams,0);
  const childUnits=count>0?baseUnits/count:0;
  // A first-level assortment IS the quoted unit. A parent assortment contains the first-level units.
  if(index>0&&childUnits>0&&!near(pieces,childUnits))errors.push(`Contents have ${pieces} pieces; packaging requires ${childUnits} child units per assortment.`);
  const expectedGrams=childUnits*unitWeightG;
  if(netGrams>0&&expectedGrams>0&&!near(netGrams,expectedGrams))errors.push(`Contents weigh ${netGrams} g per assortment; packaging and net unit fill require ${expectedGrams} g.`);
  const sampleTotal=Object.values(samples).reduce((sum,g)=>sum+(g||0),0),baseline=baseUnits*unitWeightG+sampleTotal;
  const multiplier=baseline>0?Math.max(0,chargeableGrams)/baseline:0;
  let specificTotal=0;
  for(const [sample,id] of Object.entries(config.sampleAssignments||{})){
    const grams=samples[sample as SampleRequirementField]||0;if(!id||grams<=0)continue;
    const target=rows.find(r=>r.row.id===id);
    if(!target){errors.push(`The ${sample} sample material no longer exists.`);continue;}
    target.specificSampleGrams+=grams*multiplier;specificTotal+=grams*multiplier;
  }
  const override=finiteInput(rateOverride)&&Number(rateOverride)>=0?Number(rateOverride):null;
  if(rateOverride!==undefined&&rateOverride!==''&&override===null)errors.push('MOQ rate override must be a non-negative cost per gram.');
  // Missing contents weights must not redistribute unknown material to the known SKUs.
  const allocationMass=Math.max(netGrams,Number.isFinite(expectedGrams)?expectedGrams:0);
  for(const row of rows){
    if(override!==null)row.extendedCost=row.grams*override;
    row.requiredGrams=allocationMass>0?Math.max(0,chargeableGrams-specificTotal)*row.grams/allocationMass+row.specificSampleGrams:0;
    row.orderCost=override!==null?row.requiredGrams*override:row.rate===null?null:row.requiredGrams*row.rate;
  }
  const knownCost=rows.reduce((sum,r)=>sum+(r.orderCost??0),0),materialCost=rows.reduce((sum,r)=>sum+(r.extendedCost??0),0);
  const effectiveRate=netGrams>0?materialCost/netGrams:0;
  return {rows,errors:[...new Set(errors)],complete:errors.length===0,count,childUnits,pieces,netGrams,level,
    effectiveRate:override??effectiveRate,materialCost:override!==null?netGrams*override:materialCost,knownCost,
    chargeableGrams,rateOverride:override,allocationBasis:specificTotal>0?'SKU-specific samples at their own landed rate; remaining chargeable grams allocated by net mass.':'Chargeable grams, including existing samples and overage, allocated by each material’s share of net mass.'};
}
export type AssortmentResult=ReturnType<typeof calculateAssortment>;

/** Standard path shares the existing chargeable-weight pipeline and sample definitions. */
export function standardAssortment(form:ProjectFormData,levels:AssortmentLevel[],chargeableGrams?:number,baseUnits?:number) {
  const base=baseUnits??(levels[0]?.cpoRequiredQty||levels[0]?.units||Number(form.ppuDenominator)||0);
  const weight=toGrams(Number(form.unitWeight)||0,form.unitWeightUnit||'g');
  const samples=sampleRequirementBreakdown(form,levels as PackagingLevel[]);
  const baseline=base*weight+Object.values(samples).reduce((sum,g)=>sum+g,0);
  return calculateAssortment({config:readAssortment(form.rawMaterialAssortment),levels,baseUnits:base,unitWeightG:weight,
    chargeableGrams:chargeableGrams??baseline*(1+(Number(form.materialOverage)||0)/100),samples,rateOverride:form.rawMaterialRateOverride});
}
export function coPackingAssortmentLevels(s:CoPackingState):AssortmentLevel[]{
  return (s.coPackingPackagingSummaryRows||[]).map((row,index)=>({...row,perOuter:index===0?0:row.packagingLevel==='Inner / Case'?s.sachetsPerInner:row.packagingLevel==='Shipper / Outer'?s.innersPerMaster:0}));
}
export function coPackingAssortment(s:CoPackingState,units=s.unitsDelivered){
  return calculateAssortment({config:readAssortment(s.rawMaterialAssortment),levels:coPackingAssortmentLevels(s),baseUnits:units,unitWeightG:s.sachetSizeG,chargeableGrams:units*s.sachetSizeG*(1+(s.rawOverage||0))});
}

