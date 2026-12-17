import {createPortal} from 'react-dom';
import {useState,type ReactNode} from 'react';
import {PanelRightClose,PanelRightOpen,ChartNoAxesCombined} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetTrigger} from '@/components/ui/sheet';
export default function EconomicsRail({children}:{children:ReactNode}){
 const [collapsed,setCollapsed]=useState(false),[open,setOpen]=useState(false);
 return <><div data-economics-collapsed={collapsed} className="relative min-h-11 min-w-0"><div className="absolute right-2 top-2 z-10 hidden lg:flex"><Button variant="ghost" size="icon-sm" aria-label={collapsed?'Show economics':'Collapse economics'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>{collapsed?<PanelRightOpen/>:<PanelRightClose/>}</Button></div>{children}</div><Sheet open={open} onOpenChange={setOpen}>{createPortal(<SheetTrigger asChild><Button variant="outline" className="economics-sheet-trigger fixed bottom-4 right-4 z-20 hidden shadow-sm" onClick={()=>setOpen(true)}><ChartNoAxesCombined/>Economics</Button></SheetTrigger>,document.body)}<SheetContent className="w-[480px] max-w-[95vw] overflow-y-auto" aria-describedby={undefined}><SheetHeader><SheetTitle>Project Economics</SheetTitle></SheetHeader><div className="p-3">{open?children:null}</div></SheetContent></Sheet></>;
}
