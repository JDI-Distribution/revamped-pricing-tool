import CostStatusField from "@/components/project/CostStatusField";
import {SelectInput} from "@/components/design-system/controls";
import FieldGroupHeader from "@/components/design-system/FieldGroupHeader";
import {ActionButton,StatusBadge,TextArea,TextInput} from "@/components/design-system/controls";
import MainSectionHeader from "@/components/MainSectionHeader";
import { useEffect, useMemo, useRef, useState } from "react";
import { BadgeCheck, Calculator, Check, ChevronDown, FileText, Package, Plus, UsersRound } from "lucide-react";
import { useProject } from "@/lib/ProjectContext";
import { BRANDS } from "@/lib/generateQuotePDF";
import type { PackagingLevel } from "@/lib/types";
import CurrencyInput from "@/components/ui/CurrencyInput";
import DealSearchInput from "./DealSearchInput";

const inputCls = "h-9 w-full min-w-0 text-xs";
const manualInputCls = inputCls;

const SALES_REPRESENTATIVES = ["Justin Jordan", "Greg Portnoy", "Candice Graham"];
const UNIT_FILL_WEIGHT_UNITS = ["mg", "g", "kg", "oz", "lbs", "metric ton", "US ton", "mL", "L", "fl oz", "tsp", "tbsp", "cup", "pt", "qt", "gal"] as const;
const GRAMS_PER: Record<string, number> = {
  mg: 0.001, g: 1, kg: 1000, oz: 28.3495, lb: 453.592, lbs: 453.592,
  "metric ton": 1000000, "US ton": 907184.74, mL: 1, L: 1000,
  "fl oz": 29.5735, tsp: 4.928921594, tbsp: 14.786764781,
  cup: 236.5882365, pt: 473.176473, qt: 946.352946, gal: 3785.411784,
};

type FieldSource = "autofilled" | "generated" | "edited";

function FieldLabel({ children, source }: { children: React.ReactNode; source?: FieldSource }) {

  return (
    <label className="mb-1 flex min-h-4 items-center gap-2 text-[0.7rem] font-medium text-zinc-700">
      {children}
      {source && (
        <StatusBadge status={source === "generated" ? "warning" : source === "edited" ? undefined : "processing"} className="text-[10px]">
          {source === "autofilled" ? "Autofilled" : source === "generated" ? "Generated" : "Edited"}
        </StatusBadge>
      )}
    </label>
  );
}

type SubsectionTone = "coral" | "blue" | "gold";

function SubsectionHeader({ label, tone }: { label: string; tone: SubsectionTone }) {
  const icons = {coral:UsersRound,blue:Package,gold:BadgeCheck};
  return <FieldGroupHeader title={label} icon={icons[tone]}/>;
}
const formatWhole = (value: number) => Math.round(value).toLocaleString("en-US");

const formatWeeks = (daysText: string) => {
  const days = parseFloat(daysText || "0") || 0;
  if (days <= 0) return "";
  const weeks = days / 7;
  return Number.isInteger(weeks) ? String(weeks) : weeks.toFixed(1).replace(/\.0$/, "");
};

const levelLabel = (level?: PackagingLevel) => {
  const raw = (level?.pdfLabel || level?.customLevelName || level?.packagingLevel || level?.packagingType || "").trim();
  return raw || "finished units";
};

const levelTypeLabel = (level?: PackagingLevel) => {
  const raw = (level?.customTypeName || level?.packagingType || "").trim();
  return raw && raw !== "-- select type --" ? raw : "";
};

const levelQty = (level?: PackagingLevel) => {
  if (!level) return 0;
  return Number(level.cpoRequiredQty ?? level.units ?? 0) || 0;
};

