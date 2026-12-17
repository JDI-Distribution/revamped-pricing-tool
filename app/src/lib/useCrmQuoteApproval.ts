import {useCallback,useEffect,useRef,useState} from 'react';
import type {QuoteApprovalState} from './ProjectContext';
import {recordApproval,INTERNAL_APPROVAL_STATUSES} from './approvalTracking';
import {apiUrl} from './api';
import {fetchApi} from './readCache';

/** Read CRM decisions without overwriting local edits or triggering quote sends. */
export function useCrmQuoteApproval({quoteId,internal,onChange,onRead,user,revision=0}:{quoteId:string;internal:QuoteApprovalState;onChange:(value:QuoteApprovalState)=>void;onRead?:(value:QuoteApprovalState)=>void;user:{name?:string;email?:string};revision?:number}){
 const [remote,setRemote]=useState<{quoteId:string;internal:QuoteApprovalState;customer:string}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const activeId=useRef(quoteId);activeId.current=quoteId;
 const generation=useRef(0),writing=useRef(false);
 const latest=useRef({internal,onRead});latest.current={internal,onRead};
 const reload=useCallback(()=>setRefresh(n=>n+1),[]);
 useEffect(()=>{window.addEventListener('focus',reload);window.addEventListener('jdi:crm-sync-result',reload);return()=>{window.removeEventListener('focus',reload);window.removeEventListener('jdi:crm-sync-result',reload);};},[reload]);
 useEffect(()=>{
   if(!quoteId){setRemote(null);setError('');return;}
   if(writing.current)return;
   const token=++generation.current;
   const controller=new AbortController();
   fetchApi(apiUrl(`/crm/quote-status?quoteId=${encodeURIComponent(quoteId)}`),{signal:controller.signal}).then(async response=>{
     const data=await response.json();if(!response.ok)throw Error(data.error||'Could not read CRM approval.');
     if(controller.signal.aborted||token!==generation.current)return;
     const approval=data.approval||{...internal,status:data.internalApprovalStatus||internal.status};
     if(!INTERNAL_APPROVAL_STATUSES.includes(approval.status))throw Error('CRM returned an unknown internal approval status.');
     setRemote({quoteId,internal:{...approval,syncPending:false},customer:data.customerApprovalStatus||'Status unavailable'});setError('');
     if(!latest.current.internal.syncPending)latest.current.onRead?.({...approval,syncPending:false});
   }).catch(failure=>{if(!controller.signal.aborted&&token===generation.current)setError(failure instanceof Error?failure.message:'Could not read CRM approval.');});
   return()=>controller.abort();
 // Internal is deliberately not a fetch dependency: typing/decision edits never poll CRM.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[quoteId,revision,refresh]);
 const change=async(status:QuoteApprovalState['status'])=>{
   if(busy)return;
   ++generation.current;
   const id=quoteId,decision={...recordApproval(status,user),syncPending:true};onChange(decision);setError('');
   if(!id)return;
   writing.current=true;setBusy(true);
   try{
     const response=await fetchApi(apiUrl('/crm/quote-approval'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quoteId:id,status})});
     const data=await response.json();if(!response.ok||!data.success)throw Error(data.error||'Could not update CRM approval.');
     if(activeId.current!==id)return;
     const approval={...decision,status:data.internalApprovalStatus||status,syncPending:false};
     onChange(approval);setRemote({quoteId:id,internal:approval,customer:data.customerApprovalStatus||'Status unavailable'});
   }catch(failure){if(activeId.current===id)setError(`Approval is recorded in this draft; CRM update failed: ${failure instanceof Error?failure.message:'Please retry.'} Save to retry.`);}
   finally{writing.current=false;setBusy(false);if(activeId.current!==id)reload();}
 };
 const current=remote?.quoteId===quoteId?remote:null;
 return {internal:internal.syncPending?internal:current?.internal||internal,customerStatus:quoteId?current?.customer||'Loading CRM status...':'Not sent to CRM',busy,error,change,reload};
}
