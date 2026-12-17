import {useState} from 'react';
import Dialog from '@/components/design-system/Dialog';
import {ActionButton,SelectInput} from '@/components/design-system/controls';
import {type BulkSharedSections} from '@/lib/bulkSharedSetup';
import type {BulkWorksheet} from '@/lib/bulkPricing';

export default function BulkSharedSetupDialog({section,worksheet,disabled,onApply,onClose}:{section:keyof BulkSharedSections;worksheet:BulkWorksheet;disabled:boolean;onApply:(sourceId:string,sections:BulkSharedSections)=>void;onClose:()=>void}){
 const [sourceId,setSourceId]=useState(worksheet.lines[0]?.id||''),[sections]=useState<BulkSharedSections>({packaging:section==='packaging',tiers:section==='tiers',charges:section==='charges'});
 const source=worksheet.lines.find(line=>line.id===sourceId),targets=worksheet.lines.filter(line=>line.id!==sourceId);
 const name=(line:BulkWorksheet['lines'][number],index:number)=>`${line.product.sku||`SKU ${index+1}`}${line.product.name?` / ${line.product.name}`:''}`;
 const choices=[
  {key:'packaging' as const,title:'Packaging Structure',detail:`${source?.product.formats.length||0} ${source?.product.formats.length===1?'format':'formats'}, including packaging components, fill weights, increments and label pricing.`},
  {key:'tiers' as const,title:'Quantity Tiers',detail:`${source?.tiers.length||0} ${source?.tiers.length===1?'tier':'tiers'}, including quantities, UOMs, gross margins / selling-price settings and selected tier.`},
  {key:'charges' as const,title:'Production & Other Charges',detail:`${source?.charges.length||0} ${source?.charges.length===1?'charge':'charges'}, including rates, cost bases, labor details and include / exclude settings.`},
 ].filter(choice=>choice.key===section);
 return <Dialog open title={`Apply ${choices[0].title} to all SKUs`} onCancel={onClose} width={640}>
  <div className="space-y-4">
   <p className="text-sm">Copy this section from one SKU to the other SKUs in this worksheet.</p>
   <label className="block text-xs font-medium">Copy from SKU<SelectInput aria-label="Copy setup from SKU" className="mt-1 w-full" value={sourceId} onChange={e=>setSourceId(e.target.value)} disabled={disabled}>{worksheet.lines.map((line,i)=><option key={line.id} value={line.id}>{name(line,i)}</option>)}</SelectInput></label>
   <div className="text-sm"><p className="font-medium">{choices[0].title}</p><p className="mt-1 text-xs text-zinc-500">{choices[0].detail}</p></div>
   <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><p className="font-medium">This replaces this section on {targets.length} other {targets.length===1?'SKU':'SKUs'}.</p><p className="mt-1">Each SKU keeps its identity, base landed cost, order minimum and recipe link. Tier-specific landed costs are retained for matching net quantities; new quantities use that SKU's default cost.</p>{sections.packaging&&!source?.product.formats.length&&<p className="mt-1 font-medium">The source has no packaging formats. Applying Packaging Structure will clear existing formats on the other SKUs.</p>}{sections.charges&&!source?.charges.length&&<p className="mt-1">The source has no charges. Applying Production & Other Charges will clear existing charges on the other SKUs.</p>}</div>
   <p className="text-xs text-zinc-500">Changes stay in this worksheet until you save. This does not send anything to CRM.</p>
   <footer className="flex justify-end gap-2 border-t border-border pt-4"><ActionButton onClick={onClose}>Cancel</ActionButton><ActionButton tone="primary" disabled={disabled||!source||!targets.length||!Object.values(sections).some(Boolean)} onClick={()=>onApply(sourceId,sections)}>Apply to {targets.length} other {targets.length===1?'SKU':'SKUs'}</ActionButton></footer>
  </div>
 </Dialog>;
}
