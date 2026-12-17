import CostStatusField from "@/components/project/CostStatusField";
import {SelectInput} from "@/components/design-system/controls";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {useWorksheetPopoverPosition} from "@/components/design-system/useWorksheetPopoverPosition";
import {WorksheetTable,TextInput} from "@/components/design-system/controls";
import InputHelp from "@/components/InputHelp";
import { processInputHelp } from "@/lib/inputHelp";
import MainSectionHeader from "@/components/MainSectionHeader";
import HorizontalScrollArea from "@/components/HorizontalScrollArea";
import type { CurrencyInputType } from "@/components/ui/CurrencyInput";
import { useState, useEffect, useRef, useId } from "react";
import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Info, Trash2, Plus } from "lucide-react";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { CoPackingProcess } from "@/lib/types";
import { uid as _uid } from "@/lib/uid";
import { RequiredToggle, useSectionRequired } from "@/lib/SectionRequiredContext";
import { useProject } from "@/lib/ProjectContext";
import { qtyWithOverage } from "@/lib/quantityMath";
import { productionQuantityBasis, synchronizeProcessQuantities } from "@/lib/processQuantities";
import {
  calculateProcessElapsedHours,
  calculateProcessHours,
  calculateProcessLaborHours,
} from "@/lib/coPackingCalculations";
import {
  convertProcessSpeedValue,
  fromGrams,
  PROCESS_SPEED_WEIGHT_UNITS,
  toGrams,
  WEIGHT_FACTORS_TO_GRAMS,
  WEIGHT_INPUT_UNITS,
} from "@/lib/weightUnits";
const uid = () => String(_uid());

// ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ Collapse context + Col helper ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬
const processInput = "h-9 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10";

function ProcessNumber({ title, value, onChange, type = "rate", unit }: { title: string; value: number; onChange: (value: number) => void; type?: CurrencyInputType; unit?: string }) {
  return <div className="flex min-w-0 items-center gap-1.5"><label className="relative block min-w-0 flex-1"><span className="sr-only">{title}</span><CurrencyInput type={type} value={value} onChange={onChange} min={0} max={type === "rate" ? Number.MAX_SAFE_INTEGER : undefined} className={processInput} /></label>{unit && type !== "percent" && <span className="shrink-0 text-[0.62rem] text-zinc-500">{unit}</span>}</div>;
}

// Quantity has no rate-field ceiling or edit-time decimal rounding.
function ProcessQuantity({value,onChange}:{value:number;onChange:(value:number)=>void}) {
  const [editing,setEditing]=useState(false),[draft,setDraft]=useState('');
  const inputRef=useRef<HTMLInputElement>(null);
  return <label className="relative block min-w-0"><span className="sr-only">Quantity</span><TextInput ref={inputRef} type="text" inputMode="decimal" className={processInput}
    value={editing?draft:String(value)}
    onFocus={()=>{setEditing(true);setDraft(String(value));requestAnimationFrame(()=>inputRef.current?.select());}}
    onChange={event=>{const raw=event.target.value;setDraft(raw);const parsed=Number(raw.replace(/,/g,''));if(raw.trim()!==''&&Number.isFinite(parsed)&&parsed>=0)onChange(parsed);}}
    onBlur={()=>{setEditing(false);if(draft.trim()==='')onChange(0);}}
    onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}} /></label>;
}

// ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ Unit conversion to grams ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬
const TO_GRAMS: Record<string, number> = {
  g: 1, kg: 1000, oz: 28.3495, lbs: 453.592, lb: 453.592, "fl oz": 29.5735, L: 1000, mL: 1, units: 1, batches: 1,
};
Object.assign(TO_GRAMS, WEIGHT_FACTORS_TO_GRAMS);
void ((grams: number, toUnit: string) => grams / (TO_GRAMS[toUnit] ?? 1)); // convertFromGrams - kept for future use

// ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ Speed UOM options ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬
const SPEED_UNITS_THROUGHPUT = ["units / min", "units / hr", ...PROCESS_SPEED_WEIGHT_UNITS, "batches / hr"];
const SPEED_UNITS_CYCLE      = ["min / unit", "min / batch", "hrs / batch"];
const PROCESS_QUANTITY_UNITS = ["units", ...WEIGHT_INPUT_UNITS] as const;
const BATCH_SIZE_UNITS       = ["units", "g", "kg", "oz", "lbs", "L", "mL"];
const PROCESS_NAME_OPTIONS   = ["Blending/Batching", "Filling", "Custom"] as const;
type ProcessNameOption = typeof PROCESS_NAME_OPTIONS[number];

const isProcessNameOption = (value: string): value is ProcessNameOption =>
  PROCESS_NAME_OPTIONS.includes(value as ProcessNameOption);
const getProcessType = (proc: CoPackingProcess): ProcessNameOption | "" =>
  proc.processType ?? (isProcessNameOption(proc.name) ? proc.name : proc.name ? "Custom" : "");
const displayProcessName = (proc: CoPackingProcess, fallback: string) =>
  proc.name || getProcessType(proc) || fallback;

function formatBatchSize(proc: CoPackingProcess, unitWeightG: number): string {
  const overageQty = qtyWithOverage(proc.units, proc.overageRate);
  if (overageQty <= 0) return "";

  const grams = overageQty;
  const converted = proc.batchSizeUnit === "units"
    ? (unitWeightG > 0 ? grams / unitWeightG : grams)
    : grams / (TO_GRAMS[proc.batchSizeUnit] ?? 1);
  return converted.toLocaleString("en-US", { maximumFractionDigits: converted >= 100 ? 0 : 3 });
}

function GramsInfoPopover({ processes, unitWeightG, unitWeightLabel, anchorRef, onClose }: {
  processes: CoPackingProcess[];
  unitWeightG: number;
  unitWeightLabel: string;
  anchorRef: { current: HTMLButtonElement | null };
  onClose: () => void;
}) {
  const popRef = useRef<HTMLDivElement>(null);
  const pos = useWorksheetPopoverPosition(anchorRef,popRef,320);
  const fmtN = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const fmtN2 = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });



  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node) &&
          anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")onClose();};
    document.addEventListener("keydown",escape);
    document.addEventListener("mousedown", handler);
    return () => {document.removeEventListener("mousedown", handler);document.removeEventListener("keydown",escape);};
  }, [onClose, anchorRef]);

  return createPortal(
    <div ref={popRef} role="dialog" aria-label="Weight to units conversion" data-worksheet-popover
      style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 9999, maxHeight: "calc(100dvh - 16px)", overflowY: "auto", width: 320, maxWidth: "calc(100vw - 16px)" }}
      className="bg-white border border-gray-200 rounded-xl shadow-xl shadow-gray-200/80 overflow-x-auto">
      <div className="flex items-center justify-between px-3 py-2 bg-zinc-100 border-b border-zinc-100">
        <span className="text-[0.65rem] font-bold text-zinc-600 ">Grams to Units</span>
        <button type="button" aria-label="Close calculation details" onClick={onClose} className="text-zinc-600 hover:text-zinc-800 text-lg leading-none">x</button>
      </div>
      <div className="px-3 py-2 bg-zinc-100/40 border-b border-zinc-100 text-[0.6rem] text-zinc-600">
        Unit size per ea: <span className="font-bold">{unitWeightG > 0 ? `${fmtN2(unitWeightG)} g` : "-"}</span>
        <span className="text-zinc-500 ml-1">({unitWeightLabel})</span>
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
                <span className="font-semibold text-zinc-900 tabular-nums"><TextMorph>{proc.units > 0 ? `${fmtN(proc.units)} g` : "-"}</TextMorph></span>
                <span className="text-zinc-500">Formula</span>
                <span className="font-semibold text-zinc-900 tabular-nums">grams / g/ea</span>
                <span className="text-zinc-500">Raw-material equiv. units</span>
                <span className="font-bold text-zinc-600 tabular-nums"><TextMorph>{units > 0 ? fmtN(units) : "-"}</TextMorph></span>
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
    includedInPdf:       true,
    showOperationsInPdf: false,
    pdfLabel:            "",
  };
}

