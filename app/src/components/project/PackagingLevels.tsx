import CostStatusField from "@/components/project/CostStatusField";
import {SelectInput} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import InputHelp from "@/components/InputHelp";
import { postProductionInputHelp } from "@/lib/inputHelp";
import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { ChevronDown, ChevronUp, Database, Trash2 } from "lucide-react";
import MainSectionHeader from "@/components/MainSectionHeader";
import PackagingStepWorkspace from "./PackagingStepWorkspace";
import type { PackagingLevel, ManualCharge } from "@/lib/types";
import type { PackagingCostItem } from "@/lib/packagingCostDatabase";
import { useProject } from "@/lib/ProjectContext";
import { RequiredToggle, useSectionRequired } from "@/lib/SectionRequiredContext";
import { effectiveUnitsForLevel } from "@/lib/packagingLevelsCompat";
import { uid as makeId } from "@/lib/uid";

const uid = () => String(makeId());

export function defaultPackagingLevel(
  level: string = "",
): PackagingLevel {
  return {
    id:               uid(),
    packagingLevel:   level,
    customLevelName:  "",
    packagingCostItemId: "",
    packagingCategory: "",
    packagingSubcategory: "",
    journeyRole:        "custom",
    department:         "Custom",
    actionDescription:  "",
    packagingType:    "",
    customTypeName:   "",
    units:            0,
    perOuter:         0,
    isAutoUnits:      true,
    costPerUnit:      0,
    casePack:         0,
    efficiencyBuffer: 20,
    laborMarkup:      0,
    unitCostMarkup:   0,
    overageRate:      15,
    wageRate:         26,
    fillRatePerMin:   12,
    packagingWeightG: 0,
    packagingWeightUnit: "g",
    numStaff:         1,
    hrsPerShift:      7,
    workingDays:      5,
    labelEnabled:     false,
    decorationMethod: "none",
    labelTypeId:      "",
    labelTypeName:    "",
    labelPrintCost:   0,
    labelApplyRate:   0,
    tabsEnabled:      false,
    tabTypeId:        "",
    tabTypeName:      "",
    tabCostPerUnit:   0,
    tabApplyRate:     0,
    hvThreshold:      0,
    hvFillRate:       0,
    operations:       [],
    manualCharges:    [],
    isExpanded:       true,
    includedInPdf:    true,
    showOperationsInPdf: false,
    pdfLabel:         "",
  };
}

export function effectiveTypeName(lvl: PackagingLevel): string {
  if (lvl.packagingType === "custom_mode") return lvl.customTypeName || "";
  return lvl.packagingType;
}


interface Props {
  packagingLevels: PackagingLevel[];
  setPackagingLevels: Dispatch<SetStateAction<PackagingLevel[]>>;
  packagingCostItems?: PackagingCostItem[];
  className?: string;
  sectionTitle?: string;
  sectionId?: string;
  onOpenChange?: (open: boolean) => void;
  onOpenPackagingCostDatabase?: () => void;
}

