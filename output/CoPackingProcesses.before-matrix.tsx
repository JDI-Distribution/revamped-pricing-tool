import MainSectionHeader from "@/components/MainSectionHeader";
import HorizontalScrollArea from "@/components/HorizontalScrollArea";
import type { CurrencyInputType } from "@/components/ui/CurrencyInput";
import { useState, useEffect, useRef, useId } from "react";
import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, Info, Trash2, Plus } from "lucide-react";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { CoPackingProcess, RecipeIngredient } from "@/lib/types";
import { uid as _uid } from "@/lib/uid";
import { RequiredToggle, useSectionRequired } from "@/lib/SectionRequiredContext";
import { useProject } from "@/lib/ProjectContext";
import { qtyWithOverage } from "@/lib/quantityMath";
import { totalSampleRequirementGrams } from "@/lib/sampleRequirements";
import {
  calculateProcessElapsedHours,
  calculateProcessHours,
  calculateProcessLaborHours,
} from "@/lib/coPackingCalculations";
import {
  convertProcessSpeedValue,
  fromGrams,
  PROCESS_SPEED_WEIGHT_UNITS,
  roundForDisplay,
  toGrams,
  WEIGHT_FACTORS_TO_GRAMS,
  WEIGHT_INPUT_UNITS,
} from "@/lib/weightUnits";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
const uid = () => String(_uid());

// â"€â"€ Collapse context + Col helper â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const processInput = "h-9 w-full min-w-0 rounded-md border border-orange-300 bg-orange-100/70 px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10";

