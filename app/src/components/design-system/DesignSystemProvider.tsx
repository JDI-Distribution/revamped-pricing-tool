import {WorkflowStageProvider} from './WorkflowStage';
import type {ReactNode} from 'react';
import {TooltipProvider} from '@/components/ui/tooltip';
import {SidebarProvider} from '@/components/ui/sidebar';
import {Toaster} from '@/components/ui/sonner';
export default function DesignSystemProvider({children}:{children:ReactNode}){
 return <WorkflowStageProvider><TooltipProvider><SidebarProvider className="block" defaultOpen><div className="pricing-app"><a className="skip-link" href="#main-sections">Skip to quote inputs</a>{children}</div><Toaster theme="light" richColors/></SidebarProvider></TooltipProvider></WorkflowStageProvider>;
}
