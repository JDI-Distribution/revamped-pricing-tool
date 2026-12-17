import FieldGroupHeader from "@/components/design-system/FieldGroupHeader";
import CostStatusField from "@/components/project/CostStatusField";
import {SelectInput} from "@/components/design-system/controls";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {ActionButton} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import MainSectionHeader from "@/components/MainSectionHeader";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { useProject } from "@/lib/ProjectContext";
import { RequiredToggle, useSectionRequired } from "@/lib/SectionRequiredContext";
import { calculateDistributionCharges, distributionFinishedUnits } from "@/lib/distributionCharges";
import { convertWeightValue, PALLET_WEIGHT_UNITS, roundForDisplay, toGrams } from "@/lib/weightUnits";
import { uid } from "@/lib/uid";
import type { Column, DistributionCharge, ProjectFormData } from "@/lib/types";

const input = "h-9 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-950 transition focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10";
const label = "mb-1 block text-[0.65rem] font-medium text-zinc-600";
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const number = (value: unknown) => Math.max(0, parseFloat(String(value ?? 0)) || 0);

export default function DistributionSection({ formData, setFormField, scaledColumns, moqQty }: {
  formData: ProjectFormData;
  setFormField: (field: keyof ProjectFormData, value: string) => void;
  scaledColumns: Column[];
  moqQty: number;
}) {
  const { packagingLevels, setDistributionCharges } = useProject();
  const { notRequired } = useSectionRequired();
  const [open, setOpen] = useState(true);
  const [weightOpen, setWeightOpen] = useState(false);
  const finishedUnits = moqQty > 0 ? moqQty : distributionFinishedUnits(formData, packagingLevels);
  const maxWeight = number(formData.maxPalletWeightLbs) || 2000;
  const weightUnit = formData.maxPalletWeightUom || "lbs";
  const maxWeightLbs = convertWeightValue(maxWeight, weightUnit, "lbs");
  const weightQty = moqQty > 0 ? moqQty : number(scaledColumns[0]?.units);
  const rawWeightLbs = weightQty * toGrams(number(formData.unitWeight), formData.unitWeightUnit || "g") / 453.592;
  const packagingWeights = scaledColumns.map(column => number(column.units) * number(column.rows?.["Packaging Weight (g)"]) / 453.592);
  const totalWeightLbs = rawWeightLbs + packagingWeights.reduce((sum, weight) => sum + weight, 0);
  const calculatedPallets = maxWeightLbs > 0 ? Math.ceil(totalWeightLbs / maxWeightLbs) : 0;
  const buffer = number(formData.palletBuffer);
  const pallets = formData.manualPallets !== undefined && formData.manualPallets !== "" ? number(formData.manualPallets) : calculatedPallets + buffer;
  const charges = formData.distributionCharges ?? [];
  const results = calculateDistributionCharges(charges, finishedUnits);
  const manualCost = results.reduce((sum, charge) => sum + charge.ourCost, 0);
  const preparationCost = pallets * number(formData.outboundFee);
  const updateCharge = (id: string, updates: Partial<DistributionCharge>) => setDistributionCharges(charges.map(charge => charge.id === id ? { ...charge, ...updates } : charge));

  return (
    <div className="mb-4 px-4 md:px-6 lg:px-0">
      <div id="section-palletization" className="max-w-6xl overflow-hidden rounded-lg border border-zinc-200 bg-white">
        <MainSectionHeader title="Distribution" open={open && !notRequired["section-palletization"]} onToggle={() => setOpen(value => !value)} actions={<RequiredToggle sectionId="section-palletization" />} />
        {open && !notRequired["section-palletization"] && <div className="space-y-4 p-4">
          <section aria-label="Shipment Preparation" className="worksheet-subsection surface overflow-hidden">
            <FieldGroupHeader title="Shipment Preparation"/>
            <div className="p-4">
              <p className="mb-4 text-[0.65rem] text-zinc-500">Pallet planning and outbound preparation. Carrier freight is separate.</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div><label htmlFor="distribution-max-weight" className={label}>Max Pallet Weight</label><div className="flex gap-1.5"><TextInput id="distribution-max-weight" type="number" min={0} value={maxWeight} onChange={event => setFormField("maxPalletWeightLbs", event.target.value)} className={input} /><SelectInput aria-label="Max pallet weight unit" value={weightUnit} onChange={event => { setFormField("maxPalletWeightLbs", String(roundForDisplay(convertWeightValue(maxWeight, weightUnit, event.target.value)))); setFormField("maxPalletWeightUom", event.target.value); }} className={`worksheet-select h-[34px] ${(`${input.replace("w-full", "w-20")} shrink-0`)}`}>{PALLET_WEIGHT_UNITS.map(unit => <option key={unit}>{unit}</option>)}</SelectInput></div></div>
                <label><span className={label}>Additional Pallets</span><CurrencyInput type="integer" min={0} value={buffer} onChange={value => setFormField("palletBuffer", String(value))} className={input} /></label>
                <div><CostStatusField costId="distribution:pallets" label="Outbound pallet preparation"><label><span className={label}>Preparation Cost / Pallet ($)</span><CurrencyInput type="dollar" min={0} value={number(formData.outboundFee)} onChange={value => setFormField("outboundFee", String(value))} className={input} /></label></CostStatusField></div>
                
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-md bg-zinc-50 p-3 sm:grid-cols-4">
                {[["Total Weight", `${totalWeightLbs.toLocaleString("en-US", { maximumFractionDigits: 2 })} lbs`], ["Total Pallets", pallets.toLocaleString()], ["Preparation Cost", money(preparationCost)], ["Finished Units", finishedUnits.toLocaleString()]].map(([title, value]) => <div key={title}><p className="text-[0.6rem] text-zinc-500">{title}</p><p className="mt-1 text-xs font-semibold tabular-nums text-zinc-950"><TextMorph>{value}</TextMorph></p></div>)}
              </div>
              {formData.manualPallets !== undefined && formData.manualPallets !== "" && <p className="mt-2 text-[0.62rem] text-zinc-500">The saved pallet override ({pallets}) takes precedence over calculated and additional pallets.</p>}
              <ActionButton type="button" tone="text" aria-expanded={weightOpen} onClick={() => setWeightOpen(value => !value)} className="mt-3 flex items-center gap-1.5 text-[0.65rem] font-semibold text-zinc-600">Weight Breakdown {weightOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</ActionButton>
              {weightOpen && <div className="mt-2 divide-y divide-zinc-100 text-xs">{[["Raw Material", rawWeightLbs], ...scaledColumns.map((column, index) => [`${column.level} Packaging`, packagingWeights[index]] as const)].map(([title, weight], index) => <div key={index} className="flex justify-between gap-3 py-2"><span className="text-zinc-600">{title}</span><span className="tabular-nums text-zinc-900"><TextMorph>{Number(weight).toLocaleString("en-US", { maximumFractionDigits: 2 })}</TextMorph> lbs</span></div>)}</div>}
            </div>
          </section>
          <section aria-label="Distribution Manual Charges" className="worksheet-subsection surface overflow-hidden">
            <FieldGroupHeader title="Manual Charges" actions={<ActionButton type="button" tone="dashed" onClick={() => setDistributionCharges([...charges, { id: String(uid()), description: "", basis: "fixed", separateLineItem: false, amount: 0, markup: 0 }])} className="flex items-center gap-1.5 rounded-md border border-[#e8473f]/40 px-3 py-1.5 text-[0.68rem] font-semibold text-[#e8473f] hover:bg-red-50"><Plus size={11} />Add Manual Charge</ActionButton>}/>
            <div className="space-y-3 p-4">
              <p className="text-[0.65rem] text-zinc-500">Use a fixed project cost or a cost per finished unit. Show the charge within Distribution or as its own line item. Set selling prices in Price Adjustment.</p>
              {charges.length === 0 && <p className="rounded-md border border-dashed border-zinc-200 py-5 text-center text-[0.65rem] text-zinc-500">No manual charges added.</p>}
              {charges.map((charge, index) => <div key={charge.id} data-distribution-charge className="rounded-md border border-zinc-200 p-3">
                <div className="mb-3 flex items-center gap-2"><label htmlFor={`distribution-description-${charge.id}`} className="text-[0.65rem] font-semibold text-zinc-700">Charge {index + 1}</label><ActionButton type="button" aria-label={`Remove distribution charge ${index + 1}`} onClick={() => setDistributionCharges(charges.filter(item => item.id !== charge.id))} className="ml-auto rounded p-1 text-zinc-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={13} /></ActionButton></div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div><label htmlFor={`distribution-description-${charge.id}`} className={label}>Description</label><TextInput id={`distribution-description-${charge.id}`} value={charge.description} onChange={event => updateCharge(charge.id, { description: event.target.value })} className={input} placeholder="e.g. case labeling or staging" /></div>
                  <div><label htmlFor={`distribution-basis-${charge.id}`} className={label}>Charge Basis</label><SelectInput id={`distribution-basis-${charge.id}`} value={charge.basis} onChange={event => updateCharge(charge.id, { basis: event.target.value as DistributionCharge["basis"] })} className={`worksheet-select h-[34px] ${(input)}`}><option value="fixed">Fixed project cost</option><option value="per_unit">Per finished unit</option></SelectInput></div>
                  <div><label htmlFor={`distribution-display-${charge.id}`} className={label}>Display As</label><SelectInput id={`distribution-display-${charge.id}`} value={charge.separateLineItem ? "separate" : "included"} onChange={event => updateCharge(charge.id, { separateLineItem: event.target.value === "separate" })} className={`worksheet-select h-[34px] ${(input)}`}><option value="included">Include in Distribution</option><option value="separate">Own line item</option></SelectInput></div>
                  <CostStatusField costId={`distribution:${charge.id}`} label={charge.description||`Distribution charge ${index+1}`}><label><span className={label}>{charge.basis === "per_unit" ? "Cost per Finished Unit ($)" : "Fixed Cost ($)"}</span><CurrencyInput type="dollar" min={0} value={charge.amount} onChange={value => updateCharge(charge.id, { amount: value })} className={input} /></label></CostStatusField>
                </div>
                <p className="mt-3 text-[0.65rem] text-zinc-500">Total cost: <strong className="tabular-nums text-zinc-900"><TextMorph>{money(results[index].ourCost)}</TextMorph></strong><TextMorph>{charge.basis === "per_unit" && ` (${finishedUnits.toLocaleString()} finished units)`}</TextMorph></p>
              </div>)}
              {charges.length > 0 && <div className="flex justify-between gap-2 border-t border-zinc-100 pt-3 text-xs"><span className="font-semibold text-zinc-700">Manual Charges Total</span><strong className="tabular-nums text-zinc-950"><TextMorph>{money(manualCost)}</TextMorph></strong></div>}
            </div>

            
          </section>
        </div>}
      </div>
    </div>
  );
}
