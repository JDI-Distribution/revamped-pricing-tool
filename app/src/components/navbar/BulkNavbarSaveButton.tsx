import UnsavedChangesFlag from "./UnsavedChangesFlag";
import EditableQuoteName from "./EditableQuoteName";
import {ActionButton} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import {useEffect,useRef,useState} from 'react';
import Modal from "@/components/design-system/Dialog";
import {BookmarkPlus,MoreVertical,Save} from 'lucide-react';
import {readQuoteNames} from '@/lib/quoteReads';

/** Bulk owns its worksheet; these controls never read or save Customer project state. */
export default function BulkNavbarSaveButton({generatedName,generatedCopyName,id,name,draftName,dirty,busy,disabled,onSave,onRename}:{generatedName:(names:string[])=>string;generatedCopyName:(names:string[])=>string;id:string;name:string;draftName:string;dirty:boolean;busy:boolean;disabled:boolean;onSave:(name:string,asNew:boolean,automatic?:boolean)=>Promise<boolean>;onRename:(name:string,automatic?:boolean)=>Promise<boolean>}){
  const [menuOpen,setMenuOpen]=useState(false),[dialog,setDialog]=useState<'save'|'copy'|'rename'|'auto'|null>(null),[value,setValue]=useState(''),[error,setError]=useState('');
  const [names,setNames]=useState<{id:string;quote_name:string}[]>([]),[nameError,setNameError]=useState('');
  const menu=useRef<HTMLDivElement>(null),submitting=useRef(false);
  useEffect(()=>{const close=(e:PointerEvent)=>{if(!menu.current?.contains(e.target as Node))setMenuOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  useEffect(()=>{if(!dialog)return;let active=true;readQuoteNames().then(rows=>{if(active){setNames(rows);setValue(value=>value===(dialog==='copy'?generatedCopyName(names.map(q=>q.quote_name)):generatedName(names.map(q=>q.quote_name)))?(dialog==='copy'?generatedCopyName(rows.map(q=>q.quote_name)):generatedName(rows.map(q=>q.quote_name))):value);}}).catch(()=>{if(active)setNameError('Existing names could not be loaded. The server will check for duplicates when you save.');});return()=>{active=false;};},[dialog]);
  const open=(mode:'save'|'copy'|'rename'|'auto')=>{setMenuOpen(false);setError('');setNameError('');setValue(mode==='copy'?generatedCopyName(names.map(q=>q.quote_name)):mode==='auto'||mode==='save'?generatedName(names.map(q=>q.quote_name)):name||draftName||'Bulk pricing');setDialog(mode);};
  const duplicate=names.some(q=>q.quote_name.trim().toLowerCase()===value.trim().toLowerCase()&&(!['rename','auto'].includes(dialog||'')||q.id!==id));
  const submit=async()=>{
    if(!dialog||submitting.current||busy||disabled||!value.trim()||duplicate)return;
    submitting.current=true;setError('');
    try{const ok=dialog==='rename'||dialog==='auto'?await onRename(value.trim(),dialog==='auto'):await onSave(value.trim(),dialog==='copy',value.trim()===(dialog==='copy'?generatedCopyName(names.map(q=>q.quote_name)):generatedName(names.map(q=>q.quote_name))));if(ok)setDialog(null);}
    catch(e){setError(e instanceof Error?e.message:'Could not save the quote.');}
    finally{submitting.current=false;}
  };
  useEffect(()=>{if(!dialog)return;const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy)setDialog(null);};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[dialog,busy]);
  const title=dialog==='auto'?'Auto rename Quote':dialog==='rename'?'Rename Quote':'Save New Quote';
  return <>
    <div className="navbar-quote-actions flex min-w-0 flex-wrap items-center gap-1">
      {id&&<div ref={menu} title={name} className="current-quote-identity relative flex h-9 min-w-0 max-w-[32rem] items-center text-xs font-medium text-zinc-700"><EditableQuoteName name={name} disabled={disabled||busy} onRename={onRename}/><ActionButton type="button" aria-label="Quote options" aria-expanded={menuOpen} disabled={disabled||busy} onClick={()=>setMenuOpen(v=>!v)} className="flex h-full w-8 shrink-0 items-center justify-center border-0 bg-transparent text-zinc-500 hover:bg-gray-50 hover:text-zinc-800"><MoreVertical size={14}/></ActionButton>{menuOpen&&<div className="absolute right-0 top-full z-50 mt-1 w-36 rounded-md border border-gray-200 bg-white py-1 shadow-lg"><ActionButton type="button" onClick={()=>open('rename')} tone="text" className="w-full justify-start px-3 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-gray-50">Rename Quote</ActionButton><ActionButton type="button" onClick={()=>open('auto')} tone="text" className="w-full justify-start px-3 py-2 text-left text-xs">Auto rename</ActionButton></div>}</div>}
      <ActionButton type="button" tone="primary" aria-label="Save Bulk worksheet" disabled={disabled||busy} title={id?dirty?'Save changes':'Saved':'Save current quote'} onClick={()=>{if(id){void onSave(name,false).catch(e=>setError(e instanceof Error?e.message:'Could not save the quote.'));}else open('save');}} className="h-9 shrink-0 px-3"><Save size={13}/><span>{busy?'Saving...':'Save'}</span></ActionButton>
      <div className="flex max-w-full items-center gap-2"><ActionButton type="button" aria-label="Save Bulk worksheet as new" title="Save as a separate quote" onClick={()=>open('copy')} disabled={disabled||busy} className="h-9 shrink-0 px-2.5 text-xs"><span className="whitespace-nowrap">Save New</span></ActionButton><UnsavedChangesFlag visible={dirty}/></div>
    </div>
    <Modal open={!!dialog} title={title} onCancel={()=>{if(!busy)setDialog(null);}} width={dialog==='rename'?420:480} closable={!busy}>
      <form onSubmit={e=>{e.preventDefault();void submit();}}><p className="text-xs text-zinc-500">{dialog==='auto'?'Use products/SKUs, selected quantities, customer, date and version. Automatic names refresh on Save. Unsaved pricing changes stay in your draft.':dialog==='rename'?'Rename this saved quote. Unsaved pricing changes stay in your draft.':'Save the complete Bulk worksheet, including all SKUs and quantity tiers.'}</p>
      <div className="space-y-3 pt-3"><label className="block text-[0.65rem] font-semibold uppercase text-zinc-600">Quote Name<TextInput autoFocus aria-label="Quote name" maxLength={180} className="mt-1.5 h-10 w-full rounded-md border border-gray-300 px-3 text-sm font-normal normal-case outline-none focus:border-[#e8473f] focus:ring-1 focus:ring-red-100" value={value} readOnly={dialog==='auto'} disabled={busy} onChange={e=>{setValue(e.target.value);setError('');}}/></label>{duplicate&&<p role="alert" className="text-xs text-red-600">A quote with this name already exists. Choose another name.</p>}{nameError&&<p className="text-xs text-zinc-500">{nameError}</p>}{error&&<p role="alert" className="text-xs text-red-600">{error}</p>}<div className="flex justify-end gap-2"><ActionButton type="button" disabled={busy} onClick={()=>setDialog(null)} className="h-9 rounded-md border border-gray-300 px-3 text-xs font-semibold text-zinc-700">Cancel</ActionButton><ActionButton tone="primary" type="submit" disabled={busy||disabled||!value.trim()||duplicate} className="h-9 px-4">{dialog!=='rename'&&<BookmarkPlus size={14}/>} {busy?'Saving...':dialog==='auto'?'Apply name':dialog==='rename'?'Rename':'Save New'}</ActionButton></div></div>
      </form>
    </Modal>
  </>;
}