function ProcessField({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  const control = React.isValidElement(children) && (children.type === "select" || children.type === "input")
    ? React.cloneElement(children as React.ReactElement<{ "aria-labelledby"?: string }>, { "aria-labelledby": id })
    : children;
  return <label className="block min-w-0"><span id={id} className="mb-1 block text-[0.65rem] font-medium text-zinc-600">{title}</span>{control}</label>;
}

function ProcessNumber({ title, value, onChange, type = "rate", unit }: { title: string; value: number; onChange: (value: number) => void; type?: CurrencyInputType; unit?: string }) {
  return <ProcessField title={title}><span className="flex items-center gap-1.5"><CurrencyInput type={type} value={value} onChange={onChange} min={0} className={processInput} />{unit && type !== "percent" && <span className="shrink-0 text-[0.62rem] text-zinc-500">{unit}</span>}</span></ProcessField>;
}

function ProcessDisclosure({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <section className="overflow-hidden rounded-lg border border-zinc-200"><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className="flex w-full items-center justify-between gap-2 bg-zinc-50/70 px-4 py-3 text-left text-xs font-semibold text-zinc-800">{title}{open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</button>{open && <div id={id} className="border-t border-zinc-100 p-4">{children}</div>}</section>;
}

// â"€â"€ Unit conversion to grams â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const TO_GRAMS: Record<string, number> = {
  g: 1, kg: 1000, oz: 28.3495, lbs: 453.592, lb: 453.592, "fl oz": 29.5735, L: 1000, mL: 1, units: 1, batches: 1,
};
Object.assign(TO_GRAMS, WEIGHT_FACTORS_TO_GRAMS);
void ((grams: number, toUnit: string) => grams / (TO_GRAMS[toUnit] ?? 1)); // convertFromGrams - kept for future use

// â"€â"€ Speed UOM options â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const SPEED_UNITS_THROUGHPUT = ["units / min", "units / hr", ...PROCESS_SPEED_WEIGHT_UNITS, "batches / hr"];
const SPEED_UNITS_CYCLE      = ["min / unit", "min / batch", "hrs / batch"];
const PROCESS_QUANTITY_UNITS = ["units", ...WEIGHT_INPUT_UNITS] as const;
const BATCH_SIZE_UNITS       = ["units", "g", "kg", "oz", "lbs", "L", "mL"];
const PROCESS_NAME_OPTIONS   = ["Blending/Batching", "Filling", "Custom"] as const;
type ProcessNameOption = typeof PROCESS_NAME_OPTIONS[number];
// const INGREDIENT_UNITS    = ["g", "kg", "oz", "lbs", "L", "mL"]; // unused after recipe UI simplification

const isProcessNameOption = (value: string): value is ProcessNameOption =>
  PROCESS_NAME_OPTIONS.includes(value as ProcessNameOption);
const getProcessType = (proc: CoPackingProcess): ProcessNameOption | "" =>
  proc.processType ?? (isProcessNameOption(proc.name) ? proc.name : proc.name ? "Custom" : "");
const displayProcessName = (proc: CoPackingProcess, fallback: string) =>
  proc.name || getProcessType(proc) || fallback;
const isBlendingProcess = (proc: CoPackingProcess) => getProcessType(proc) === "Blending/Batching";

function formatBatchSize(proc: CoPackingProcess, unitWeightG: number): string {
  const overageQty = qtyWithOverage(proc.units, proc.overageRate);
  if (overageQty <= 0) return "";

  const grams = overageQty;
  const converted = proc.batchSizeUnit === "units"
    ? (unitWeightG > 0 ? grams / unitWeightG : grams)
    : grams / (TO_GRAMS[proc.batchSizeUnit] ?? 1);
  return converted.toLocaleString("en-US", { maximumFractionDigits: converted >= 100 ? 0 : 3 });
}

// â"€â"€ Recipe PDF export â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const BASE_URL = import.meta.env.BASE_URL ?? "/";
const LOGO_SRCS_REC: Record<string, string> = {
  jdi:         `${BASE_URL}logo_jdi.png`,
  brewglitter: `${BASE_URL}logo_brewglitter.png`,
  bakell:      `${BASE_URL}logo_bakell.png`,
  pfg:         `${BASE_URL}logo_pfg.png`,
};

async function loadLogoDataUrl(src: string): Promise<{ dataUrl: string; w: number; h: number } | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const MAX_W = 400;
      const scale = Math.min(1, MAX_W / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.85), w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function exportRecipePDF(
  proc: CoPackingProcess,
  unitWeightG: number,
  ppuDenominator: number,
  customer: { customer?: string; name?: string; email?: string; productName?: string },
  brandId: string
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const L = 14, R = pageW - 14, W = R - L;
  const gray    = [30, 30, 30]   as [number,number,number];
  const midGray = [100,100,100]  as [number,number,number];
  const ltGray  = [200,200,200]  as [number,number,number];
  const amber   = [200,120,46]   as [number,number,number];
  const paleAmber = [250,245,236] as [number,number,number];
  const navy    = [31,42,68]     as [number,number,number];
  const black   = [0,0,0]        as [number,number,number];

  const sf = (style: "normal"|"bold"|"italic" = "normal", size = 9) => {
    doc.setFont("helvetica", style); doc.setFontSize(size);
  };
  const fmt = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
  const weightSummary = (grams: number) =>
    grams > 0 ? `${fmt(grams)} g | ${(grams / 1000).toFixed(3)} kg | ${(grams / 453.592).toFixed(3)} lbs` : "-";
  const sectionTitle = (title: string) => {
    sf("bold", 8);
    doc.setTextColor(...navy);
    doc.text(title.toUpperCase(), L, y);
    doc.setDrawColor(...amber);
    doc.setLineWidth(0.3);
    doc.line(L, y + 2.4, R, y + 2.4);
    y += 8;
  };
  const templateTableStyles: any = {
    styles: {
      font: "helvetica",
      fontSize: 8.6,
      cellPadding: { top: 2, bottom: 2, left: 2.6, right: 2.6 },
      textColor: gray,
      lineColor: black,
      lineWidth: 0.15,
    },
    headStyles: {
      fontStyle: "bold",
      fillColor: navy,
      textColor: [255, 255, 255] as [number, number, number],
      lineColor: black,
      lineWidth: 0.2,
    },
    alternateRowStyles: { fillColor: [255, 255, 255] as [number, number, number] },
    tableLineColor: black,
    tableLineWidth: 0.15,
  };
  const totalCustomerGrams = unitWeightG > 0 && ppuDenominator > 0 ? unitWeightG * ppuDenominator : 0;
  const batchGrams = totalCustomerGrams;

  let y = 14;

  // Logo
  const logoSrc = LOGO_SRCS_REC[brandId] ?? LOGO_SRCS_REC["jdi"];
  const logoData = await loadLogoDataUrl(logoSrc);
  if (logoData) {
    const maxW = 52, maxH = 16;
    const ratio = Math.min(maxW / logoData.w, maxH / logoData.h);
    const drawW = logoData.w * ratio;
    const drawH = logoData.h * ratio;
    try { doc.addImage(logoData.dataUrl, "JPEG", L, y, drawW, drawH); } catch { /* skip */ }
    y += drawH + 6;
  }

  // Title
  sf("bold", 16); doc.setTextColor(...amber);
  doc.text("Recipe Composition", L, y);
  y += 7;

  // Customer info block
  if (customer.customer || customer.name) {
    sf("normal", 8); doc.setTextColor(...midGray);
    const custLines = [
      customer.customer && `Customer: ${customer.customer}`,
      customer.name     && `Contact:  ${customer.name}`,
      customer.email    && `Email:    ${customer.email}`,
      customer.productName && `Product:  ${customer.productName}`,
    ].filter(Boolean) as string[];
    custLines.forEach(line => { doc.text(line, L, y); y += 4.5; });
  }

  // Date
  sf("normal", 8); doc.setTextColor(...midGray);
  doc.text(`Date: ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`, R, 14, { align: "right" });

  y += 3;
  doc.setDrawColor(...ltGray); doc.setLineWidth(0.3);
  doc.line(L, y, R, y); y += 6;

  // Clean basis summary
  sf("bold", 9); doc.setTextColor(...amber);
  doc.text("Composition Basis", L, y); y += 3.5;
  doc.setFillColor(...paleAmber);
  doc.setDrawColor(230, 214, 188);
  doc.roundedRect(L, y, W, 18, 1.5, 1.5, "FD");
  const boxTop = y + 5.2;
  const basis = [
    ["Unit Size", unitWeightG > 0 ? `${fmt(unitWeightG, 4)} g` : "-"],
    ["Customer Units", ppuDenominator > 0 ? fmt(ppuDenominator) : "-"],
    ["Total Weight", weightSummary(totalCustomerGrams)],
  ];
  basis.forEach(([label, value], idx) => {
    const x = L + 5 + idx * (W / 3);
    sf("bold", 6.8); doc.setTextColor(...midGray);
    doc.text(label.toUpperCase(), x, boxTop);
    sf("bold", 9); doc.setTextColor(...gray);
    doc.text(value, x, boxTop + 5.5);
  });
  y += 24;

  /*
  // Batch summary
  sf("bold", 9); doc.setTextColor(...amber);
  doc.text("Composition Basis", L, y); y += 4;
  sf("normal", 9); doc.setTextColor(...gray);
  if (batchGrams > 0) {
    doc.text(`${batchGrams.toLocaleString("en-US", { maximumFractionDigits: 0 })} g`, L, y);
    doc.text(`${(batchGrams/1000).toFixed(3)} kg`, L + 40, y);
    doc.text(`${(batchGrams/453.592).toFixed(3)} lbs`, L + 80, y);
  } else {
    doc.text("-", L, y);
  }
  y += 8;
  */

  const sum = proc.recipeIngredients.reduce((a, i) => a + (i.percentage || 0), 0);
  const statusLabel = Math.abs(sum - 100) < 0.01
    ? "Complete"
    : sum > 100
      ? `${(sum - 100).toFixed(1)}% over`
      : `${(100 - sum).toFixed(1)}% remaining`;
  autoTable(doc, {
    startY: y,
    margin: { left: L, right: L },
    head: [["Total Composition", "Status"]],
    body: [[`${sum.toFixed(1)}%`, statusLabel]],
    ...templateTableStyles,
    columnStyles: {
      0: { halign: "right", cellWidth: 42, fontStyle: "bold" },
      1: { halign: "left", cellWidth: "auto", fontStyle: "bold" },
    },
  });
  y = ((doc as any).lastAutoTable?.finalY ?? y) + 2;
  const originalText = doc.text.bind(doc);
  (doc as any).text = (text: any, ...args: any[]) => {
    if (typeof text === "string" && text.startsWith("Total Composition:")) return doc;
    return (originalText as any)(text, ...args);
  };

  // Composition bar (text representation)
  void proc.recipeIngredients.reduce((a, i) => a + (i.percentage || 0), 0);
  sf("bold", 8); doc.setTextColor(...midGray);
  doc.text(`Total Composition: ${sum.toFixed(1)}%  ${Math.abs(sum-100) < 0.01 ? "OK Complete" : sum > 100 ? `(${(sum-100).toFixed(1)}% over)` : `(${(100-sum).toFixed(1)}% remaining)`}`, L, y);
  y += 6;

  (doc as any).text = originalText;

  // Composition per unit table
  sectionTitle("Composition Per Unit");

  const unitIngredientRows: string[][] = proc.recipeIngredients.map(ing => {
    const grams = (ing.percentage / 100) * unitWeightG;
    return [
      ing.name || "-",
      `${(ing.percentage || 0).toFixed(1)}%`,
      unitWeightG > 0 ? `${grams.toFixed(4)} g` : "-",
      unitWeightG > 0 ? `${(grams/1000).toFixed(6)} kg` : "-",
      unitWeightG > 0 ? `${(grams/453.592).toFixed(6)} lbs` : "-",
    ];
  });
  const unitTotalGrams = proc.recipeIngredients.reduce(
    (total, ing) => total + ((ing.percentage || 0) / 100) * unitWeightG,
    0
  );
  const unitTableBody: string[][] = unitIngredientRows.length > 0
    ? [
        ...unitIngredientRows,
        [
          "TOTALS",
          `${sum.toFixed(1)}%`,
          unitWeightG > 0 ? `${unitTotalGrams.toFixed(4)} g` : "-",
          unitWeightG > 0 ? `${(unitTotalGrams / 1000).toFixed(6)} kg` : "-",
          unitWeightG > 0 ? `${(unitTotalGrams / 453.592).toFixed(6)} lbs` : "-",
        ],
      ]
    : [];

  if (unitTableBody.length > 0) {
    autoTable(doc, {
      startY: y, margin: { left: L, right: L },
      head: [["Ingredient", "% Composition", "Grams / Unit", "Kg / Unit", "Lbs / Unit"]],
      body: unitTableBody,
      ...templateTableStyles,
      didParseCell: data => {
        if (data.section === "body" && data.row.index === unitTableBody.length - 1) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = [245, 245, 245];
        }
      },
      columnStyles: {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "right", cellWidth: 28 },
        2: { halign: "right", cellWidth: 30 },
        3: { halign: "right", cellWidth: 30 },
        4: { halign: "right", cellWidth: 30 },
      },
    });
    y = ((doc as any).lastAutoTable?.finalY ?? y) + 9;
  }

  // Composition for customer-required units table
  sectionTitle("Composition for Customer Required Units");

  const customerIngredientRows: string[][] = proc.recipeIngredients.map(ing => {
    const grams = (ing.percentage / 100) * batchGrams;
    return [
      ing.name || "-",
      `${(ing.percentage || 0).toFixed(1)}%`,
      batchGrams > 0 ? `${grams.toFixed(1)} g` : "-",
      batchGrams > 0 ? `${(grams/1000).toFixed(3)} kg` : "-",
      batchGrams > 0 ? `${(grams/453.592).toFixed(3)} lbs` : "-",
    ];
  });
  const customerTotalGrams = proc.recipeIngredients.reduce(
    (total, ing) => total + ((ing.percentage || 0) / 100) * batchGrams,
    0
  );
  const tableBody: string[][] = customerIngredientRows.length > 0
    ? [
        ...customerIngredientRows,
        [
          "TOTALS",
          `${sum.toFixed(1)}%`,
          batchGrams > 0 ? `${customerTotalGrams.toFixed(1)} g` : "-",
          batchGrams > 0 ? `${(customerTotalGrams / 1000).toFixed(3)} kg` : "-",
          batchGrams > 0 ? `${(customerTotalGrams / 453.592).toFixed(3)} lbs` : "-",
        ],
      ]
    : [];

  if (tableBody.length === 0) {
    sf("italic", 8); doc.setTextColor(...midGray);
    doc.text("No ingredients defined.", L, y);
  } else {
    autoTable(doc, {
      startY: y, margin: { left: L, right: L },
      head: [["Ingredient", "% Composition", "Total Grams", "Total Kilograms", "Total Pounds"]],
      body: tableBody,
      ...templateTableStyles,
      didParseCell: data => {
        if (data.section === "body" && data.row.index === tableBody.length - 1) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = [245, 245, 245];
        }
      },
      columnStyles: {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "right", cellWidth: 28 },
        2: { halign: "right", cellWidth: 28 },
        3: { halign: "right", cellWidth: 28 },
        4: { halign: "right", cellWidth: 28 },
      },
    });
  }

  const filename = [
    (proc.name || "recipe").replace(/\s+/g, "_"),
    (customer.customer || "").replace(/\s+/g, "_"),
    new Date().toISOString().slice(0,10),
  ].filter(Boolean).join("_") + ".pdf";

  doc.save(filename);
}

