import {useLocation,useNavigate} from 'react-router-dom';
import type {MissingQuoteInput} from '@/lib/missingQuoteInputs';
import {useWorkflowStage} from './WorkflowStage';
import {Collapsible,CollapsibleTrigger,CollapsibleContent} from '@/components/ui/collapsible';
import {ChevronDown} from 'lucide-react';
export function inputSection(category:string,bulk=false){
 if(bulk&&category.includes('Product Details'))return 'section-cpo';
 if(category.includes('Packaging Materials'))return bulk?'bulk-packaging':'section-cpo';
 if(category.includes('Raw Material')||category.includes('Testing')||category.includes('Inventory Handling'))return 'section-cpo';
 if(category.startsWith('Production &'))return 'section-additional-costs';
 if(category.startsWith('Production'))return 'section-processes';
 if(category.startsWith('Post-'))return 'section-packaging-summary';
 if(category.startsWith('Distribution'))return 'section-palletization';
 if(category.startsWith('Quantity'))return 'bulk-quantity-tiers';
 if(category.startsWith('Additional'))return 'section-additional-costs';
 return 'section-project-info';
}
export function revealInput(id:string,item?:MissingQuoteInput){
 const reveal=(attempt:number)=>requestAnimationFrame(()=>{
  const section=document.getElementById(id);
  if(!section){if(attempt<6)setTimeout(()=>reveal(attempt+1),50);return;}
  section.querySelector<HTMLButtonElement>('[data-main-section-header] button[aria-expanded="false"]')?.click();
  requestAnimationFrame(()=>{
   const costId=item?.id.replace(/^input:/,'');
   const cost=costId?Array.from(section.querySelectorAll<HTMLElement>('[data-cost-input-id]')).find(node=>node.dataset.costInputId===costId):undefined;
   const terms=(item?.currentValues?.map(value=>value.label)||[]).map(label=>label.toLowerCase());
   const inputs=Array.from(section.querySelectorAll<HTMLElement>('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button[role="combobox"]'));
   const matching=inputs.find(node=>{const label=(node.getAttribute('aria-label')||'').toLowerCase();return label&&terms.some(term=>label===term||label.includes(term));});
   const target=cost?.querySelector<HTMLElement>('input:not([disabled]),textarea:not([disabled]),select:not([disabled])')||matching||inputs[0]||section;
   for(let ancestor=target.parentElement;ancestor&&ancestor!==section;ancestor=ancestor.parentElement){
    if(ancestor instanceof HTMLDetailsElement)ancestor.open=true;
    if(ancestor.hidden)ancestor.previousElementSibling?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click();
   }
   requestAnimationFrame(()=>{target.scrollIntoView({block:'center',behavior:'instant'});target.focus({preventScroll:true});});
  });
 });
 reveal(0);
}
export default function OutstandingInputs({items,bulk=false}:{items:MissingQuoteInput[];bulk?:boolean}){const {setStage}=useWorkflowStage(),location=useLocation(),navigate=useNavigate();return <Collapsible className="outstanding-inputs"><CollapsibleTrigger className="flex w-full items-center justify-between gap-3 text-left font-medium"><span>{items.length?`${items.length} outstanding input${items.length===1?'':'s'}`:'No missing inputs detected'}</span><ChevronDown className="size-3.5" aria-hidden="true"/></CollapsibleTrigger><CollapsibleContent><p className="text-xs text-muted-foreground py-2">Input completeness is separate from approval. Review recorded cost assumptions before using pricing.</p><ul>{items.map(item=><li key={item.id}><button type="button" className="text-left text-primary text-xs py-1 underline underline-offset-4" onClick={()=>{setStage('build');if(location.pathname==='/quote')navigate('/customer-project'+location.search);revealInput(inputSection(item.category,bulk),item);}}>{item.title}<span className="block text-muted-foreground no-underline">{item.category}</span></button></li>)}</ul></CollapsibleContent></Collapsible>;}
