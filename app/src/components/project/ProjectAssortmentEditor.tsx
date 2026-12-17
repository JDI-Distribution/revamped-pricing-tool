import {packagingLevelPpuOptions} from "@/lib/projectCostRows";
import RawMaterialAssortmentEditor from './RawMaterialAssortmentEditor';
import {useProject} from '@/lib/ProjectContext';
import {useSectionRequired} from '@/lib/SectionRequiredContext';
import {assortmentActive,coPackingAssortment,coPackingAssortmentLevels,standardAssortment} from '@/lib/rawMaterialAssortment';
import {sampleRequirementBreakdown} from '@/lib/sampleRequirements';
import {applySequentialOverages} from '@/lib/quantityMath';
import {toGrams} from '@/lib/weightUnits';

export default function ProjectAssortmentEditor({coPacking=false}:{coPacking?:boolean}){
 const {formData:form,packagingLevels:levels,selectedPpuLevelId,coPackingProcesses:processes,setFormField,coPackingState:s,setCoPackingField}=useProject();
 const {notRequired}=useSectionRequired();
 if(coPacking){const result=coPackingAssortment(s);return <RawMaterialAssortmentEditor value={s.rawMaterialAssortment} onChange={v=>setCoPackingField('rawMaterialAssortment',v)} levels={coPackingAssortmentLevels(s)} result={result} baseUnits={s.unitsDelivered} unitWeightG={s.sachetSizeG} chargeableGrams={result.chargeableGrams} customerSupplied={s.rawMaterialSource!=='jdi'} pricingDenominator={s.unitsDelivered}/>;}
 const baseline=standardAssortment(form,levels),chargeableGrams=applySequentialOverages(baseline.chargeableGrams,[...(!notRequired['section-processes']?processes.map(p=>p.overageRate):[]),...(!notRequired['section-packaging-summary']?levels.map(l=>l.overageRate):[])]);
 const result=standardAssortment(form,levels,chargeableGrams);
 const ppuOptions=packagingLevelPpuOptions(levels,Number(form.ppuDenominator)||0),pricing=ppuOptions.find(option=>option.id===selectedPpuLevelId)||ppuOptions[0];
 return <RawMaterialAssortmentEditor value={form.rawMaterialAssortment} onChange={v=>setFormField('rawMaterialAssortment',v)} levels={levels} result={result} baseUnits={levels[0]?.cpoRequiredQty||levels[0]?.units||Number(form.ppuDenominator)||0} unitWeightG={toGrams(Number(form.unitWeight)||0,form.unitWeightUnit||'g')} chargeableGrams={chargeableGrams} samples={sampleRequirementBreakdown(form,levels)} customerSupplied={(form.rawMaterialProvider||'customer')==='customer'} pricingDenominator={pricing?.quantity||Number(form.ppuDenominator)||0} pricingLabel={pricing?.label||'finished units'}/>;
}
export {assortmentActive};