// â"€â"€ Recipe Popover â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const ING_COLORS_POP = ["bg-blue-400","bg-emerald-400","bg-violet-400","bg-orange-400","bg-pink-400","bg-teal-400","bg-yellow-400","bg-red-400"];

function RecipePopover({ proc, onClose, anchorRef, addIngredient, removeIngredient, updateIngredient }: {
  proc: CoPackingProcess;
  onClose: () => void;
  anchorRef: { current: HTMLButtonElement | null };
  addIngredient: (procId: string) => void;
  removeIngredient: (procId: string, ingId: string) => void;
  updateIngredient: (procId: string, ingId: string, patch: Partial<RecipeIngredient>) => void;
}) {
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [exporting, setExporting] = useState(false);
  const { customer, selectedBrand, formData } = useProject();

  // Position below the anchor button
  useEffect(() => {
    if (anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + window.scrollY + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - 728)) + window.scrollX });
    }
  }, [anchorRef]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node) &&
          anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose, anchorRef]);

  const batchGrams = qtyWithOverage(proc.units, proc.overageRate);
  const unitWeightG = (parseFloat(formData.unitWeight) || 0) * (TO_GRAMS[formData.unitWeightUnit ?? "g"] ?? 1);
  const ppuDenominator = parseFloat(formData.ppuDenominator) || 0;
  const sum = proc.recipeIngredients.reduce((a, i) => a + (i.percentage || 0), 0);
  const isOk   = Math.abs(sum - 100) < 0.01;
  const isOver = sum > 100.01;

  return createPortal(
    <div ref={popRef}
      style={{ position: "absolute", top: pos.top, left: pos.left, zIndex: 9999, width: 720, maxWidth: "calc(100vw - 16px)" }}
      className="bg-white border border-gray-200 rounded-xl shadow-xl shadow-gray-200/80 overflow-x-auto">

      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-amber-50 border-b border-amber-200">
        <div>
          <span className="text-[0.65rem] font-bold text-amber-800 uppercase tracking-wider">Recipe Composition</span>
          <span className="text-[0.58rem] text-amber-500 ml-2">- {proc.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" title="Export recipe as PDF" disabled={exporting}
            onClick={async () => { setExporting(true); try { await exportRecipePDF(proc, unitWeightG, ppuDenominator, customer, selectedBrand); } finally { setExporting(false); } }}
            className="flex items-center gap-1 px-2 py-0.5 text-[0.6rem] font-semibold bg-[#e8473f] hover:bg-[#d43f37] disabled:opacity-50 text-white rounded transition-colors">
            <svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor"><path d="M2 2h9l3 3v9a1 1 0 01-1 1H2a1 1 0 01-1-1V3a1 1 0 011-1zm8 0v3h3M4 9h8M4 12h5"/></svg>
            {exporting ? "..." : "PDF"}
          </button>
          <button type="button" onClick={onClose} className="text-zinc-600 hover:text-zinc-800 text-lg leading-none">x</button>
        </div>
      </div>

      {/* Batch size info */}
      <div className="px-3 py-2 bg-amber-50/40 border-b border-amber-100 text-[0.6rem] text-amber-700">
        Total batch: <span className="font-bold">{batchGrams > 0 ? batchGrams.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "-"} g</span>
        {batchGrams > 0 && <span className="ml-2 text-amber-500">({(batchGrams/1000).toFixed(3)} kg  -  {(batchGrams/453.592).toFixed(3)} lbs)</span>}
      </div>

      {/* Total % bar */}
      {proc.recipeIngredients.length > 0 && (
        <div className="px-3 pt-2 pb-1">
          <div className="relative h-2 bg-gray-100 rounded-full overflow-hidden mb-1">
            {(() => {
              let offset = 0;
              return proc.recipeIngredients.map((ing, i) => {
                const w = Math.min(ing.percentage ?? 0, 100 - offset);
                const seg = <div key={ing.id} className={`absolute h-full ${ING_COLORS_POP[i % ING_COLORS_POP.length]}`} style={{ left: `${offset}%`, width: `${w}%` }} />;
                offset += w;
                return seg;
              });
            })()}
          </div>
          <div className={`text-[0.58rem] font-semibold tabular-nums ${isOk ? "text-green-600" : isOver ? "text-red-500" : "text-amber-600"}`}>
            {sum.toFixed(1)}% {isOk ? "OK Complete" : isOver ? `- ${(sum-100).toFixed(1)}% over` : `- ${(100-sum).toFixed(1)}% remaining`}
          </div>
        </div>
      )}

      {/* Ingredient table */}
      <div className="max-h-96 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#ede8dc] text-[0.56rem] uppercase tracking-wider text-zinc-600">
              <th className="border border-gray-200 px-2 py-2 text-left w-8">#</th>
              <th className="border border-gray-200 px-2 py-2 text-left min-w-48">Ingredient</th>
              <th className="border border-gray-200 px-2 py-2 text-right w-24">Percent</th>
              <th className="border border-gray-200 px-2 py-2 text-right w-24">g / Unit</th>
              <th className="border border-gray-200 px-2 py-2 text-right w-28">Total g</th>
              <th className="border border-gray-200 px-2 py-2 text-right w-24">Total kg</th>
              <th className="border border-gray-200 px-2 py-2 text-right w-24">Total lbs</th>
              <th className="border border-gray-200 px-2 py-2 text-center w-10"></th>
            </tr>
          </thead>
          <tbody>
            {proc.recipeIngredients.length === 0 ? (
              <tr>
                <td colSpan={8} className="border border-gray-200 px-3 py-6 text-center text-zinc-500">
                  No ingredients yet. Add a row to start the recipe.
                </td>
              </tr>
            ) : proc.recipeIngredients.map((ing, idx) => {
              const ingGrams = (ing.percentage / 100) * batchGrams;
              const unitIngredientGrams = (ing.percentage / 100) * unitWeightG;
              return (
                <tr key={ing.id} className="bg-white hover:bg-amber-50/30">
                  <td className="border border-gray-200 px-2 py-1.5 align-middle">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${ING_COLORS_POP[idx % ING_COLORS_POP.length]}`} />
                      <span className="text-[0.65rem] font-semibold text-zinc-500 tabular-nums">{idx + 1}</span>
                    </div>
                  </td>
                  <td className="border border-gray-200 px-1 py-1 align-middle">
                    <input type="text" value={ing.name}
                      onChange={e => updateIngredient(proc.id, ing.id, { name: e.target.value })}
                      placeholder="Ingredient name"
                      className="h-7 w-full px-2 text-xs border border-amber-200 rounded-sm bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-amber-400 placeholder:text-zinc-500" />
                  </td>
                  <td className="border border-gray-200 px-1 py-1 align-middle">
                    <div className="flex items-center">
                      <input type="number" min={0} max={100} step={0.1}
                        value={ing.percentage || ""}
                        onChange={e => updateIngredient(proc.id, ing.id, { percentage: parseFloat(e.target.value) || 0 })}
                        placeholder="0"
                        className="h-7 min-w-0 flex-1 px-2 text-xs border border-amber-200 border-r-0 rounded-l-sm text-right tabular-nums bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-amber-400" />
                      <span className="h-7 px-1.5 text-[0.6rem] text-zinc-600 border border-l-0 border-amber-200 bg-amber-50/60 flex items-center rounded-r-sm select-none">%</span>
                    </div>
                  </td>
                  <td className="border border-gray-200 px-2 py-1.5 text-right tabular-nums bg-gray-50 text-zinc-800 align-middle">
                    {unitWeightG > 0 && ing.percentage > 0 ? unitIngredientGrams.toFixed(4) : "-"}
                  </td>
                  <td className="border border-gray-200 px-2 py-1.5 text-right tabular-nums bg-gray-50 text-zinc-800 align-middle">
                    {ing.percentage > 0 && batchGrams > 0 ? ingGrams.toFixed(1) : "-"}
                  </td>
                  <td className="border border-gray-200 px-2 py-1.5 text-right tabular-nums bg-gray-50 text-zinc-800 align-middle">
                    {ing.percentage > 0 && batchGrams > 0 ? (ingGrams / 1000).toFixed(3) : "-"}
                  </td>
                  <td className="border border-gray-200 px-2 py-1.5 text-right tabular-nums bg-gray-50 text-zinc-800 align-middle">
                    {ing.percentage > 0 && batchGrams > 0 ? (ingGrams / 453.592).toFixed(3) : "-"}
                  </td>
                  <td className="border border-gray-200 px-1 py-1 text-center align-middle">
                    <button type="button" onClick={() => removeIngredient(proc.id, ing.id)}
                      title="Delete row"
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-red-200 bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600">
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="hidden">
      {/* Ingredient rows */}
      <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
        {proc.recipeIngredients.length > 0 && (
          <div className="px-3 pt-1.5 pb-1 grid grid-cols-[1fr_70px_80px_18px] gap-1.5 text-[0.52rem] font-bold text-zinc-500 uppercase tracking-wider">
            <span>Ingredient</span>
            <span className="text-right">Percent</span>
            <span className="text-right">g / unit</span>
            <span />
          </div>
        )}
        {proc.recipeIngredients.map((ing, idx) => {
          const ingGrams = (ing.percentage / 100) * batchGrams;
          const unitIngredientGrams = (ing.percentage / 100) * unitWeightG;
          return (
            <div key={ing.id} className="px-3 py-2 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${ING_COLORS_POP[idx % ING_COLORS_POP.length]}`} />
                <input type="text" value={ing.name}
                  onChange={e => updateIngredient(proc.id, ing.id, { name: e.target.value })}
                  placeholder="Ingredient name..."
                  className="h-6 flex-1 min-w-0 px-2 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-amber-400 placeholder:text-zinc-500" />
                <div className="flex items-center shrink-0">
                  <input type="number" min={0} max={100} step={0.1}
                    value={ing.percentage || ""}
                    onChange={e => updateIngredient(proc.id, ing.id, { percentage: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                    className="h-6 w-14 px-1.5 text-xs border border-gray-200 rounded-l text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-amber-400" />
                  <span className="h-6 px-1.5 text-[0.6rem] text-zinc-600 border border-l-0 border-gray-200 bg-gray-50 flex items-center rounded-r select-none">%</span>
                </div>
                <div
                  title="Ingredient weight per finished unit"
                  className="h-6 w-20 px-2 text-[0.6rem] text-right tabular-nums border border-amber-200 bg-amber-50/70 text-amber-800 rounded flex items-center justify-end shrink-0"
                >
                  {unitWeightG > 0 && ing.percentage > 0 ? `${unitIngredientGrams.toFixed(3)} g` : "-"}
                </div>
                <button type="button" onClick={() => removeIngredient(proc.id, ing.id)}
                  className="text-zinc-500 hover:text-red-400 text-base leading-none shrink-0">x</button>
              </div>
              {ing.percentage > 0 && batchGrams > 0 && (
                <div className="ml-4 flex gap-3 text-[0.58rem] text-amber-700 tabular-nums">
                  <span><span className="text-zinc-600">g </span>{ingGrams.toFixed(1)}</span>
                  <span><span className="text-zinc-600">kg </span>{(ingGrams/1000).toFixed(3)}</span>
                  <span><span className="text-zinc-600">lbs </span>{(ingGrams/453.592).toFixed(3)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      </div>

      {/* Add ingredient */}
      <div className="px-3 py-2 border-t border-gray-100">
        <button type="button" onClick={() => addIngredient(proc.id)}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-[0.65rem] font-semibold text-[#e8473f] border border-[#e8473f]/35 rounded-md bg-white hover:bg-red-50 transition-colors">
          + Add Row
        </button>
      </div>
    </div>,
    document.body
  );
}

function GramsInfoPopover({ processes, unitWeightG, unitWeightLabel, anchorRef, onClose }: {
  processes: CoPackingProcess[];
  unitWeightG: number;
  unitWeightLabel: string;
  anchorRef: { current: HTMLButtonElement | null };
  onClose: () => void;
}) {
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const fmtN = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const fmtN2 = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

  useEffect(() => {
    if (anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + window.scrollY + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - 328)) + window.scrollX });
    }
  }, [anchorRef]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node) &&
          anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose, anchorRef]);

  return createPortal(
    <div ref={popRef}
      style={{ position: "absolute", top: pos.top, left: pos.left, zIndex: 9999, width: 320, maxWidth: "calc(100vw - 16px)" }}
      className="bg-white border border-gray-200 rounded-xl shadow-xl shadow-gray-200/80 overflow-x-auto">
      <div className="flex items-center justify-between px-3 py-2 bg-amber-50 border-b border-amber-200">
        <span className="text-[0.65rem] font-bold text-amber-800 uppercase tracking-wider">Grams to Units</span>
        <button type="button" onClick={onClose} className="text-zinc-600 hover:text-zinc-800 text-lg leading-none">x</button>
      </div>
      <div className="px-3 py-2 bg-amber-50/40 border-b border-amber-100 text-[0.6rem] text-amber-700">
        Unit size per ea: <span className="font-bold">{unitWeightG > 0 ? `${fmtN2(unitWeightG)} g` : "-"}</span>
        <span className="text-amber-500 ml-1">({unitWeightLabel})</span>
      </div>
      <div className="divide-y divide-gray-100">
        {processes.length === 0 ? (
          <div className="px-3 py-3 text-[0.65rem] text-zinc-500">Select Blending/Batching to see the conversion.</div>
        ) : processes.map(proc => {
          const units = unitWeightG > 0 ? proc.units / unitWeightG : 0;
          return (
            <div key={proc.id} className="px-3 py-2">
              <div className="text-[0.65rem] font-semibold text-zinc-800 mb-1">{displayProcessName(proc, "Blending/Batching")}</div>
              <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[0.6rem]">
                <span className="text-zinc-500">Raw material grams</span>
                <span className="font-semibold text-zinc-900 tabular-nums">{proc.units > 0 ? `${fmtN(proc.units)} g` : "-"}</span>
                <span className="text-zinc-500">Formula</span>
                <span className="font-semibold text-zinc-900 tabular-nums">grams / g/ea</span>
                <span className="text-zinc-500">Raw-material equiv. units</span>
                <span className="font-bold text-amber-700 tabular-nums">{units > 0 ? fmtN(units) : "-"}</span>
              </div>
              <p className="mt-2 text-[0.56rem] leading-snug text-zinc-500">
                This unit count includes raw material overage. Filling units are based on packaged units and process overage.
              </p>
            </div>
          );
        })}
      </div>
    </div>,
    document.body
  );
}

export function defaultCoPackingProcess(): CoPackingProcess {
  return {
    id:                  uid(),
    processType:         undefined,
    name:                "",
    units:               0,
    quantityStoredAs:    "grams",
    quantityUnit:        "g",
    perOuter:            0,
    isAutoUnits:         true,
    overageRate:         15,
    processSpeedValue:   0,
    processSpeedUnit:    "units / min",
    batchSizeValue:      0,
    batchSizeUnit:       "g",
    laborRate:           27,
    laborMarkup:         0,
    costMarkup:          0,
    efficiencyBuffer:    20,
    numStaff:            1,
    numMachines:         1,
    hrsPerShift:         7,
    workingDays:         5,
    minLaborHrs:         0,
    recipeIngredients:   [],
    includedInPdf:       true,
    showOperationsInPdf: false,
    pdfLabel:            "",
  };
}

function defaultIngredient(): RecipeIngredient {
  return { id: uid(), name: "", percentage: 0, unit: "kg" };
}

interface Props {
  processes:    CoPackingProcess[];
  setProcesses: React.Dispatch<React.SetStateAction<CoPackingProcess[]>>;
  openRecipeRequest?: number;
  recipeAnchorRef?: { current: HTMLButtonElement | null };
}

export default function CoPackingProcesses({ processes, setProcesses, openRecipeRequest = 0, recipeAnchorRef }: Props) {
  const [sectionOpen, setSectionOpen] = useState(true);
  const { notRequired } = useSectionRequired();
  const { packagingLevels, formData } = useProject();

  const unitWeightG = (parseFloat(formData.unitWeight) || 0) * (TO_GRAMS[formData.unitWeightUnit ?? "g"] ?? 1);
  const unitWeightLabel = `${formData.unitWeight || "0"} ${formData.unitWeightUnit ?? "g"}`;
  const packagingRequiredQtys: number[] = [];
  for (let i = 0; i < packagingLevels.length; i++) {
    const lvl = packagingLevels[i];
    if (!lvl.unitsRefId) {
      packagingRequiredQtys.push(lvl.units);
    } else {
      const refIdx = packagingLevels.findIndex(l => l.id === lvl.unitsRefId);
      const refQty = refIdx >= 0 ? packagingRequiredQtys[refIdx] ?? 0 : 0;
      packagingRequiredQtys.push(lvl.units > 0 ? Math.ceil(refQty / lvl.units) : 0);
    }
  }

  const firstLvlQty = packagingRequiredQtys[0] ?? 0;
  const firstLvlWeightG = unitWeightG > 0 && firstLvlQty > 0 ? firstLvlQty * unitWeightG : 0;
  const rawMaterialBaseQty = packagingRequiredQtys[0] ?? packagingLevels[0]?.units ?? 0;
  const rawMaterialOveragePct = parseFloat(formData.materialOverage as string) || 0;
  const sampleRequirementGrams = totalSampleRequirementGrams(formData, packagingLevels);
  const totalRawMaterialGrams = unitWeightG > 0 && rawMaterialBaseQty > 0
    ? (rawMaterialBaseQty * unitWeightG + sampleRequirementGrams) * (1 + rawMaterialOveragePct / 100)
    : 0;
  // Refs to track last auto-computed values per process id, so we don't clobber user edits
  const lastAutoUnits = useRef<Record<string, number>>({});
  const migratedBlendingBatchUnits = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (totalRawMaterialGrams <= 0) return;
    setProcesses(prev => {
      let nextQuantity = totalRawMaterialGrams;
      let changed = false;
      const next = prev.map(proc => {
        const prevAutoUnits = lastAutoUnits.current[proc.id];
        const unitsUntouched = proc.isAutoUnits !== false || proc.units === 0 || proc.units === prevAutoUnits;
        const quantityForProcess = unitsUntouched ? nextQuantity : proc.units;
        lastAutoUnits.current[proc.id] = nextQuantity;
        nextQuantity = qtyWithOverage(quantityForProcess, proc.overageRate);
        if (unitsUntouched && proc.units !== quantityForProcess) {
          changed = true;
          return { ...proc, units: quantityForProcess, quantityStoredAs: "grams" as const, quantityUnit: "g" };
        }
        return proc;
      });
      return changed ? next : prev;
    });
  }, [totalRawMaterialGrams, processes.map(p => `${p.id}:${p.overageRate}:${p.isAutoUnits !== false}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const closeTo = (value: number, target: number) => {
      if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return false;
      return Math.abs(value - target) <= Math.max(1, Math.abs(target) * 0.02);
    };

    setProcesses(prev => prev.map(proc => {
      const needsLegacyMigration =
        (proc.quantityUnit === "units" || proc.quantityUnit == null || proc.batchSizeUnit === "units" || proc.batchSizeUnit === "batches") &&
        !migratedBlendingBatchUnits.current.has(proc.id);

      if (!needsLegacyMigration) return proc;
      migratedBlendingBatchUnits.current.add(proc.id);

      const targetUnits = isBlendingProcess(proc) ? rawMaterialBaseQty : firstLvlQty;
      const targetGrams = isBlendingProcess(proc) ? totalRawMaterialGrams : firstLvlWeightG;
      const unitBasedLegacyValue =
        proc.quantityStoredAs !== "grams" &&
        proc.quantityUnit === "units" &&
        unitWeightG > 0 &&
        closeTo(proc.units, targetUnits) &&
        !closeTo(proc.units, targetGrams);

      return {
        ...proc,
        units: unitBasedLegacyValue ? proc.units * unitWeightG : proc.units,
        quantityStoredAs: "grams",
        batchSizeUnit: proc.batchSizeUnit === "units" || proc.batchSizeUnit === "batches" ? "g" : proc.batchSizeUnit,
        quantityUnit: "g",
      };
    }));
  }, [unitWeightG, firstLvlQty, firstLvlWeightG, rawMaterialBaseQty, totalRawMaterialGrams, processes.map(p => `${p.id}:${getProcessType(p)}:${p.batchSizeUnit}:${p.quantityUnit ?? ""}:${p.quantityStoredAs ?? ""}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: string, patch: Partial<CoPackingProcess>) =>
    setProcesses(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p));

  const addProcess = () => {
    const proc = defaultCoPackingProcess();
    proc.overageRate = processes.length === 0 ? 15 : 10;
    if (totalRawMaterialGrams > 0) {
      proc.units = processes.reduce(
        (quantity, existing) => qtyWithOverage(quantity, existing.overageRate),
        totalRawMaterialGrams,
      );
    }
    setProcesses(prev => [...prev, proc]);
  };

  const removeProcess = (id: string) => {
    if (processes.length <= 1) return;
    setProcesses(prev => prev.filter(p => p.id !== id));
  };

  const getEffectiveUnits = (index: number): number => {
    const proc = processes[index];
    if (!proc) return 0;
    return proc.units;
  };

  const deriveStats = (proc: CoPackingProcess, _index: number) => {
    const deliveredUnits = getEffectiveUnits(_index);
    const totalQty = qtyWithOverage(deliveredUnits, proc.overageRate);
    const calculatedHours = calculateProcessHours(proc, totalQty, unitWeightG);
    const laborHours = calculateProcessLaborHours(proc, totalQty, unitWeightG);
    const calcHrs = calculateProcessElapsedHours(proc, totalQty, unitWeightG);
    const minApplied = proc.minLaborHrs > 0 && calculatedHours < proc.minLaborHrs;
    const laborOur  = laborHours * proc.laborRate;
    const laborCust = laborOur ;
    const batchCount = proc.batchSizeValue > 0 ? Math.ceil(totalQty / proc.batchSizeValue) : null;
    return { deliveredUnits, totalQty, calcHrs, laborOur, laborCust, batchCount, minApplied };
  };

  const addIngredient = (procId: string) =>
    setProcesses(prev => prev.map(p =>
      p.id === procId ? { ...p, recipeIngredients: [...p.recipeIngredients, defaultIngredient()] } : p
    ));
  const removeIngredient = (procId: string, ingId: string) =>
    setProcesses(prev => prev.map(p =>
      p.id === procId ? { ...p, recipeIngredients: p.recipeIngredients.filter(i => i.id !== ingId) } : p
    ));
  const updateIngredient = (procId: string, ingId: string, patch: Partial<RecipeIngredient>) =>
    setProcesses(prev => prev.map(p =>
      p.id === procId ? { ...p, recipeIngredients: p.recipeIngredients.map(i => i.id === ingId ? { ...i, ...patch } : i) } : p
    ));

  const handleProcessTypeChange = (id: string, processType: ProcessNameOption) => {
    const proc = processes.find(p => p.id === id);
    if (!proc) return;
    const wasBlending = isBlendingProcess(proc);
    const isBlending  = processType === "Blending/Batching";
    const patch: Partial<CoPackingProcess> = {
      processType,
      name: processType === "Custom" ? (isProcessNameOption(proc.name) ? "" : proc.name) : processType,
      batchSizeUnit: "g",
      processSpeedUnit: processType === "Blending/Batching" ? "g / min" : proc.processSpeedUnit,
      quantityUnit: "g",
      isAutoUnits: true,
    };
    if (isBlending && !wasBlending && proc.recipeIngredients.length === 0) {
      patch.recipeIngredients = [defaultIngredient(), defaultIngredient()];
    }
    update(id, patch);
  };

  const handleCustomNameChange = (id: string, name: string) => {
    update(id, { processType: "Custom", name });
  };

  const processQuantityDisplayValue = (proc: CoPackingProcess) => {
    const unit = proc.quantityUnit ?? "g";
    if (unit === "units") return unitWeightG > 0 ? proc.units / unitWeightG : proc.units;
    return fromGrams(proc.units, unit);
  };

  const processQuantityToGrams = (value: number, unit: string) => {
    if (unit === "units") return unitWeightG > 0 ? value * unitWeightG : value;
    return toGrams(value, unit);
  };

  const handleQuantityChange = (proc: CoPackingProcess, value: number) => {
    update(proc.id, { units: processQuantityToGrams(value, proc.quantityUnit ?? "g"), quantityStoredAs: "grams" });
  };

  const handleQuantityUnitChange = (proc: CoPackingProcess, newUnit: string) => {
    update(proc.id, { quantityUnit: newUnit, quantityStoredAs: "grams" });
  };

  const handleProcessSpeedUnitChange = (proc: CoPackingProcess, newUnit: string) => {
    update(proc.id, {
      processSpeedUnit: newUnit,
      processSpeedValue: convertProcessSpeedValue(proc.processSpeedValue, proc.processSpeedUnit, newUnit),
    });
  };


  const [collapsedCols,    setCollapsedCols]    = useState<Record<string, boolean>>({});
  const [recipeOpen,       setRecipeOpen]       = useState<Record<string, boolean>>({});
  const [gramsInfoProcId, setGramsInfoProcId] = useState<string | null>(null);
  const gramsInfoBtnRefs = useRef<Record<string, { current: HTMLButtonElement | null }>>({});
  const recipeBtnRefs = useRef<Record<string, { current: HTMLButtonElement | null }>>({});
  const getGramsInfoBtnRef = (id: string) => {
    if (!gramsInfoBtnRefs.current[id]) gramsInfoBtnRefs.current[id] = { current: null };
    return gramsInfoBtnRefs.current[id];
  };
  const getRecipeBtnRef = (id: string) => {
    if (!recipeBtnRefs.current[id]) recipeBtnRefs.current[id] = { current: null };
    return recipeBtnRefs.current[id];
  };

  useEffect(() => {
    if (!openRecipeRequest) return;
    const blending = processes.find(isBlendingProcess);
    if (!blending) return;
    setSectionOpen(true);
    setRecipeOpen(prev => ({ ...prev, [blending.id]: true }));
  }, [openRecipeRequest, processes]);

  const toggleCol = (id: string) =>
    setCollapsedCols(prev => ({ ...prev, [id]: !prev[id] }));

  const formatNumber = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const formatMoney = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  const columnWidths = processes.map(proc => collapsedCols[proc.id] ? 64 : 340);
  const workspaceWidth = columnWidths.reduce((total, width) => total + width, 0) + Math.max(0, processes.length - 1) * 12;

  return (
    <div id="section-processes" className="max-w-6xl w-full flex-1 min-w-0 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">

      {/* â"€â"€ Section header â"€â"€ */}
      <MainSectionHeader title="Production" open={sectionOpen && !notRequired["section-processes"]} onToggle={() => setSectionOpen(o => !o)} actions={<>
          <button type="button" onClick={addProcess}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[0.68rem] font-semibold text-[#e8473f] border border-[#e8473f]/40 rounded-md hover:bg-red-50 hover:border-[#e8473f]/70 transition-colors">
            <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="8" y1="2" x2="8" y2="14"/><line x1="2" y1="8" x2="14" y2="8"/></svg>
            Add Process
          </button>
          <RequiredToggle sectionId="section-processes" />
      </>} />

      {sectionOpen && !notRequired["section-processes"] && (
        <div className="space-y-4 p-4" aria-label="Production process workspace">
          <div className="flex items-end justify-between gap-3"><div><h3 className="text-xs font-semibold text-zinc-950">Production journey</h3><p className="mt-1 text-[0.65rem] text-zinc-500">One column per process, in production order. Settings and results stay with their process.</p></div><span className="shrink-0 text-[0.62rem] text-zinc-500">{processes.length} {processes.length === 1 ? "process" : "processes"}</span></div>
          {processes.length === 0 ? <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-6 py-8 text-center"><p className="text-sm font-semibold text-zinc-800">Build your production journey</p><p className="mt-1 text-xs text-zinc-500">Add blending, filling, or a custom process to get started.</p><button type="button" onClick={addProcess} className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#e8473f] px-4 py-2 text-xs font-semibold text-white"><Plus size={14} />Add first process</button></div> : <HorizontalScrollArea label="Production process columns">
            <div className="grid items-start gap-3" style={{ width: workspaceWidth, minWidth: "100%", gridTemplateColumns: columnWidths.map(width => width === 64 ? "64px" : "minmax(340px, 1fr)").join(" ") }}>
              {processes.map((proc, index) => {
                const stats = deriveStats(proc, index);
                const name = displayProcessName(proc, `Process ${index + 1}`);
                const totalWeightG = stats.totalQty;
                const unitsRequired = unitWeightG > 0 ? totalWeightG / unitWeightG : 0;
                const laborHours = calculateProcessLaborHours(proc, totalWeightG, unitWeightG);
                const baselineCost = calculateProcessLaborHours(proc, proc.units, unitWeightG) * proc.laborRate;
                const totalMinutes = stats.calcHrs * 60;
                const collapsed = collapsedCols[proc.id];
                return <section key={proc.id} aria-label={`Process ${index + 1}: ${name}`} data-production-process-id={proc.id} className="min-w-0 self-start overflow-hidden rounded-lg border border-zinc-200 bg-white">
                  <div className="border-b border-zinc-100 bg-zinc-50/70 px-4 py-3">
                    {collapsed ? <button type="button" aria-label={`Expand process ${index + 1}`} aria-expanded={false} onClick={() => toggleCol(proc.id)} className="flex w-full flex-col items-center gap-3 text-zinc-700"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#e8473f] text-xs font-bold text-white">{index + 1}</span><ChevronDown size={13} /><span className="text-xs font-semibold" style={{ writingMode: "vertical-rl" }}>{name}</span></button> : <><div className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#e8473f] text-xs font-bold text-white">{index + 1}</span><h3 className="min-w-0 flex-1 break-words text-sm font-semibold text-zinc-950">{name}</h3><button type="button" aria-label={`Collapse process ${index + 1}`} aria-expanded={true} onClick={() => toggleCol(proc.id)} className="rounded p-1 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800"><ChevronUp size={14} /></button>{processes.length > 1 && <button type="button" aria-label={`Remove process ${index + 1}`} onClick={() => removeProcess(proc.id)} className="rounded p-1 text-zinc-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={14} /></button>}</div><p className="mt-2 text-[0.58rem] text-zinc-500">Step {index + 1} &middot; Production</p></>}
                  </div>
                  {!collapsed && <div className="space-y-4 p-4">
                    <ProcessField title="Process type"><select value={getProcessType(proc)} onChange={event => handleProcessTypeChange(proc.id, event.target.value as ProcessNameOption)} className={processInput}><option value="" disabled>Select process</option>{PROCESS_NAME_OPTIONS.map(option => <option key={option}>{option}</option>)}</select></ProcessField>
                    {getProcessType(proc) === "Custom" && <ProcessField title="Process name"><input value={isProcessNameOption(proc.name) ? "" : proc.name} onChange={event => handleCustomNameChange(proc.id, event.target.value)} placeholder="Describe the physical action" className={processInput} /></ProcessField>}
                    <div className="space-y-3 rounded-md border border-zinc-200 p-3">
                      <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-zinc-900">Quantity and throughput</p><button type="button" ref={el => { getGramsInfoBtnRef(proc.id).current = el; }} onClick={() => setGramsInfoProcId(openId => openId === proc.id ? null : proc.id)} aria-label="Show weight to units conversion" className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"><Info size={14} /></button></div>
                      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2"><ProcessNumber title="Quantity" value={roundForDisplay(processQuantityDisplayValue(proc))} onChange={value => handleQuantityChange(proc, value)} /><ProcessField title="Quantity unit"><select value={proc.quantityUnit ?? "g"} onChange={event => handleQuantityUnitChange(proc, event.target.value)} className={processInput}>{PROCESS_QUANTITY_UNITS.map(unit => <option key={unit}>{unit}</option>)}</select></ProcessField></div>
                      <ProcessNumber title="Overage rate" value={proc.overageRate} onChange={value => update(proc.id, { overageRate: value })} type="percent" unit="%" />
                      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2"><div><p className="mb-1 text-[0.65rem] font-medium text-zinc-600">Batch weight</p><div className="flex h-9 items-center rounded-md border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold tabular-nums text-zinc-800">{formatBatchSize(proc, unitWeightG) || "0"}</div></div><ProcessField title="Batch weight unit"><select value={proc.batchSizeUnit} onChange={event => update(proc.id, { batchSizeUnit: event.target.value })} className={processInput}>{BATCH_SIZE_UNITS.map(unit => <option key={unit}>{unit}</option>)}</select></ProcessField></div>
                      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2"><ProcessField title="Process speed"><input type="number" min={0} step={0.01} value={proc.processSpeedValue || ""} onChange={event => update(proc.id, { processSpeedValue: parseFloat(event.target.value) || 0 })} placeholder="0" className={processInput} /></ProcessField><ProcessField title="Speed unit"><select value={proc.processSpeedUnit} onChange={event => handleProcessSpeedUnitChange(proc, event.target.value)} className={`${processInput} px-2`}><optgroup label="Throughput">{SPEED_UNITS_THROUGHPUT.map(unit => <option key={unit}>{unit}</option>)}</optgroup><optgroup label="Cycle time">{SPEED_UNITS_CYCLE.map(unit => <option key={unit}>{unit}</option>)}</optgroup></select></ProcessField></div>
                      <div className="grid grid-cols-2 gap-3"><ProcessNumber title="Operators" value={proc.numStaff} onChange={value => update(proc.id, { numStaff: value })} type="integer" /><ProcessNumber title="Machines" value={proc.numMachines ?? 1} onChange={value => update(proc.id, { numMachines: value })} type="integer" /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 rounded-md bg-blue-50/50 p-3">{[["Required quantity", `${formatNumber(totalWeightG)} g`], ["Standard labor", `${formatNumber(laborHours)} hrs`], ["Labor cost", formatMoney(stats.laborOur)], ["Elapsed time", `${formatNumber(stats.calcHrs)} hrs`]].map(([title, value]) => <div key={title}><p className="text-[0.58rem] text-zinc-500">{title}</p><p className="mt-1 text-xs font-semibold tabular-nums text-zinc-900">{value}</p></div>)}</div>
                    <ProcessDisclosure title="Labor and schedule"><div className="space-y-3"><ProcessNumber title="Labor rate" value={proc.laborRate} onChange={value => update(proc.id, { laborRate: value })} type="dollar" unit="/hr" /><ProcessNumber title="Efficiency buffer" value={proc.efficiencyBuffer} onChange={value => update(proc.id, { efficiencyBuffer: value })} type="percent" unit="%" /><ProcessNumber title="Hours per shift" value={proc.hrsPerShift} onChange={value => update(proc.id, { hrsPerShift: value })} /><ProcessNumber title="Working days per week" value={proc.workingDays} onChange={value => update(proc.id, { workingDays: value })} type="integer" /><ProcessNumber title="Minimum labor hours" value={proc.minLaborHrs} onChange={value => update(proc.id, { minLaborHrs: value })} unit="hrs" />{stats.minApplied && <p className="text-[0.6rem] text-zinc-500">Minimum labor hours apply to this process.</p>}</div></ProcessDisclosure>
                    
                    <ProcessDisclosure title="Calculation details"><dl className="space-y-2 text-[0.65rem]">{[["Weight required (g)", formatNumber(totalWeightG)], ["Units equivalent", formatNumber(unitsRequired)], ["Units per minute", formatNumber(totalMinutes > 0 ? unitsRequired / totalMinutes : 0)], ["Units per hour", formatNumber(stats.calcHrs > 0 ? unitsRequired / stats.calcHrs : 0)], ["Labor hours (1 operator / 1 machine)", formatNumber(laborHours)], ["Elapsed hours required", formatNumber(stats.calcHrs)], ["Total minutes required", formatNumber(totalMinutes)], ["Cost per minute", formatMoney(totalMinutes > 0 ? stats.laborOur / totalMinutes : 0)], ["Cost per hour", formatMoney(stats.calcHrs > 0 ? stats.laborOur / stats.calcHrs : 0)], ["Baseline project cost", formatMoney(baselineCost)], ["Total labor cost", formatMoney(stats.laborOur)], ["Cost per unit", formatMoney(unitsRequired > 0 ? stats.laborOur / unitsRequired : 0)]].map(([title, value]) => <div key={title} className="flex justify-between gap-3 border-b border-zinc-100 py-1.5"><dt className="text-zinc-500">{title}</dt><dd className="shrink-0 font-semibold tabular-nums text-zinc-900">{value}</dd></div>)}</dl></ProcessDisclosure>
                    {isBlendingProcess(proc) && <div className="rounded-lg border border-zinc-200 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-zinc-900">Recipe composition</p><button type="button" ref={el => { getRecipeBtnRef(proc.id).current = el; }} onClick={() => setRecipeOpen(prev => ({ ...prev, [proc.id]: !prev[proc.id] }))} aria-expanded={!!recipeOpen[proc.id]} className="rounded-md border border-[#e8473f]/30 px-2 py-1 text-[0.65rem] font-semibold text-[#e8473f] hover:bg-red-50">Edit recipe</button></div><p className="mt-2 text-[0.62rem] text-zinc-500">{proc.recipeIngredients.length} ingredients &middot; {formatNumber(proc.recipeIngredients.reduce((sum, ingredient) => sum + ingredient.percentage, 0))}% total</p></div>}
                  </div>}
                </section>;
              })}
            </div>
          </HorizontalScrollArea>}
        </div>
      )}

      {/* â"€â"€ Recipe popovers - one per blending process â"€â"€ */}
      {processes.filter(p => isBlendingProcess(p) && recipeOpen[p.id]).map(proc => (
        <RecipePopover key={proc.id} proc={proc}
          anchorRef={recipeAnchorRef?.current ? recipeAnchorRef : getRecipeBtnRef(proc.id)}
          onClose={() => setRecipeOpen(o => ({ ...o, [proc.id]: false }))}
          addIngredient={addIngredient}
          removeIngredient={removeIngredient}
          updateIngredient={updateIngredient}
        />
      ))}
      {gramsInfoProcId && (
        <GramsInfoPopover
          processes={processes.filter(p => p.id === gramsInfoProcId)}
          unitWeightG={unitWeightG}
          unitWeightLabel={unitWeightLabel}
          anchorRef={getGramsInfoBtnRef(gramsInfoProcId)}
          onClose={() => setGramsInfoProcId(null)}
        />
      )}
    </div>
  );
}
