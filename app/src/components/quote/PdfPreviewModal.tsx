import {Dialog,DialogContent,DialogTitle} from '@/components/ui/dialog';
import {ActionButton} from "@/components/design-system/controls";
import {TextArea,TextInput} from "@/components/design-system/controls";
import { useState, useEffect, useRef } from "react";
import { X, Download, ChevronLeft, ChevronRight, Check, FilePenLine } from "lucide-react";
import { QuotePreview, CustomerInfo } from "@/lib/generateQuotePDF";

interface Props {
  previews:         QuotePreview[];
  onClose:          () => void;
  onRegenerate?:    (overrides: CustomerInfo, idx: number) => Promise<void>;
  initialCustomer?: CustomerInfo;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
}

// -- Styles --------------------------------------------------------------------
const inp  = "w-full h-7 px-2 text-xs text-zinc-950 bg-white border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#e8473f] focus:border-[#e8473f] transition placeholder:text-zinc-500";
const ta   = "w-full px-2 py-1.5 text-xs text-zinc-950 bg-white border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#e8473f] focus:border-[#e8473f] transition placeholder:text-zinc-500 resize-none";
const lbl  = "mb-1 block text-xs font-medium text-zinc-600";
const inpR = "w-full h-7 px-2 text-xs text-zinc-950 bg-white border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#e8473f] focus:border-[#e8473f] transition text-right placeholder:text-zinc-500";

// -- PDF zones: yStart/yEnd in mm on A4 (297mm tall) -> right-panel section ----
const PDF_H = 297;
const ZONES = [
  { y0: 10,  y1: 62,  id: "sec-contact"  },
  { y0: 62,  y1: 100, id: "sec-customer"  },
  { y0: 100, y1: 130, id: "sec-product"   },
  { y0: 130, y1: 175, id: "sec-leadtime"  },
  { y0: 175, y1: 198, id: "sec-overview"  },
  { y0: 198, y1: 297, id: "sec-pricing"   },
];

