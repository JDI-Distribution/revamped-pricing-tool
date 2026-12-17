import {useState} from 'react';
import {CircleHelp} from 'lucide-react';
import {Tooltip,TooltipContent,TooltipTrigger} from '@/components/ui/tooltip';
export default function InputHelp({label,children}:{label:string;children:string}){const [open,setOpen]=useState(false);return <Tooltip open={open} onOpenChange={setOpen}><TooltipTrigger asChild><button type="button" aria-label={`Help for ${label}`} onClick={e=>{e.preventDefault();setOpen(v=>!v);}} className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><CircleHelp className="size-3.5" aria-hidden="true"/></button></TooltipTrigger><TooltipContent className="max-w-80 text-xs leading-relaxed">{children}</TooltipContent></Tooltip>;}
