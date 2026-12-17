import Dialog from '@/components/design-system/Dialog';
import {SelectInput} from "@/components/design-system/controls";
import {ActionButton} from "@/components/design-system/controls";
import { useEffect, useRef } from "react";

import { Factory, X } from "lucide-react";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { useProject } from "@/lib/ProjectContext";
import type { ProjectFormData } from "@/lib/types";

const GRAMS_PER: Record<string, number> = {
  g: 1,
  kg: 1000,
  lb: 453.592,
  lbs: 453.592,
  oz: 28.3495,
  "metric ton": 1_000_000,
};
const MOQ_UNITS = ["g", "kg", "lb", "lbs", "oz", "metric ton"] as const;
const input = "h-9 w-full rounded-md border border-amber-200 bg-amber-50/50 px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20";
const inputWithSuffix = "h-9 min-w-0 flex-1 rounded-l-md border border-r-0 border-amber-200 bg-amber-50/50 px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20";
const suffix = "flex h-9 shrink-0 items-center rounded-r-md border border-l-0 border-amber-200 bg-amber-50/50 px-2 text-[0.6rem] text-zinc-600";

export default function ManufacturingMoqCalculator({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { formData, setFormField } = useProject();
  const lastAutoNetFill = useRef<string | null>(null);

  const manufacturerQty = parseFloat(formData.manufacturingMoqQty ?? "") || 0;
  const manufacturerUom = formData.manufacturingMoqUom ?? "kg";
  const autoNetFillG = (parseFloat(formData.unitWeight) || 0) * (GRAMS_PER[formData.unitWeightUnit ?? "g"] ?? 1);
  const autoNetFillGStr = autoNetFillG > 0 ? String(Number(autoNetFillG.toFixed(4))) : "";
  const finishedNetFillG = parseFloat(formData.manufacturingMoqNetFillG ?? "") || 0;
  const reservePct = parseFloat(formData.manufacturingMoqReservePct ?? "") || 0;
  const reserveUnits = parseFloat(formData.manufacturingMoqReserveUnits ?? "") || 0;
  const roundingIncrement = Math.max(1, parseFloat(formData.manufacturingMoqRoundingIncrement ?? "") || 1);
  const roundingMode = formData.manufacturingMoqRoundingMode ?? "down";
  const totalManufacturerGrams = manufacturerQty * (GRAMS_PER[manufacturerUom] ?? 1);
  const theoreticalFinishedUnits = finishedNetFillG > 0 ? totalManufacturerGrams / finishedNetFillG : 0;
  const reserveAdjustedUnits = Math.max(0, theoreticalFinishedUnits * (1 - reservePct / 100) - reserveUnits);
  const recommendedCustomerMoq = reserveAdjustedUnits > 0 
    ? roundingMode === "up"
      ? Math.ceil(reserveAdjustedUnits / roundingIncrement) * roundingIncrement
      : roundingMode === "nearest"
        ? Math.round(reserveAdjustedUnits / roundingIncrement) * roundingIncrement
        : Math.floor(reserveAdjustedUnits / roundingIncrement) * roundingIncrement
    : 0;

  useEffect(() => {
    const current = formData.manufacturingMoqNetFillG ?? "";
    const isUntouched = current === "" || current === lastAutoNetFill.current;
    if (autoNetFillGStr && isUntouched && current !== autoNetFillGStr) {
      setFormField("manufacturingMoqNetFillG" as keyof ProjectFormData, autoNetFillGStr);
    }
    if (autoNetFillGStr) lastAutoNetFill.current = autoNetFillGStr;
  }, [autoNetFillGStr, formData.manufacturingMoqNetFillG, setFormField]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;
  const fmtInt = (value: number) => value > 0 ? Math.round(value).toLocaleString("en-US") : "-";
  const fmtDec = (value: number) => value > 0 ? value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "-";
  const setField = (field: keyof ProjectFormData, value: string) => setFormField(field, value);

  return <Dialog open={open} title="Manufacturing MOQ Conversion" width={768} onCancel={onClose}>
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-red-50 text-[#e8473f]"><Factory size={16} /></div>
            <div>
              <h2 id="manufacturing-moq-title" className="text-sm font-bold text-zinc-950">Manufacturing MOQ Conversion</h2>
              <p className="mt-0.5 text-[0.65rem] text-zinc-600">Convert a manufacturer weight minimum into finished customer units.</p>
            </div>
          </div>
          <ActionButton type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-gray-100 hover:text-zinc-800" aria-label="Close Manufacturing MOQ Conversion"><X size={17} /></ActionButton>
        </div>

        <div className="grid gap-0 md:grid-cols-[1fr_230px]">
          <div className="divide-y divide-gray-100 px-5 py-4">
            <div className="grid grid-cols-[170px_1fr] items-center gap-4 py-2">
              <span className="text-xs text-zinc-700">Manufacturer MOQ</span>
              <div className="flex max-w-64">
                <CurrencyInput type="rate" value={manufacturerQty} onChange={value => setField("manufacturingMoqQty", String(value))} className={inputWithSuffix} />
                <SelectInput value={manufacturerUom} onChange={event => setField("manufacturingMoqUom", event.target.value)} className="worksheet-select h-[34px] h-9 rounded-r-md border border-amber-200 bg-amber-50/50 px-2 text-[0.65rem] text-zinc-700 focus:outline-none">
                  {MOQ_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                </SelectInput>
              </div>
            </div>
            <div className="grid grid-cols-[170px_1fr] items-center gap-4 py-2">
              <span className="text-xs text-zinc-700">Net Fill Weight</span>
              <div className="flex max-w-40"><CurrencyInput type="rate" value={finishedNetFillG} onChange={value => setField("manufacturingMoqNetFillG", String(value))} className={inputWithSuffix} /><span className={suffix}>g</span></div>
            </div>
            <div className="grid grid-cols-[170px_1fr] items-center gap-4 py-2">
              <span className="text-xs text-zinc-700">Reserve / Yield</span>
              <div className="flex flex-wrap gap-2">
                <div className="flex w-32"><CurrencyInput type="percent" value={reservePct} onChange={value => setField("manufacturingMoqReservePct", String(value))} className={inputWithSuffix} /><span className={suffix}>%</span></div>
                <div className="flex w-40"><CurrencyInput type="integer" value={reserveUnits} onChange={value => setField("manufacturingMoqReserveUnits", String(value))} className={inputWithSuffix} /><span className={suffix}>units</span></div>
              </div>
            </div>
            <div className="grid grid-cols-[170px_1fr] items-center gap-4 py-2">
              <span className="text-xs text-zinc-700">Rounding</span>
              <div className="flex gap-2">
                <SelectInput value={roundingMode} onChange={event => setField("manufacturingMoqRoundingMode", event.target.value)} className={`worksheet-select h-[34px] ${(input)}`}>
                  <option value="down">Down</option><option value="nearest">Nearest</option><option value="up">Up</option>
                </SelectInput>
                <div className="flex w-40"><CurrencyInput type="integer" value={roundingIncrement} onChange={value => setField("manufacturingMoqRoundingIncrement", String(value))} className={inputWithSuffix} /><span className={suffix}>units</span></div>
              </div>
            </div>
          </div>

          <div className="border-t border-blue-200 bg-[#EFF6FF] md:border-l md:border-t-0">
            <div className="border-b border-blue-200 bg-blue-100/60 px-3 py-2.5 text-[0.55rem] font-semibold uppercase tracking-widest text-blue-700">MOQ Conversion Outputs</div>
            {[
              ["Total Grams Required", fmtDec(totalManufacturerGrams)],
              ["Theoretical Units", fmtInt(theoreticalFinishedUnits)],
              ["Reserve Adjusted Units", fmtInt(reserveAdjustedUnits)],
              ["Recommended MOQ", fmtInt(recommendedCustomerMoq)],
            ].map(([label, value]) => <div key={label} className="flex items-start justify-between gap-3 border-b border-blue-100 px-3 py-2.5 text-[0.68rem]"><span className="text-zinc-600">{label}</span><span className="font-semibold tabular-nums text-zinc-900">{value}</span></div>)}
          </div>
        </div>
    </Dialog>;
}
