import {TextInput} from "@/components/design-system/controls";
import { useState, useMemo } from "react";
import { X } from "lucide-react";
import { MoqRow, Column, ProjectFormData } from "@/lib/types";

const GRAMS_PER_UNIT: Record<string, number> = { g: 1, oz: 28.3495, lb: 453.592, lbs: 453.592, kg: 1000, mg: 0.001, mL: 1, L: 1000, "fl oz": 29.5735, tsp: 4.928921594, tbsp: 14.786764781, cup: 236.5882365, pt: 473.176473, qt: 946.352946, gal: 3785.411784, "metric ton": 1000000, "US ton": 907184.74 };
const n = (s: string | undefined) => parseFloat(s || "0") || 0;

const LBS_PER_KG = 2.20462;
const toDisplay  = (lbsVal: number, unit: "lbs" | "kg") =>
  unit === "kg" ? lbsVal / LBS_PER_KG : lbsVal;
const fmt = (v: number) =>
  v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

interface Props {
  row:      MoqRow;
  formData: ProjectFormData;
  columns:  Column[];
  onUse:    (pallets: number) => void;
  onClose:  () => void;
}

export default function PalletToolPopover({ row, formData, columns, onUse, onClose }: Props) {
  const [weightUnit, setWeightUnit] = useState<"lbs" | "kg">("lbs");

  const moqQty        = n(row.individualUnits) || n(row.moq);
  const unitsPerInner = n(row.unitsPerInner);
  const inners        = unitsPerInner > 0 ? Math.ceil(moqQty / unitsPerInner) : 0;
  const ipm           = n(row.innersPerMaster);
  const shippers      = ipm > 0 ? Math.ceil(inners / ipm) : 0;

  const unitWeightRaw   = n(formData.unitWeight);
  const unitWeightG     = unitWeightRaw * (GRAMS_PER_UNIT[formData.unitWeightUnit ?? "g"] ?? 1);
  const materialOverage = n(formData.materialOverage);
  const rawUnits        = Math.ceil(moqQty * (1 + materialOverage / 100));
  const rawGrams        = rawUnits * unitWeightG;
  const rawLbs          = rawGrams / 453.592;

  // Per-column packaging weight in lbs
  const colWeights = useMemo(() => {
    return columns.map((col) => {
      const pwg  = n(col.rows?.["Packaging Weight (g)"]);
      if (pwg <= 0) return { label: col.type || col.level, lbs: 0 };
      const over = n(col.rows?.["Overage Rate"]);
      let baseUnits = 0;
      if (col.level === "Individual Units" || col.level === "Final Kit Units") baseUnits = moqQty;
      else if (col.level === "Inner / Case") baseUnits = inners;
      else if (col.level === "Shipper / Outer") baseUnits = shippers;
      const uReq = baseUnits * (1 + over / 100);
      return { label: col.type || col.level, lbs: (uReq * pwg) / 453.592 };
    }).filter(c => c.lbs > 0);
  }, [columns, moqQty, inners, shippers]);

  const packagingLbs = colWeights.reduce((s, c) => s + c.lbs, 0);
  const totalLbs     = rawLbs + packagingLbs;

  // maxWeight input stored in lbs internally; displayed in current unit
  const defaultMaxLbs = n(formData.maxPalletWeightLbs) || 2000;
  const [maxWeightLbs, setMaxWeightLbs] = useState(defaultMaxLbs);
  const [buffer,       setBuffer]       = useState(n(formData.palletBuffer));

  // When unit toggles, max weight display converts but stored value stays in lbs
  const maxWeightDisplay = fmt(toDisplay(maxWeightLbs, weightUnit));

  const handleMaxWeightChange = (val: string) => {
    const num = parseFloat(val) || 0;
    // Convert from display unit back to lbs for storage
    setMaxWeightLbs(weightUnit === "kg" ? num * LBS_PER_KG : num);
  };

  const calc  = maxWeightLbs > 0 ? Math.ceil(totalLbs / maxWeightLbs) : 0;
  const total = calc + buffer;

  const unitLabel = weightUnit === "kg" ? "kg" : "lbs";
  const fmtW      = (lbsVal: number) => fmt(toDisplay(lbsVal, weightUnit));

  // Toggle pill styles (reuse same pattern as days/weeks toggle)
  const pillBase   = "h-6 px-2 text-[0.6rem] font-semibold transition-colors border-r border-amber-200 last:border-r-0";
  const pillActive = `${pillBase} bg-[#e8473f] text-white`;
  const pillIdle   = `${pillBase} bg-amber-50/50 text-zinc-600 hover:text-zinc-800`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-2xl border border-gray-200 w-80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50">
          <p className="text-xs font-semibold text-zinc-900">🧮 Pallet Calculator</p>
          <div className="flex items-center gap-2">
            {/* lbs / kg toggle */}
            <div className="flex items-center border border-amber-200 rounded-md overflow-hidden">
              {(["lbs", "kg"] as const).map((u) => (
                <button key={u} type="button"
                  onClick={() => setWeightUnit(u)}
                  className={weightUnit === u ? pillActive : pillIdle}
                >
                  {u}
                </button>
              ))}
            </div>
            <button type="button" onClick={onClose} className="text-zinc-600 hover:text-zinc-700 transition-colors">
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="px-4 py-3 space-y-3">
          {/* Context */}
          <p className="text-[0.6rem] text-zinc-600 uppercase tracking-wider font-semibold">
            {moqQty.toLocaleString()} units  -  {unitsPerInner}pk
          </p>

          {/* Weight Breakdown */}
          <div className="bg-gray-50 rounded-lg p-3 space-y-1.5">
            <p className="text-[0.6rem] font-semibold text-zinc-600 uppercase tracking-wider mb-2">Weight Breakdown</p>
            <div className="flex justify-between text-xs text-zinc-700">
              <span>Raw Materials</span>
              <span className="font-medium">{fmtW(rawLbs)} {unitLabel}</span>
            </div>
            {colWeights.map((c, i) => (
              <div key={i} className="flex justify-between text-xs text-zinc-700">
                <span>{c.label}</span>
                <span className="font-medium">{fmtW(c.lbs)} {unitLabel}</span>
              </div>
            ))}
            {colWeights.length === 0 && (
              <p className="text-[0.6rem] text-zinc-600 italic">No packaging weights configured</p>
            )}
            <div className="border-t border-gray-200 pt-1.5 flex justify-between text-xs font-semibold text-zinc-900">
              <span>Total</span>
              <span>{fmtW(totalLbs)} {unitLabel}</span>
            </div>
          </div>

          {/* Inputs */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-xs text-zinc-700">Max Weight / Pallet</span>
              <div className="field-control-group flex items-center border border-amber-200 rounded-md overflow-hidden">
                <TextInput
                  type="text"
                  inputMode="decimal"
                  value={maxWeightDisplay}
                  onChange={(e) => handleMaxWeightChange(e.target.value)}
                  className="w-16 h-7 px-2 text-xs text-right bg-amber-50/50 focus:outline-none"
                />
                <span className="px-2 text-[0.6rem] text-zinc-600 bg-amber-50/50 h-7 flex items-center border-l border-amber-200">
                  {unitLabel}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex-1 text-xs text-zinc-700">Buffer Pallets</span>
              <TextInput
                type="text"
                inputMode="numeric"
                value={buffer}
                onChange={(e) => setBuffer(parseFloat(e.target.value) || 0)}
                className="w-20 h-7 px-2 text-xs text-right border border-amber-200 rounded-md bg-amber-50/50 focus:outline-none"
              />
            </div>
          </div>

          {/* Result */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <div className="flex justify-between text-xs text-zinc-700 mb-1">
              <span>ceil({fmtW(totalLbs)} / {fmtW(maxWeightLbs)})</span>
              <span>{calc} pallets</span>
            </div>
            <div className="flex justify-between text-xs text-zinc-700 mb-2">
              <span>+ Buffer</span>
              <span>{buffer} pallets</span>
            </div>
            <div className="border-t border-amber-200 pt-2 flex justify-between text-sm font-bold text-zinc-950">
              <span>Recommended</span>
              <span>{total} pallets</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 px-4 py-3 border-t border-gray-100 bg-gray-50">
          <button
type="button"             onClick={() => onUse(total)}
            className="flex-1 h-8 text-xs font-semibold text-white bg-[#e8473f] hover:bg-[#c73d36] rounded-lg transition-colors"
          >
            Use {total} Pallets
          </button>
          <button
type="button"             onClick={onClose}
            className="h-8 px-3 text-xs font-semibold text-zinc-600 hover:text-zinc-800 border border-gray-200 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
