import CostStatusField from "@/components/project/CostStatusField";
import {SelectInput} from "@/components/design-system/controls";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {TextArea} from "@/components/design-system/controls";
import InputHelp from "@/components/InputHelp";
import { postProductionInputHelp } from "@/lib/inputHelp";
import { useId } from "react";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import HorizontalScrollArea from "@/components/HorizontalScrollArea";
import CurrencyInput from "@/components/ui/CurrencyInput";
import type { CurrencyInputType } from "@/components/ui/CurrencyInput";
import type { PackagingLevel } from "@/lib/types";
import { computeColumnOutputs } from "@/lib/calculations";
import { effectiveUnitsForLevel, packagingOperationalQuantities } from "@/lib/packagingLevelsCompat";
import { packagingDepartment, isIndividualPackagingStep, packagingActionDescription, packagingLevelName, packagingSourceIndex, PACKAGING_DEPARTMENTS } from "@/lib/packagingJourney";
import { packagingStepProcesses } from "@/lib/postProductionSteps";
import { fromGrams, roundForDisplay, toGrams, WEIGHT_INPUT_UNITS } from "@/lib/weightUnits";

type StepOutput = ReturnType<typeof computeColumnOutputs>;

const inputClass = "h-9 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10";
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const quantity = (value: number, precision = 2) => value.toLocaleString("en-US", { maximumFractionDigits: precision });

