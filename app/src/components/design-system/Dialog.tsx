import {useRef,type ReactNode} from 'react';
import {Dialog as Root,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Sheet,SheetContent,SheetHeader,SheetTitle} from '@/components/ui/sheet';
/** Shared Radix focus trapping, Escape, outside dismissal and focus return. */
export default function Dialog({open,title,onCancel,children,width=480,closable=true,placement='center',fullscreen=false}:{open:boolean;title:string;onCancel:()=>void;children:ReactNode;width?:number;closable?:boolean;placement?:'center'|'left';fullscreen?:boolean}){
 const returnTarget=useRef<HTMLElement|null>(null);
 const capture=()=>{returnTarget.current=document.activeElement as HTMLElement;};
 const restore=(event:Event)=>{event.preventDefault();returnTarget.current?.focus();};
 const change=(value:boolean)=>{if(!value&&closable)onCancel();};
 if(placement==='left')return <Sheet open={open} onOpenChange={change}><SheetContent onOpenAutoFocus={capture} onCloseAutoFocus={restore} side="left" aria-describedby={undefined} style={{width,maxWidth:'90vw'}}><SheetHeader><SheetTitle>{title}</SheetTitle></SheetHeader><div className="min-h-0 flex-1 overflow-auto p-3">{children}</div></SheetContent></Sheet>;
 return <Root open={open} onOpenChange={change}><DialogContent onOpenAutoFocus={capture} onCloseAutoFocus={restore} aria-describedby={undefined} showCloseButton={closable} className={fullscreen?'review-dialog-fullscreen':'review-dialog'} style={fullscreen?undefined:{width,maxWidth:'calc(100vw - 24px)'}} onEscapeKeyDown={event=>{if(!closable)event.preventDefault();}} onInteractOutside={event=>{if(!closable)event.preventDefault();}}><DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader><div className="min-h-0 flex-1 overflow-auto p-4">{children}</div></DialogContent></Root>;
}
