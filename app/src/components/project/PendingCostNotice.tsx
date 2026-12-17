export default function PendingCostNotice({count,unreviewed,message}:{count:number;unreviewed?:number;message?:string}){
  return <p role={count?'status':undefined} className="text-xs leading-5 text-zinc-600"><span className={count?'font-semibold text-amber-900':'font-medium'}>{count} pending cost/input(s)</span>{unreviewed!==undefined&&<> · {unreviewed} cost(s) not reviewed</>}. {message||'Pending costs are excluded from the known-cost subtotal. Missing amounts are unknown, not zero.'}</p>;
}
