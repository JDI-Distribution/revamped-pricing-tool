import Dialog from '@/components/design-system/Dialog';
import {SelectInput} from "@/components/design-system/controls";
import {ActionButton} from "@/components/design-system/controls";
import PdfPreviewModal from "./PdfPreviewModal";
import type {QuotePreview} from "@/lib/generateQuotePDF";
import {bulkTierViews} from "@/lib/bulkUom";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import { calculateBulkTier, type BulkWorksheet } from "@/lib/bulkPricing";
import { allBulkPdfOptions, selectedBulkPdfOptions, bulkPdfErrors, bulkPdfRows, type BulkPdfSelection, type BulkExportMode } from "@/lib/bulkPdfSelection";
import { buildBulkPricingPdf } from "@/lib/generateBulkPricingPdf";
import { resolveBrand } from "@/lib/brands";

function SelectionBox({ label, checked, partial, disabled, onChange }: {label: string; checked: boolean; partial?: boolean; disabled: boolean; onChange: () => void}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {if(ref.current) ref.current.indeterminate = !!partial;}, [partial]);
  return <input ref={ref} type="checkbox" aria-label={label} checked={checked} disabled={disabled} onChange={onChange} className="accent-primary rounded-sm size-3.5 h-4 w-4 shrink-0 accent-[#e8473f]"/>;
}
export default function BulkPdfExportDialog({ worksheet, onClose,initialMode="customer",onExportCsv }: { worksheet: BulkWorksheet; onClose: () => void;initialMode?:BulkExportMode;onExportCsv?:()=>void }) {
  const lock = useRef(false);
  const previewUrl=useRef<string|null>(null);
  const [preview,setPreview]=useState<QuotePreview|null>(null);
  const [selection, setSelection] = useState<BulkPdfSelection>(() => allBulkPdfOptions(worksheet));
  const [mode,setMode] = useState<BulkExportMode>(initialMode);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const rows = bulkPdfRows(worksheet, selection);
  const validation = bulkPdfErrors(worksheet, selection, mode);
  const skuCount = worksheet.lines.filter(line => selection[line.id]?.length).length;
  useEffect(() => {
    const focus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {document.body.style.overflow = overflow;if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);focus?.focus();};
  }, []);
  const toggleTier = (lineId: string, tierId: string) => setSelection(previous => ({...previous,
    [lineId]: previous[lineId]?.includes(tierId) ? previous[lineId].filter(id => id !== tierId) : [...(previous[lineId] || []), tierId],
  }));
  const generatePreview = async () => {
    if (lock.current || validation.length) return;
    lock.current = true;setExporting(true);setError("");
    try {
      const {doc,filename}=await buildBulkPricingPdf(worksheet,selection,mode);
      const blobUrl=URL.createObjectURL(doc.output('blob'));
      if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);
      previewUrl.current=blobUrl;
      setPreview({doc,filename,blobUrl,moqLabel:String(rows.length),packLabel:'Bulk'});
    }
    catch (failure) {setError(failure instanceof Error ? failure.message : "Could not export the PDF. Try again.");}
    finally {lock.current = false;setExporting(false);}
  };
  const button = "rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40";
  if(preview)return createPortal(<PdfPreviewModal previews={[preview]} title="Bulk PDF preview" subtitle={`${skuCount} SKUs / ${rows.length} quantity tiers - ${mode==='customer'?'Customer pricing':'Internal worksheet'}`} onClose={onClose} onBack={()=>{if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);previewUrl.current=null;setPreview(null);}}/>,document.body);
  return <Dialog open title="Export Bulk PDF" width={720} closable={!exporting} onCancel={onClose}>
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-zinc-200 bg-white p-4"><div><h2 id="bulk-pdf-title" className="text-base font-semibold">Export Bulk PDF</h2><p className="mt-1 text-xs text-zinc-500">Choose the SKUs and quantity tiers, preview the PDF, then download.</p></div><ActionButton type="button" aria-label="Close PDF export" className="rounded p-1 text-zinc-500 hover:bg-zinc-100" disabled={exporting} onClick={onClose}><X size={18}/></ActionButton></div>
    <div className="space-y-4 p-4">
      {mode==='preliminary'&&onExportCsv&&<ActionButton type="button" disabled={exporting} onClick={onExportCsv} className="h-9 gap-2 text-xs">Download internal CSV</ActionButton>}
      <label className="block text-xs font-semibold">Export purpose<SelectInput aria-label="Bulk PDF export purpose" disabled={exporting} className="worksheet-select h-[34px] mt-2 w-full rounded-md border border-zinc-200 p-2" value={mode} onChange={e=>setMode(e.target.value as BulkExportMode)}><option value="preliminary">Internal worksheet - includes costs and pending inputs</option><option value="customer">Customer pricing - costs and margins omitted</option></SelectInput></label>
      <fieldset aria-label="Quick selection" disabled={exporting} className="flex flex-wrap gap-2"><ActionButton type="button" className={button} onClick={()=>setSelection(allBulkPdfOptions(worksheet))}>All SKUs & quantity tiers</ActionButton><ActionButton type="button" className={button} onClick={()=>setSelection(selectedBulkPdfOptions(worksheet))}>Worksheet selections</ActionButton><ActionButton type="button" className={button} onClick={()=>setSelection({})}>Clear selection</ActionButton></fieldset>
      <p className="text-xs text-zinc-500">Exporting as <strong>{resolveBrand(worksheet.brandId).label}</strong>. Choose a SKU to include all its quantity tiers, or choose individual quantity tiers below it. {mode==="customer"?"Customer output omits internal costs and margins. Estimated costs are labeled. Complete missing amounts before export.":"Internal output includes cost breakdowns, pending inputs, and known-cost subtotals. Not for customer use."}</p>
      {worksheet.lines.map((line, index)=>{
        const selected = selection[line.id] || [];
        const all = line.tiers.length>0 && line.tiers.every(tier=>selected.includes(tier.id));
        return <section key={line.id} aria-label={`PDF SKU ${index+1}`} className="surface overflow-hidden rounded-lg border border-zinc-200">
          <label className="flex cursor-pointer items-center gap-3 bg-zinc-50 px-3 py-3"><SelectionBox label={`Include SKU ${index+1}: ${line.product.sku || "Unnamed"}`} disabled={exporting} checked={all} partial={!all&&selected.length>0} onChange={()=>setSelection(previous=>({...previous,[line.id]:all?[]:line.tiers.map(tier=>tier.id)}))}/><span className="min-w-0 text-xs font-semibold">{line.product.sku||`Unnamed SKU ${index+1}`}{line.product.name&&line.product.name!==line.product.sku?` / ${line.product.name}`:""}</span><span className="ml-auto shrink-0 text-[0.65rem] text-zinc-500">{selected.length}/{line.tiers.length} quantity tiers</span></label>
          {line.tiers.map((tier,tierIndex)=>{
            const result=calculateBulkTier(line,tier),views=bulkTierViews(line,tier,worksheet.displayUom||"lb"),view=views.quantity,sellView=views.sell;
            return <label key={tier.id} className="flex cursor-pointer items-center gap-3 border-t border-zinc-100 px-3 py-3 pl-8"><input type="checkbox" aria-label={`Include SKU ${index+1} tier ${tierIndex+1}`} disabled={exporting} checked={selected.includes(tier.id)} onChange={()=>toggleTier(line.id,tier.id)} className="accent-primary rounded-sm size-3.5 h-4 w-4 shrink-0 accent-[#e8473f]"/><span className="min-w-0 flex-1 text-xs">{tier.quantity?`${view.displayQuantity(result.quantity).toLocaleString("en-US",{maximumFractionDigits:4})} ${view.label}`:`Quantity tier ${tierIndex+1}: enter quantity`}</span><span className={`text-right text-xs tabular-nums ${result.valid?"text-zinc-700":"text-amber-700"}`}>{result.valid?`${sellView.sellingRate(result).toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:4,maximumFractionDigits:4})} / ${sellView.rateUnit}`:"Needs input"}</span></label>;
          })}
        </section>;
      })}
      <p role="status" className="text-xs font-semibold">{skuCount} SKU{skuCount===1?"":"s"} / {rows.length} quantity tier{rows.length===1?"":"s"} selected</p>
      {validation.length>0&&<div className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{validation.map((message,index)=><p key={index}>{message}</p>)}</div>}
      {error&&<p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
    </div>
    <div className="sticky bottom-0 flex justify-end gap-2 border-t border-zinc-200 bg-white p-4"><ActionButton type="button" className={button} disabled={exporting} onClick={onClose}>Cancel</ActionButton><ActionButton type="button" disabled={exporting||validation.length>0} onClick={()=>void generatePreview()} className="inline-flex items-center gap-2 rounded-md bg-[#e8473f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d43f37] disabled:opacity-40"><Download size={14}/>{exporting?"Generating preview...":"Preview PDF"}</ActionButton></div>
  </Dialog>;
}
