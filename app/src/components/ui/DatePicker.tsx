import {useRef,useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {ActionButton} from '@/components/design-system/controls';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
interface DatePickerProps {value:string;onChange:(val:string)=>void;placeholder?:string;highlightedValue?:string}
const label=(value:string)=>{const [y,m,d]=value.split('-').map(Number);return y&&m&&d?new Date(y,m-1,d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';};
/** Preserve date-only strings, native validation and explicit Apply. */
export default function DatePicker({value,onChange,placeholder='Pick a date',highlightedValue}:DatePickerProps){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(value),dateInput=useRef<HTMLInputElement>(null);
 return <Popover open={open} onOpenChange={next=>{if(next)setDraft(value);setOpen(next);}}><PopoverTrigger asChild><ActionButton aria-label="Choose date" className="worksheet-field-trigger w-full justify-between text-xs"><span>{label(value)||placeholder}</span><CalendarDays size={14}/></ActionButton></PopoverTrigger><PopoverContent aria-label="Choose date" align="start" className="w-64 max-w-[calc(100vw-24px)]"><label className="block text-xs font-medium">Date<input ref={dateInput} type="date" aria-label="Date" min="2000-01-01" max="2100-12-31" className="worksheet-input mt-2 w-full" value={draft} onChange={e=>setDraft(e.target.value)}/></label>{highlightedValue&&<p className="mt-2 text-xs text-muted-foreground">Calculated end date: {label(highlightedValue)}</p>}<div className="mt-3 flex justify-end gap-2"><ActionButton size="small" tone="text" onClick={()=>setOpen(false)}>Cancel</ActionButton><ActionButton size="small" tone="primary" onClick={()=>{if(!dateInput.current?.reportValidity())return;onChange(draft);setOpen(false);}}>Apply</ActionButton></div></PopoverContent></Popover>;
}
