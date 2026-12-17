import type {ReactNode} from 'react';
import {SelectInput} from '@/components/design-system/controls';
import {useProject} from '@/lib/ProjectContext';
import {costReviewAmountMissing,readCostReview,type ReviewStatus} from '@/lib/internalCostReview';
/** Review metadata only: never changes a cost, quantity, approval, or selling price. */
export default function CostStatusField({costId,label,caption,children,manual=true,relatedCostIds=[]}:{costId:string;label:string;caption?:string;children?:ReactNode;manual?:boolean;relatedCostIds?:string[]}){
 const {formData,setFormField}=useProject(),review=readCostReview(formData.internalCostReview),entry=review.costs[costId];
 const missing=costReviewAmountMissing(formData,costId);
 const control=<div data-cost-status-id={costId} className="cost-status-field min-w-0"><label className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500"><span className={caption?undefined:"sr-only"}>{caption||'Cost status'}</span><SelectInput aria-label={`Cost status: ${label}`} className="h-9 w-28 text-[11px]" value={entry?.status||''} onChange={e=>setFormField('internalCostReview',JSON.stringify({...review,costs:{...review.costs,...Object.fromEntries([costId,...relatedCostIds].map(id=>[id,{...review.costs[id],status:e.target.value as ReviewStatus||undefined}]))}}))}><option value="">Not reviewed</option><option>Estimated</option><option>Confirmed</option><option>Pending</option></SelectInput></label>{(missing||entry?.status==='Pending')&&<p className="cost-status-note text-[10px] leading-4 text-amber-800">{missing?'Amount pending: enter a cost; status alone does not resolve it.':'Pending: excluded from the internal known-cost subtotal.'}</p>}</div>;
 return children!==undefined?<div data-cost-input-id={costId} className={manual?"cost-status-row":"min-w-0"}><div className="min-w-0">{children}</div>{manual&&control}</div>:manual?control:null;
}