interface Props {
  processes:    CoPackingProcess[];
  setProcesses: React.Dispatch<React.SetStateAction<CoPackingProcess[]>>;
}

export default function CoPackingProcesses({ processes, setProcesses }: Props) {
  const [sectionOpen, setSectionOpen] = useState(true);
  const { notRequired } = useSectionRequired();
  const { packagingLevels, formData } = useProject();

  const quantityBasis=productionQuantityBasis(formData,packagingLevels);
  const {unitWeightG}=quantityBasis;
  const unitWeightLabel = `${formData.unitWeight || "0"} ${formData.unitWeightUnit ?? "g"}`;
  // Include quantities/order in the dependency so manual upstream edits also reach
  // downstream automatic processes. Stable rows retain their identity.
  const quantitySignature=processes.map(p=>`${p.id}:${p.units}:${p.overageRate}:${p.isAutoUnits}:${p.quantityStoredAs}:${p.quantityUnit}`).join('|');
  useEffect(()=>{
    setProcesses(previous=>synchronizeProcessQuantities(previous,quantityBasis));
  },[quantityBasis.baseGrams,quantityBasis.unitWeightG,quantityBasis.finishedUnits,quantitySignature,setProcesses]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: string, patch: Partial<CoPackingProcess>) =>
    setProcesses(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p));

  const addProcess = () => {
    const proc = defaultCoPackingProcess();
    proc.overageRate = processes.length === 0 ? 15 : 10;
    setProcesses(prev=>synchronizeProcessQuantities([...prev,proc],quantityBasis));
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

  const handleProcessTypeChange = (id: string, processType: ProcessNameOption) => {
    const proc = processes.find(p => p.id === id);
    if (!proc) return;
    const patch: Partial<CoPackingProcess> = {
      processType,
      name: processType === "Custom" ? (isProcessNameOption(proc.name) ? "" : proc.name) : processType,
      processSpeedUnit: processType === "Blending/Batching" ? "g / min" : proc.processSpeedUnit,
    };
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
    update(proc.id, { units: processQuantityToGrams(value, proc.quantityUnit ?? "g"), quantityStoredAs: "grams", isAutoUnits: false });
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
  const [laborOpen, setLaborOpen] = useState(false);
  const [calculationsOpen, setCalculationsOpen] = useState(false);
  const matrixId = useId();
  const [gramsInfoProcId, setGramsInfoProcId] = useState<string | null>(null);
  const gramsInfoBtnRefs = useRef<Record<string, { current: HTMLButtonElement | null }>>({});
  const getGramsInfoBtnRef = (id: string) => {
    if (!gramsInfoBtnRefs.current[id]) gramsInfoBtnRefs.current[id] = { current: null };
    return gramsInfoBtnRefs.current[id];
  };
  const toggleCol = (id: string) =>
    setCollapsedCols(prev => ({ ...prev, [id]: !prev[id] }));

  const formatNumber = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const formatMoney = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  const columnWidths = processes.map(proc => collapsedCols[proc.id] ? 64 : 260);
  const matrixWidth = 136 + columnWidths.reduce((total, width) => total + width, 0);
  const moveProcess = (index: number, direction: -1 | 1) => setProcesses(previous => {
    const target = index + direction;
    if (target < 0 || target >= previous.length) return previous;
    const next = [...previous];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
  const labelCell = "sticky left-0 z-10 border-b border-r border-zinc-200 px-3 py-2 text-left text-[0.58rem] font-semibold ";
  const row = (title: string, render: (proc: CoPackingProcess, index: number) => React.ReactNode, editable = false) => (
    <tr key={title}>
      <th scope="row" className={`${labelCell} ${editable ? "bg-red-50 text-[#e8473f]" : "bg-zinc-50 text-zinc-500"}`} aria-label={title}><span className="flex items-center justify-between gap-1"><span>{title}</span>{editable && <InputHelp label={title}>{processInputHelp[title]}</InputHelp>}</span></th>
      {processes.map((proc, index) => <td key={proc.id} data-process-cell-id={proc.id} className={`border-b border-r border-zinc-200 p-2 align-middle last:border-r-0 ${collapsedCols[proc.id] ? "bg-zinc-50" : "bg-white"}`}>{!collapsedCols[proc.id] && render(proc, index)}</td>)}
    </tr>
  );
  const computed = (value: string) => <span className="block px-3 py-2 text-xs font-semibold tabular-nums text-zinc-900"><TextMorph>{value}</TextMorph></span>;
  const group = (title: string, open: boolean, toggle: () => void, id: string) => <tr><th colSpan={processes.length + 1} className="border-b border-zinc-200 bg-zinc-100 p-0"><button type="button" aria-expanded={open} aria-controls={`${matrixId}-${id}`} onClick={toggle} className="flex w-full items-center gap-2 px-3 py-3 text-left text-[0.65rem] font-semibold text-zinc-700">{open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}{title}</button></th></tr>;


  return (
    <div id="section-processes" className="max-w-6xl w-full flex-1 min-w-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">

      {/* ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ Section header ÃƒÂ¢"Ã¢â€šÂ¬ÃƒÂ¢"Ã¢â€šÂ¬ */}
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
            <WorksheetTable aria-label="Production process matrix" className="table-fixed border-collapse text-xs" style={{ width: matrixWidth, minWidth: "100%" }}>
              <colgroup><col style={{ width: 136 }} />{processes.map((proc, index) => <col key={proc.id} style={{ width: columnWidths[index] }} />)}</colgroup>
              <thead><tr>
                <th scope="col" className="sticky left-0 z-20 border-b-2 border-r border-zinc-300 bg-zinc-100 px-3 py-2 text-left text-[0.58rem] font-bold  text-zinc-600">Process Field</th>
                {processes.map((proc, index) => <th scope="col" key={proc.id} data-production-process-id={proc.id} className="border-b-2 border-r border-zinc-300 bg-zinc-100 p-2 text-left text-zinc-900 last:border-r-0">
                  {collapsedCols[proc.id] ? <button type="button" aria-label={`Expand process ${index + 1}`} aria-expanded={false} onClick={() => toggleCol(proc.id)} className="flex w-full flex-col items-center gap-3 py-2"><span className="flex h-6 w-6 items-center justify-center rounded bg-zinc-200 text-zinc-700 text-[0.65rem] font-bold">{index + 1}</span><ChevronRight size={13} /><span className="text-[0.65rem] font-semibold" style={{ writingMode: "vertical-rl" }}>{displayProcessName(proc, `Process ${index + 1}`)}</span></button> : <>
                    <div className="flex min-w-0 items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-zinc-200 text-zinc-700 text-[0.65rem] font-bold">{index + 1}</span><h3 className="min-w-0 flex-1 truncate text-[0.68rem] font-semibold" title={displayProcessName(proc, `Process ${index + 1}`)}>{displayProcessName(proc, `Process ${index + 1}`)}</h3><div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" aria-label={`Move process ${index + 1} left`} disabled={index === 0} onClick={() => moveProcess(index, -1)} className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 disabled:opacity-25"><ChevronLeft size={12} /></button>
                      <button type="button" aria-label={`Move process ${index + 1} right`} disabled={index === processes.length - 1} onClick={() => moveProcess(index, 1)} className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 disabled:opacity-25"><ChevronRight size={12} /></button>
                      <button type="button" aria-label={`Collapse process ${index + 1}`} aria-expanded={true} onClick={() => toggleCol(proc.id)} className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900"><ChevronUp size={12} /></button>
                      {processes.length > 1 && <button type="button" aria-label={`Remove process ${index + 1}`} onClick={() => removeProcess(proc.id)} className="flex h-6 w-6 items-center justify-center rounded text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 size={11} /></button>}
                    </div></div><p className="mt-1 text-[0.55rem] font-medium text-zinc-400">Step {index + 1} of {processes.length}</p>
                  </>}
                </th>)}
              </tr></thead>
              <tbody>
                {row("Process type", proc => <SelectInput aria-label="Process type" value={getProcessType(proc)} onChange={event => handleProcessTypeChange(proc.id, event.target.value as ProcessNameOption)} className={`worksheet-select h-[34px] ${(processInput)}`}><option value="" disabled>Select process</option>{PROCESS_NAME_OPTIONS.map(option => <option key={option}>{option}</option>)}</SelectInput>, true)}
                {processes.some(proc => getProcessType(proc) === "Custom") && row("Process name", proc => getProcessType(proc) === "Custom" ? <TextInput aria-label="Process name" value={isProcessNameOption(proc.name) ? "" : proc.name} onChange={event => handleCustomNameChange(proc.id, event.target.value)} placeholder="Describe the physical action" className={processInput} /> : <span className="px-2 text-zinc-500">{proc.name || "-"}</span>, true)}
                {row("Quantity", (proc,index) => <div className="space-y-1.5"><div className="flex min-w-0 items-center gap-1.5"><div className="min-w-0 flex-1"><ProcessQuantity value={processQuantityDisplayValue(proc)} onChange={value => handleQuantityChange(proc, value)} /></div><SelectInput aria-label="Quantity unit" value={proc.quantityUnit ?? "g"} onChange={event => handleQuantityUnitChange(proc, event.target.value)} className={`worksheet-select h-[34px] ${(`${processInput.replace("w-full", "w-20")} shrink-0 px-2`)}`}>{PROCESS_QUANTITY_UNITS.map(unit => <option key={unit}>{unit}</option>)}</SelectInput><button type="button" ref={el => { getGramsInfoBtnRef(proc.id).current = el; }} onClick={() => setGramsInfoProcId(openId => openId === proc.id ? null : proc.id)} aria-label="Show weight to units conversion" className="shrink-0 rounded p-1 text-zinc-400 hover:text-zinc-700"><Info size={13} /></button></div><div className="flex items-center justify-between gap-2 text-[0.6rem] text-zinc-500"><span>{proc.isAutoUnits===false?'Manual quantity':'Automatic quantity'}</span>{proc.isAutoUnits===false&&<button type="button" aria-label={`Use automatic quantity for process ${index+1}`} onClick={()=>update(proc.id,{isAutoUnits:true})} className="font-semibold text-blue-700 underline">Use automatic</button>}</div></div>, true)}
                {row("Overage rate", proc => <ProcessNumber title="Overage rate" value={proc.overageRate} onChange={value => update(proc.id, { overageRate: value })} type="percent" />, true)}
                {row("Batch weight", proc => <div className="flex min-w-0 items-center gap-1.5"><div className="min-w-0 flex-1">{computed(formatBatchSize(proc, unitWeightG) || "0")}</div><SelectInput aria-label="Batch weight unit" value={proc.batchSizeUnit} onChange={event => update(proc.id, { batchSizeUnit: event.target.value })} className={`worksheet-select h-[34px] ${(`${processInput.replace("w-full", "w-20")} shrink-0 px-2`)}`}>{BATCH_SIZE_UNITS.map(unit => <option key={unit}>{unit}</option>)}</SelectInput></div>, true)}
                {row("Process speed", proc => <div className="flex min-w-0 items-center gap-1.5"><TextInput aria-label="Process speed" type="number" min={0} step={0.01} value={proc.processSpeedValue || ""} onChange={event => update(proc.id, { processSpeedValue: parseFloat(event.target.value) || 0 })} placeholder="0" className={processInput} /><SelectInput aria-label="Speed unit" value={proc.processSpeedUnit} onChange={event => handleProcessSpeedUnitChange(proc, event.target.value)} className={`worksheet-select h-[34px] ${(`${processInput.replace("w-full", "w-28")} shrink-0 px-2`)}`}><optgroup label="Throughput">{SPEED_UNITS_THROUGHPUT.map(unit => <option key={unit}>{unit}</option>)}</optgroup><optgroup label="Cycle time">{SPEED_UNITS_CYCLE.map(unit => <option key={unit}>{unit}</option>)}</optgroup></SelectInput></div>, true)}
                {row("Operators", proc => <ProcessNumber title="Operators" value={proc.numStaff} onChange={value => update(proc.id, { numStaff: value })} type="integer" />, true)}
                {row("Machines", proc => <ProcessNumber title="Machines" value={proc.numMachines ?? 1} onChange={value => update(proc.id, { numMachines: value })} type="integer" />, true)}
                {row("Required quantity", (proc, index) => computed(`${formatNumber(deriveStats(proc, index).totalQty)} g`))}
                {row("Standard labor", (proc, index) => computed(`${formatNumber(calculateProcessLaborHours(proc, deriveStats(proc, index).totalQty, unitWeightG))} hrs`))}
                {row("Labor cost", (proc, index) => <div className="block px-2 py-1 text-xs font-semibold tabular-nums text-zinc-950"><TextMorph>{formatMoney(deriveStats(proc, index).laborOur)}</TextMorph></div>)}
                {row("Elapsed hours", (proc, index) => computed(`${formatNumber(deriveStats(proc, index).calcHrs)} hrs`))}
              </tbody>
              <tbody>
                {group("Labor and schedule", laborOpen, () => setLaborOpen(value => !value), "labor")}
              </tbody>
              {laborOpen && <tbody id={`${matrixId}-labor`}>
                {row("Labor rate", proc => <CostStatusField costId={`production:${proc.id}`} label={`${proc.name||"Production process"} labor rate`}><ProcessNumber title="Labor rate" value={proc.laborRate} onChange={value => update(proc.id, { laborRate: value })} type="dollar" unit="/hr" /></CostStatusField>, true)}
                {row("Efficiency buffer", proc => <ProcessNumber title="Efficiency buffer" value={proc.efficiencyBuffer} onChange={value => update(proc.id, { efficiencyBuffer: value })} type="percent" />, true)}
                {row("Hours per shift", proc => <ProcessNumber title="Hours per shift" value={proc.hrsPerShift} onChange={value => update(proc.id, { hrsPerShift: value })} />, true)}
                {row("Working days per week", proc => <ProcessNumber title="Working days per week" value={proc.workingDays} onChange={value => update(proc.id, { workingDays: value })} type="integer" />, true)}
                {row("Minimum labor hours", proc => <ProcessNumber title="Minimum labor hours" value={proc.minLaborHrs} onChange={value => update(proc.id, { minLaborHrs: value })} unit="hrs" />, true)}
              </tbody>}
              <tbody>{group("Calculation details", calculationsOpen, () => setCalculationsOpen(value => !value), "calculations")}</tbody>
              {calculationsOpen && <tbody id={`${matrixId}-calculations`}>
                {row("Weight required (g)", (proc, index) => computed(formatNumber(deriveStats(proc, index).totalQty)))}
                {row("Units equivalent", (proc, index) => computed(formatNumber(unitWeightG > 0 ? deriveStats(proc, index).totalQty / unitWeightG : 0)))}
                {row("Units per minute", (proc, index) => { const stats = deriveStats(proc, index); return computed(formatNumber(stats.calcHrs > 0 && unitWeightG > 0 ? stats.totalQty / unitWeightG / (stats.calcHrs * 60) : 0)); })}
                {row("Units per hour", (proc, index) => { const stats = deriveStats(proc, index); return computed(formatNumber(stats.calcHrs > 0 && unitWeightG > 0 ? stats.totalQty / unitWeightG / stats.calcHrs : 0)); })}
                {row("Total minutes required", (proc, index) => computed(formatNumber(deriveStats(proc, index).calcHrs * 60)))}
                {row("Baseline project cost", proc => computed(formatMoney(calculateProcessLaborHours(proc, proc.units, unitWeightG) * proc.laborRate)))}
                {row("Cost per minute", (proc, index) => { const stats = deriveStats(proc, index); return computed(formatMoney(stats.calcHrs > 0 ? stats.laborOur / (stats.calcHrs * 60) : 0)); })}
                {row("Cost per hour", (proc, index) => { const stats = deriveStats(proc, index); return computed(formatMoney(stats.calcHrs > 0 ? stats.laborOur / stats.calcHrs : 0)); })}
                {row("Cost per unit", (proc, index) => { const stats = deriveStats(proc, index); const units = unitWeightG > 0 ? stats.totalQty / unitWeightG : 0; return computed(formatMoney(units > 0 ? stats.laborOur / units : 0)); })}
              </tbody>}
            </WorksheetTable>
          </HorizontalScrollArea>}
        </div>
      )}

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