function SecHead({ id, label, active }: { id: string; label: string; active: boolean }) {
  return (
    <div id={id} className={`flex items-center gap-2 mb-2.5 scroll-mt-2 ${active ? "text-zinc-900" : "text-zinc-700"}`}>
      <span className="text-[13px] font-semibold whitespace-nowrap">{label}</span>
      <div className={`flex-1 h-px ${active ? "bg-zinc-300" : "bg-zinc-100"}`} />
    </div>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label className={lbl}>{label}</label>{children}</div>;
}

// -- Pricing row state ---------------------------------------------------------
interface PricingRow { desc: string; qty: string; ppu: string; total: string; }
type LtRow = { label: string; value: string };

export default function PdfPreviewModal({ previews, onClose, onRegenerate, initialCustomer, title, subtitle, onBack }: Props) {
  const [index,        setIndex]        = useState(0);
  const [draft,        setDraft]        = useState<CustomerInfo | null>(null);
  const [ltRows,       setLtRows]       = useState<LtRow[]>([]);
  const [prRows,       setPrRows]       = useState<PricingRow[]>([]);
  const [regenerating, setRegenerating] = useState(false);
  const [saved,        setSaved]        = useState(false);
  const [activeZone,   setActiveZone]   = useState<string | null>(null);
  const [editOpen,     setEditOpen]     = useState(false);
  const clickCapRef = useRef<HTMLDivElement>(null);

  const current = previews[index];
  const ltSnap  = current?.leadTimeTable;
  const prSnap  = current?.pricingTable;

  // Seed edit state whenever the current preview changes (including on first open)
  useEffect(() => {
    const customer = initialCustomer ?? { customer: "", customerId: "", name: "", phone: "", email: "", salesRep: "", productName: "", productSku: "", productCategory: "", projectOverview: "" };
    setDraft({ ...customer });
    setLtRows(ltSnap?.body.map(row => ({
      label: row.cells[0]?.raw ?? "",
      value: row.cells[1]?.raw ?? "",
    })) ?? [
      { label: "Estimated Lead Time (in weeks)",      value: "" },
      { label: "Estimated Start Date (week of)",      value: "" },
      { label: "Estimated Ship Ready Date (week of)", value: "" },
    ]);
    const bodyRows = prSnap?.body ?? [];
    const editableRows = bodyRows.slice(0, bodyRows.length - 1);
    setPrRows(editableRows.map(row => ({
      desc:  row.cells[0]?.raw ?? "",
      qty:   row.cells[1]?.raw ?? "",
      ppu:   row.cells[2]?.raw ?? "",
      total: row.cells[3]?.raw ?? "",
    })));
    setSaved(false);
  }, [index, previews]); // eslint-disable-line react-hooks/exhaustive-deps

  const previewUrls=useRef(new Set<string>());
  const previewMounted=useRef(false);
  const previewKey=previews.map(preview=>preview.blobUrl).join('|');
  previewUrls.current=new Set(previews.map(preview=>preview.blobUrl));
  useEffect(()=>{
    previewMounted.current=true;
    const urls=previews.map(preview=>preview.blobUrl);
    return ()=>{
      previewMounted.current=false;
      // Regenerating one preview or StrictMode remounting must not revoke a
      // URL still displayed by this modal. Retired previews are released later.
      setTimeout(()=>urls.forEach(url=>{if(!previewMounted.current||!previewUrls.current.has(url))URL.revokeObjectURL(url);}),60000);
    };
  },[previewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const setDraftField = (key: keyof CustomerInfo, val: string) =>
    setDraft(d => d ? { ...d, [key]: val } : d);

  const setLt = (i: number, field: keyof LtRow, val: string) =>
    setLtRows(rows => rows.map((r, ri) => ri === i ? { ...r, [field]: val } : r));

  // Parse currency/number strings like "$1,495.00" or "6,600" -> number
  const parseNum = (s: string) => parseFloat(s.replace(/[$,]/g, "")) || 0;

  // Format helpers matching generateQuotePDF.ts
  const fmtMoney = (n: number) =>
    n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPPU = (n: number) =>
    Math.abs(n) < 1
      ? n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4 })
      : fmtMoney(n);
  const fmtQty = (n: number) => Math.round(n).toLocaleString("en-US");

  const setPr = (i: number, field: keyof PricingRow, val: string) => {
    setPrRows(rows => rows.map((r, ri) => {
      if (ri !== i) return r;
      const updated = { ...r, [field]: val };
      const qty   = parseNum(updated.qty);
      const ppu   = parseNum(updated.ppu);
      const total = parseNum(updated.total);
      if (field === "qty" && ppu > 0)   return { ...updated, total: fmtMoney(qty * ppu) };
      if (field === "ppu" && qty > 0)   return { ...updated, total: fmtMoney(qty * ppu) };
      if (field === "total" && qty > 0) return { ...updated, ppu: fmtPPU(total / qty) };
      return updated;
    }));
    void fmtQty; // used below in JSX
  };

  // Grand total of all line items (sum of Total column)
  const grandTotal = prRows.reduce((s, r) => s + parseNum(r.total), 0);

  const handleApply = async () => {
    if (!draft || !onRegenerate) return;
    setRegenerating(true);
    try {
      // Append a sentinel TOTALS override row so the PDF's TOTALS row reflects edits
      const payload: CustomerInfo = {
        ...draft,
        ltOverrides:       ltRows.map(r => r.value),
        lineItemOverrides: prRows.map(r => [r.desc, null, null, null]),
      };
      await onRegenerate(payload, index);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setRegenerating(false);
    }
  };

  const triggerDownload = (p: QuotePreview) => {
    const a = document.createElement("a");
    a.href = p.blobUrl; a.download = p.filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };

  const jumpTo = (zoneId: string) => {
    setActiveZone(zoneId);
    document.getElementById(zoneId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => {
      document.getElementById(zoneId)?.querySelector<HTMLElement>("input,textarea")?.focus();
    }, 320);
    setTimeout(() => setActiveZone(null), 1800);
  };

  // -- Top bar -------------------------------------------------------------------
  const topBar = (
    <div className="shrink-0 h-12 bg-white border-b border-gray-100 flex items-center px-4 gap-3 shadow-sm z-10">
      <ActionButton type="button" aria-label="Close PDF preview" onClick={onClose}
        className="w-7 h-7 flex items-center justify-center rounded-full text-zinc-600 hover:bg-gray-100 transition-colors shrink-0">
        <X size={15} />
      </ActionButton>

      {/* MOQ tabs */}
      {previews.length > 1 && (
        <div className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0">
          {previews.map((p, i) => (
            <ActionButton key={p.filename} type="button" onClick={() => setIndex(i)}
              className={`shrink-0 h-7 px-3 text-[0.65rem] font-semibold rounded transition-colors whitespace-nowrap ${
                i === index ? "bg-[#e8473f] text-white" : "bg-gray-100 text-zinc-600 hover:bg-gray-200"
              }`}>
              MOQ {p.moqLabel}  -  {p.packLabel}pk
            </ActionButton>
          ))}
        </div>
      )}
      {previews.length === 1 && (
        <span className="text-xs font-semibold text-zinc-900 flex-1 min-w-0 truncate">
          {title||'Edit Quote'} <span className="hidden font-normal text-zinc-600 text-[0.62rem] sm:inline">{subtitle||'- click a section strip on the PDF to jump to it'}</span>
        </span>
      )}

      <div className="ml-auto flex items-center gap-2 shrink-0">
        {onBack&&<ActionButton type="button" onClick={onBack} className="flex h-7 items-center gap-1 rounded-lg border border-gray-200 px-2 text-[0.65rem] font-semibold text-zinc-700"><ChevronLeft size={12}/>Back</ActionButton>}
        {onRegenerate && (
          <ActionButton type="button" onClick={() => setEditOpen(o => !o)}
            aria-pressed={editOpen}
            className={`flex h-8 items-center gap-1.5 px-3 text-xs ${editOpen ? "border-zinc-400 bg-zinc-100 text-zinc-900" : "text-zinc-700"}`}>
            <FilePenLine size={11} /> {editOpen ? "Hide Details" : "Edit PDF Details"}
          </ActionButton>
        )}
        {previews.length > 1 && (
          <div className="flex items-center gap-1">
            <ActionButton type="button" onClick={() => setIndex(i => Math.max(0, i - 1))} disabled={index === 0}
              className="w-6 h-6 flex items-center justify-center border border-gray-200 rounded-md text-zinc-600 hover:border-[#e8473f] hover:text-[#e8473f] disabled:opacity-30 transition-colors">
              <ChevronLeft size={12} />
            </ActionButton>
            <span className="text-[0.65rem] text-zinc-600 w-10 text-center">{index + 1} / {previews.length}</span>
            <ActionButton type="button" onClick={() => setIndex(i => Math.min(previews.length - 1, i + 1))} disabled={index === previews.length - 1}
              className="w-6 h-6 flex items-center justify-center border border-gray-200 rounded-md text-zinc-600 hover:border-[#e8473f] hover:text-[#e8473f] disabled:opacity-30 transition-colors">
              <ChevronRight size={12} />
            </ActionButton>
          </div>
        )}
        {editOpen && onRegenerate && (
          <ActionButton type="button" onClick={handleApply} disabled={regenerating}
            className="flex h-8 items-center gap-1.5 px-3 text-xs text-zinc-700">
            {saved ? <><Check size={11} /> Applied!</> : regenerating ? "Regenerating..." : "Apply & Preview"}
          </ActionButton>
        )}
        <ActionButton type="button" tone="primary" shape="round" icon={<Download size={14}/>} onClick={() => triggerDownload(current)}
          className="h-8 px-4 text-xs">
          Download
        </ActionButton>
        {previews.length > 1 && (
          <ActionButton type="button" shape="round" icon={<Download size={14}/>} onClick={() => previews.forEach(p => triggerDownload(p))}
            className="h-8 px-4 text-xs">
            All {previews.length}
          </ActionButton>
        )}
      </div>
    </div>
  );

  if (!draft) return null;

  // -- Always open in edit+preview mode ------------------------------------------
  return (
    <Dialog open onOpenChange={value=>{if(!value)onClose();}}><DialogContent showCloseButton={false} aria-describedby={undefined} className="review-dialog-fullscreen"><DialogTitle className="sr-only">{title||'PDF preview'}</DialogTitle>
      {topBar}
      <div className="flex-1 flex overflow-hidden">

        {/* -- Left: edit panel -- */}
        {editOpen && <div className="w-[380px] max-w-[42vw] bg-white border-r border-gray-100 flex flex-col overflow-hidden shrink-0" style={{ minWidth: 320 }}>

          <div className="px-4 py-3 border-b border-gray-200 bg-zinc-100 shrink-0">
            <p className="text-sm font-semibold text-zinc-900">Quote details</p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">Select a marker beside the PDF to edit that section. Apply changes to update the preview.</p>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">

            {/* CONTACT */}
            <div>
              <SecHead id="sec-contact" label="Contact" active={activeZone === "sec-contact"} />
              <F label="Sales Rep">
                <TextInput className={inp} value={draft.salesRep} onChange={e => setDraftField("salesRep", e.target.value)} placeholder="Your name" />
              </F>
            </div>

            {/* CUSTOMER */}
            <div>
              <SecHead id="sec-customer" label="Customer" active={activeZone === "sec-customer"} />
              <div className="space-y-2">
                <F label="Account Name"><TextInput className={inp} value={draft.customer} onChange={e => setDraftField("customer", e.target.value)} /></F>
                <F label="Customer ID"><TextInput className={inp} value={draft.customerId} onChange={e => setDraftField("customerId", e.target.value)} /></F>
                <F label="Contact Name"><TextInput className={inp} value={draft.name} onChange={e => setDraftField("name", e.target.value)} /></F>
                <F label="Phone"><TextInput className={inp} value={draft.phone} onChange={e => setDraftField("phone", e.target.value)} /></F>
                <F label="Email"><TextInput className={inp} value={draft.email} onChange={e => setDraftField("email", e.target.value)} /></F>
              </div>
            </div>

            {/* PRODUCT */}
            <div>
              <SecHead id="sec-product" label="Product" active={activeZone === "sec-product"} />
              <div className="space-y-2">
                <F label="Product Name"><TextInput className={inp} value={draft.productName} onChange={e => setDraftField("productName", e.target.value)} /></F>
                <F label="SKU"><TextInput className={inp} value={draft.productSku || ""} onChange={e => setDraftField("productSku", e.target.value)} /></F>
                <F label="Product Category"><TextInput className={inp} value={draft.productCategory} onChange={e => setDraftField("productCategory", e.target.value)} /></F>
              </div>
            </div>

            {/* LEAD TIME TABLE */}
            <div>
              <SecHead id="sec-leadtime" label="Lead Time Table" active={activeZone === "sec-leadtime"} />
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="grid grid-cols-[1fr_auto] bg-gray-50 border-b border-gray-200 px-2 py-1">
                  <span className="text-[0.58rem] font-bold text-zinc-600 ">Description</span>
                  <span className="text-[0.58rem] font-bold text-zinc-600  text-right w-24">Value</span>
                </div>
                {ltRows.map((row, i) => (
                  <div key={i} className={`grid grid-cols-[1fr_auto] gap-1.5 px-2 py-1.5 ${i % 2 === 1 ? "bg-gray-50/60" : ""} ${i < ltRows.length - 1 ? "border-b border-gray-100" : ""}`}>
                    <TextInput className={inp} value={row.label} onChange={e => setLt(i, "label", e.target.value)} title="Row label" />
                    <TextInput className={`${inpR} w-24`} value={row.value} onChange={e => setLt(i, "value", e.target.value)} title="Value" />
                  </div>
                ))}
              </div>
            </div>

            {/* OVERVIEW */}
            <div>
              <SecHead id="sec-overview" label="Project Overview" active={activeZone === "sec-overview"} />
              <F label="Overview text">
                <TextArea className={ta} rows={4} value={draft.projectOverview}
                  onChange={e => setDraftField("projectOverview", e.target.value)}
                  placeholder="Project scope, requirements, or notes..." />
              </F>
            </div>

            {/* PRICING TABLE */}
            <div>
              <SecHead id="sec-pricing" label="Pricing Line Items" active={activeZone === "sec-pricing"} />
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                {/* Header */}
                <div className="grid gap-1 px-2 py-1 bg-gray-800" style={{ gridTemplateColumns: "1fr 72px 80px 84px" }}>
                  {["Description", "Qty", "PPU", "Total"].map(h => (
                    <span key={h} className="text-[0.55rem] font-bold text-zinc-500  last:text-right">{h}</span>
                  ))}
                </div>
                {prRows.map((row, i) => (
                  <div key={i} className={`grid gap-1 px-2 py-1.5 ${i % 2 === 1 ? "bg-gray-50/60" : ""} ${i < prRows.length - 1 ? "border-b border-gray-100" : ""}`}
                    style={{ gridTemplateColumns: "1fr 72px 80px 84px" }}>
                    <TextArea className={`${ta} min-h-7`} rows={2} value={row.desc}
                      onChange={e => setPr(i, "desc", e.target.value)} title="Description" />
                    <TextInput className={inpR} value={row.qty}   readOnly title="Delivered Qty" />
                    <TextInput className={inpR} value={row.ppu}   readOnly title="PPU" />
                    <TextInput className={inpR} value={row.total} readOnly title="Total" />
                  </div>
                ))}
                {prRows.length === 0 && (
                  <p className="text-[0.6rem] text-zinc-500 italic px-3 py-2">No rows - generate a quote first.</p>
                )}
                {/* Auto-computed TOTALS row */}
                {prRows.length > 0 && (
                  <div className="grid gap-1 px-2 py-1.5 bg-gray-100 border-t-2 border-gray-300"
                    style={{ gridTemplateColumns: "1fr 72px 80px 84px" }}>
                    <span className="text-[0.65rem] font-bold text-zinc-800 self-center">TOTALS</span>
                    <span className="text-[0.65rem] font-bold text-zinc-800 text-right self-center" />
                    <span className="text-[0.65rem] font-bold text-zinc-800 text-right self-center" />
                    <span className="text-[0.65rem] font-bold text-zinc-800 text-right self-center">{fmtMoney(grandTotal)}</span>
                  </div>
                )}
              </div>
              <p className="text-[0.55rem] text-zinc-500 mt-1.5">Descriptions are editable here. Quantities come from the project; selling prices and margins come from Price Adjustment.</p>
            </div>

          </div>

          {/* Footer */}
          <div className="shrink-0 px-4 py-3.5 border-t border-gray-100 bg-gray-50">
            <ActionButton type="button" tone="primary" onClick={handleApply} disabled={regenerating || !onRegenerate}
              className="flex h-9 w-full items-center justify-center gap-2 text-xs">
              {saved ? <><Check size={13} /> PDF Updated!</> : regenerating ? "Regenerating..." : "Apply & Regenerate PDF"}
            </ActionButton>
            <p className="text-[0.55rem] text-zinc-600 text-center mt-1.5">PDF on the right refreshes after applying</p>
          </div>
        </div>}

        {/* -- Right: scrollable PDF + clickable zone overlay -- */}
        <div className="flex-1 bg-gray-200 overflow-auto">
          <div className="flex justify-center p-4 min-h-full">
            <div className="relative bg-white shadow-2xl" style={{ width: "min(960px,100%)", aspectRatio: "1/1.414", flexShrink: 0 }}>

              {/* PDF - fully interactive (scrollable) */}
              <iframe title="PDF document preview" key={current.blobUrl} src={current.blobUrl}
                className="absolute inset-0 w-full h-full border-0" />

              {/* Section jump strips - prominent left-edge tabs */}
              {editOpen && <div ref={clickCapRef} className="absolute inset-0 pointer-events-none">
                {ZONES.map(z => {
                  const isActive = activeZone === z.id;
                  return (
                    <ActionButton
                      key={z.id}
                      type="button"
                      onClick={() => jumpTo(z.id)}
                      style={{
                        position: "absolute",
                        left: 0, width: 28,
                        top: `${(z.y0 / PDF_H) * 100}%`,
                        height: `${((z.y1 - z.y0) / PDF_H) * 100}%`,
                        pointerEvents: "auto",
                      }}
                      className={`flex items-center justify-center transition-[color,background-color,border-color,box-shadow] border-r-2 ${
                        isActive
                          ? "bg-red-50 border-[#e8473f]"
                          : "bg-zinc-100 border-zinc-300 hover:bg-zinc-200"
                      }`}
                      title={`Jump to ${z.id.replace("sec-", "")}`}
                    >
                      <span style={{ writingMode: "vertical-rl", fontSize: 9, color: "#475467", fontWeight: 500 }}>
                        {z.id.replace("sec-", "")}
                      </span>
                    </ActionButton>
                  );
                })}
              </div>}
            </div>
          </div>
        </div>
      </div>
    </DialogContent></Dialog>
  );
}
