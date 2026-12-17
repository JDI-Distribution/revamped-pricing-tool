import type {LucideIcon} from 'lucide-react';
import {ChevronDown,ChevronUp} from 'lucide-react';
import {useId,type ReactNode} from 'react';
import {ActionButton} from './controls';

/** Quiet, shared hierarchy inside an operational worksheet section. */
export default function FieldGroupHeader({title,open,onToggle,actions}:{title:string;icon?:LucideIcon;open?:boolean;onToggle?:()=>void;actions?:ReactNode}){
  const headingId=useId(),label=title;
  return <div id={`subheading-${headingId}`} data-sidebar-label={title} className="field-group-header flex flex-wrap items-center gap-3 px-4 py-2.5">
    <h3 className="min-w-0 text-[13px] font-semibold text-foreground">{onToggle?<ActionButton tone="text" aria-expanded={open} onClick={onToggle} className="h-auto min-h-0 justify-start gap-2 p-0 text-left text-[13px] font-semibold">{label}{open?<ChevronUp size={13}/>:<ChevronDown size={13}/>}</ActionButton>:<span className="flex items-center gap-2">{label}</span>}</h3>
    <span className="subsection-divider" aria-hidden="true"/>
    {actions&&<div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>;
}
