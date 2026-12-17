import {StageSwitcher,useWorkflowStage} from '@/components/design-system/WorkflowStage';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator} from '@/components/ui/dropdown-menu';
import {Button} from '@/components/ui/button';
import {customerRequirementSources} from '@/lib/requirementSources';
import {customerMissingInputs} from '@/lib/missingQuoteInputs';
import {useSectionRequired} from '@/lib/SectionRequiredContext';
import RequirementsTracker from '@/components/project/RequirementsTracker';
import type {RequirementsTrackerBinding} from '@/lib/projectRequirements';
import {useUnsavedChanges} from "@/lib/UnsavedChanges";
import {INTERNAL_COST_WORKSHEET_OPEN} from "@/lib/internalCostWorksheetTool";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ListChecks, FileSpreadsheet, Calculator, ChevronDown, Factory, FolderOpen, LogOut, Menu, UserCircle, Wrench } from 'lucide-react';
import logo from "@/assets/JDI_Distribution_Logo.png";
import crmLogo from "@/assets/zoho-crm.png";
import MarginCalculator from "@/components/MarginCalculator";
import ConversionCalculator from "@/components/ConversionCalculator";
import ManufacturingMoqCalculator from "@/components/ManufacturingMoqCalculator";
import NavbarSaveButton from "@/components/navbar/NavbarSaveButton";
import { useProject } from "@/lib/ProjectContext";
import { goToCatalystLogin, signOutOfCatalyst } from "@/lib/catalystAuth";
import { isCatalystDevelopmentEnvironment } from "@/lib/api";

