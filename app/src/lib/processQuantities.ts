import type {CoPackingProcess,PackagingLevel,ProjectFormData} from './types';
import {baseDeliverableUnits} from './projectCostRows';
import {totalSampleRequirementGrams} from './sampleRequirements';
import {qtyWithOverage} from './quantityMath';
import {toGrams} from './weightUnits';

export function productionQuantityBasis(form:ProjectFormData,levels:PackagingLevel[]){
  const unitWeightG=toGrams(Number(form.unitWeight)||0,form.unitWeightUnit||'g');
  const finishedUnits=baseDeliverableUnits(form,levels);
  const baseGrams=unitWeightG>0&&finishedUnits>0
    ? (finishedUnits*unitWeightG+totalSampleRequirementGrams(form,levels))*(1+(Number(form.materialOverage)||0)/100)
    : 0;
  return {baseGrams,unitWeightG,finishedUnits};
}

/** Stored quantities are grams. Only automatic rows follow the project/preceding row. */
export function synchronizeProcessQuantities(processes:CoPackingProcess[],basis:ReturnType<typeof productionQuantityBasis>){
  let nextGrams=basis.baseGrams,changed=false;
  const next=processes.map(proc=>{
    let grams=proc.units;
    if(proc.quantityStoredAs!=='grams'){
      // Explicit legacy unit storage is authoritative. Ambiguous older rows retain
      // their existing grams unless their unit count matches the finished quantity.
      const close=(a:number,b:number)=>b>0&&Math.abs(a-b)<=Math.max(1,b*.02);
      const legacyUnits=proc.quantityStoredAs==='units'||(proc.quantityStoredAs===undefined&&proc.quantityUnit==='units'&&close(grams,basis.finishedUnits)&&!close(grams,basis.baseGrams));
      if(legacyUnits&&basis.unitWeightG>0)grams*=basis.unitWeightG;
      else if(legacyUnits&&basis.unitWeightG<=0)return proc; // Wait for a real fill weight before migrating.
    }
    if(proc.isAutoUnits!==false)grams=nextGrams;
    nextGrams=qtyWithOverage(grams,proc.overageRate);
    if(grams===proc.units&&proc.quantityStoredAs==='grams'&&proc.quantityUnit)return proc;
    changed=true;
    return {...proc,units:grams,quantityStoredAs:'grams' as const,quantityUnit:proc.quantityUnit||'g'};
  });
  return changed?next:processes;
}
