import {useEffect,useRef,useState} from 'react';
import {TextInput} from '@/components/design-system/controls';
/** Rename the existing quote in place; save/new-copy workflows remain with the owner. */
export default function EditableQuoteName({name,disabled,onRename}:{name:string;disabled:boolean;onRename:(name:string)=>Promise<boolean>}){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(name),[error,setError]=useState('');
 const input=useRef<HTMLInputElement>(null),trigger=useRef<HTMLSpanElement>(null),active=useRef(false),saving=useRef(false);
 useEffect(()=>{if(editing){input.current?.focus();input.current?.select();}},[editing]);
 const begin=()=>{if(disabled||saving.current)return;active.current=true;setDraft(name);setError('');setEditing(true);};
 const cancel=()=>{active.current=false;setEditing(false);setError('');requestAnimationFrame(()=>trigger.current?.focus());};
 const commit=async(returnFocus=false)=>{
  if(!active.current||saving.current||disabled)return;const next=draft.trim();
  if(!next){setError('Enter a quote name.');return;}
  if(next===name){active.current=false;setEditing(false);setError('');if(returnFocus)requestAnimationFrame(()=>trigger.current?.focus());return;}
  saving.current=true;setError('');
  try{if(!await onRename(next))throw new Error('Could not rename the quote. Please try again.');active.current=false;setEditing(false);if(returnFocus)requestAnimationFrame(()=>trigger.current?.focus());}
  catch(failure){setError(failure instanceof Error?failure.message:'Could not rename the quote.');}
  finally{saving.current=false;}
 };
 return <div className="quote-name-editor relative min-w-0 flex-1">{editing&&<TextInput ref={input} aria-label="Rename quote" aria-invalid={!!error} value={draft} maxLength={180} disabled={disabled} className="quote-name-input absolute inset-0 h-full min-w-0 px-3 text-xs" onChange={e=>{setDraft(e.target.value);setError('');}} onBlur={()=>void commit()} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void commit(true);}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!saving.current)cancel();}}}/>}<span ref={trigger} role="button" tabIndex={disabled||editing?-1:0} aria-hidden={editing||undefined} aria-disabled={disabled} aria-label={`Quote name: ${name}`} title="Double-click to rename. Press Enter or F2 with keyboard focus." onDoubleClick={begin} onKeyDown={e=>{if(['Enter','F2',' '].includes(e.key)){e.preventDefault();begin();}}} className={`block cursor-text truncate whitespace-nowrap px-3 py-2 outline-none focus-visible:ring-1 focus-visible:ring-[#cf3f38] ${editing?"invisible":""}`}>{name}</span>{error&&<p role="alert" className="absolute left-0 top-full z-50 mt-1 min-w-48 max-w-72 rounded border border-red-200 bg-white p-2 text-xs text-red-700 shadow-sm">{error}</p>}</div>;
}