interface PricingWorkflow {
  saveControl:ReactNode;
  onSendToCrm?:()=>void;
  canSendToCrm?:boolean;
  crmSyncing?:boolean;
  requirements?:RequirementsTrackerBinding;
  onInternalWorksheet?:()=>void;
  onNext:()=>void;
  disabled?:boolean;
}
export default function Navbar({workflow,internalCostWorksheet=false}:{workflow?:PricingWorkflow;internalCostWorksheet?:boolean}={}) {
  const { pathname } = useLocation();
  const {setStage}=useWorkflowStage();
  useEffect(()=>{setStage(pathname==='/quote'?'review':'build');},[pathname,setStage]);
  const isSavedPage  = pathname === "/saved-quotes";
  const [requirementsOpen,setRequirementsOpen]=useState(false);
  const [menuOpen,      setMenuOpen]      = useState(false);
  const [toolsOpen,     setToolsOpen]     = useState(false);
  const [marginOpen,    setMarginOpen]    = useState(false);
  const [conversionOpen, setConversionOpen] = useState(false);
  const [manufacturingMoqOpen, setManufacturingMoqOpen] = useState(false);
  const desktopToolsRef = useRef<HTMLDivElement>(null);
  const { currentUser, currentUserLoading, saveState, crmDealId, formData, setFormField, customer, packagingLevels, coPackingProcesses, additionalFees } = useProject();
  const {notRequired}=useSectionRequired();
  const requirements:RequirementsTrackerBinding|undefined=workflow?workflow.requirements:(['/','/customer-project','/quote'].includes(pathname)?{quoteId:saveState.savedQuoteId,sources:customerRequirementSources(formData,customer,packagingLevels,coPackingProcesses),missingInputs:customerMissingInputs({form:formData,customer,levels:packagingLevels,processes:coPackingProcesses,fees:additionalFees,notRequired}),value:formData.projectRequirements,onChange:value=>setFormField('projectRequirements',JSON.stringify(value)),projectName:saveState.savedQuoteName||'Untitled project',customerName:customer.customer}:undefined);
  const {confirmLoss}=useUnsavedChanges();
  const canSendToCrm = workflow?!!workflow.canSendToCrm&&!workflow.disabled:!!crmDealId;
  const [customerCrmSyncing, setCrmSyncing] = useState(false);
  const crmSyncing=workflow?!!workflow.crmSyncing:customerCrmSyncing;
  const showDevelopmentBadge = isCatalystDevelopmentEnvironment();

  useEffect(()=>{
    const navbar=document.getElementById('navbar');if(!navbar)return;
    const sync=()=>document.documentElement.style.setProperty('--jdi-navbar-height',`${navbar.getBoundingClientRect().height}px`);
    sync();const observer=new ResizeObserver(sync);observer.observe(navbar);return()=>observer.disconnect();
  },[]);

  useEffect(() => {
    const handleRequest = () => setCrmSyncing(true);
    const handleResult = () => setCrmSyncing(false);
    window.addEventListener("jdi:crm-sync-request", handleRequest);
    window.addEventListener("jdi:crm-sync-result", handleResult);
    return () => {
      window.removeEventListener("jdi:crm-sync-request", handleRequest);
      window.removeEventListener("jdi:crm-sync-result", handleResult);
    };
  }, []);

  const requestCrmSync = () => {
    if (!canSendToCrm || crmSyncing) return;
    if(workflow){workflow.onSendToCrm?.();return;}
    window.dispatchEvent(new CustomEvent("jdi:crm-sync-request", { detail: { quoteId: saveState.savedQuoteId || "" } }));
  };

  const handleSignOut = async () => {
    if(!await confirmLoss())return;
    const signedOut = await signOutOfCatalyst();
    if (!signedOut) window.location.href = "/app/";
  };

  const openTool = (tool: "margin" | "conversion" | "manufacturing" | "internal" | "requirements") => {
    setToolsOpen(false);
    setMenuOpen(false);
    if(tool==='internal'||tool==='requirements'){
      const trigger=desktopToolsRef.current?.querySelector<HTMLButtonElement>('button');
      trigger?.focus();
      if(tool==='requirements')setRequirementsOpen(true);
      else if(workflow?.onInternalWorksheet)workflow.onInternalWorksheet();else window.dispatchEvent(new Event(INTERNAL_COST_WORKSHEET_OPEN));
    }
    if (tool === "margin") setMarginOpen(true);
    if (tool === "conversion") setConversionOpen(true);
    if (tool === "manufacturing") setManufacturingMoqOpen(true);
  };

  // Called when user applies a margin from the calculator
  const handleApplyMargin = (_moqRowId: number, _adjPPU: number) => {
    // The calculator is read-only for the main quote by default.
    // When the user clicks "Apply to Quote" we close the drawer - the
    // QuotePage's moqPpuInputs/moqMargins state would need to be lifted
    // to the context to fully wire this up; for now we just close.
    setMarginOpen(false);
  };

  return <>
    <nav id="navbar" aria-label="Main navigation" className="sticky top-0 z-30 w-full border-b bg-background">
      <div className="navbar-main-row flex items-center px-3">
        <Link to="/" aria-label="JDI home" className="shrink-0"><img src={logo} alt="JDI Distribution" width={112} height={30}/></Link>
        {showDevelopmentBadge&&<span className="hidden xl:inline text-[10px] text-muted-foreground border rounded px-1">DEV</span>}
        <div className="hidden xl:flex items-center gap-1 shrink-0"><Button asChild variant="ghost" size="sm"><Link to="/pricing-mode">Pricing types</Link></Button><Button asChild variant="ghost" size="sm"><Link to="/saved-quotes"><FolderOpen/>Saved Quotes</Link></Button></div>
        <div ref={desktopToolsRef} className="shrink-0"><DropdownMenu open={toolsOpen} onOpenChange={setToolsOpen}><DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><Wrench/>Tools<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-60"><DropdownMenuGroup>
          {requirements&&<DropdownMenuItem disabled={requirements.disabled} onSelect={()=>openTool('requirements')}><ListChecks/>Requirements tracker</DropdownMenuItem>}
          {(internalCostWorksheet||workflow?.onInternalWorksheet)&&<DropdownMenuItem disabled={workflow?.disabled} onSelect={()=>openTool('internal')}><FileSpreadsheet/>Internal cost worksheet</DropdownMenuItem>}
          <DropdownMenuItem onSelect={()=>openTool('manufacturing')}><Factory/>Manufacturing MOQ</DropdownMenuItem><DropdownMenuItem onSelect={()=>openTool('conversion')}><Calculator/>Conversion calculator</DropdownMenuItem><DropdownMenuItem onSelect={()=>openTool('margin')}><Calculator/>Margin calculator</DropdownMenuItem>
        </DropdownMenuGroup></DropdownMenuContent></DropdownMenu></div>
        <div className="navbar-desktop-save hidden min-w-0 flex-1 md:flex">{workflow?workflow.saveControl:<NavbarSaveButton/>}</div>
        <div className="ml-auto flex items-center gap-1 shrink-0">
          {!isSavedPage&&<Button variant="outline" size="sm" disabled={!canSendToCrm||crmSyncing} onClick={requestCrmSync} title={canSendToCrm?'Save and sync quote to the linked CRM deal':'Link a CRM deal to sync'}><img src={crmLogo} alt="" width={14} height={14}/><span className="hidden xl:inline">{crmSyncing?'Syncing?':'Sync to CRM'}</span><span className="xl:hidden">CRM</span></Button>}
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Navigation and account"><Menu/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-72"><DropdownMenuGroup><DropdownMenuLabel>{currentUser?.name||'JDI Pricing'}</DropdownMenuLabel>{currentUser?.email&&<DropdownMenuLabel className="font-normal text-muted-foreground break-all">{currentUser.email}</DropdownMenuLabel>}<DropdownMenuItem asChild><Link to="/pricing-mode">Pricing types</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/">Home</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/saved-quotes">Saved Quotes</Link></DropdownMenuItem></DropdownMenuGroup><DropdownMenuSeparator/><div className="p-2 md:hidden">{workflow?workflow.saveControl:<NavbarSaveButton/>}</div><DropdownMenuGroup>{currentUser?.authenticated?<DropdownMenuItem onSelect={()=>void handleSignOut()}><LogOut/>Sign out</DropdownMenuItem>:<DropdownMenuItem onSelect={goToCatalystLogin}><UserCircle/>{currentUserLoading?'Checking?':'Sign in'}</DropdownMenuItem>}</DropdownMenuGroup></DropdownMenuContent></DropdownMenu>
        </div>
      </div><StageSwitcher bulk={!!workflow}/>
    </nav>
    <MarginCalculator open={marginOpen} onClose={()=>setMarginOpen(false)} onApply={handleApplyMargin}/><ConversionCalculator open={conversionOpen} onClose={()=>setConversionOpen(false)}/>
    {requirements&&<RequirementsTracker {...requirements} canViewValues={!currentUserLoading&&currentUser?.authenticated===true&&currentUser?.appAccessAllowed===true&&currentUser?.isAdmin===true} open={requirementsOpen} onClose={()=>setRequirementsOpen(false)}/>}
    <ManufacturingMoqCalculator open={manufacturingMoqOpen} onClose={()=>setManufacturingMoqOpen(false)}/>
  </>;
}
