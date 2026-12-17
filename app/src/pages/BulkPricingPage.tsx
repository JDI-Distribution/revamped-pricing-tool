import OutstandingInputs from '@/components/design-system/OutstandingInputs';
import EconomicsRail from '@/components/design-system/EconomicsRail';
import {useWorkflowStage} from '@/components/design-system/WorkflowStage';
import {bulkRequirementSources} from '@/lib/requirementSources';
import {useCrmQuoteApproval} from '@/lib/useCrmQuoteApproval';
import {bulkCrmPayload,sendBulkCrm,type BulkCrmRecord} from '@/lib/bulkCrm';
import {bulkQuoteIdentity} from '@/lib/bulkQuoteNaming';
import BulkCustomerSections from '@/components/project/BulkCustomerSections';
import {loadBulkCrmCustomer,restoreBulkCustomerDetails} from '@/lib/bulkCustomer';
import {crmLaunchParams,isFreshCrmCreateLaunch} from '@/lib/crmLaunch';
import BulkSharedSetupDialog from '@/components/project/BulkSharedSetupDialog';
import {type BulkSharedSections,applyBulkSharedSetup} from '@/lib/bulkSharedSetup';
import {bulkMissingInputs} from '@/lib/missingQuoteInputs';
import {useUnsavedSource,useUnsavedChanges,isResolvingUnsavedChanges} from "@/lib/UnsavedChanges";
import FieldGroupHeader from "@/components/design-system/FieldGroupHeader";
import {SelectInput} from "@/components/design-system/controls";
import {ActionButton} from "@/components/design-system/controls";
import {TextArea,TextInput} from "@/components/design-system/controls";
import {buildBulkQuoteSave,renameBulkBaseline} from "@/lib/bulkQuoteSaving";
import BulkNavbarSaveButton from "@/components/navbar/BulkNavbarSaveButton";
import {fetchApi} from "@/lib/readCache";
import QuoteApprovalBar from "@/components/project/QuoteApprovalBar";
import RecipeNameField from "@/components/project/RecipeNameField";
import {draftApproval,unrequestedCustomerApproval,recordApproval} from "@/lib/approvalTracking";
import Navbar from "@/components/navbar/Navbar";
import MainSectionHeader from "@/components/MainSectionHeader";
import SectionSidebar from "@/components/SectionSidebar";
import BulkProjectSummary from "@/components/project/BulkProjectSummary";
import {BulkUomContext} from "@/components/project/BulkUomContext";
import {bulkUomView} from "@/lib/bulkUom";
import {BulkNumberInput,BulkUomSelect} from "@/components/project/BulkUomInput";
import BulkPackagingStructure from "@/components/project/BulkPackagingStructure";
import {fetchPackagingCostItems,type PackagingCostItem} from "@/lib/packagingCostDatabase";
import BulkQuantityTiers from "@/components/project/BulkQuantityTiers";
import BulkSummary from "@/components/project/BulkSummary";
import BulkAdditionalCosts from "@/components/project/BulkAdditionalCosts";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Copy, Download, Plus, Trash2, Package } from "lucide-react";
import { useProject } from "@/lib/ProjectContext";
import { apiUrl } from "@/lib/api";
import { blankBulkWorksheet, bulkCsv, bulkLine, bulkSummary, type BulkLine, type BulkProduct, type BulkWorksheet, simplifyBulkWorksheet } from "@/lib/bulkPricing";
import InputHelp from "@/components/InputHelp";
import BulkPdfExportDialog from "@/components/quote/BulkPdfExportDialog";

