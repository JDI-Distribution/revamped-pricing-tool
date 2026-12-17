import {useEffect,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {ActionButton,TextArea,TextInput} from '@/components/design-system/controls';
import RequirementProgress from '@/components/project/RequirementProgress';
import {apiUrl} from '@/lib/api';
import {useUnsavedSource} from '@/lib/UnsavedChanges';
type Entry={id:string;title:string;category:string;uom:string;product:string;configuration:string;dueDate:string;notes:string;value:string;source:string;receivedAt:string};
type Request={projectName:string;owner:string;expiresAt:string;revision:number;items:Entry[]};
export default function RequirementResponsePage(){
 const [params]=useSearchParams(),token=params.get('request')||'';
 const [request,setRequest]=useState<Request|null>(null),[items,setItems]=useState<Entry[]>([]),[baseline,setBaseline]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('');
 const accept=(data:Request)=>{setRequest(data);setItems(data.items);setBaseline(JSON.stringify(data.items));};
 useEffect(()=>{const controller=new AbortController();setLoading(true);setRequest(null);setItems([]);setBaseline('');setError('');fetch(apiUrl('/requirements/response/read'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:controller.signal}).then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error||'Could not open this request.');accept(body);}).catch(error=>{if(error.name!=='AbortError')setError(error.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[token]);
 const dirty=!!request&&JSON.stringify(items)!==baseline;
 const save=async()=>{
  if(!request||busy)return false;setBusy(true);setError('');setMessage('');
  try{
   const original=JSON.parse(baseline) as Entry[],inputs=items.filter(item=>{const before=original.find(input=>input.id===item.id);return before?.value!==item.value||before?.source!==item.source;}).map(({id,value,source})=>({id,value,source}));
   const response=await fetch(apiUrl('/requirements/response/save'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,revision:request.revision,inputs})}),body=await response.json();
   if(!response.ok)throw new Error(body.error||'Could not save your inputs.');accept(body);setMessage('Your inputs have been saved. You can return using this link to update them.');return true;
  }catch(error){setError(error instanceof Error?error.message:'Could not save your inputs.');return false;}finally{setBusy(false);}
 };
 useUnsavedSource({projectId:'requirement-response',dirty,name:'Your assigned inputs',isNew:false,busy,save,discard:()=>setItems(JSON.parse(baseline))});
 const total=items.length,received=items.filter(item=>item.value.trim()!=='').length,receivedPercent=total?Math.round(received/total*1000)/10:0;
 const patch=(id:string,change:Partial<Entry>)=>{setItems(previous=>previous.map(item=>item.id===id?{...item,...change}:item));setMessage('');};
 return <main className="pricing-app min-h-screen bg-muted px-4 py-4 md:px-8 md:py-8"><div className="mx-auto max-w-5xl space-y-4"><header className="rounded border border-border bg-background p-5"><h1 className="text-xl font-semibold">Provide assigned inputs</h1>{request&&<><p className="mt-2 font-medium">{request.projectName}</p><p className="mt-1 text-sm text-zinc-500">Assigned to {request.owner}. Link expires {new Date(request.expiresAt).toLocaleDateString()}.</p></>}<p className="mt-2 text-sm text-zinc-500">Enter values and their sources, then save. You may save partial responses and return later. This form records input responses without changing quote pricing.</p></header>
  {loading&&<p role="status">Loading your assigned inputs...</p>}{error&&<p role="alert" className="rounded border border-error bg-background p-4 text-sm">{error}</p>}
  {request&&<><RequirementProgress total={total} received={received} missing={total-received} receivedPercent={receivedPercent} missingPercent={total?Math.round((100-receivedPercent)*10)/10:0}/>
   <form className="space-y-4" onSubmit={event=>{event.preventDefault();void save();}}>{[...new Set(items.map(item=>item.category))].map(category=><section key={category} className="rounded border border-border bg-background p-5"><h2 className="mb-4 text-base font-semibold">{category}</h2><div className="space-y-5">{items.filter(item=>item.category===category).map(item=><div key={item.id} className="grid grid-cols-1 md:grid-cols-[minmax(220px,1fr)_2fr] gap-5 border-t border-border pt-4 first:border-0 first:pt-0"><div><h3 className="text-sm font-medium">{item.title}</h3><p className="mt-1 text-xs text-zinc-500">{item.uom}</p>{item.product&&<p className="mt-1 text-xs">Item: {item.product}</p>}{item.configuration&&<p className="text-xs">Configuration: {item.configuration}</p>}{item.dueDate&&<p className="mt-1 text-xs">Due: {item.dueDate}</p>}{item.notes&&<p className="mt-2 whitespace-pre-wrap text-xs text-zinc-500">{item.notes}</p>}</div><div><label className="block text-xs">Value<TextArea aria-label={`Value for ${item.title}`} rows={2} maxLength={2000} value={item.value} onChange={event=>patch(item.id,{value:event.target.value})} disabled={busy}/></label><label className="mt-2 block text-xs">Source / reference<TextInput aria-label={`Source for ${item.title}`} maxLength={1000} value={item.source} onChange={event=>patch(item.id,{source:event.target.value})} disabled={busy}/></label></div></div>)}</div></section>)}<footer className="sticky bottom-0 flex items-center justify-between gap-4 rounded border border-border bg-background p-4"><span className="text-xs text-zinc-500">{dirty?'You have unsaved input values.':'Saved input values are available to the project team.'}</span><ActionButton type="submit" tone="primary" loading={busy} disabled={!dirty}>Save input values</ActionButton></footer></form>{message&&<p role="status" className="text-sm">{message}</p>}</>}
 </div></main>;
}
