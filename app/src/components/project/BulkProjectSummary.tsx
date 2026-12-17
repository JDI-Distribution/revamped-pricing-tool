import {BulkNumberInput} from './BulkUomInput';
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {WorksheetTable} from "@/components/design-system/controls";
import PendingCostNotice from "./PendingCostNotice";
import BulkCostBreakdown from "./BulkCostBreakdown";
import {Fragment,useContext,useState} from 'react';
import {BarChart3,ChevronDown,ChevronUp} from 'lucide-react';
import {BulkUomContext} from './BulkUomContext';
import {BulkUomSelect} from './BulkUomInput';
import {bulkUomView} from '@/lib/bulkUom';
import {bulkCostStatus,bulkSummary,calculateBulkTier,updateBulkTierPricing,type BulkWorksheet} from '@/lib/bulkPricing';

const money=(value:number|null,digits=2)=>value!==null&&digits>=4&&value!==0&&Math.abs(value)<1e-8?`${value<0?'-':''}$${Math.abs(value).toExponential(3)}`:value!==null&&Number.isFinite(value)?value.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:digits,maximumFractionDigits:digits>=4&&Math.abs(value)>0&&Math.abs(value)<.0001?8:digits}):'Pending';
const quantity=(value:number)=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:8}):'-';

/** Customer-project summary layout, populated only by the existing Bulk results. */
export default function BulkProjectSummary({worksheet,onChange}:{worksheet:BulkWorksheet;onChange:(patch:Partial<BulkWorksheet>)=>void}){
  const summary=bulkSummary(worksheet),fallback=useContext(BulkUomContext);
  const unit=worksheet.summaryUom||fallback,rateUnit=worksheet.summaryRateUom||fallback;
  const [open,setOpen]=useState<Record<string,boolean>>({});
  const totalQuantity=summary.lines.reduce((sum,{line,result})=>sum+bulkUomView(line,unit).displayQuantity(result?.quantity??NaN),0);
  const totalRateQuantity=summary.lines.reduce((sum,{line,result})=>sum+bulkUomView(line,rateUnit).displayQuantity(result?.quantity??NaN),0);
  return <section aria-label="Bulk project cost summary" className="surface project-cost-panel min-w-0 overflow-hidden border border-zinc-200 bg-white">
    <div className="flex items-center gap-2.5 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-50 text-sky-700"><BarChart3 size={14}/></span><div><h2 className="text-xs font-semibold">Project Cost Summary</h2><p className="text-[0.65rem] text-zinc-500">Selected SKU quantities and project economics</p></div></div>
    <div className="border-b border-zinc-100 px-3 py-2"><PendingCostNotice count={summary.lines.reduce((sum,{result})=>sum+(result?.pendingCosts.length||0),0)}/></div>
    {!!worksheet.lines.length&&<div className="flex flex-wrap gap-3 border-b border-zinc-200 px-3 py-2.5"><label className="flex min-w-0 flex-1 flex-col gap-1 text-[0.6rem] font-semibold text-zinc-500">QUANTITY UOM<BulkUomSelect line={worksheet.lines[0]} value={unit} label="Cost summary quantity UOM" onChange={summaryUom=>onChange({summaryUom})}/></label><label className="flex min-w-0 flex-1 flex-col gap-1 text-[0.6rem] font-semibold text-zinc-500">RATE UOM<BulkUomSelect line={worksheet.lines[0]} value={rateUnit} label="Cost summary rate UOM" onChange={summaryRateUom=>onChange({summaryRateUom})}/></label></div>}
    <div className="summary-pricing-controls p-3">
      <h3 className="font-medium mb-2">Selected-tier pricing</h3>
      {worksheet.lines.map((line,index)=>{
        const tier=line.tiers.find(t=>t.id===line.selectedTierId)||line.tiers[0];
        if(!tier)return null;
        const result=calculateBulkTier(line,tier),view=bulkUomView(line,tier.sellUom||fallback);
        const patch=(value:Partial<typeof tier>)=>onChange({lines:worksheet.lines.map(item=>item.id===line.id?{...line,tiers:line.tiers.map(t=>t.id===tier.id?updateBulkTierPricing(t,value):t)}:item)});
        const margin=tier.pricingMode==='price'?(Number.isFinite(result.margin)?String(Number(result.margin.toFixed(6))):''):tier.margin;
        const sell=tier.pricingMode==='price'&&view.unit!=='packages'?view.rateInput(tier.sellPrice):Number.isFinite(view.sellingRate(result))?String(Number(view.sellingRate(result).toFixed(6))):'';
        return <div key={line.id} className="mb-3 flex flex-col gap-2">
          <p className="text-xs font-medium">{line.product.sku||`SKU ${index+1}`}</p>
          <label className="flex items-center justify-between gap-2 text-xs">Gross margin (%)<BulkNumberInput aria-label={`Selected SKU ${index+1} gross margin`} className="w-24" value={margin} onValueChange={value=>patch({margin:value})}/></label>
          <div className="flex items-center justify-between gap-2 text-xs"><label htmlFor={`selected-sell-${line.id}`}>Sell PPU</label><BulkUomSelect line={line} value={view.unit} label={`Selected SKU ${index+1} selling price UOM`} onChange={sellUom=>patch({sellUom})}/></div>
          <BulkNumberInput id={`selected-sell-${line.id}`} conversionKey={view.unit} aria-label={`Selected SKU ${index+1} selling price`} className="!w-full text-right" value={sell} disabled={!view.valid} onValueChange={value=>patch({sellPrice:view.storeSellingRate(value,result)})}/>
          <p className="text-[11px] text-muted-foreground">{tier.pricingMode==='price'?`Sell / ${view.rateUnit} held; gross margin calculated.`:'Gross margin held; selling price calculated.'} Edit alternative tiers in Economics and Summary.</p>
        </div>;
      })}
    </div>
    <p className="border-b border-zinc-100 px-3 py-2 text-[0.6rem] text-zinc-500">One selected tier per SKU contributes to totals. Expand a SKU to see its included costs. Alternative tiers are not added together.</p>
    <WorksheetTable aria-label="Bulk selected cost breakdown" className="w-full table-fixed border-collapse text-[0.64rem]"><colgroup><col className="w-[36%]"/><col className="w-[16%]"/><col className="w-[12%]"/><col className="w-[19%]"/><col className="w-[17%]"/></colgroup>
      <thead><tr className="border-b border-zinc-100 bg-zinc-100 text-[0.58rem] font-bold uppercase tracking-wide text-zinc-700">{['Line item','Qty','UOM','Total cost','Cost PPU'].map((title,i)=><th key={title} className={`px-1.5 py-2 ${i?'text-right':'text-left'}`}><TextMorph>{title}</TextMorph></th>)}</tr></thead>
      <tbody>{summary.lines.map(({line,result:r},index)=>{const view=bulkUomView(line,unit),rateView=bulkUomView(line,rateUnit),sourceLine=worksheet.lines.find(item=>item.id===line.id)||line;return <Fragment key={line.id}>
        <tr className="border-b border-zinc-100"><td className="break-words px-2 py-2 font-semibold"><button type="button" aria-label={`Show cost summary for SKU ${index+1}`} aria-expanded={!!open[line.id]} onClick={()=>setOpen(values=>({...values,[line.id]:!values[line.id]}))} className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-100 text-zinc-700">{open[line.id]?<ChevronUp size={12}/>:<ChevronDown size={12}/>}</button>{line.product.sku||`SKU ${index+1}`}<span className="mt-0.5 block text-[0.6rem] font-normal text-zinc-500">{line.product.name}</span>{r&&<span className={`mt-1 block text-[0.6rem] ${r.incomplete?'font-semibold text-amber-800':'font-normal text-zinc-500'}`}>{r.incomplete?'Known-cost subtotal':r.estimated?'Estimated':'Confirmed'}</span>}</td><td className="break-words px-1.5 py-2 text-right tabular-nums"><TextMorph>{r?quantity(view.displayQuantity(r.quantity)):'-'}</TextMorph></td><td className="break-words px-1 py-2 text-right text-zinc-500"><TextMorph>{unit==='packages'?view.packageName:view.label}</TextMorph></td><td className="break-words px-1.5 py-2 text-right font-semibold tabular-nums"><TextMorph>{r?money(r.knownCostSubtotal):'Pending'}</TextMorph></td><td className="break-words px-1.5 py-2 text-right tabular-nums"><TextMorph>{r?money(rateUnit==='packages'?r.costPerPackage:rateView.rate(r.costPerLb),4):'-'}</TextMorph></td></tr>
        {open[line.id]&&<tr className="border-b border-zinc-100 bg-zinc-100/30"><td colSpan={5} className="px-3 py-3"><div aria-label={`SKU ${index+1} summary breakdown`} className="space-y-2 text-[0.65rem]">{r?<>
          <div className="flex justify-between gap-3"><span>Base landed product cost<span className="block text-[0.6rem] text-zinc-500">{r.landedPending?'Pending':bulkCostStatus(line.product.costStatus)}{r.landedCostOverride?' | Tier-specific rate':''}</span></span><strong><TextMorph>{money(r.landedTotal)}</TextMorph></strong></div>
          {r.chargeDetails.filter(detail=>detail.charge.enabled!==false).map(detail=><div key={detail.charge.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{detail.charge.description||'Additional charge'}<span className="block text-[0.6rem] text-zinc-500">{detail.pending?'Pending':detail.error||bulkCostStatus(detail.charge.status)}</span></span><strong className="shrink-0"><TextMorph>{money(detail.total)}</TextMorph></strong></div>)}
          {r.format&&<p className="border-t border-zinc-100 pt-2 text-zinc-600"><TextMorph>{quantity(r.packages)}</TextMorph> <TextMorph>{view.packageName}</TextMorph> | Cost <TextMorph>{money(r.costPerPackage)}</TextMorph> / <TextMorph>{view.packageName}</TextMorph> | Sell <TextMorph>{money(r.sellPerPackage)}</TextMorph> / <TextMorph>{view.packageName}</TextMorph></p>}
          {r.incomplete&&<p className="font-semibold text-amber-800">Pending: {r.pendingCosts.join(', ')||'resolve invalid cost inputs'}. Missing amounts are unknown, not zero.</p>}
          <p className="border-t border-zinc-100 pt-2 text-zinc-600">Selected quantity tier {Math.max(0,line.tiers.findIndex(tier=>tier.id===line.selectedTierId))+1}. Full rates, sources, and alternative tiers are available below.</p>
        </>:<p>Add a quantity tier to calculate this SKU.</p>}<BulkCostBreakdown compact line={sourceLine} index={index} onChange={uoms=>onChange({lines:worksheet.lines.map(item=>item.id===line.id?{...item,uoms}:item)})}/></div></td></tr>}
      </Fragment>})}
      <tr className="border-t border-zinc-100 bg-zinc-100/70 font-bold text-zinc-700"><td className="px-2 py-2">{summary.valid?'Totals':summary.economicsReady?'Draft totals':'Known costs'}</td><td className="break-words px-1 py-2 text-right"><TextMorph>{summary.economicsReady?quantity(totalQuantity):'-'}</TextMorph></td><td className="px-1 py-2"/><td aria-label="Bulk summary known cost" className="break-words px-1.5 py-2 text-right"><TextMorph>{money(summary.knownCostSubtotal)}</TextMorph></td><td className="px-1 py-2"/></tr>
    </tbody></WorksheetTable>
    <div className="project-summary-economics border-t border-zinc-200 px-3 py-3"><h3 className="mb-2 text-[0.58rem] font-bold uppercase tracking-wider text-zinc-500">Project Economics</h3><dl className="grid grid-cols-2 gap-2">{[
      ['Total project price',summary.economicsReady?money(summary.revenue):'Pending'],['Gross margin',summary.economicsReady?`${quantity(summary.margin)}%`:'Pending'],[summary.incomplete?'Known-cost subtotal':'Total project cost',money(summary.knownCostSubtotal)],
      [`Sell PPU / ${rateUnit==='units'?'unit':rateUnit==='packages'?'container':rateUnit}`,summary.economicsReady&&totalRateQuantity>0?money(summary.revenue/totalRateQuantity,4):'-'],
      [`Cost PPU / ${rateUnit==='units'?'unit':rateUnit==='packages'?'container':rateUnit}`,totalRateQuantity>0?money(summary.knownCostSubtotal/totalRateQuantity,4):'-'],
      ['Margin dollars',summary.economicsReady?money(summary.profit):'Pending'],['Margin / unit',summary.economicsReady&&totalRateQuantity>0?money(summary.profit/totalRateQuantity,4):'Pending'],
    ].map(([title,value],metricIndex)=><div key={metricIndex} className="min-w-0 rounded-md border border-zinc-200 bg-white px-2 py-2"><dt className="text-[0.55rem] font-semibold uppercase text-zinc-500"><TextMorph>{title}</TextMorph></dt><dd data-negative={value.startsWith('-')&&/[0-9]/.test(value)} className="mt-1 break-words text-xs font-semibold tabular-nums text-zinc-900"><TextMorph>{value}</TextMorph></dd></div>)}</dl>{!summary.valid&&<p className="mt-2 text-[0.6rem] font-semibold text-amber-800">{summary.economicsReady?'Draft calculation. Resolve worksheet warnings before customer export.':'Incomplete costs or pricing. Cost figures are known-cost subtotals; margins remain unresolved.'}</p>}</div>
  </section>;
}
