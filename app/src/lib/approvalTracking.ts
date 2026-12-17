import type {QuoteApprovalState} from './ProjectContext';

export type CustomerApprovalStatus='Quoting in progress'|'Ready to send'|'In review by customer'|'Approved'|'Rejected'|'Expired'|'Not requested'|'Pending';
export const INTERNAL_APPROVAL_STATUSES=['Draft','Final Review','Approved','Rejected'] as const;
export const CUSTOMER_APPROVAL_STATUSES=['Quoting in progress','Ready to send','In review by customer','Approved','Rejected','Expired'] as const;
export type CustomerApprovalState=Omit<QuoteApprovalState,'status'>&{status:CustomerApprovalStatus};
export const draftApproval=():QuoteApprovalState=>({status:'Draft',decidedAt:'',decidedBy:'',decidedByEmail:'',decidedByCrmUserId:''});
export const unrequestedCustomerApproval=():CustomerApprovalState=>({status:'Not requested',decidedAt:'',decidedBy:'',decidedByEmail:''});
export function recordApproval<T extends QuoteApprovalState['status']|CustomerApprovalStatus>(status:T,user:{name?:string;email?:string},at=new Date().toISOString()){
  const reset=status==='Draft'||status==='Not requested';
  return {status,decidedAt:reset?'':at,decidedBy:reset?'':user.name||user.email||'Current user',decidedByEmail:reset?'':user.email||'',decidedByCrmUserId:''};
}