function NumberField({ title, value, onChange, type = "rate", unit }: { title: string; value: number; onChange: (value: number) => void; type?: CurrencyInputType; unit?: string }) {
  return <div className="min-w-0"><div className="mb-1 flex items-center gap-1 text-[0.65rem] font-medium text-[#cf3f38]"><span>{title}</span><InputHelp label={title}>{postProductionInputHelp[title]}</InputHelp></div><label className="relative block"><span className="sr-only">{title}</span><span className="flex items-center gap-1.5"><CurrencyInput type={type} min={0} value={value} onChange={onChange} className={inputClass} />{unit && <span className="shrink-0 text-[0.62rem] text-zinc-500">{unit}</span>}</span></label></div>;
}

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return <details className="worksheet-disclosure  rounded border border-border bg-background"><summary className="worksheet-disclosure-title px-4 py-3 text-xs font-semibold">{title}</summary><div className="worksheet-disclosure-content px-4 text-xs">{children}</div></details>;
}
function PackagingStepColumn({ levels, selectedIndex, output, baseQuantity, updateLevel }: {
  levels: PackagingLevel[];
  selectedIndex: number;
  output: StepOutput;
  baseQuantity: number;
  updateLevel: (id: string, updates: Partial<PackagingLevel>) => void;
}) {
  const selected = levels[selectedIndex];
  const selectedName = packagingLevelName(selected, selectedIndex);
  const processes = packagingStepProcesses(selected, selectedIndex);
  const department = packagingDepartment(selected);
  const update = (updates: Partial<PackagingLevel>) => updateLevel(selected.id, updates);
  const actionId = useId();
  const departmentId = useId();
  const weightUnitId = useId();
  const headingId = useId();
  const isCustom = !!selected.actionDescription;
  const sourceIndex = packagingSourceIndex(levels, selectedIndex);
  const hasLabels = selected.labelsSelected ?? (selected.labelEnabled || selected.decorationMethod === "custom_artwork" || selected.decorationMethod === "applied_label");
  const labelCost = hasLabels ? selected.labelPrintCost : 0;
  const tabCost = selected.tabsEnabled ? selected.tabCostPerUnit : 0;
  const componentCost = (selected.costPerUnit + labelCost + tabCost) * output.unitsReq;
  const baselineOutput = computeColumnOutputs(selected.fillRatePerMin, selected.efficiencyBuffer, selected.wageRate, selected.numStaff, selected.hrsPerShift, selected.workingDays, selected.packagingWeightG, baseQuantity, 0, selected.costPerUnit, 0, selected.labelApplyRate, selected.tabsEnabled ? (selected.tabApplyRate ?? 0) : 0);
  const baselineCost = baseQuantity * (selected.costPerUnit + labelCost + tabCost) + baselineOutput.ourLaborCost;
  return <section aria-labelledby={headingId} className="surface min-w-0 self-start overflow-hidden rounded-lg border border-zinc-200 bg-white" data-packaging-step-id={selected.id}>
    <div className="border-b border-zinc-100 bg-zinc-50/70 px-4 py-3">
      <div className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-zinc-200 text-xs font-bold text-zinc-700">{selectedIndex + 1}</span><h3 id={headingId} className="min-w-0 break-words text-sm font-semibold text-zinc-950">{selectedName}</h3></div>
      <p className="mt-2 text-[0.58rem] text-zinc-500">Step {selectedIndex + 1} · {processes.length} {processes.length === 1 ? "process" : "processes"}</p>
    </div>
      <div className="space-y-4 p-4" >
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-zinc-50 px-3 py-2 text-[0.65rem]"><span className="text-zinc-500">{sourceIndex < 0 ? "Filled units from Production" : packagingLevelName(levels[sourceIndex], sourceIndex)}</span><ArrowRight size={13} className="text-zinc-400" /><span className="font-semibold text-zinc-800">{selectedName}</span></div>
        <div className="grid grid-cols-1 gap-3">
          <div className="min-w-0">
            <div className="mb-1 flex items-center justify-between gap-2"><span className="flex items-center gap-1 text-[0.65rem] font-medium text-[#cf3f38]"><label htmlFor={actionId}>Physical action</label><InputHelp label="Physical action">{postProductionInputHelp["Physical action"]}</InputHelp></span><span className={`rounded px-1.5 py-0.5 text-[0.52rem] font-semibold ${isCustom ? "bg-red-50 text-[#cf3f38]" : "bg-sky-50 text-sky-700"}`}>{isCustom ? "Custom" : "Auto-generated"}</span></div>
            <TextArea id={actionId} rows={3} value={selected.actionDescription || packagingActionDescription(levels, selectedIndex)} onChange={event => update({ actionDescription: event.target.value })} className={`${inputClass.replace("h-9", "min-h-[5rem]")} resize-y py-2 leading-5`} />
            <div className="mt-1 min-h-[2.25rem]">{isCustom ? <button type="button" onClick={() => update({ actionDescription: "" })} className="mt-1 text-[0.6rem] font-semibold text-[#e8473f] hover:underline">Use auto-generated action</button> : <p className="mt-1 text-[0.58rem] leading-4 text-zinc-500">Updates with the component, pack quantity, and preceding step. Type to customize.</p>}</div>
          </div>
          <div><span className="mb-1 flex items-center gap-1 text-[0.65rem] font-medium text-[#cf3f38]"><label htmlFor={departmentId}>Responsible department</label><InputHelp label="Responsible department">{postProductionInputHelp["Responsible department"]}</InputHelp></span><SelectInput id={departmentId} value={department} onChange={event => update({ department: event.target.value as PackagingLevel["department"] })} className={`worksheet-select h-[34px] ${(inputClass)}`}>{PACKAGING_DEPARTMENTS.map(owner => <option key={owner}>{owner}</option>)}</SelectInput></div>
        </div>
        <div className="space-y-2" aria-label={`Processes assigned to ${selectedName}`}>
          {processes.map((process, index) => <div key={process.key} data-packaging-process={process.key} className="rounded-md border border-zinc-200 p-3"><div className="flex flex-col gap-3"><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-zinc-900">{index + 1}. {process.name}</p><p className="mt-1 text-[0.62rem] leading-4 text-zinc-500">{process.description}</p></div><div className="grid grid-cols-1 gap-3"><NumberField title={`${process.name} speed`} value={selected[process.speedField] ?? 0} onChange={value => update({ [process.speedField]: value })} type={process.key === "label" ? "integer" : "rate"} unit={process.key === "packing" ? "units/min" : process.key === "label" ? "labels/min" : "tabs/min"} />{process.key === "packing" && <NumberField title="Step waste / discard" value={selected.overageRate} onChange={value => update({ overageRate: value })} type="percent" />}</div></div>{process.key === "packing" && selected.fillRatePerMin === 0 && <p className="mt-2 text-[0.6rem] text-zinc-500">No packing labor at this speed. Step waste still applies; label and tab application use their own rates.</p>}</div>)}
        </div>
        {isIndividualPackagingStep(selected, selectedIndex) && <><NumberField title="Step waste / discard" value={selected.overageRate} onChange={value => update({ overageRate: value })} type="percent" />{processes.length === 0 && <p className="text-xs text-zinc-500">No label or tab application selected for this unit.</p>}</>}
        <p className="text-[0.6rem] leading-4 text-zinc-500">Labels and tabs follow the component selected for this step in Purchasing and Materials.</p>
        <div className="grid grid-cols-2 gap-3 rounded-md bg-zinc-50 p-3">{[["Required quantity", quantity(output.unitsReq)], ["Standard labor", `${quantity(output.totalHrsReq)} hrs`], ["Labor cost", money(output.ourLaborCost)], ["Elapsed workdays", quantity(output.leadTimeDays)]].map(([title, value]) => <div key={title} className={title==='Labor cost'?'col-span-2':undefined}><p className="text-[0.58rem] text-zinc-500">{title}</p><p className="mt-1 text-xs font-semibold tabular-nums text-zinc-900"><TextMorph>{value}</TextMorph></p></div>)}</div>
        <Disclosure title="Labor and schedule"><div className="grid grid-cols-1 gap-3">{isIndividualPackagingStep(selected, selectedIndex) && <><NumberField title="Additional handling speed" value={selected.fillRatePerMin} onChange={value => update({ fillRatePerMin: value })} unit="units/min" /><p className="text-[0.6rem] leading-4 text-zinc-500">Separate from label and tab application. Use 0 when no additional handling is needed. Existing handling rates are retained.</p></>}<CostStatusField costId={`post-production:${selected.id}:handling`} relatedCostIds={[`post-production:${selected.id}:label`,`post-production:${selected.id}:tab`]} label={`${selected.customLevelName} wage rate`}><NumberField title="Wage rate" value={selected.wageRate} onChange={value => update({ wageRate: value })} type="dollar" unit="/hr" /></CostStatusField><NumberField title="Staff / stations" value={selected.numStaff} onChange={value => update({ numStaff: value })} type="integer" /><NumberField title="Efficiency buffer" value={selected.efficiencyBuffer} onChange={value => update({ efficiencyBuffer: value })} type="percent" /><NumberField title="Hours per shift" value={selected.hrsPerShift} onChange={value => update({ hrsPerShift: value })} type="integer" /><NumberField title="Working days per week" value={selected.workingDays} onChange={value => update({ workingDays: value })} type="integer" /></div></Disclosure>
        <Disclosure title="Component weight and costing details"><div className="grid grid-cols-1 gap-3"><NumberField title="Component weight" value={roundForDisplay(fromGrams(selected.packagingWeightG, selected.packagingWeightUnit || "g"))} onChange={value => update({ packagingWeightG: toGrams(value, selected.packagingWeightUnit || "g") })} /><div><span className="mb-1 flex items-center gap-1 text-[0.65rem] font-medium text-[#cf3f38]"><label htmlFor={weightUnitId}>Weight unit</label><InputHelp label="Weight unit">{postProductionInputHelp["Weight unit"]}</InputHelp></span><SelectInput id={weightUnitId} value={selected.packagingWeightUnit || "g"} onChange={event => update({ packagingWeightUnit: event.target.value })} className={`worksheet-select h-[34px] ${(inputClass)}`}>{WEIGHT_INPUT_UNITS.map(unit => <option key={unit}>{unit}</option>)}</SelectInput></div></div></Disclosure>
        <Disclosure title="Calculation details"><p className="mb-3 text-[0.65rem] leading-5 text-zinc-600">Each operation: required quantity ? speed ? 60. Handling, labeling, and tabbing run sequentially. Standard hours = their combined hours ? (1 ? efficiency buffer / 100). Staff / stations reduce elapsed days; they do not multiply standard labor cost.</p><dl className="grid grid-cols-1 gap-y-2 text-[0.65rem]">{[["Required quantity (including waste)", quantity(output.unitsReq)], ["Handling hours", `${quantity(output.handlingHours, 4)} hrs at ${quantity(selected.fillRatePerMin)} /min`], ["Labeling hours", `${quantity(output.labelingHours, 4)} hrs at ${quantity(selected.labelApplyRate)} /min`], ["Tabbing hours", `${quantity(output.tabbingHours, 4)} hrs`], ["Combined hours before efficiency", `${quantity(output.nominalHours, 4)} hrs`], ["Efficiency allowance", `${quantity(selected.efficiencyBuffer)}% buffer ? ${quantity(100 - selected.efficiencyBuffer)}% availability`], ["Additional hours from efficiency", `${quantity(output.efficiencyHours, 4)} hrs`], ["Effective units per minute", quantity(output.effRate)], ["Units per hour", quantity(output.perHr)], ["Labor hours", quantity(output.totalHrsReq)], ["Labor minutes", quantity(output.totalMinReq)], ["Cost per minute", money(output.costPerMin)], ["Labor cost", `${quantity(output.totalHrsReq, 4)} hrs ? ${money(selected.wageRate)}/hr = ${money(output.ourLaborCost)}`], ["Purchased components", money(componentCost)], ["Baseline cost before step waste", money(baselineCost)], ["Cost before manual charges", money(componentCost + output.ourLaborCost)], ["Selling before manual charges", money(componentCost  + output.customerLaborCost)], ["Packaging weight", `${quantity(output.pkgWeight)} g`], ["Lead time", `${quantity(output.leadTimeWeeks)} weeks`]].map(([title, value]) => <div key={title} className="flex justify-between gap-3 border-b border-zinc-100 py-1.5"><dt className="text-zinc-500">{title}</dt><dd className="font-semibold tabular-nums text-zinc-900"><TextMorph>{value}</TextMorph></dd></div>)}</dl></Disclosure>
      </div>
  </section>;
}

export default function PackagingStepWorkspace({ levels, updateLevel, moqQty, productionOverageRates }: {
  levels: PackagingLevel[];
  updateLevel: (id: string, updates: Partial<PackagingLevel>) => void;
  moqQty: number;
  productionOverageRates: number[];
}) {
  const baseQuantities = levels.map((level, index) => level.cpoRequiredQty != null && level.cpoRequiredQty > 0 ? level.cpoRequiredQty : effectiveUnitsForLevel(level, index, levels, moqQty, 0, 0));
  const operationalQuantities = packagingOperationalQuantities(levels, baseQuantities, productionOverageRates);
  const outputs = levels.map((level, index) => computeColumnOutputs(
    level.fillRatePerMin, level.efficiencyBuffer, level.wageRate, level.numStaff,
    level.hrsPerShift, level.workingDays, level.packagingWeightG,
    operationalQuantities[index]?.baseUnits ?? 0, level.overageRate,
    level.costPerUnit, level.laborMarkup, level.labelApplyRate, level.tabsEnabled ? (level.tabApplyRate ?? 0) : 0,
  ));
  const departmentBudgets = levels.reduce<Record<string, { hours: number; labor: number }>>((totals, level, index) => {
    const owner = packagingDepartment(level);
    const previous = totals[owner] ?? { hours: 0, labor: 0 };
    totals[owner] = { hours: previous.hours + outputs[index].totalHrsReq, labor: previous.labor + outputs[index].ourLaborCost };
    return totals;
  }, {});

  return <div className="space-y-4 p-4" aria-label="Packaging step workspace">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><h3 className="text-xs font-semibold text-zinc-950">Packaging journey</h3><p className="mt-1 text-[0.65rem] text-zinc-500">Starts with filled units from Production. One column per packaging step, with its own processes and settings.</p></div><span className="text-[0.62rem] text-zinc-500">{levels.length} {levels.length === 1 ? "step" : "steps"}</span></div>
    <HorizontalScrollArea label="Post-Production step columns">
      <div data-packaging-columns className="grid items-start gap-3" style={{ width: levels.length * 340 + Math.max(0, levels.length - 1) * 12, minWidth: "100%", gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))` }}>
        {levels.map((level, index) => <PackagingStepColumn key={level.id} levels={levels} selectedIndex={index} output={outputs[index]} baseQuantity={baseQuantities[index]} updateLevel={updateLevel} />)}
      </div>
    </HorizontalScrollArea>
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3"><p className="mb-2 text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">All steps · department labor</p><div className="flex flex-wrap gap-2">{Object.entries(departmentBudgets).map(([owner, budget]) => <div key={owner} className="border-l border-zinc-200 px-3 py-1"><p className="text-[0.55rem] font-semibold uppercase text-zinc-600">{owner}</p><p className="mt-1 text-[0.65rem] font-semibold tabular-nums text-zinc-800"><TextMorph>{quantity(budget.hours)}</TextMorph> hrs · <TextMorph>{money(budget.labor)}</TextMorph></p></div>)}</div></div>
  </div>;
}