const draftKey = "jdi_bulk_draft_v1";
const inputClass = "h-9 w-full min-w-0 text-xs";
const buttonClass = "gap-1.5 text-xs";
function Field({ title, help, children }: { title: string; help: string; children: ReactNode }) {
  return <div className="min-w-0"><div className="mb-1.5 flex items-center gap-1 text-[#e8473f]"><span className="text-[0.65rem] font-medium">{title}</span><InputHelp label={title}>{help}</InputHelp></div>{children}</div>;
}
function BulkSection({id,title,children,actions}:{id:string;title:string;children:ReactNode;actions?:ReactNode}){
  const [open,setOpen]=useState(true);
  return <section id={id} aria-label={title} className="surface border border-border scroll-mt-20 overflow-hidden bg-background"><MainSectionHeader title={title} open={open} onToggle={()=>setOpen(value=>!value)} actions={actions}/><div hidden={!open}>{children}</div></section>;
}
function BulkSkuSection({line,index,children,actions}:{line:BulkLine;index:number;children:ReactNode;actions?:ReactNode}){
  const [open,setOpen]=useState(true);
  return <section aria-label={`Bulk SKU ${index+1}`} className="worksheet-subsection surface overflow-hidden bg-background"><FieldGroupHeader title={`${line.product.sku||'New SKU'}${line.product.name?` / ${line.product.name}`:''}`} open={open} onToggle={()=>setOpen(value=>!value)} actions={actions}/><div hidden={!open}>{children}</div></section>;
}
function initialDraft() {
  try { const saved = JSON.parse(localStorage.getItem(draftKey) || "null"); if (saved?.worksheet?.version === 1 && Array.isArray(saved.worksheet.lines)) return {...saved,restored:true} as { restored:boolean; worksheet: BulkWorksheet; id: string; name: string; snapshot?: string; createdBy?: string; metadata?:Record<string,unknown> }; } catch {}
  return { worksheet: blankBulkWorksheet(), id: "", name: "",restored:false };
}
export default function BulkPricingPage() {
  const {stage}=useWorkflowStage();
  const { currentUser } = useProject();
  const {confirmLoss}=useUnsavedChanges();
  const [params, setParams] = useSearchParams();
  const [initial] = useState(initialDraft);
  const [crmLaunch]=useState(()=>({params:crmLaunchParams(window.location.search,window.location.hash),fresh:isFreshCrmCreateLaunch(window.location.search,window.location.hash)}));
  const [crmLoading,setCrmLoading]=useState(crmLaunch.fresh),[crmWarning,setCrmWarning]=useState('');
  const crmJob=useRef<Promise<Awaited<ReturnType<typeof loadBulkCrmCustomer>>|null>|null>(null);
  const [worksheet, setWorksheet] = useState(() => simplifyBulkWorksheet(initial.worksheet));
  const [savedId, setSavedId] = useState(initial.id);
  const [savedName, setSavedName] = useState(initial.name);
  const [savedSnapshot, setSavedSnapshot] = useState(initial.snapshot ?? JSON.stringify(simplifyBulkWorksheet(blankBulkWorksheet())));
  const [packagingItems,setPackagingItems]=useState<PackagingCostItem[]>([]);
  const [packagingLoading,setPackagingLoading]=useState(false);
  const [packagingError,setPackagingError]=useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [sharedSetupOpen,setSharedSetupOpen]=useState<keyof BulkSharedSections|null>(null);
  const [pdfInitialMode,setPdfInitialMode]=useState<"customer"|"preliminary">("customer");
  const openPdf=(mode:"customer"|"preliminary"="customer")=>{setPdfInitialMode(mode);setPdfOpen(true);};
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const saveLock = useRef(false);
  const crmLock=useRef(false),lastSavedRecord=useRef<BulkCrmRecord|null>(null);
  const [crmSending,setCrmSending]=useState(false),[crmStatusRevision,setCrmStatusRevision]=useState(0);
  const createdBy = useRef(initial.createdBy || "");
  const savedMetadata=useRef<Record<string,unknown>>(initial.metadata||{});
  const loadedQuoteId=useRef("");
  const quoteId = params.get("quoteId") || "";
  const summary = bulkSummary(worksheet);
  const uom=worksheet.displayUom||"lb";
  const snapshot = JSON.stringify(worksheet);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    const sync=()=>{const scale=Math.max(window.devicePixelRatio||1,1);root.style.setProperty('--jdi-sidebar-width','240px');root.style.setProperty('--jdi-main-offset','256px');root.style.setProperty('--jdi-main-width',`${1000/scale}px`);};
    sync();window.addEventListener('resize',sync);window.visualViewport?.addEventListener('resize',sync);
    return ()=>{window.removeEventListener('resize',sync);window.visualViewport?.removeEventListener('resize',sync);};
  },[]);
  const copySection=(section:keyof BulkSharedSections)=> <ActionButton type="button" icon={<Copy size={14}/>} disabled={busy||crmSending||loading||crmLoading||loadFailed||worksheet.lines.length<2} aria-label={`Apply ${section==='packaging'?'Packaging Structure':section==='tiers'?'Quantity Tiers':'Production & Other Charges'} to all SKUs`} title="Copy this section from one SKU to the other SKUs" onClick={()=>setSharedSetupOpen(section)}>Apply to all SKUs</ActionButton>;
  const sections=[
    {id:'section-project-info',label:'Project Inputs',visible:true},
    {id:'section-cpo',label:'Purchasing and Materials',visible:true},
    {id:'bulk-packaging',label:'Packaging Structure',visible:true},
    {id:'bulk-quantity-tiers',label:'Quantity Tiers and Pricing',visible:true},
    {id:'section-additional-costs',label:'Production & Other Charges',visible:true},
    {id:'section-price-adjustment',label:'Economics and Summary',visible:true},
  ];


  useEffect(() => { localStorage.setItem(draftKey, JSON.stringify({worksheet, id: savedId, name: savedName, snapshot: savedSnapshot, createdBy: createdBy.current,metadata:savedMetadata.current})); }, [worksheet, savedId, savedName, savedSnapshot]);
  useEffect(() => {
    if (!quoteId) { setLoadFailed(false); return; }
    if(loadedQuoteId.current===quoteId)return;
    if(initial.id===quoteId&&initial.snapshot&&JSON.stringify(simplifyBulkWorksheet(initial.worksheet))!==initial.snapshot){loadedQuoteId.current=quoteId;return;}
    const controller = new AbortController();setLoading(true);setLoadFailed(false);setError("");
    fetchApi(apiUrl(`/quotes/${encodeURIComponent(quoteId)}`), { signal: controller.signal }).then(async response => {
      const data = await response.json();if (!response.ok) throw new Error(data.error || "Could not load the worksheet.");
      const state = typeof data.quote_data === "string" ? JSON.parse(data.quote_data) : data.quote_data;
      if (state?.kind !== "bulk" || state.bulkWorksheet?.version !== 1 || !Array.isArray(state.bulkWorksheet.lines)) throw new Error("This saved quote is not a Bulk worksheet. Open it from Saved quotes.");
      if (controller.signal.aborted) return;
      const loaded = simplifyBulkWorksheet(restoreBulkCustomerDetails({...state.bulkWorksheet, title: data.quote_name || state.bulkWorksheet.title},state.customer,state.crmDealName));
      const {bulkWorksheet:_worksheet,...metadata}=state; savedMetadata.current=metadata;loadedQuoteId.current=quoteId;
      createdBy.current = typeof state.createdBy === "string" ? state.createdBy : "";
      setWorksheet(loaded);setSavedId(String(data.id));setSavedName(data.quote_name);setSavedSnapshot(JSON.stringify(loaded));
    }).catch(failure => { if (!controller.signal.aborted) {setLoadFailed(true);setError(failure.message);} }).finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [quoteId]);
  const loadPackagingItems=async(force=false)=>{
    setPackagingLoading(true);setPackagingError("");
    try{setPackagingItems(await fetchPackagingCostItems({force}));}
    catch(failure){setPackagingError(failure instanceof Error?failure.message:"Could not load the packaging database.");}
    finally{setPackagingLoading(false);}
  };
  const hasPackagingFormats=worksheet.lines.some(line=>line.product.formats.length>0);
  useEffect(()=>{if(hasPackagingFormats)void loadPackagingItems();},[hasPackagingFormats]);
  const update = (patch: Partial<BulkWorksheet>) => {setWorksheet(value => ({...value, ...patch}));setMessage("");setError("");};
  const patchLine = (id: string, patch: Partial<BulkLine>) => update({lines: worksheet.lines.map(line => line.id === id ? {...line, ...patch} : line)});
  const patchProduct = (line: BulkLine, patch: Partial<BulkProduct>) => patchLine(line.id, {product: {...line.product, ...patch}});
  const save = async (quoteName:string,saveNew=false,automaticName=false):Promise<boolean> => {
    if(saveLock.current||loading||loadFailed)return false;
    if(!quoteName.trim()||!worksheet.lines.length)throw new Error("Enter a quote name and add at least one SKU.");
    saveLock.current=true;setBusy(true);setError("");setMessage("");
    const id=saveNew?"":savedId,user=currentUser?.name||currentUser?.email||"";
    let name=quoteName.trim(),previous=saveNew?{}:savedMetadata.current;
    try{
      if(id){
        const response=await fetchApi(apiUrl(`/quotes/${id}`)),record=await response.json();
        if(!response.ok)throw new Error(record.error||'Could not read the existing quote before saving.');
        const state=typeof record.quote_data==='string'?JSON.parse(record.quote_data):record.quote_data;
        if(state?.kind!=='bulk')throw new Error('The existing record is not a Bulk quote.');
        const {bulkWorksheet:_worksheet,...metadata}=state;previous=metadata;name=record.quote_name||name;
        if(!previous.crmQuoteId&&savedMetadata.current.crmQuoteId)previous={...previous,crmQuoteId:savedMetadata.current.crmQuoteId,crmQuoteNumber:savedMetadata.current.crmQuoteNumber,sentToCrm:true};
      }
      const identity=bulkQuoteIdentity(worksheet,name,previous);
      if(automaticName&&!id){identity.name=name;identity.metadata.quoteVersion=Number(name.match(/_v(\d+)$/)?.[1])||1;}
      const automatic=automaticName||(id&&previous.quoteNameMode==='auto'&&previous.quoteNameManuallyRenamed!==true);
      if(automatic)name=identity.name;
      const quoteData={...buildBulkQuoteSave(worksheet,name,previous,user,!!id),...(automatic?identity.metadata:!id?{quoteNameMode:'manual',quoteNameManuallyRenamed:true}:{})},toSave=quoteData.bulkWorksheet;
      const response=await fetchApi(apiUrl(id?`/quotes/${id}`:"/quotes"),{method:id?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({quote_name:name,quote_data:JSON.stringify(quoteData)})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Could not save the worksheet.");
      const nextId=String(data.id||id);if(!nextId)throw new Error('The server did not return a saved quote ID.');
      lastSavedRecord.current={id:nextId,name,data:quoteData};
      const {bulkWorksheet:_worksheet,...metadata}=quoteData;savedMetadata.current=metadata;createdBy.current=id?createdBy.current||user:user;loadedQuoteId.current=nextId;
      setWorksheet(toSave);setSavedId(nextId);setSavedName(name);setSavedSnapshot(JSON.stringify(toSave));if(!isResolvingUnsavedChanges())setParams({quoteId:nextId},{replace:true});setMessage(summary.valid?"Bulk worksheet saved.":"Draft saved. Resolve the incomplete quantity tiers before exporting.");return true;
    }catch(failure){const message=failure instanceof Error?failure.message:"Could not save the worksheet.";setError(message);throw new Error(message);}
    finally{saveLock.current=false;setBusy(false);}
  };
  useUnsavedSource({projectId:savedId,dirty:savedSnapshot!==snapshot&&!loading,name:savedName||worksheet.title,isNew:!savedId,busy,save,discard:()=>{const restored=savedSnapshot?JSON.parse(savedSnapshot):blankBulkWorksheet();setWorksheet(restored);setSavedSnapshot(JSON.stringify(restored));}});
  useEffect(()=>{
    if(!crmLaunch.fresh||quoteId)return;
    let live=true;setCrmLoading(true);
    if(!crmJob.current)crmJob.current=(async()=>{
      if(initial.restored&&!await confirmLoss())return null;
      return loadBulkCrmCustomer(crmLaunch.params);
    })();
    void crmJob.current.then(result=>{
      if(!live)return;
      if(result){
        const blank=blankBulkWorksheet();
        createdBy.current='';savedMetadata.current={};loadedQuoteId.current='';
        setSavedId('');setSavedName('');setSavedSnapshot(JSON.stringify(blank));
        setWorksheet({...blank,customer:result.customer,contact:result.contact,customerDetails:result.customerDetails});
        setCrmWarning(result.warning);
      }else setCrmWarning('CRM autofill was canceled. Your current worksheet has been kept.');
      // Consume CRM launch parameters without treating this same worksheet as navigation.
      const restoredQuery=!result&&savedId?`?quoteId=${encodeURIComponent(savedId)}`:'';
      window.history.replaceState(window.history.state,'',`${window.location.pathname}#/bulk${restoredQuery}`);
    }).catch(()=>{if(live)setCrmWarning('CRM details could not be loaded. Your worksheet has been kept; you can enter customer details below.');}).finally(()=>{if(live)setCrmLoading(false);});
    return ()=>{live=false;};
    // One CRM launch job, including StrictMode effect retries; no edits to Customer project context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  useEffect(()=>{if(stage==='proposal')openPdf();},[stage]);
  const rename = async (quoteName:string,automaticName=false):Promise<boolean> => {
    const name=quoteName.trim();if(!savedId||saveLock.current||loading||loadFailed||!name)return false;if(name===savedName&&!automaticName)return true;
    saveLock.current=true;setBusy(true);setError("");setMessage("");
    try{
      let autoData:Record<string,unknown>|undefined;
      if(automaticName){
        const existing=await fetchApi(apiUrl(`/quotes/${savedId}`)),record=await existing.json();
        if(!existing.ok)throw new Error(record.error||'Could not load the saved quote before renaming.');
        const state=typeof record.quote_data==='string'?JSON.parse(record.quote_data):record.quote_data;
        if(state?.kind!=='bulk')throw new Error('The existing record is not a Bulk quote.');
        autoData={...state,...bulkQuoteIdentity(worksheet,name,savedMetadata.current).metadata,quoteVersion:Number(name.match(/_v(\d+)$/)?.[1])||1,bulkWorksheet:{...state.bulkWorksheet,title:name},modifiedBy:currentUser?.name||currentUser?.email||'',quoteAuditLog:[...(state.quoteAuditLog||[]),{id:crypto.randomUUID(),action:'renamed',timestamp:new Date().toISOString(),user:currentUser?.name||currentUser?.email||'',changes:['Quote name']}]};
      }
      const response=await fetchApi(apiUrl(`/quotes/${savedId}`),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({quote_name:name,...(autoData?{quote_data:JSON.stringify(autoData)}:{})})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not rename the quote.');
      if(autoData){const {bulkWorksheet:_w,...metadata}=autoData;savedMetadata.current=metadata;}else savedMetadata.current={...savedMetadata.current,quoteNameMode:'manual',quoteNameManuallyRenamed:true};
      setWorksheet(value=>({...value,title:name}));setSavedName(name);setSavedSnapshot(value=>renameBulkBaseline(value,name));setMessage('Quote renamed.');return true;
    }catch(failure){const message=failure instanceof Error?failure.message:'Could not rename the quote.';setError(message);throw new Error(message);}
    finally{saveLock.current=false;setBusy(false);}
  };
  const linkedCrmId=String(savedMetadata.current.crmQuoteId||''),linkedCrmNumber=String(savedMetadata.current.crmQuoteNumber||'');
  const linkedDealId=worksheet.customerDetails?.crmDealId||String(savedMetadata.current.crmDealId||'');
  const crmApproval=useCrmQuoteApproval({quoteId:linkedCrmId,internal:worksheet.quoteApproval||draftApproval(),onChange:value=>update({quoteApproval:value}),onRead:value=>{
    setWorksheet(previous=>({...previous,quoteApproval:value}));
    setSavedSnapshot(raw=>{try{return JSON.stringify({...JSON.parse(raw),quoteApproval:value});}catch{return raw;}});
  },user:currentUser||{},revision:crmStatusRevision});

  const syncSavedRecord=async(record:BulkCrmRecord)=>{
      const result=await sendBulkCrm({...worksheet,title:record.name},record,next=>{
        lastSavedRecord.current=next;const {bulkWorksheet:_worksheet,...metadata}=next.data;savedMetadata.current=metadata;
        if(_worksheet){setWorksheet(_worksheet as BulkWorksheet);setSavedSnapshot(JSON.stringify(_worksheet));}
        // Keep the new CRM identity even when the PDF/link follow-up fails.
        try{const draft=JSON.parse(localStorage.getItem(draftKey)||'{}');if(String(draft.id||'')===next.id)localStorage.setItem(draftKey,JSON.stringify({...draft,metadata}));}catch{}
        setCrmStatusRevision(value=>value+1);
      });
      setMessage(`CRM quote ${result.operation}: ${String(result.record.data.crmQuoteNumber)}. Customer PDF attached.`);
  };
  const sendToCrm=async()=>{
    if(crmLock.current||busy||crmSending||loading||crmLoading||loadFailed)return;
    crmLock.current=true;setCrmSending(true);setError('');setMessage('');
    try{
      bulkCrmPayload(worksheet,{id:savedId,name:savedName||worksheet.title,data:savedMetadata.current});
      const name=savedName||bulkQuoteIdentity(worksheet,'',{},true).name;
      if(!await save(name,false,!savedId))return;
      const record=lastSavedRecord.current;if(!record)throw new Error('Save the worksheet before sending it to CRM.');
      await syncSavedRecord(record);
    }catch(failure){setError(failure instanceof Error?failure.message:'Could not send to CRM.');}
    finally{crmLock.current=false;setCrmSending(false);}
  };
  const saveAndSync=async(name:string,asNew=false,automaticName=false):Promise<boolean>=>{
    // Save New remains an independent local copy. Ordinary Save follows the linked deal.
    if(asNew||!linkedDealId)return save(name,asNew,automaticName);
    if(crmLock.current||saveLock.current||loading||crmLoading||loadFailed)return false;
    crmLock.current=true;setCrmSending(true);
    let locallySaved=false;
    try{
      locallySaved=await save(name,false,automaticName);if(!locallySaved)return false;
      const record=lastSavedRecord.current;if(!record)throw new Error('The saved worksheet could not be found.');
      await syncSavedRecord(record);
      return true;
    }catch(failure){
      if(!locallySaved)throw failure;
      setMessage('Bulk worksheet saved.');
      setError(`Saved locally. CRM sync failed: ${failure instanceof Error?failure.message:'Please retry.'}`);
      return true;
    }finally{crmLock.current=false;setCrmSending(false);}
  };
  const exportCsv = () => {
    const blob=new Blob(["\uFEFF",bulkCsv(worksheet)],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`${worksheet.title.replace(/[\\/:*?"<>|]/g,"_")||"Bulk pricing"}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };

  return <BulkUomContext.Provider value={uom}><div data-workflow-stage={stage} className="pricing-workspace min-h-screen bg-white text-zinc-950">
    <Navbar workflow={{onSendToCrm:()=>void sendToCrm(),canSendToCrm:!!linkedDealId,crmSyncing:crmSending,requirements:{quoteId:savedId,sources:bulkRequirementSources(worksheet),missingInputs:bulkMissingInputs(worksheet),value:worksheet.requirements,onChange:requirements=>update({requirements}),projectName:worksheet.title,customerName:worksheet.customer,disabled:busy||crmSending||loading||crmLoading||loadFailed},disabled:busy||crmSending||loading||crmLoading||loadFailed||!worksheet.lines.length,onNext:()=>openPdf(),onInternalWorksheet:()=>openPdf("preliminary"),saveControl:<BulkNavbarSaveButton generatedName={names=>bulkQuoteIdentity(worksheet,savedName,savedMetadata.current,!savedId,names.filter(name=>name!==savedName)).name} generatedCopyName={names=>bulkQuoteIdentity(worksheet,savedName,{},true,names).name} id={savedId} name={savedName} draftName={worksheet.title} dirty={savedSnapshot!==snapshot} busy={busy||crmSending} disabled={loading||crmLoading||loadFailed||!worksheet.lines.length} onSave={saveAndSync} onRename={rename}/>}}/>
    <SectionSidebar sections={sections} missingInputs={bulkMissingInputs(worksheet)}/>
    <div className="bulk-pricing-layout layout-shell flex min-w-0 flex-1 flex-col lg:flex-row">
    <main id="main-sections" className="layout-main min-w-0 space-y-4 px-4 pb-8 pt-4 md:px-6 lg:px-0">
      <QuoteApprovalBar internal={crmApproval.internal} onInternalChange={status=>void crmApproval.change(status)} crmQuoteNumber={linkedCrmNumber} customerStatus={linkedCrmId?crmApproval.customerStatus:worksheet.customerApproval?.status||'Quoting in progress'} customerDecision={worksheet.customerApproval||unrequestedCustomerApproval()} onCustomerChange={linkedCrmId?undefined:status=>update({customerApproval:recordApproval(status,currentUser||{})})} disabled={crmApproval.busy||busy||crmSending||loading||crmLoading||loadFailed||!currentUser?.authenticated}/>
      {crmApproval.error&&<p role="alert" className="text-xs text-red-700">{crmApproval.error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="flex items-center gap-2 text-xl font-semibold"><Package size={21} className="text-[#e8473f]"/>Bulk pricing</h1><p className="mt-1 text-xs text-zinc-500">Add a SKU, enter cost, and price one or more quantity tiers.</p></div>
        <div className="flex flex-wrap gap-2">
          <ActionButton type="button" className={buttonClass} disabled={busy||crmSending||loading||crmLoading} onClick={async()=>{
            if(!await confirmLoss())return;
            createdBy.current="";savedMetadata.current={};loadedQuoteId.current="";setWorksheet(blankBulkWorksheet());setSavedId("");setSavedName("");setSavedSnapshot(JSON.stringify(blankBulkWorksheet()));setParams({});setError("");setMessage("");
          }}>New</ActionButton>
        </div>
      </div>
      {error&&<p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message&&<p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {loading&&<p role="status" className="rounded-md border bg-white p-4">Loading worksheet...</p>}
      <fieldset disabled={busy||crmSending||loading||crmLoading||loadFailed} className="min-w-0 w-full space-y-4 disabled:opacity-60">
        <BulkSection id="section-project-info" title="Project Inputs">
        <BulkCustomerSections worksheet={worksheet} onChange={update}/>
        {crmLoading&&<p role="status" className="px-4 py-3 text-xs text-zinc-500">Loading customer details from CRM...</p>}
        {crmWarning&&<p role="alert" className="mx-4 my-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{crmWarning}</p>}
        <details className="m-4 rounded border border-zinc-200 bg-white"><summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-zinc-600">Project notes (optional)</summary><div className="p-4 pt-0"><TextArea aria-label="Bulk worksheet notes" rows={2} value={worksheet.notes} onChange={e=>update({notes:e.target.value})}/></div></details>
        </BulkSection>
        <BulkSection id="section-cpo" title="Purchasing and Materials" actions={<ActionButton type="button" tone="dashed" className={buttonClass} onClick={()=>update({lines:[...worksheet.lines,bulkLine()]})}><Plus size={14}/>Add SKU</ActionButton>}>
        <div className="space-y-4 p-4">
        {worksheet.lines.map((line,index)=>{
          const view=bulkUomView(line,line.uoms?.landedCost||uom),minimumView=bulkUomView(line,line.uoms?.minimum||uom);
          return <BulkSkuSection key={line.id} line={line} index={index} actions={<ActionButton type="button" aria-label={`Remove SKU ${index+1}`} onClick={()=>update({lines:worksheet.lines.filter(item=>item.id!==line.id)})} className="rounded p-1 text-zinc-400 hover:text-red-600"><Trash2 size={15}/></ActionButton>}>
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <Field title="SKU" help="Enter the product SKU or item code."><TextInput aria-label={`SKU ${index+1} code`} maxLength={160} placeholder="SKU or product name" className={inputClass} value={line.product.sku} onChange={e=>patchProduct(line,{sku:e.target.value})}/></Field>
              <Field title="Product name" help="Enter the product name to display in this worksheet and the exported PDF."><TextInput aria-label={`SKU ${index+1} product name`} maxLength={160} placeholder="Product name" className={inputClass} value={line.product.name} onChange={e=>patchProduct(line,{name:e.target.value})}/></Field>
              <div className="sm:col-span-2"><Field title="Base Cost PPU" help="Base landed product cost per selected UOM, before additional charges or profit. Cost PPU in the summary includes additional costs. Changing this UOM converts only this rate."><div className="cost-status-row"><div className="min-w-0"><div className="flex items-center gap-1"><BulkNumberInput aria-label={`SKU ${index+1} landed cost`} min="0" placeholder="Pending" className={inputClass} disabled={!view.valid} value={view.rateInput(line.product.landedCost)} conversionKey={view.unit} onValueChange={value=>patchProduct(line,{landedCost:view.storeRate(value)})}/><BulkUomSelect line={line} value={view.unit} label={`SKU ${index+1} landed cost UOM`} onChange={unit=>patchLine(line.id,{uoms:{...line.uoms,landedCost:unit}})}/></div></div><div className="cost-status-field"><SelectInput aria-label={`SKU ${index+1} landed cost status`} className={`worksheet-select h-[34px] ${(inputClass)}`} value={line.product.costStatus||"estimated"} onChange={e=>patchProduct(line,{costStatus:e.target.value as "estimated"|"confirmed"})}><option value="estimated">Estimated</option><option value="confirmed">Confirmed</option></SelectInput></div></div></Field></div>
            </div>
            <div className="pb-4"><RecipeNameField value={line.recipe||{id:'',name:''}} onChange={recipe=>patchLine(line.id,{recipe:recipe.id?recipe:undefined})}/></div>
            {!view.valid&&<p role="alert" className="mx-4 mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Define net fill weight in Packaging structure to use {view.label} for this SKU. Existing costs and quantities are retained.</p>}
            <details className="border-t border-zinc-200"><summary className="cursor-pointer bg-zinc-50 px-4 py-3 text-xs font-semibold text-zinc-700">Product options</summary><div className="space-y-4 p-4"><div className="grid gap-4 sm:grid-cols-2"><Field title="Source / note (optional)" help="Record a supplier reference or a note about what landed cost includes."><TextInput aria-label={`SKU ${index+1} landed cost note`} maxLength={2000} className={inputClass} value={line.product.costNote||""} onChange={e=>patchProduct(line,{costNote:e.target.value})}/></Field></div><div className="grid gap-4 sm:grid-cols-2"><Field title="Order minimum" help="Actual minimum purchase quantity. Switching UOM converts this field only."><div className="flex items-center gap-1"><BulkNumberInput aria-label={`SKU ${index+1} order minimum`} className={inputClass} disabled={!minimumView.valid} value={minimumView.quantityInput(line.product.moq)} conversionKey={minimumView.unit} onValueChange={value=>patchProduct(line,{moq:minimumView.storeQuantity(value)})}/><BulkUomSelect line={line} value={minimumView.unit} label={`SKU ${index+1} order minimum UOM`} onChange={unit=>patchLine(line.id,{uoms:{...line.uoms,minimum:unit}})}/></div></Field></div></div></details>
          </BulkSkuSection>;
        })}
        </div></BulkSection>
        <BulkSection id="bulk-packaging" title="Packaging Structure" actions={copySection("packaging")}><div className="space-y-4 p-4">{worksheet.lines.map((line,index)=><BulkSkuSection key={line.id} line={line} index={index}><BulkPackagingStructure embedded line={line} index={index} items={packagingItems} loading={packagingLoading} error={packagingError} onRefresh={()=>void loadPackagingItems(true)} onChange={patch=>patchLine(line.id,patch)}/></BulkSkuSection>)}</div></BulkSection>
        <BulkSection id="bulk-quantity-tiers" title="Quantity Tiers and Pricing" actions={copySection("tiers")}><div className="space-y-4 p-4">{worksheet.lines.map((line,index)=><BulkSkuSection key={line.id} line={line} index={index}><BulkQuantityTiers line={line} index={index} onChange={patch=>patchLine(line.id,patch)}/></BulkSkuSection>)}</div></BulkSection>
        <BulkSection id="section-additional-costs" title="Production & Other Charges" actions={<>{copySection("charges")}<ActionButton type="button" className={buttonClass} disabled={busy||crmSending||loading||crmLoading||loadFailed||!worksheet.lines.length} onClick={()=>openPdf()}><Download size={14}/>Export PDF</ActionButton></>}><div className="space-y-4 p-4">{worksheet.lines.map((line,index)=><BulkSkuSection key={line.id} line={line} index={index}><BulkAdditionalCosts embedded line={line} index={index} onUomsChange={uoms=>patchLine(line.id,{uoms})} onChange={charges=>patchLine(line.id,{charges})}/></BulkSkuSection>)}</div></BulkSection>
        <BulkSection id="section-price-adjustment" title={stage==='build'?'Economics and Summary':'Executive Review'}>{stage!=='build'&&<OutstandingInputs bulk items={bulkMissingInputs(worksheet)}/>}<BulkSummary worksheet={worksheet} onChange={update}/></BulkSection>
      </fieldset>
    </main>
    <aside id="output-window" aria-label="Output Window" className="min-w-0 px-4 pb-8 md:px-6 lg:flex-1 lg:px-0 lg:pb-0"><fieldset disabled={busy||crmSending||loading||crmLoading||loadFailed} className="min-w-0 project-summary-scroll"><EconomicsRail><BulkProjectSummary worksheet={worksheet} onChange={update}/></EconomicsRail></fieldset></aside>
    </div>
    {sharedSetupOpen&&<BulkSharedSetupDialog section={sharedSetupOpen} worksheet={worksheet} disabled={busy||crmSending||loading||crmLoading||loadFailed} onClose={()=>setSharedSetupOpen(null)} onApply={(sourceId,sections)=>{const next=applyBulkSharedSetup(worksheet,sourceId,sections);if(next!==worksheet){update({lines:next.lines});setMessage(`Setup applied to ${worksheet.lines.length-1} other SKU${worksheet.lines.length===2?'':'s'}. Save the quote to keep these changes.`);}setSharedSetupOpen(null);}}/>}
    {pdfOpen&&<BulkPdfExportDialog worksheet={worksheet} initialMode={pdfInitialMode} onExportCsv={exportCsv} onClose={()=>setPdfOpen(false)}/>}
  </div></BulkUomContext.Provider>;
}
