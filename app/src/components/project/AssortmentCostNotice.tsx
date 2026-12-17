import {useProject} from '@/lib/ProjectContext';
import {useSectionRequired} from '@/lib/SectionRequiredContext';
import {assortmentActive,standardAssortment,coPackingAssortment} from '@/lib/rawMaterialAssortment';
export default function AssortmentCostNotice({coPacking=false}:{coPacking?:boolean}){
 const {formData:form,packagingLevels,coPackingState:s}=useProject(),{notRequired}=useSectionRequired();
 const active=coPacking?s.rawMaterialSource==='jdi'&&assortmentActive(s.rawMaterialAssortment):!notRequired['section-raw-materials']&&(form.rawMaterialProvider||'customer')!=='customer'&&assortmentActive(form.rawMaterialAssortment);
 if(!active)return null;
 const result=coPacking?coPackingAssortment(s):standardAssortment(form,packagingLevels);
 return !result.complete?<p role="alert" className="border-l-2 border-amber-500 bg-amber-50 p-3 text-xs text-amber-900">Incomplete raw material assortment: {result.errors.length} unresolved input(s). Project costs are a known-cost subtotal. Complete Raw Materials before producing a customer quote.</p>:null;
}

