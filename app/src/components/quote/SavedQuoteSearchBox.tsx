import {useId} from 'react';
import {Search,X} from 'lucide-react';
import {ActionButton,TextInput} from '@/components/design-system/controls';
export default function SavedQuoteSearchBox({label,value,onChange,placeholder}:{label:string;value:string;onChange:(value:string)=>void;placeholder:string}){
 const id=useId();
 return <div className="min-w-0"><label htmlFor={id} className="mb-2 block text-xs font-medium text-zinc-600">{label}</label><div className="relative"><Search size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-zinc-400"/><TextInput id={id} aria-label={label} autoComplete="off" maxLength={240} className="h-9 pl-9 pr-9 text-xs" placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/>{value&&<ActionButton tone="text" size="small" aria-label={`Clear ${label.toLowerCase()}`} onClick={()=>onChange('')} className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 p-0"><X size={13}/></ActionButton>}</div></div>;
}