export default function ProjectInfoSection({ leadTimeContent }: { leadTimeContent?: React.ReactNode }) {
  const {
    customer, setCustomerField, selectedBrand, setSelectedBrand, packagingLevels,
    formData, setFormField, crmDealName, setCrmDealName,
  } = useProject();
  const [open, setOpen] = useState(true);
  const [salesRepOpen, setSalesRepOpen] = useState(false);
  const [addingSalesRep, setAddingSalesRep] = useState(false);
  const [newSalesRep, setNewSalesRep] = useState("");
  const salesRepMenuRef = useRef<HTMLDivElement | null>(null);
  const lastGeneratedOverview = useRef("");

  const salesRepresentatives = useMemo(() => {
    const current = customer.salesRep.trim();
    return current && !SALES_REPRESENTATIVES.includes(current)
      ? [...SALES_REPRESENTATIVES, current]
      : SALES_REPRESENTATIVES;
  }, [customer.salesRep]);

  useEffect(() => {
    if (!customer.salesRep.trim()) setCustomerField("salesRep", "Justin Jordan");
  }, [customer.salesRep, setCustomerField]);

  useEffect(() => {
    if (!salesRepOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!salesRepMenuRef.current?.contains(event.target as Node)) {
        setSalesRepOpen(false);
        setAddingSalesRep(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [salesRepOpen]);

  const handleUnitWeightUnitChange = (newUnit: string) => {
    const currentValue = parseFloat(formData.unitWeight || "0") || 0;
    const currentUnit = formData.unitWeightUnit || "g";
    if (currentValue > 0 && currentUnit !== newUnit) {
      const grams = currentValue * (GRAMS_PER[currentUnit] ?? 1);
      const converted = grams / (GRAMS_PER[newUnit] ?? 1);
      setFormField("unitWeight", String(parseFloat(converted.toPrecision(4))));
    }
    setFormField("unitWeightUnit", newUnit);
  };

  const addSalesRepresentative = () => {
    const rep = newSalesRep.replace(/\s+/g, " ").trim();
    if (!rep) return;
    setCustomerField("salesRep", rep);
    setNewSalesRep("");
    setAddingSalesRep(false);
    setSalesRepOpen(false);
  };

  const generatedOverview = useMemo(() => {
    const firstLevel = packagingLevels[0];
    const sellableQty = levelQty(firstLevel) || (parseFloat(formData.ppuDenominator || "0") || 0);
    const qtyText = sellableQty > 0 ? formatWhole(sellableQty) : "TBD";
    const productName = (customer.productName || "Product").trim();
    const firstLabel = levelLabel(firstLevel);
    const firstType = levelTypeLabel(firstLevel);
    const unitSize = parseFloat(formData.unitWeight || "0") || 0;
    const unitSizeText = unitSize > 0 ? `${formData.unitWeight} ${formData.unitWeightUnit || "g"}` : "";

    const introParts = [
      `${qtyText} Units`,
      unitSizeText ? `${unitSizeText} per unit` : "",
      `${firstType || productName} packed into ${qtyText} ${firstLabel}`,
    ].filter(Boolean);

    const hierarchy = packagingLevels.slice(1)
      .map((level) => {
        const label = levelLabel(level);
        const perOuter = Number(level.perOuter || 0) || 0;
        const qty = levelQty(level);
        if (perOuter > 0) return `${formatWhole(perOuter)} ct ${label}`;
        if (qty > 0) return `${formatWhole(qty)} ${label}`;
        return label;
      })
      .filter(Boolean);

    const packout = hierarchy.length > 0
      ? `${qtyText} units would be packed out into ${hierarchy.join(", then ")}.`
      : "";
    const weeks = formatWeeks(formData.leadTimeBufferDays);
    const leadTime = weeks ? `Lead time is approx ${weeks} wks.` : "";

    return [
      `Project Overview: ${introParts.join(", ")}.`,
      packout,
      "Shipping/ freight not included.",
      leadTime,
    ].filter(Boolean).join(" ");
  }, [
    customer.productName,
    formData.leadTimeBufferDays,
    formData.ppuDenominator,
    formData.unitWeight,
    formData.unitWeightUnit,
    packagingLevels,
  ]);

  useEffect(() => {
    const current = (customer.projectOverview || "").trim();
    const previousGenerated = lastGeneratedOverview.current.trim();
    const shouldUseGenerated = !current || (previousGenerated && current === previousGenerated);

    if (generatedOverview && shouldUseGenerated && current !== generatedOverview.trim()) {
      setCustomerField("projectOverview", generatedOverview);
    }

    lastGeneratedOverview.current = generatedOverview;
  }, [customer.projectOverview, generatedOverview, setCustomerField]);

  return (
    <div id="section-project-info" className="mx-4 mb-4 mt-4 bg-white md:mx-6 lg:mx-0">
      <div className="px-1 pb-3 pt-2 sm:px-5 lg:px-0">

        {/* Section header */}
        <MainSectionHeader title="Project Inputs and Schedule" open={open} onToggle={() => setOpen(o => !o)} />

        {open && (
          <div className="max-w-6xl space-y-3 pt-3">
            {/* -- SALES REPRESENTATIVE -- */}
            <section aria-label="Sales Representative" className="worksheet-subsection surface relative z-10 overflow-visible project-field-group bg-white">
            <SubsectionHeader label="Sales Representative" tone="gold" />
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Brand</FieldLabel>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Brand">
                  {BRANDS.map((b) => (
                    <label
                      key={b.id}
                      className={`flex h-9 min-w-0 items-center gap-2 rounded border border-transparent px-2.5 text-left text-[0.68rem] font-medium transition-[color,background-color,border-color,box-shadow] ${
                        selectedBrand === b.id
                          ? "bg-red-50/60 text-zinc-950"
                          : "bg-transparent text-zinc-600 hover:bg-zinc-50"
                      }`}
                    >
                      <input type="radio" name="project-brand" aria-label={b.label} aria-checked={selectedBrand===b.id} checked={selectedBrand===b.id} onChange={()=>setSelectedBrand(b.id)} className="accent-primary size-3.5 accent-primary shrink-0"/>
                      <span className="min-w-0 truncate">{b.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div ref={salesRepMenuRef} className="relative">
                <FieldLabel>Sales Representative</FieldLabel>
                <button
                  type="button"
                  onClick={() => setSalesRepOpen(value => !value)}
                  aria-haspopup="listbox"
                  aria-expanded={salesRepOpen}
                  className={`worksheet-field-trigger ${manualInputCls} flex items-center justify-between gap-3 text-left`}
                >
                  <span className="truncate">{customer.salesRep || "Justin Jordan"}</span>
                  <ChevronDown size={14} className={`shrink-0 text-zinc-500 transition-transform ${salesRepOpen ? "rotate-180" : ""}`} />
                </button>
                {salesRepOpen && (
                  <div className="absolute left-0 right-0 top-[3.75rem] z-40 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-xl">
                    {!addingSalesRep ? (
                      <>
                        <div role="listbox" aria-label="Sales representatives" className="p-1.5">
                          {salesRepresentatives.map(rep => (
                            <button
                              key={rep}
                              type="button"
                              role="option"
                              aria-selected={customer.salesRep === rep}
                              onClick={() => { setCustomerField("salesRep", rep); setSalesRepOpen(false); }}
                              className="flex h-9 w-full items-center justify-between rounded px-2.5 text-left text-xs text-zinc-700 hover:bg-zinc-50"
                            >
                              {rep}
                              {customer.salesRep === rep && <Check size={14} className="text-[#e8473f]" />}
                            </button>
                          ))}
                        </div>
                        <div className="border-t border-zinc-100 p-1.5">
                          <button type="button" onClick={() => setAddingSalesRep(true)} className="flex h-9 w-full items-center gap-2 rounded px-2.5 text-xs font-semibold text-[#d63f38] hover:bg-red-50">
                            <Plus size={14} /> Add Rep
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2 p-3">
                        <FieldLabel>Representative Name</FieldLabel>
                        <TextInput value={newSalesRep} onChange={event => setNewSalesRep(event.target.value)} onKeyDown={event => { if (event.key === "Enter") addSalesRepresentative(); }} autoFocus className={manualInputCls} />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setAddingSalesRep(false)} className="h-8 rounded-md border border-zinc-200 px-3 text-xs font-medium text-zinc-600">Cancel</button>
                          <button type="button" onClick={addSalesRepresentative} disabled={!newSalesRep.trim()} className="h-8 rounded-md bg-[#e8473f] px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Add Rep</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            </section>

            {/* -- CUSTOMER INFO -- */}
            <section aria-label="Customer Details" className="worksheet-subsection surface overflow-hidden project-field-group bg-white">
            <SubsectionHeader label="Customer Details" tone="coral" />
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
              <div>
                <FieldLabel>Account Name</FieldLabel>
                <TextInput aria-label="Account name" type="text" value={customer.customer} onChange={event => setCustomerField("customer", event.target.value)} className={manualInputCls} />
              </div>
              <div>
                <FieldLabel>Deal Name</FieldLabel>
                <TextInput aria-label="Deal Name" type="text" value={crmDealName} onChange={event => setCrmDealName(event.target.value)} className={manualInputCls} />
              </div>
              <div>
                <FieldLabel>Link CRM deal</FieldLabel>
                <DealSearchInput fieldClassName={`worksheet-field-trigger ${inputCls} flex items-center justify-between gap-2 px-3 text-left`} />
                <p className="mt-1 text-[10px] text-zinc-500">Search and select the CRM deal for the next Save. Editing Deal Name alone does not change the link.</p>
              </div>
              </div>
              <div className="min-w-0 space-y-2">
              <div>
                <FieldLabel>Customer ID</FieldLabel>
                <TextInput aria-label="Customer ID" type="text" value={customer.customerId}
                  onChange={e => setCustomerField("customerId", e.target.value)}
                  className={inputCls} />
              </div>
              <div>
                <FieldLabel>Contact Name</FieldLabel>
                <TextInput aria-label="Contact name" type="text" value={customer.name}
                  onChange={e => setCustomerField("name", e.target.value)}
                  className={inputCls} />
              </div>
              <div>
                <FieldLabel>Phone</FieldLabel>
                <TextInput aria-label="Phone" type="text" value={customer.phone}
                  onChange={e => setCustomerField("phone", e.target.value)}
                  className={inputCls} />
              </div>
              <div>
                <FieldLabel>Email</FieldLabel>
                <TextInput aria-label="Email" type="text" value={customer.email}
                  onChange={e => setCustomerField("email", e.target.value)}
                  className={inputCls} />
              </div>
              </div>
            </div>
            </section>

            {/* -- PRODUCT DETAILS -- */}
            <section aria-label="Product Details" className="worksheet-subsection surface overflow-hidden project-field-group bg-white">
            <SubsectionHeader label="Product Details" tone="blue" />
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <FieldLabel>Product Name</FieldLabel>
                  <TextInput aria-label="Product name" type="text" value={customer.productName}
                    onChange={e => setCustomerField("productName", e.target.value)}
                    className={manualInputCls} />
                </div>
                <div>
                  <FieldLabel>Category</FieldLabel>
                  <TextInput aria-label="Category" type="text" value={customer.productCategory}
                    onChange={e => setCustomerField("productCategory", e.target.value)}
                    placeholder="e.g. Beverage, Snack, Supplement"
                    className={manualInputCls} />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <FieldLabel>SKU</FieldLabel>
                  <TextInput type="text" value={customer.productSku || ""}
                    onChange={e => setCustomerField("productSku", e.target.value)}
                    placeholder="Manual SKU"
                    className={manualInputCls} />
                </div>
                <div>
                  <FieldLabel>Unit Fill Weight</FieldLabel>
                  <div className="flex">
                    <TextInput
                      type="number"
                      min="0"
                      value={formData.unitWeight || ""}
                      onChange={event => setFormField("unitWeight", event.target.value)}
                      className={`${manualInputCls} rounded-r-none`}
                    />
                    <SelectInput
                      value={formData.unitWeightUnit || "g"}
                      onChange={event => handleUnitWeightUnitChange(event.target.value)}
                      className="worksheet-select h-[34px] h-9 w-24 shrink-0 cursor-pointer rounded-r-md border border-l-0 border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-600 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                    >
                      {UNIT_FILL_WEIGHT_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                    </SelectInput>
                  </div>
                </div>
              </div>
            </div>
            </section>

            {leadTimeContent}

            <section aria-label="Project Setup" className="worksheet-subsection surface overflow-hidden project-field-group bg-white">
              <FieldGroupHeader title="Project Setup" icon={Calculator}/>
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel>Setup + QA Cost</FieldLabel>
                  <CostStatusField costId="setup-qa" label="Project setup and QA"><div className="flex">
                    <span className="flex h-9 shrink-0 items-center rounded-l-md border border-r-0 border-zinc-200 bg-zinc-50 px-2.5 text-[0.6rem] font-medium text-zinc-500">$</span>
                    <CurrencyInput type="dollar" value={parseFloat(formData.setupFeeOur) || 0}
                      onChange={value => setFormField("setupFeeOur", String(value))}
                      className={`${manualInputCls} rounded-l-none`} />
                  </div></CostStatusField>
                </div>
                
              </div>
            </section>

            {/* Project Overview */}
            <section aria-label="Project Overview" className="worksheet-subsection surface overflow-hidden project-field-group bg-white">
              <FieldGroupHeader title="Project Overview" icon={FileText} actions={<>
                <StatusBadge status={customer.projectOverview.trim() === generatedOverview.trim() ? "warning" : undefined}>{customer.projectOverview.trim() === generatedOverview.trim() ? "Generated" : "Edited"}</StatusBadge>
                <ActionButton tone="text" size="small" onClick={() => setCustomerField("projectOverview", generatedOverview)}>Reset to generated</ActionButton>
              </>}/>
              <div className="p-4">
              <TextArea
                value={customer.projectOverview}
                onChange={(e) => setCustomerField("projectOverview", e.target.value)}
                rows={2}
                className="min-h-20 w-full resize-y text-xs leading-relaxed"
                placeholder="Auto-generated from project data..."
              />
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