export default function PackagingLevels({ packagingLevels, setPackagingLevels, className, sectionTitle = "Post-Production", sectionId = "section-packaging-summary", onOpenChange, onOpenPackagingCostDatabase }: Props) {
  const [sectionOpen, setSectionOpen] = useState(true);
  const [manualChargeOpen, setManualChargeOpen] = useState(false);
  const { notRequired } = useSectionRequired();
  const { moqRows, activeMoqId, coPackingProcesses, formData } = useProject();
  const handleToggle = () => { const open = !sectionOpen; setSectionOpen(open); onOpenChange?.(open); };
  const activeRow = moqRows.find(row => row.id === activeMoqId) ?? moqRows[0];
  const moqQty = activeRow ? (parseFloat(activeRow.individualUnits) || parseFloat(activeRow.moq) || 0) : 0;
  const effectiveUnits = (level: PackagingLevel, index: number, levels: PackagingLevel[]) => effectiveUnitsForLevel(level, index, levels, moqQty, 0, 0);
  const productionOverageRates = [
    parseFloat(formData.materialOverage || "0") || 0,
    ...(!notRequired["section-processes"] ? coPackingProcesses.map(process => process.overageRate) : []),
  ];
  const update = (id: string, updates: Partial<PackagingLevel>) => setPackagingLevels(previous => previous.map(level => level.id === id ? { ...level, ...updates } : level));
  const [draftCharge, setDraftCharge] = useState<{ name: string; amount: string; basis: "per_unit" | "fixed"; levelId: string }>({
    name: "", amount: "", basis: "per_unit", levelId: "",
  });

  const addCharge = () => {
    const amount = parseFloat(draftCharge.amount);
    if (!draftCharge.name.trim() || isNaN(amount) || amount <= 0) return;
    const charge: ManualCharge = {
      id: uid(), name: draftCharge.name.trim(), amount, basis: draftCharge.basis,
      ...(draftCharge.levelId ? { levelId: draftCharge.levelId } : {}),
    };
    setPackagingLevels(prev => prev.map(l => ({ ...l, manualCharges: [...(l.manualCharges ?? []), charge] })));
    setDraftCharge({ name: "", amount: "", basis: "per_unit", levelId: draftCharge.levelId });
  };

  const removeCharge = (chargeId: string) =>
    setPackagingLevels(prev => prev.map(l => ({ ...l, manualCharges: (l.manualCharges ?? []).filter(c => c.id !== chargeId) })));

  // All levels share the same charge list (stored on the first level as source of truth)
  const allCharges: ManualCharge[] = packagingLevels[0]?.manualCharges ?? [];

  return (
    <div id={sectionId} className={className ?? "mx-4 mb-4 max-w-4xl overflow-hidden rounded-xl border border-gray-200 bg-white md:mx-6"}>
      <MainSectionHeader title={sectionTitle} open={sectionOpen} onToggle={handleToggle} actions={<>
        {onOpenPackagingCostDatabase && sectionOpen && !notRequired[sectionId] && <button type="button" onClick={onOpenPackagingCostDatabase} className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-[0.7rem] font-semibold text-zinc-700 hover:bg-zinc-50"><Database size={12} />Packaging Cost Database</button>}
        <RequiredToggle sectionId={sectionId} />
      </>} />
      {sectionOpen && !notRequired[sectionId] && packagingLevels.length > 0 && <>
        <PackagingStepWorkspace levels={packagingLevels} updateLevel={update} moqQty={moqQty} productionOverageRates={productionOverageRates} />
        <div className="mx-4 mb-3 mt-1 border border-dashed border-zinc-200 rounded-lg bg-zinc-50">
          <button
            type="button"
            onClick={() => setManualChargeOpen(o => !o)}
            className="w-full flex items-center justify-between px-3 py-2 group"
          >
            <span className="text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest group-hover:text-zinc-900 transition-colors">
              Manual Charge {allCharges.length > 0 && <span className="text-amber-600">({allCharges.length})</span>}
            </span>
            {manualChargeOpen
              ? <ChevronUp size={12} className="text-zinc-600 group-hover:text-amber-600 transition-colors" />
              : <ChevronDown size={12} className="text-zinc-600 group-hover:text-amber-600 transition-colors" />}
          </button>

          {manualChargeOpen && (
            <div className="px-3 pb-3 border-t border-amber-300/40">
              {/* existing charges */}
              {allCharges.length > 0 && (
                <div className="mt-2 mb-3 space-y-1">
                  {allCharges.map(c => {
                    const assignedLevels = c.levelId
                      ? packagingLevels.filter(l => l.id === c.levelId)
                      : packagingLevels;
                    const assignedLabel = c.levelId
                      ? (packagingLevels.find(l => l.id === c.levelId)?.customLevelName || packagingLevels.find(l => l.id === c.levelId)?.packagingLevel || "Level")
                      : "All levels";
                    const chargeRows = assignedLevels.map((lvl) => {
                      const index = packagingLevels.indexOf(lvl);
                      const baseUnits = lvl.cpoRequiredQty != null && lvl.cpoRequiredQty > 0
                        ? lvl.cpoRequiredQty
                        : effectiveUnits(lvl, index, packagingLevels);
                      const total = c.basis === "per_unit" ? c.amount * baseUnits : c.amount;
                      return { lvl, total, baseUnits };
                    });
                    return (
                      <div key={c.id} className="flex items-center gap-2 text-[0.65rem] bg-white border border-amber-200 rounded px-2 py-1.5">
                        <span className="font-semibold text-zinc-800 flex-1 min-w-0 truncate">{c.name}</span>
                        <span className="text-[0.6rem] text-zinc-600 shrink-0 italic">{assignedLabel}</span>
                        <CostStatusField costId={`manual-${assignedLevels[0]?.id}-${c.id}`} relatedCostIds={assignedLevels.slice(1).map(lvl=>`manual-${lvl.id}-${c.id}`)} label={c.name}><span className="text-zinc-600 shrink-0 text-[0.6rem]">${c.amount.toFixed(2)} {c.basis === "per_unit" ? "/unit" : "fixed"}</span></CostStatusField>
                        <span className="text-zinc-500 shrink-0">{"->"}</span>
                        {chargeRows.map(({ lvl, total, baseUnits }) => (
                          <div key={lvl.id} className="shrink-0"><span className="text-[#e8473f] font-semibold tabular-nums shrink-0 text-[0.65rem]">
                            ${total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            {c.basis === "per_unit" && <span className="text-zinc-600 font-normal"> ({baseUnits.toLocaleString()}u)</span>}
                          </span></div>
                        ))}
                        <button type="button" onClick={() => removeCharge(c.id)}
                          className="shrink-0 text-zinc-500 hover:text-red-400 transition-colors ml-1">
                          <Trash2 size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* add new charge - compact 2-row grid layout */}
              <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-2 gap-y-1.5 items-end">
                {/* Row 1: Name + Level + Amount */}
                <div>
                  <p className="mb-0.5 flex items-center gap-1 text-[0.5rem] text-zinc-600"><span>Charge Name</span><InputHelp label="Charge Name">{postProductionInputHelp["Charge Name"]}</InputHelp></p>
                  <TextInput
                    type="text"
                    value={draftCharge.name}
                    onChange={e => setDraftCharge(d => ({ ...d, name: e.target.value }))}
                    onKeyDown={e => e.key === "Enter" && addCharge()}
                    placeholder="e.g. Tray Insert Cost"
                    className="h-7 w-full px-2 text-xs text-zinc-800 border border-zinc-200 bg-white rounded focus:outline-none focus:ring-1 focus:ring-[#e8473f]/40 focus:border-[#e8473f] placeholder:text-zinc-600 transition"
                  />
                </div>
                <div>
                  <p className="mb-0.5 flex items-center gap-1 text-[0.5rem] text-zinc-600"><span>Level</span><InputHelp label="Level">{postProductionInputHelp["Level"]}</InputHelp></p>
                  <SelectInput
                    value={draftCharge.levelId}
                    onChange={e => setDraftCharge(d => ({ ...d, levelId: e.target.value }))}
                    className="worksheet-select h-[34px] h-7 px-2 text-xs text-zinc-800 border border-amber-300 bg-white rounded focus:outline-none focus:ring-1 focus:ring-[#e8473f]/40 focus:border-[#e8473f] transition cursor-pointer"
                  >
                    <option value="">All</option>
                    {packagingLevels.map(lvl => (
                      <option key={lvl.id} value={lvl.id}>
                        {lvl.customLevelName || lvl.packagingLevel || effectiveTypeName(lvl) || `Level ${packagingLevels.indexOf(lvl) + 1}`}
                      </option>
                    ))}
                  </SelectInput>
                </div>
                <div>
                  <p className="mb-0.5 flex items-center gap-1 text-[0.5rem] text-zinc-600"><span>Amount ($)</span><InputHelp label="Amount ($)">{postProductionInputHelp["Amount ($)"]}</InputHelp></p>
                  <TextInput
                    type="number" min={0} step={0.01}
                    value={draftCharge.amount}
                    onChange={e => setDraftCharge(d => ({ ...d, amount: e.target.value }))}
                    onKeyDown={e => e.key === "Enter" && addCharge()}
                    placeholder="0.00"
                    className="h-7 w-20 px-2 text-xs text-zinc-800 border border-zinc-200 bg-white rounded focus:outline-none focus:ring-1 focus:ring-[#e8473f]/40 focus:border-[#e8473f] placeholder:text-zinc-600 transition"
                  />
                </div>
              </div>
              {/* Row 2: basis toggle + add button */}
              <div className="mt-1.5 flex items-center gap-2">
                <div className="flex items-center border border-gray-300 rounded overflow-hidden h-7 text-xs font-semibold">
                  <button type="button"
                    onClick={() => setDraftCharge(d => ({ ...d, basis: "per_unit" }))}
                    className={`px-2.5 h-7 flex items-center transition-colors text-[0.65rem] ${draftCharge.basis === "per_unit" ? "bg-gray-800 text-white" : "text-zinc-600 hover:text-zinc-800"}`}>
                    Per Unit
                  </button>
                  <button type="button"
                    onClick={() => setDraftCharge(d => ({ ...d, basis: "fixed" }))}
                    className={`px-2.5 h-7 flex items-center transition-colors border-l border-gray-300 text-[0.65rem] ${draftCharge.basis === "fixed" ? "bg-gray-800 text-white" : "text-zinc-600 hover:text-zinc-800"}`}>
                    Fixed
                  </button>
                </div>
                <button type="button" onClick={addCharge}
                  className="h-7 px-3 text-[0.65rem] font-semibold text-white rounded transition-colors whitespace-nowrap disabled:opacity-40"
                  style={{ backgroundColor: "#e8473f" }}
                  disabled={!draftCharge.name.trim() || !draftCharge.amount || parseFloat(draftCharge.amount) <= 0}>
                  + Add
                </button>
              </div>
            </div>
          )}
        </div>
      </>}
      {sectionOpen && !notRequired[sectionId] && packagingLevels.length === 0 && <p className="px-4 py-6 text-center text-xs text-zinc-500">Add packaging components in Purchasing and Materials to create your Post-Production steps.</p>}
    </div>
  );
}
