import ToastFeedback from '@/components/design-system/ToastFeedback';
import {useWorkflowStage} from '@/components/design-system/WorkflowStage';
import EconomicsRail from '@/components/design-system/EconomicsRail';
import AssortmentCostNotice from "@/components/project/AssortmentCostNotice";
import {assortmentActive, standardAssortment} from "@/lib/rawMaterialAssortment";
import {useCrmQuoteApproval} from '@/lib/useCrmQuoteApproval';
import {useUnsavedChanges} from "@/lib/UnsavedChanges";
import CostStatusField from "@/components/project/CostStatusField";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {WorksheetTable,TextInput} from "@/components/design-system/controls";
import QuoteApprovalBar from "@/components/project/QuoteApprovalBar";
import DistributionSection from "@/components/project/DistributionSection";
import InternalCostWorksheet from "@/components/project/InternalCostWorksheet";
import { isDistributionRow } from "@/lib/distributionCharges";
import MainSectionHeader from "@/components/MainSectionHeader";
import { Fragment, useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { BarChart3, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { RequiredToggle, useSectionRequired } from "@/lib/SectionRequiredContext";
import Navbar from "@/components/navbar/Navbar";
import QuotePage from "@/pages/QuotePage";
import ProjectInfoSection from "@/components/project/ProjectInfoSection";
import ProjectDetails, { PackagingCostDatabaseModal } from "@/components/project/ProjectDetails";
import PackagingLevels from "@/components/project/PackagingLevels";
import CoPackingProcesses from "@/components/project/CoPackingProcesses";
import SectionSidebar, { SidebarSection } from "@/components/SectionSidebar";
import CrmStartModal, { CrmParams as CrmStartParams } from "@/components/CrmStartModal";
import { useProject } from "@/lib/ProjectContext";
import { MoqRow, ProjectFormData, AdditionalFeeRow, PackagingLevel, CoPackingProcess, Column, SummaryRow, SummaryTableRow } from "@/lib/types";
import { MoqPricingRow } from "@/lib/ProjectContext";
import { uid } from "@/lib/uid";
import { applySequentialOverages, qtyWithOverage } from "@/lib/quantityMath";
import { computeColumnOutputs } from "@/lib/calculations";
import { processSpeedToGramsPerHour } from "@/lib/weightUnits";
import { fetchPackagingCostAudit, fetchPackagingCostItems, PackagingCostAuditEntry, PackagingCostItem } from "@/lib/packagingCostDatabase";
import { replaceCurrentUrlWithSavedQuote, savedQuoteIdFromLocation } from "@/lib/quoteShareLinks";
import { packagingOperationalQuantities } from "@/lib/packagingLevelsCompat";
import { applyAdjustedRevenueToProjectCostRows, applyPpuDenominatorToProjectCostRows, baseDeliverableUnits, moqDeliverableUnits, packagingLevelPpuOptions, projectPpuUnits, validatePriceAdjustment } from "@/lib/projectCostRows";
import { totalSampleRequirementGrams } from "@/lib/sampleRequirements";
import LeadTimeSection from "@/components/project/LeadTimeSection";
import InvalidPriceAdjustmentAlert from "@/components/project/InvalidPriceAdjustmentAlert";
import CrmQuoteSelectorPage, { CrmQuoteChoice } from "@/components/crm/CrmQuoteSelectorPage";
import { apiUrl } from "@/lib/api";
import { crmLaunchParams } from "@/lib/crmLaunch";

const fmt    = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD" });
const fmtPct = (v: number) => `${v.toFixed(1)}%`;
const REVISION_SOURCE_STORAGE_KEY = "jdi_revision_source";
const SAVED_QUOTES_API = apiUrl("/quotes");

type ProcessCostTotals = { our: number; selling: number };
type CrmQuoteSelectionState = {
  dealId: string;
  dealName: string;
  quotes: CrmQuoteChoice[];
  loading: boolean;
  error: string | null;
};
type ProjectCostBreakdownRow = {
  id: string;
  label: string;
  baselineQty: number | null;
  intakeQty: number | null;
  deliverableQty: number | null;
  sellingPrice: number;
  sellingPpu: number;
  ourCost: number;
  baselineOurCost: number;
  ourPpu: number;
  marginPct: number;
  marginDollars: number;
};
type ProjectCostRow = ProjectCostBreakdownRow & {
  isFirstPackaging?: boolean;
  breakdownRows?: ProjectCostBreakdownRow[];
};
type ProjectCostBuildArgs = {
  formData: ProjectFormData;
  summaryRows: SummaryRow[];
  summaryTableRows: SummaryTableRow[];
  packagingLevels: PackagingLevel[];
  processes: CoPackingProcess[];
  processRows: ReturnType<typeof calculateProcessCosts>["rows"];
  processCostTotals: ProcessCostTotals;
  additionalFees: AdditionalFeeRow[];
  notRequired: Record<string, boolean>;
};

function OutputWindowPortal({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setTarget(document.getElementById("output-window"));
  }, []);

  return target ? createPortal(
    <div className="project-summary-scroll"><EconomicsRail>{children}</EconomicsRail></div>,
    target,
  ) : null;
}

function calculateProcessHours(proc: CoPackingProcess, totalQty: number): number {
  const { processSpeedValue: speed, processSpeedUnit: unit, batchSizeValue: batchSize, efficiencyBuffer } = proc;
  if (speed === 0 || totalQty <= 0) return 0;
  const buffer = 1 - efficiencyBuffer / 100;
  if (buffer <= 0) return 0;
  const gramsPerHour = processSpeedToGramsPerHour(speed, unit);
  if (gramsPerHour > 0) return totalQty / (gramsPerHour * buffer);
  switch (unit) {
    case "units / min": return (totalQty / (speed * buffer)) / 60;
    case "units / hr": return totalQty / (speed * buffer);
    case "batches / hr": {
      const batches = batchSize > 0 ? Math.ceil(totalQty / batchSize) : 1;
      return batches / (speed * buffer);
    }
    case "min / unit": return (totalQty * (speed / buffer)) / 60;
    case "min / batch": {
      const batches = batchSize > 0 ? Math.ceil(totalQty / batchSize) : 1;
      return (batches * (speed / buffer)) / 60;
    }
    case "hrs / batch": {
      const batches = batchSize > 0 ? Math.ceil(totalQty / batchSize) : 1;
      return batches * (speed / buffer);
    }
    default: return 0;
  }
}

function isUnitProcessSpeed(unit: string): boolean {
  return unit.includes("unit") || unit.includes("batch");
}

function processLaborQty(proc: CoPackingProcess, weightG: number, unitWeightG: number): number {
  if (isUnitProcessSpeed(proc.processSpeedUnit)) {
    return unitWeightG > 0 ? weightG / unitWeightG : weightG;
  }
  return weightG;
}

function calculateProcessCosts(processes: CoPackingProcess[], unitWeightG: number) {
  const rows = processes.map(proc => {
    const totalWeightG = qtyWithOverage(proc.units, proc.overageRate);
    const totalUnits = unitWeightG > 0 ? totalWeightG / unitWeightG : totalWeightG;
    const qtyForLabor = processLaborQty(proc, totalWeightG, unitWeightG);
    const hrsRequired = calculateProcessHours(proc, qtyForLabor);
    const operators = proc.numStaff > 0 ? proc.numStaff : 1;
    const laborOur = hrsRequired * proc.laborRate * operators;
    const laborCust = laborOur  ;
    const baselineQtyForLabor = processLaborQty(proc, proc.units, unitWeightG);
    const baselineOur = calculateProcessHours(proc, baselineQtyForLabor) * proc.laborRate * operators;
    const margin = laborCust > 0 ? ((laborCust - laborOur) / laborCust) * 100 : 0;
    return { totalUnits, totalWeightG, laborOur, laborCust, baselineOur, margin };
  });

  const totals: ProcessCostTotals = rows.reduce(
    (sum, row) => ({ our: sum.our + row.laborOur, selling: sum.selling + row.laborCust }),
    { our: 0, selling: 0 },
  );

  return { rows, totals };
}

function makeProjectCostRow(
  label: string,
  intakeQty: number | null,
  deliverableQty: number | null,
  sellingPrice: number,
  ourCost: number,
  extra: Partial<ProjectCostRow> = {},
): ProjectCostRow {
  const sellingPpuDenom = deliverableQty && deliverableQty > 0
    ? deliverableQty
    : intakeQty && intakeQty > 0
      ? intakeQty
      : null;
  const projectCostPpuDenom = deliverableQty && deliverableQty > 0
    ? deliverableQty
    : intakeQty && intakeQty > 0
      ? intakeQty
      : null;
  const sellingPpu = sellingPpuDenom ? sellingPrice / sellingPpuDenom : sellingPrice;
  const ourPpu = projectCostPpuDenom ? ourCost / projectCostPpuDenom : ourCost;
  const baselineQty = extra.baselineQty ?? deliverableQty ?? intakeQty ?? null;
  const baselineOurCost = extra.baselineOurCost ?? ourCost;
  const marginDollars = sellingPrice - ourCost;
  const marginPct = sellingPrice > 0 ? (marginDollars / sellingPrice) * 100 : 0;
  return {
    id: extra.id ?? label,
    label,
    baselineQty,
    intakeQty,
    deliverableQty,
    sellingPrice,
    sellingPpu,
    ourCost,
    baselineOurCost,
    ourPpu,
    marginPct,
    marginDollars,
    ...extra,
  };
}

function buildProjectCostRows({
  formData,
  summaryRows,
  summaryTableRows,
  packagingLevels,
  processes,
  processRows,
  processCostTotals,
  additionalFees,
  notRequired,
}: ProjectCostBuildArgs) {
  const n = (value: unknown) => {
    const parsed = parseFloat(String(value ?? ""));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const summaryTableFor = (label: string) =>
    summaryTableRows.find(row => row.label === label && !row.isLeadTimeSummary);

  const materialTableRow = summaryTableFor("Materials");
  const materialBaseUnits = baseDeliverableUnits(formData, packagingLevels)
    || materialTableRow?.totalUnits
    || 0;
  const unitWeightG = n(formData.unitWeight) * ({ g: 1, oz: 28.3495, lb: 453.592, lbs: 453.592, kg: 1000, mg: 0.001, mL: 1, L: 1000, "fl oz": 29.5735, tsp: 4.928921594, tbsp: 14.786764781, cup: 236.5882365, pt: 473.176473, qt: 946.352946, gal: 3785.411784, "metric ton": 1000000, "US ton": 907184.74 }[formData.unitWeightUnit ?? "g"] ?? 1);
  const sampleRequirementGrams = totalSampleRequirementGrams(formData, packagingLevels);
  const materialOverage = n(formData.materialOverage);
  const baselineMaterialGrams = materialBaseUnits * unitWeightG + sampleRequirementGrams;
  const materialBaseGrams = baselineMaterialGrams * (1 + materialOverage / 100);
  const materialAfterProcessOverage = notRequired["section-processes"]
    ? materialBaseGrams
    : applySequentialOverages(materialBaseGrams, processes.map(process => process.overageRate));
  const materialReqGrams = notRequired["section-packaging-summary"]
    ? materialAfterProcessOverage
    : applySequentialOverages(materialAfterProcessOverage, packagingLevels.map(level => level.overageRate));
  const materialIntakeUnits = materialBaseUnits > 0 && unitWeightG > 0 ? Math.ceil(materialReqGrams / unitWeightG) : null;
  const customerProvidesRawMaterial = (formData.rawMaterialProvider || "customer") === "customer";
  const includeSetup = !notRequired["section-cpo"];
  const includeRawMaterials = !notRequired["section-raw-materials"];
  const includeInventoryHandling = !notRequired["section-inventory-handling"];
  const includeTesting = !notRequired["section-testing"];
  const includePackaging = !notRequired["section-packaging-summary"];
  const includePalletization = !notRequired["section-palletization"];
  const costPerGram = customerProvidesRawMaterial ? 0 : n(formData.costPerGram);

  const assortment = !customerProvidesRawMaterial && assortmentActive(formData.rawMaterialAssortment) ? standardAssortment(formData, packagingLevels, materialReqGrams, materialBaseUnits) : undefined;
  const rawMaterialOur = includeRawMaterials ? assortment?.knownCost ?? materialReqGrams * costPerGram : 0;
  const rawMaterialSelling = rawMaterialOur;
  const rawMaterialBaselineOur = includeRawMaterials ? (assortment ? standardAssortment(formData, packagingLevels, baselineMaterialGrams, materialBaseUnits).knownCost : baselineMaterialGrams * costPerGram) : 0;
  const intakePallets = n((formData as ProjectFormData).numIntakePallets ?? formData.numPallets);
  const intakeFee = n((formData as ProjectFormData).inventoryHandlingFee);

  const intakePalletWeightValue = n((formData as ProjectFormData).intakePalletWeightValue) || 1200;
  const intakePalletWeightUom = (formData as ProjectFormData).intakePalletWeightUom ?? "lbs";
  const intakePalletWeightLbs = intakePalletWeightValue * ({ lbs: 1, kg: 2.20462, g: 0.00220462, oz: 0.0625, "metric ton": 2204.62, t: 2204.62 }[intakePalletWeightUom] ?? 1);
  const baselineIntakePallets = baselineMaterialGrams > 0 && intakePalletWeightLbs > 0
    ? Math.ceil((baselineMaterialGrams / 453.592) / intakePalletWeightLbs)
    : 0;
  const inventoryHandlingBaselineOur = includeInventoryHandling ? intakeFee * baselineIntakePallets : 0;
  const inventoryHandlingOur = includeInventoryHandling ? intakeFee * intakePallets : 0;
  const inventoryHandlingSelling = inventoryHandlingOur ;
  const testingEnabled = includeTesting && formData.testingEnabled !== "false";

  const testingRows = testingEnabled
    ? (formData.testingRows ?? []).filter(row => (row.cost ?? 0) > 0)
    : [];
  const testingDetailRows = testingRows.map((row, index) => {
    const testName = row.testType === "Custom" ? (row.customTestName || "Custom") : row.testType;
    const skus = (row.numSkus ?? n(formData.numSkus)) || 1;
    const our = (row.cost ?? 0) * skus;
    const selling = our ;
    return makeProjectCostRow(
      `Testing - ${testName || `Test ${index + 1}`}`,
      skus,
      skus,
      selling,
      our,
      { id: `testing-${row.id ?? index}`, baselineQty: skus },
    );
  }).filter(row => row.sellingPrice > 0 || row.ourCost > 0);
  const packagingLabels = summaryTableRows
    .filter(row =>
      !row.isLeadTimeSummary &&
      !["Setup / QA Fee", "Materials"].includes(row.label) && !isDistributionRow(row.label) &&
      !row.label.startsWith("Testing"),
    )
    .map(row => row.label);
  const firstPackagingLabel = packagingLabels[0] ?? "";
  const getPackagingLevel = (label: string) => {
    const index = packagingLabels.indexOf(label);
    return index >= 0 ? packagingLevels[index] : undefined;
  };
  const allCharges = packagingLevels[0]?.manualCharges ?? [];
  const packagingOperationalQtys = packagingOperationalQuantities(
    packagingLevels,
    packagingLevels.map(level => level.cpoRequiredQty != null && level.cpoRequiredQty > 0 ? level.cpoRequiredQty : level.units),
    [materialOverage, ...processes.map(process => process.overageRate)],
  );
  const manualChargeRowsForLevel = (level: PackagingLevel | undefined): ProjectCostBreakdownRow[] => {
    if (!level) return [];
    const baseUnits = level.cpoRequiredQty != null && level.cpoRequiredQty > 0 ? level.cpoRequiredQty : (level.units > 0 ? level.units : 0);
    return allCharges
      .filter(charge => !charge.levelId || charge.levelId === level.id)
      .map(charge => {
        const total = charge.basis === "per_unit" ? charge.amount * baseUnits : charge.amount;
        return makeProjectCostRow(
          `Manual Charge - ${charge.name}`,
          charge.basis === "per_unit" ? baseUnits : 1,
          charge.basis === "per_unit" ? baseUnits : 1,
          total,
          total,
          { id: `manual-${level.id}-${charge.id}`, baselineQty: charge.basis === "per_unit" ? baseUnits : 1 },
        );
      })
      .filter(row => row.sellingPrice > 0 || row.ourCost > 0);
  };

  const processDetailRows = processes.map((proc, index) => {
    const detail = processRows[index];
    const deliverableQty = unitWeightG > 0 ? proc.units / unitWeightG : (proc.units || null);
    const intakeQty = detail?.totalUnits ?? (proc.units ? qtyWithOverage(proc.units, proc.overageRate) : null);
    return makeProjectCostRow(
      proc.name || `Process ${index + 1}`,
      intakeQty,
      deliverableQty,
      detail?.laborCust ?? 0,
      detail?.laborOur ?? 0,
      {
        id: proc.id,
        baselineQty: deliverableQty,
        baselineOurCost: detail?.baselineOur ?? 0,
      },
    );
  }).filter(row => row.sellingPrice > 0 || row.ourCost > 0);

  const makeMaterialTotalRow = () => {
    const breakdownRows = [
      makeProjectCostRow("Raw Material", materialIntakeUnits, materialBaseUnits || null, rawMaterialSelling, rawMaterialOur, { id: "raw-material", baselineQty: materialBaseUnits || null, baselineOurCost: rawMaterialBaselineOur }),
      makeProjectCostRow("Inventory Handling", intakePallets || null, intakePallets || null, inventoryHandlingSelling, inventoryHandlingOur, { id: "inventory-handling", baselineQty: baselineIntakePallets || null, baselineOurCost: inventoryHandlingBaselineOur }),
      ...testingDetailRows,
    ].filter(detail => detail.sellingPrice > 0 || detail.ourCost > 0);
    const combinedSelling = breakdownRows.reduce((sum, detail) => sum + detail.sellingPrice, 0);
    const combinedOur = breakdownRows.reduce((sum, detail) => sum + detail.ourCost, 0);
    const combinedBaselineOur = breakdownRows.reduce((sum, detail) => sum + detail.baselineOurCost, 0);
    return combinedSelling > 0 || combinedOur > 0
      ? makeProjectCostRow("Material - Total", materialIntakeUnits, materialBaseUnits || null, combinedSelling, combinedOur, { id: "material-total", baselineQty: materialBaseUnits || null, breakdownRows, baselineOurCost: combinedBaselineOur })
      : null;
  };
  const materialTotalRow = makeMaterialTotalRow();
  const baseRows = [
    ...(!summaryRows.some(row => row.label === "Materials") && materialTotalRow ? [materialTotalRow] : []),
    ...summaryRows.flatMap(row => {
    const tableRow = summaryTableFor(row.label);
    const level = getPackagingLevel(row.label);
    const isSetup = row.label === "Setup / QA Fee";
    const isMaterial = row.label === "Materials";
    const isFirstPackaging = row.label === firstPackagingLabel;

    if (isSetup) {
      if (!includeSetup) return [];
      const setupRows = [makeProjectCostRow(row.label, 1, 1, row.customerPrice, row.ourCosts)];
      return setupRows;
    }

    if (isMaterial) {
      return materialTotalRow ? [materialTotalRow] : [];
    }
    if (row.label.startsWith("Testing")) return [];
    if (isDistributionRow(row.label) && !includePalletization) return [];
    if (!includePackaging && !isDistributionRow(row.label)) return [];

    const deliverableQty = level
      ? (level.cpoRequiredQty ?? level.units ?? tableRow?.totalUnits ?? null)
      : tableRow?.totalUnits ?? (isSetup ? 1 : null);
    const levelIndex = level ? packagingLevels.indexOf(level) : -1;
    const intakeQty = level && deliverableQty != null
      ? packagingOperationalQtys[levelIndex]?.requiredUnits ?? deliverableQty
      : tableRow?.totalUnits ?? null;
    const manualChargeRows = manualChargeRowsForLevel(level);
    const manualSelling = manualChargeRows.reduce((sum, detail) => sum + detail.sellingPrice, 0);
    const manualOur = manualChargeRows.reduce((sum, detail) => sum + detail.ourCost, 0);
    const baseSelling = row.customerPrice;
    const baseOur = row.ourCosts;
    const baseUnits = level && deliverableQty != null ? deliverableQty : (tableRow?.totalUnits ?? 0);
    const baselinePackoutOutput = level
      ? computeColumnOutputs(
          level.fillRatePerMin,
          level.efficiencyBuffer,
          level.wageRate,
          level.numStaff,
          level.hrsPerShift,
          level.workingDays,
          level.packagingWeightG,
          baseUnits,
          0,
          level.costPerUnit,
          0,
          level.labelApplyRate,
          level.tabsEnabled ? (level.tabApplyRate ?? 0) : 0,
        )
      : null;
    const baselineLabelCost = level?.labelEnabled ? level.labelPrintCost : 0;
    const baselineTabCost = level?.tabsEnabled ? level.tabCostPerUnit : 0;
    const baselineManual = level ? (level.manualCharges ?? []).reduce((sum, charge) => sum + (charge.basis === "per_unit" ? charge.amount * baseUnits : charge.amount), 0) : 0;
    const baselinePackoutOur = level
      ? (baseUnits * ((level.costPerUnit ?? 0) + baselineLabelCost + baselineTabCost)) + (baselinePackoutOutput?.ourLaborCost ?? 0) + baselineManual
      : baseOur;
    const sellingPrice = baseSelling + manualSelling + (isFirstPackaging ? processCostTotals.selling : 0);
    const ourCost = baseOur + manualOur + (isFirstPackaging ? processCostTotals.our : 0);
    const baselineOurCost = baselinePackoutOur
      + (isFirstPackaging ? processDetailRows.reduce((sum, detail) => sum + detail.baselineOurCost, 0) : 0);
    const breakdownRows = [
      makeProjectCostRow(`${row.label} Packaging Cost`, intakeQty, deliverableQty, baseSelling, baseOur, { id: `${row.label}-packaging`, baselineQty: baseUnits || null, baselineOurCost: baselinePackoutOur }),
      ...manualChargeRows,
      ...(isFirstPackaging ? processDetailRows : []),
    ].filter(detail => detail.sellingPrice > 0 || detail.ourCost > 0);

    return [makeProjectCostRow(row.label, intakeQty, deliverableQty, sellingPrice, ourCost, {
      id: row.label,
      baselineQty: baseUnits || null,
      isFirstPackaging,
      breakdownRows,
      baselineOurCost,
    })];
    })];
  const internalCostBase = baseRows.reduce((sum, row) => sum + row.ourCost, 0);
  const feeDenom = projectPpuUnits(formData, packagingLevels, baseRows);
  const additionalFeeRows = (additionalFees ?? [])
    .filter(fee => fee.amount > 0)
    .map(fee => {
      const label = fee.type?.trim() || "Additional Cost / Fee";
      const our = fee.mode === "%"
        ? internalCostBase * fee.amount
        : fee.amount * feeDenom;
      return makeProjectCostRow(label, feeDenom || null, feeDenom || null, 0, our, { id: `additional-fee-${fee.id}` });
    })
    .filter(row => row.ourCost > 0);
  const atCost = (row: ProjectCostRow): ProjectCostRow => makeProjectCostRow(
    row.label, row.intakeQty, row.deliverableQty, row.ourCost, row.ourCost,
    { id: row.id, baselineQty: row.baselineQty, baselineOurCost: row.baselineOurCost,
      isFirstPackaging: row.isFirstPackaging, breakdownRows: row.breakdownRows?.map(detail => ({ ...detail, sellingPrice: detail.ourCost, sellingPpu: detail.ourPpu, marginPct: 0, marginDollars: 0 })) },
  );
  const rows = [...baseRows, ...additionalFeeRows].map(atCost);

  const totals = rows.reduce(
    (sum, row) => ({ sellingPrice: sum.sellingPrice + row.sellingPrice, ourCost: sum.ourCost + row.ourCost }),
    { sellingPrice: 0, ourCost: 0 },
  );
  const totalPpuDenom = projectPpuUnits(formData, packagingLevels, rows);
  return { rows: applyPpuDenominatorToProjectCostRows(rows, totalPpuDenom), totals, totalPpuDenom };
}

/** Plain text input that holds local string state while typing; commits parsed float on blur. */
function NumInput({ value, onChange, className, placeholder, ariaLabel }: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [local, setLocal] = useState(value === 0 ? "" : String(value));
  useEffect(() => { setLocal(value === 0 ? "" : String(value)); }, [value]);
  return (
    <TextInput aria-label={ariaLabel}
      type="text"
      inputMode="decimal"
      value={local}
      placeholder={placeholder}
      onChange={e => setLocal(e.target.value)}
      onBlur={() => { const n = parseFloat(local); onChange(isNaN(n) ? 0 : n); }}
      className={className}
    />
  );
}

// ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ Shared input styles (mirrors ProjectDetails token set) ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬
interface LeftContentProps {
  expanded:     boolean;
  moqRows:      MoqRow[];
  setMoqRows:   React.Dispatch<React.SetStateAction<MoqRow[]>>;
  formData:     ProjectFormData;
  setFormField: (field: keyof ProjectFormData, value: string) => void;
  packagingLevels:    PackagingLevel[];
  setPackagingLevels: React.Dispatch<React.SetStateAction<PackagingLevel[]>>;
  selectedPpuLevelId: string;
  setSelectedPpuLevelId: React.Dispatch<React.SetStateAction<string>>;
  scaledColumns: Column[];
  moqQty:    number;
  projectType: string;
  setProjectType: React.Dispatch<React.SetStateAction<"standard" | "copacking">>;
  coPackingProcesses: CoPackingProcess[];
  setCoPackingProcesses: React.Dispatch<React.SetStateAction<CoPackingProcess[]>>;
  summaryRows:      SummaryRow[];
  summaryTableRows: SummaryTableRow[];
  ppuUnits:         number;
  allMoqResults:    MoqPricingRow[];
  whatIfPpus:       Record<number, string>;
  setWhatIfPpus:    React.Dispatch<React.SetStateAction<Record<number, string>>>;
  costPpuOverrides: Record<number, string>;
  additionalFees:    AdditionalFeeRow[];
  setAdditionalFees: React.Dispatch<React.SetStateAction<AdditionalFeeRow[]>>;
  processLevels:     PackagingLevel[];
  setProcessLevels:  React.Dispatch<React.SetStateAction<PackagingLevel[]>>;
  activeMoqId:        number;
  packagingCostItems: PackagingCostItem[];
  onOpenPackagingCostDatabase: () => void;
}





function LeftContent({ expanded: _expanded, moqRows: _moqRows, setMoqRows: _setMoqRows, formData, setFormField, packagingLevels, setPackagingLevels, selectedPpuLevelId, setSelectedPpuLevelId, scaledColumns, moqQty, projectType: _projectType, setProjectType: _setProjectType, coPackingProcesses: _coPackingProcesses, setCoPackingProcesses: _setCoPackingProcesses, summaryRows, summaryTableRows, ppuUnits, allMoqResults, whatIfPpus, setWhatIfPpus, costPpuOverrides, additionalFees, setAdditionalFees, processLevels: _processLevels, setProcessLevels: _setProcessLevels, activeMoqId, packagingCostItems, onOpenPackagingCostDatabase }: LeftContentProps) {
  const { notRequired } = useSectionRequired();
  const {detailSections}=useProject();
  
  const [additionalFeesOpen, setAdditionalFeesOpen] = useState(true);
  
  const localNumber = (value: string | number | undefined) => parseFloat(String(value ?? "0")) || 0;
  const localGramsPerUnit: Record<string, number> = { g: 1, oz: 28.3495, lb: 453.592, lbs: 453.592, kg: 1000, mg: 0.001, mL: 1, L: 1000, "fl oz": 29.5735, tsp: 4.928921594, tbsp: 14.786764781, cup: 236.5882365, pt: 473.176473, qt: 946.352946, gal: 3785.411784, "metric ton": 1000000, "US ton": 907184.74 };
  const unitWeightG = localNumber(formData.unitWeight) * (localGramsPerUnit[formData.unitWeightUnit ?? "g"] ?? 1);
  const baselineRequiredUnits = packagingLevels[0]?.cpoRequiredQty && packagingLevels[0].cpoRequiredQty! > 0
    ? packagingLevels[0].cpoRequiredQty!
    : (packagingLevels[0]?.units || ppuUnits || 0);
  const rawMaterialOverageRate = localNumber(formData.materialOverage);
  const sampleRequirementGrams = totalSampleRequirementGrams(formData, packagingLevels);
  const rawMaterialBaseGrams = (baselineRequiredUnits * unitWeightG + sampleRequirementGrams) * (1 + rawMaterialOverageRate / 100);
  const materialAfterProcessOverage = notRequired["section-processes"]
    ? rawMaterialBaseGrams
    : applySequentialOverages(rawMaterialBaseGrams, _coPackingProcesses.map(process => process.overageRate));
  
  const runningRawMaterialGrams = notRequired["section-packaging-summary"]
    ? materialAfterProcessOverage
    : applySequentialOverages(materialAfterProcessOverage, packagingLevels.map(level => level.overageRate));
  const totalRequiredUnits = unitWeightG > 0 ? runningRawMaterialGrams / unitWeightG : 0;
  
  
  const roundedRequiredUnits = Math.round(totalRequiredUnits);
  
  
  
  
  const processCostSummary = notRequired["section-processes"]
    ? { rows: [], totals: { our: 0, selling: 0 } }
    : calculateProcessCosts(_coPackingProcesses, unitWeightG);
  const projectCostSummary = buildProjectCostRows({
    formData,
    summaryRows,
    summaryTableRows,
    packagingLevels,
    processes: _coPackingProcesses,
    processRows: processCostSummary.rows,
    processCostTotals: processCostSummary.totals,
    additionalFees: notRequired["section-additional-costs"] ? [] : additionalFees,
    notRequired,
  });
  const adjustedProjectRevenue = (() => {
    const parsePositive = (raw: string | undefined) => {
      if (raw === undefined || raw === "") return null;
      const parsed = parseFloat(raw);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    };
    const activeMoqResult = allMoqResults.find(result => result.moqRow.id === activeMoqId);
    const activeMoqPpu = parsePositive(activeMoqResult ? whatIfPpus[activeMoqResult.moqRow.id] : undefined);
    if (activeMoqResult && activeMoqPpu != null) {
      const deliverableUnits = moqDeliverableUnits(activeMoqResult.moqRow, projectCostSummary.totalPpuDenom);
      return activeMoqPpu * deliverableUnits;
    }

    const projectPpu = parsePositive(whatIfPpus[0]);
    const denom = projectCostSummary.totalPpuDenom > 0 ? projectCostSummary.totalPpuDenom : ppuUnits;
    if (projectPpu != null && denom > 0) return projectPpu * denom;

    return undefined;
  })();
  return (
    <>
      <ProjectInfoSection
        leadTimeContent={(
          <LeadTimeSection
            sectionId="section-lead-time"
            formData={formData}
            setFormField={setFormField}
            processes={_coPackingProcesses}
            summaryTableRows={summaryTableRows}
            includeProcesses={!notRequired["section-processes"]}
            includePackaging={!notRequired["section-packaging-summary"]}
            embedded
          />
        )}
      />
      <ProjectDetails
        formData={formData}
        setFormField={setFormField}
        inboundRequiredUnits={roundedRequiredUnits}
        rawMaterialRequiredGrams={runningRawMaterialGrams}
      />

      <div className="mb-4 px-4 md:px-6 lg:px-0">
        <CoPackingProcesses
          processes={_coPackingProcesses}
          setProcesses={_setCoPackingProcesses}
        />
      </div>
      <div className="mb-4 flex items-start gap-5 px-4 md:px-6 lg:px-0">
        <PackagingLevels
          packagingLevels={packagingLevels}
          setPackagingLevels={setPackagingLevels}
          packagingCostItems={packagingCostItems}
          onOpenPackagingCostDatabase={onOpenPackagingCostDatabase}
          className="max-w-6xl w-full min-w-0 overflow-hidden rounded-lg border border-zinc-200 bg-white"
        />
      </div>
      <DistributionSection
        formData={formData}
        setFormField={setFormField}
        scaledColumns={scaledColumns}
        moqQty={moqQty}
      />
      {/* ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ Additional Costs & Fees ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ */}
      <div id="section-additional-costs" className="mx-4 mb-4 flex scroll-mt-20 flex-col items-start gap-5 md:mx-6 lg:mx-0 xl:flex-row">
        <div className="max-w-6xl w-full flex-1 min-w-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
          <MainSectionHeader title="Additional Costs and Fees" open={additionalFeesOpen} onToggle={() => setAdditionalFeesOpen(open => !open)}
            badge={<span className="rounded border border-gray-200 bg-gray-100 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wider text-zinc-600">Internal Only</span>}
            actions={<>
              {additionalFeesOpen && !notRequired["section-additional-costs"] && (
                <button
                  type="button"
                  onClick={() => setAdditionalFees(prev => [...prev, { id: String(uid()), type: "", amount: 0, mode: "$" }])}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[0.68rem] font-semibold text-[#e8473f] border border-[#e8473f]/40 rounded-md hover:bg-red-50 hover:border-[#e8473f]/70 transition-colors"
                >
                  <Plus size={11} strokeWidth={2.5} />Add Row
                </button>
              )}
              <RequiredToggle sectionId="section-additional-costs" />
            </>} />
          {additionalFeesOpen && !notRequired["section-additional-costs"] && (additionalFees.length === 0 ? (
            <p className="py-3 text-center text-[0.65rem] text-zinc-600 italic">No additional fees - click Add Row</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {additionalFees.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                  <TextInput
                    type="text"
                    value={row.type}
                    onChange={(e) => setAdditionalFees(prev => prev.map(r => r.id === row.id ? { ...r, type: e.target.value } : r))}
                    placeholder="Fee label..."
                    className="flex-1 h-7 px-2 text-xs text-zinc-950 border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#e8473f] focus:border-[#e8473f] transition placeholder:text-zinc-500 rounded"
                  />
                  <div className="flex items-center border border-gray-200 rounded overflow-hidden h-7 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAdditionalFees(prev => prev.map(r => r.id === row.id ? { ...r, mode: r.mode === "$" ? "%" : "$" } : r))}
                      className={`px-2 h-7 text-[0.65rem] font-semibold transition-colors border-r border-gray-200 ${row.mode === "$" ? "bg-[#e8473f] text-white" : "bg-gray-50 text-zinc-600 hover:text-zinc-900"}`}
                    >$</button>
                    <button
                      type="button"
                      onClick={() => setAdditionalFees(prev => prev.map(r => r.id === row.id ? { ...r, mode: r.mode === "%" ? "$" : "%" } : r))}
                      className={`px-2 h-7 text-[0.65rem] font-semibold transition-colors ${row.mode === "%" ? "bg-[#e8473f] text-white" : "bg-gray-50 text-zinc-600 hover:text-zinc-900"}`}
                    >%</button>
                  </div>
                  <div className="w-60 max-w-full shrink-0">
                    <CostStatusField costId={`additional:${row.id}`} label={row.type||"Additional cost"}><CurrencyInput
                      type={row.mode === "$" ? "dollar" : "percent"}
                      value={row.mode === "$" ? row.amount : row.amount * 100}
                      onChange={(v) => setAdditionalFees(prev => prev.map(r =>
                        r.id === row.id ? { ...r, amount: row.mode === "$" ? v : v / 100 } : r
                      ))}
                      className="h-7 w-full px-2 text-xs text-right border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#e8473f] rounded"
                    /></CostStatusField>
                  <p className="mt-1 text-[0.55rem] text-zinc-500">{row.mode === "%" ? "of base project cost" : "per finished unit"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdditionalFees(prev => prev.filter(r => r.id !== row.id))}
                    className="shrink-0 text-zinc-500 hover:text-red-400 transition-colors text-sm leading-none"
                    title="Remove row"
                  >x</button>
                </div>
              ))}
            </div>
          ))}
        </div>
        
      </div>
      <div id="section-price-adjustment" className="mx-4 mb-4 flex scroll-mt-20 flex-col gap-5 md:mx-6 lg:mx-0">
      <InternalCostWorksheet input={{summary:projectCostSummary,form:formData,levels:packagingLevels,columns:scaledColumns,processes:_coPackingProcesses,details:detailSections,summaryTable:summaryTableRows,fees:additionalFees,notRequired,rawGrams:runningRawMaterialGrams}} sellingFigure={adjustedProjectRevenue??projectCostSummary.totals.sellingPrice} manualSelling={adjustedProjectRevenue!==undefined}/>
        <OutputWindowPortal>
          <PriceAdjustmentOutputPanel
            projectCostSummary={projectCostSummary}
            adjustedRevenue={adjustedProjectRevenue}
            packagingLevels={packagingLevels}
            selectedPpuLevelId={selectedPpuLevelId}
            setSelectedPpuLevelId={setSelectedPpuLevelId}
            pricingControls={<div className="summary-pricing-controls" aria-label="Pricing controls"><PriceAdjustmentSection
          summaryRows={summaryRows}
          ppuUnits={ppuUnits}
          allMoqResults={allMoqResults}
          whatIfPpus={whatIfPpus}
          setWhatIfPpus={setWhatIfPpus}
          costPpuOverrides={costPpuOverrides}
          processCostTotals={processCostSummary.totals}
          projectCostTotals={projectCostSummary.totals}
          projectCostPpuDenom={projectCostSummary.totalPpuDenom}
        /></div>}
          />
        </OutputWindowPortal>
      </div>
    </>
  );
}

// ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ Price Adjustment section (end of left column) ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬
interface PriceAdjustmentSectionProps {
  summaryRows:   SummaryRow[];
  ppuUnits:      number;
  allMoqResults: MoqPricingRow[];
  whatIfPpus:    Record<number, string>;
  setWhatIfPpus: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  costPpuOverrides: Record<number, string>;
  processCostTotals: ProcessCostTotals;
  projectCostTotals: { sellingPrice: number; ourCost: number };
  projectCostPpuDenom: number;
}

function RevenueMarginPills({ revenue, cost }: { revenue: number; cost: number }) {
  const marginDollars = revenue - cost;
  const marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
  const tone = marginDollars >= 0
    ? "text-zinc-800"
    : "text-red-700";

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <span className={`inline-flex min-h-8 items-center gap-2 px-2 py-1 text-xs tabular-nums ${tone}`}>
        <span className="uppercase tracking-wide opacity-75">Margin $</span>
        <strong className="text-xs"><TextMorph>{fmt(marginDollars)}</TextMorph></strong>
      </span>
      <span className={`inline-flex min-h-8 items-center gap-2 border-l border-zinc-200 px-2 py-1 text-xs tabular-nums ${tone}`}>
        <span className="uppercase tracking-wide opacity-75">Margin %</span>
        <strong className="text-xs"><TextMorph>{fmtPct(marginPercent)}</TextMorph></strong>
      </span>
    </div>
  );
}

function PriceAdjustmentSection({
  summaryRows, ppuUnits, allMoqResults,
  whatIfPpus, setWhatIfPpus, costPpuOverrides, processCostTotals, projectCostTotals, projectCostPpuDenom,
}: PriceAdjustmentSectionProps) {
  const marginColor = (pct: number) =>
    pct >= 65 ? "text-green-700" : pct >= 50 ? "text-amber-600" : "text-red-600";

  const whatIfRows = allMoqResults.map((r) => {
    const rowDeliverableUnits = moqDeliverableUnits(r.moqRow, r.ppuDenominator);
    const processCostPPU = rowDeliverableUnits > 0 ? processCostTotals.our / rowDeliverableUnits : 0;
    const processSellingPPU = rowDeliverableUnits > 0 ? processCostTotals.selling / rowDeliverableUnits : 0;
    const baselinePPU = rowDeliverableUnits > 0
      ? r.totalCustomerPrice / rowDeliverableUnits + processSellingPPU
      : r.ppu + processSellingPPU;
    const basePPU = rowDeliverableUnits === projectCostPpuDenom && rowDeliverableUnits > 0 ? projectCostTotals.ourCost / rowDeliverableUnits : baselinePPU;
    const inputStr = whatIfPpus[r.moqRow.id];
    const adjPPU   = inputStr !== undefined && inputStr !== "" ? parseFloat(inputStr) : basePPU;
    const isCustom = inputStr !== undefined && inputStr !== "" && !isNaN(adjPPU) && adjPPU !== basePPU;
    const costStr  = costPpuOverrides[r.moqRow.id];
    const costPPU  = costStr !== undefined && costStr !== ""
      ? parseFloat(costStr)
      : rowDeliverableUnits === projectCostPpuDenom && rowDeliverableUnits > 0 ? projectCostTotals.ourCost / rowDeliverableUnits : (rowDeliverableUnits > 0 ? r.totalOurCost / rowDeliverableUnits : r.ppuCost) + processCostPPU;
    const marginPct = adjPPU > 0 && costPPU > 0 ? ((adjPPU - costPPU) / adjPPU) * 100 : 0;
    const revenue   = adjPPU * rowDeliverableUnits;
    const ourTotal  = costPPU * rowDeliverableUnits;
    return { r, adjPPU, costPPU, marginPct, revenue, ourTotal, isCustom };
  });

  const wiTotalRevenue = whatIfRows.reduce((s, w) => s + w.revenue,  0);
  const wiTotalOur     = whatIfRows.reduce((s, w) => s + w.ourTotal, 0);
  const wiAvgMargin    = wiTotalRevenue > 0 ? ((wiTotalRevenue - wiTotalOur) / wiTotalRevenue) * 100 : 0;
  const hasAdj         = Object.keys(whatIfPpus).length > 0;

  const baseCustomer = projectCostTotals.sellingPrice || (summaryRows.reduce((s, r) => s + r.customerPrice, 0) + processCostTotals.selling);
  const baseOur      = projectCostTotals.ourCost || (summaryRows.reduce((s, r) => s + r.ourCosts, 0) + processCostTotals.our);
  const effectivePpuUnits = projectCostPpuDenom > 0 ? projectCostPpuDenom : ppuUnits;
  const computedCost = effectivePpuUnits > 0 && baseOur > 0 ? baseOur / effectivePpuUnits : 0;
  const adjPpuStr0   = whatIfPpus[0];
  const baselinePPU  = effectivePpuUnits > 0 && baseCustomer > 0 ? baseCustomer / effectivePpuUnits : 0;
  const adjPpuVal0   = adjPpuStr0 !== undefined && adjPpuStr0 !== "" ? parseFloat(adjPpuStr0) : baselinePPU;
  const adjRevenue0  = effectivePpuUnits > 0 ? adjPpuVal0 * effectivePpuUnits : baseCustomer;
  const effectiveCostTotal0 = computedCost > 0 && effectivePpuUnits > 0 ? computedCost * effectivePpuUnits : baseOur;
  const marginPct0   = adjRevenue0 > 0 ? ((adjRevenue0 - effectiveCostTotal0) / adjRevenue0) * 100 : 0;
  const isCustom0    = adjPpuStr0 !== undefined && adjPpuStr0 !== "";
  const displayedRevenue = whatIfRows.length > 0 ? wiTotalRevenue : adjRevenue0;
  const displayedCost = whatIfRows.length > 0 ? wiTotalOur : effectiveCostTotal0;

  return (
    <div className="project-cost-panel max-w-6xl w-full min-w-0 overflow-hidden border border-zinc-200 bg-white">
      <div className="w-full">
        {/* Header */}
        <MainSectionHeader title="Economics and Summary" actions={<>
          {hasAdj && (
            <button
              type="button"
              onClick={() => setWhatIfPpus({})}
              className="ml-auto h-7 rounded-md border border-zinc-200 bg-white px-2.5 text-[0.65rem] font-semibold text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950"
            >
              Reset All
            </button>
          )}
        </>} />

        {/* Table */}
        <div className="overflow-x-auto bg-white">
          <WorksheetTable className="w-full border-collapse">
            <thead>
              <tr className="bg-zinc-50/80">
                <th className="py-2 px-3 text-right text-[0.6rem] font-semibold text-zinc-600 uppercase tracking-wider border-b-2 border-gray-900">Cost PPU</th>
                <th className="py-2 px-3 text-center text-[0.6rem] font-semibold text-zinc-700 uppercase tracking-wider border-b-2 border-gray-900">Sell PPU</th>
                <th className="py-2 px-3 text-center text-[0.6rem] font-semibold text-zinc-700 uppercase tracking-wider border-b-2 border-gray-900">Margin %</th>
                <th className="py-2 px-3 text-right text-[0.6rem] font-semibold text-zinc-600 uppercase tracking-wider border-b-2 border-gray-900 bg-[#FEF2F2]">Total Revenue</th>
              </tr>
            </thead>
            <tbody>
              {whatIfRows.length === 0 ? (
                <tr className="border-b border-gray-100">
                  <td className="py-1.5 px-3 text-right text-xs text-zinc-600 font-medium tabular-nums">
                    <TextMorph>{computedCost > 0 ? fmt(computedCost) : "-"}</TextMorph>
                  </td>
                  <td className="py-1 px-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <span className="text-xs text-zinc-600">$</span>
                      <CurrencyInput ariaLabel="Sell PPU" type="dollar"
                        value={adjPpuVal0}
                        onChange={(v) => setWhatIfPpus(prev => ({ ...prev, [0]: String(v) }))}
                        className="w-24 h-7 rounded-md border border-zinc-300 bg-white px-2 text-right text-xs font-medium shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                      />
                      {isCustom0 && (
                        <button type="button"
                          onClick={() => setWhatIfPpus(prev => { const n = { ...prev }; delete n[0]; return n; })}
                          className="text-zinc-500 hover:text-zinc-700 text-sm leading-none" title="Reset">Reset</button>
                      )}
                    </div>
                  </td>
                  <td className="py-1 px-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <CurrencyInput ariaLabel="Gross margin percent" type="percent"
                        value={marginPct0}
                        onChange={(m) => {
                          const clampedM = Math.min(m / 100, 0.9999);
                          const newAdj = clampedM < 1 && computedCost > 0 ? computedCost / (1 - clampedM) : adjPpuVal0;
                          setWhatIfPpus(prev => ({ ...prev, [0]: String(newAdj) }));
                        }}
                        className={`w-20 h-7 rounded-md border border-zinc-300 bg-white px-2 text-right text-xs font-medium shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10 ${marginColor(marginPct0)}`}
                      />
                      <span className="text-xs text-zinc-600">%</span>
                    </div>
                  </td>
                  <td className="py-1.5 px-3 text-right text-xs font-semibold text-zinc-900 bg-[#FEF2F2]">
                    <TextMorph>{adjRevenue0 > 0 ? fmt(adjRevenue0) : "-"}</TextMorph>
                  </td>
                </tr>
              ) : (
                whatIfRows.map(({ r, adjPPU, costPPU, marginPct, revenue, isCustom }) => {
                  const onAdjPpuChange = (v: number) => setWhatIfPpus(prev => ({ ...prev, [r.moqRow.id]: String(v) }));
                  const onMarginChange = (m: number) => {
                    const clampedM = Math.min(m / 100, 0.9999);
                    const newAdj = clampedM < 1 && costPPU > 0 ? costPPU / (1 - clampedM) : adjPPU;
                    setWhatIfPpus(prev => ({ ...prev, [r.moqRow.id]: String(newAdj) }));
                  };
                  return (
                    <tr key={r.moqRow.id} className="border-b border-gray-100 hover:bg-zinc-50/70">
                      <td className="py-1.5 px-3 text-right text-xs text-zinc-600 font-medium tabular-nums">
                        <TextMorph>{costPPU > 0 ? fmt(costPPU) : "-"}</TextMorph>
                      </td>
                      <td className="py-1 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className="text-xs text-zinc-600">$</span>
                          <NumInput ariaLabel={`Sell PPU for ${r.moqRow.individualUnits||r.moqRow.moq} finished units`}
                            value={whatIfPpus[r.moqRow.id] !== undefined ? parseFloat(whatIfPpus[r.moqRow.id]) : adjPPU}
                            onChange={onAdjPpuChange}
                            className="w-24 h-7 rounded-md border border-zinc-300 bg-white px-2 text-right text-xs font-medium shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                          />
                          {isCustom && (
                            <button type="button"
                              onClick={() => setWhatIfPpus(prev => { const n = { ...prev }; delete n[r.moqRow.id]; return n; })}
                              className="text-zinc-500 hover:text-zinc-700 text-sm leading-none" title="Reset to original">Reset</button>
                          )}
                        </div>
                      </td>
                      <td className="py-1 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <NumInput ariaLabel={`Gross margin for ${r.moqRow.individualUnits||r.moqRow.moq} finished units`}
                            value={marginPct}
                            onChange={onMarginChange}
                            className={`w-20 h-7 rounded-md border border-zinc-300 bg-white px-2 text-right text-xs font-medium shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10 ${marginColor(marginPct)}`}
                          />
                          <span className="text-xs text-zinc-600">%</span>
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right text-xs font-semibold text-zinc-900 bg-[#FEF2F2]">
                        <TextMorph>{fmt(revenue)}</TextMorph>
                      </td>
                    </tr>
                  );
                })
              )}
              {whatIfRows.length > 0 && (
                <tr data-scenario-total className="border-t-2 border-gray-900 bg-zinc-50">
                  <td className="py-2 px-3 text-xs font-bold text-zinc-950 italic">TOTALS</td>
                  <td className="py-2 px-3 text-right text-xs text-zinc-600">-</td>
                  <td className={`py-2 px-3 text-right text-xs font-bold bg-[#FEF2F2] ${marginColor(wiAvgMargin)}`}>
                    <TextMorph>{fmtPct(wiAvgMargin)}</TextMorph>
                  </td>
                  <td className="py-2 px-3 text-right text-xs font-bold text-zinc-950 bg-[#FEF2F2]">
                    <TextMorph>{fmt(wiTotalRevenue)}</TextMorph>
                  </td>
                </tr>
              )}
            </tbody>
          </WorksheetTable>
        </div>
        {displayedRevenue > 0 && (
          <div className="flex items-center justify-end border-t border-zinc-100 bg-zinc-50/70 px-4 py-3">
            <RevenueMarginPills revenue={displayedRevenue} cost={displayedCost} />
          </div>
        )}
      </div>
    </div>
  );
}

interface PriceAdjustmentOutputPanelProps {
  pricingControls?: React.ReactNode;
  projectCostSummary: ReturnType<typeof buildProjectCostRows>;
  adjustedRevenue?: number;
  packagingLevels: PackagingLevel[];
  selectedPpuLevelId: string;
  setSelectedPpuLevelId: React.Dispatch<React.SetStateAction<string>>;
}

function PriceAdjustmentOutputPanel({ projectCostSummary, adjustedRevenue, packagingLevels, selectedPpuLevelId, setSelectedPpuLevelId, pricingControls }: PriceAdjustmentOutputPanelProps) {
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
  const fmtMoney = (v: number) => v > 0 ? fmt(v) : "$0.00";
  const fmtQty = (v: number | null) => v == null || !isFinite(v)
    ? "-"
    : v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : 2 });
  const fmtPpu = (v: number) => v!==0&&Math.abs(v)<1e-8?`${v<0?'-':''}$${Math.abs(v).toExponential(3)}`:v.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:4,maximumFractionDigits:Math.abs(v)>0&&Math.abs(v)<.0001?8:4});
  const rows = applyAdjustedRevenueToProjectCostRows(projectCostSummary, adjustedRevenue);
  const adjustedTotals = rows.reduce(
    (sum, row) => ({ sellingPrice: sum.sellingPrice + row.sellingPrice, ourCost: sum.ourCost + row.ourCost }),
    { sellingPrice: 0, ourCost: 0 },
  );
  const totalMarginDollars = adjustedTotals.sellingPrice - adjustedTotals.ourCost;
  const totalMarginPct = adjustedTotals.sellingPrice > 0 ? (totalMarginDollars / adjustedTotals.sellingPrice) * 100 : 0;
  const totalPpuDenom = projectCostSummary.totalPpuDenom;
  const ppuLevelOptions = packagingLevelPpuOptions(packagingLevels, totalPpuDenom);
  useEffect(() => {
    if (ppuLevelOptions.some(option => option.id === selectedPpuLevelId && option.quantity > 0)) return;
    setSelectedPpuLevelId(ppuLevelOptions.find(option => option.quantity > 0)?.id ?? "");
  }, [ppuLevelOptions, selectedPpuLevelId]);
  const selectedPpuLevel = ppuLevelOptions.find(option => option.id === selectedPpuLevelId)
    ?? ppuLevelOptions.find(option => option.quantity > 0);
  const selectedPpuDenom = selectedPpuLevel?.quantity && selectedPpuLevel.quantity > 0
    ? selectedPpuLevel.quantity
    : totalPpuDenom;
  const selectedPpuLabel = selectedPpuLevel?.label || "Finished Units";
  const sellPpu = selectedPpuDenom > 0 ? adjustedTotals.sellingPrice / selectedPpuDenom : 0;
  const costPpu = selectedPpuDenom > 0 ? adjustedTotals.ourCost / selectedPpuDenom : 0;
  const marginPerUnit = selectedPpuDenom > 0 ? totalMarginDollars / selectedPpuDenom : 0;
  const projectUnits = fmtQty(selectedPpuDenom);
  const adjustmentValidation = validatePriceAdjustment(projectCostSummary, adjustedRevenue);
  const invalidAdjustment = adjustmentValidation?.invalid ? adjustmentValidation : null;
  return (
    <div className="project-cost-panel max-w-6xl w-full min-w-0 overflow-hidden border border-zinc-200 bg-white">
      <div className="flex items-center gap-2.5 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-50 text-sky-700" aria-hidden="true"><BarChart3 size={14} strokeWidth={2} /></span>
        <span className="min-w-0"><span className="block text-xs font-semibold text-zinc-950">Project Cost Summary</span><span className="block text-[0.65rem] text-zinc-500">Packaging quantities and project economics</span></span>
      </div>
      {pricingControls}
      <AssortmentCostNotice />
      {invalidAdjustment && (
        <div className="border-b border-red-300">
          <InvalidPriceAdjustmentAlert validation={invalidAdjustment} compact />
        </div>
      )}
      {ppuLevelOptions.length > 0 && (
        <div className="border-b border-zinc-200 bg-white px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-[0.58rem] font-bold uppercase tracking-wider text-zinc-500">View PPU By</span>
            <span className="text-[0.62rem] font-semibold tabular-nums text-zinc-700"><TextMorph>{projectUnits}</TextMorph> <TextMorph>{selectedPpuLabel}</TextMorph></span>
          </div>
          <div role="group" aria-label="View PPU by packaging level" className="flex flex-wrap gap-1">
            {ppuLevelOptions.map(option => {
              const selected = option.id === selectedPpuLevel?.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={option.quantity <= 0}
                  aria-pressed={selected}
                  onClick={() => setSelectedPpuLevelId(option.id)}
                  className="min-w-0 rounded-md border px-2 py-1 text-[0.6rem] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    borderColor: selected ? "#e8473f" : "#e4e4e7",
                    backgroundColor: selected ? "#e8473f" : "#fafafa",
                    color: selected ? "#ffffff" : "#52525b",
                    boxShadow: selected ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                  }}
                  title={`${fmtQty(option.quantity)} ${option.label}`}
                >
                  <TextMorph>{option.label}</TextMorph>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <p className="border-b border-zinc-100 px-3 py-2 text-[0.6rem] text-zinc-500">Packaging quantities stay fixed. All PPU values below are per <TextMorph>{selectedPpuLabel}</TextMorph> (<TextMorph>{projectUnits}</TextMorph> total).</p>
      <div className="overflow-x-auto bg-white">
        <WorksheetTable aria-label="Project cost summary" className="w-full table-fixed border-collapse text-[0.64rem]">
          <colgroup>
            <col className="w-[30%]" />
            <col className="w-[12%]" />
            <col className="w-[7%]" />
            <col className="w-[28%]" />
            <col className="w-[23%]" />
          </colgroup>
          <thead>
            <tr className="bg-zinc-100 text-zinc-700 uppercase tracking-wider">
              {["Line Item", "Qty", "Unit", "Total Cost", "Cost PPU"].map((label, index) => (
                <th key={label} className={`px-2 py-2 border-b border-zinc-100 font-bold ${index === 0 ? "text-left" : "text-right"}`}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const level = ppuLevelOptions.find(option => option.label === row.label);
              return <Fragment key={row.id}>
                <tr className="border-b border-zinc-100 hover:bg-zinc-100/40">
                  <td className="px-2 py-1.5 text-zinc-800 font-semibold">
                    <div className="flex items-center gap-1">
                      {row.breakdownRows && row.breakdownRows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOpenRows(open => ({ ...open, [row.id]: !open[row.id] }))}
                          className="h-5 w-5 inline-flex items-center justify-center rounded border border-zinc-100 bg-white text-blue-700 hover:bg-zinc-100"
                          title={openRows[row.id] ? "Hide cost breakdown" : "Show cost breakdown"}
                        >
                          {openRows[row.id] ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      )}
                      <span className="min-w-0 leading-tight">{row.label}</span>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-zinc-700"><TextMorph>{level ? fmtQty(level.quantity) : "-"}</TextMorph></td>
                  <td className="px-1 py-1.5 text-right text-zinc-600"><TextMorph>{level?.label ?? "-"}</TextMorph></td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-semibold text-zinc-900"><TextMorph>{fmtMoney(row.ourCost)}</TextMorph></td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-semibold text-zinc-700"><TextMorph>{fmtPpu(selectedPpuDenom > 0 ? row.ourCost / selectedPpuDenom : 0)}</TextMorph></td>
                </tr>
                {row.breakdownRows && openRows[row.id] && row.breakdownRows.map(detail => (
                  <tr key={detail.id} className="border-b border-zinc-100 bg-zinc-100/35">
                    <td className="px-2 py-1.5 pl-8 text-zinc-600 font-medium">{detail.label}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-zinc-600">-</td>
                    <td className="px-2 py-1.5 text-right text-zinc-500">-</td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-zinc-800"><TextMorph>{fmtMoney(detail.ourCost)}</TextMorph></td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-blue-700"><TextMorph>{fmtPpu(selectedPpuDenom > 0 ? detail.ourCost / selectedPpuDenom : 0)}</TextMorph></td>
                  </tr>
                ))}
              </Fragment>;
            })}
            <tr className="border-t-2 border-zinc-100 bg-zinc-100/70 font-bold">
              <td className="px-2 py-2 text-zinc-900 uppercase">Totals</td>
              <td className="px-2 py-2 text-right tabular-nums text-zinc-900">-</td>
              <td className="px-2 py-2 text-right text-zinc-900">-</td>
              <td className="px-2 py-2 text-right tabular-nums text-zinc-950"><TextMorph>{fmtMoney(adjustedTotals.ourCost)}</TextMorph></td>
              <td className="px-2 py-2 text-right tabular-nums text-zinc-900"><TextMorph>{fmtPpu(costPpu)}</TextMorph></td>
            </tr>
          </tbody>
        </WorksheetTable>
      </div>
      <div className="project-summary-economics border-t border-zinc-200 px-3 py-3">
        <p className="mb-2 text-[0.58rem] font-bold uppercase tracking-wider text-zinc-500">Project Economics</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            ["Total Project Price", fmtMoney(adjustedTotals.sellingPrice)],
            ["Gross Margin", fmtPct(totalMarginPct)],
            ["Total Project Cost", fmtMoney(adjustedTotals.ourCost)],
            ["Sell PPU", fmtPpu(sellPpu)],
            ["Cost PPU", fmtPpu(costPpu)],
            ["Margin Dollars", fmtMoney(totalMarginDollars)],
            ["Margin / Unit", fmtPpu(marginPerUnit)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border border-zinc-200 bg-white px-2.5 py-2">
              <div className="text-[0.56rem] font-semibold uppercase tracking-wide text-zinc-500">{label}</div>
              <div data-negative={value.startsWith('-')&&/[0-9]/.test(value)} className="mt-0.5 text-xs font-bold tabular-nums text-zinc-900"><TextMorph>{value}</TextMorph></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const {stage}=useWorkflowStage();
  const {
    projectType, setProjectType,
    moqRows, setMoqRows,
    packagingLevels, setPackagingLevels,
    selectedPpuLevelId, setSelectedPpuLevelId,
    processLevels, setProcessLevels,
    scaledColumns,
    formData, setFormField,
    summaryRows, summaryTableRows, ppuUnits,
    allMoqResults,
    whatIfPpus, setWhatIfPpus,
    costPpuOverrides,
    additionalFees, setAdditionalFees,
    coPackingProcesses, setCoPackingProcesses,
    quoteApproval, setQuoteApproval, reconcileQuoteApproval,
    currentUser,
    activeMoqId,
    setCrmAccountId,
    setCrmDealId,
    setCrmContactId,
    loadQuoteState,
    saveState,
  } = useProject();
  const {confirmLoss}=useUnsavedChanges();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const syncLayoutScale = () => {
      const scale = Math.max(window.devicePixelRatio || 1, 1);
      root.style.setProperty("--jdi-sidebar-width", "240px");
      root.style.setProperty("--jdi-sidebar-gap", "16px");
      root.style.setProperty("--jdi-main-offset", "256px");
      root.style.setProperty("--jdi-main-width", `${1000 / scale}px`);
    };

    syncLayoutScale();
    window.addEventListener("resize", syncLayoutScale);
    window.visualViewport?.addEventListener("resize", syncLayoutScale);
    return () => {
      window.removeEventListener("resize", syncLayoutScale);
      window.visualViewport?.removeEventListener("resize", syncLayoutScale);
    };
  }, []);

  // ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ CRM start modal ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÆ’Ã‚Â¢"ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬
  const [crmParams, setCrmParams] = useState<CrmStartParams | null>(null);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmQuoteSelection, setCrmQuoteSelection] = useState<CrmQuoteSelectionState | null>(() => {
    const params = crmLaunchParams(window.location.search, window.location.hash);
    const mode = params.get("mode");
    const dealId = params.get("crmDealId") || "";
    const quoteId = params.get("crmQuoteId") || params.get("quoteId");
    return params.get("source") === "crm" && (mode === "edit" || mode === "revise") && dealId && !quoteId
      ? { dealId, dealName: params.get("crmDealName") || "", quotes: [], loading: true, error: null }
      : null;
  });
  const [revisionNotice, setRevisionNotice] = useState<string | null>(null);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const crmApproval=useCrmQuoteApproval({quoteId:saveState.crmQuoteId||'',internal:quoteApproval,onChange:setQuoteApproval,onRead:reconcileQuoteApproval,user:currentUser||{}});
  const [packagingDbOpen, setPackagingDbOpen] = useState(false);
  const [packagingCostItems, setPackagingCostItems] = useState<PackagingCostItem[]>([]);
  const [packagingCostAudit, setPackagingCostAudit] = useState<PackagingCostAuditEntry[]>([]);
  const loadedSharedQuoteIdRef = useRef<string | null>(null);
  const [sharedQuoteLoadStatus, setSharedQuoteLoadStatus] = useState<"none" | "pending" | "loaded" | "failed">(
    () => savedQuoteIdFromLocation(window.location.search, window.location.hash) ? "pending" : "none",
  );

  useEffect(() => {
    fetchPackagingCostItems()
      .then(items => {
        setPackagingCostItems(items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if(!packagingDbOpen)return;
    fetchPackagingCostAudit()
      .then(entries => {
        setPackagingCostAudit(entries);
      })
      .catch(() => {});
  }, [packagingDbOpen]);

  useEffect(() => {
    const savedQuoteId = savedQuoteIdFromLocation(window.location.search, window.location.hash);
    if (!savedQuoteId) {
      setSharedQuoteLoadStatus("none");
      return;
    }
    if(saveState.savedQuoteId===savedQuoteId&&saveState.hasUnsavedChanges){loadedSharedQuoteIdRef.current=savedQuoteId;setSharedQuoteLoadStatus("loaded");return;}
    if (loadedSharedQuoteIdRef.current === savedQuoteId) return;
    loadedSharedQuoteIdRef.current = savedQuoteId;

    let cancelled = false;
    setSharedQuoteLoadStatus("pending");
    setCrmLoading(true);
    setRevisionError(null);
    fetch(`${SAVED_QUOTES_API}/${encodeURIComponent(savedQuoteId)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || `Server error ${res.status}`);
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        const detail = typeof data.quote_data === "string" ? JSON.parse(data.quote_data) : data.quote_data;
        if (detail?.kind === "bulk") { window.location.hash = `/bulk?quoteId=${encodeURIComponent(savedQuoteId)}`; return; }
        if (!detail?.moqRows || !detail?.formData) throw new Error("The shared quote is missing pricing-tool source data.");
        loadQuoteState({
          ...detail,
          moqRows: detail.moqRows,
          columns: detail.columns ?? [],
          formData: detail.formData,
          customer: detail.customer,
          selectedBrand: detail.selectedBrand,
          packagingLevels: detail.packagingLevels,
          projectType: detail.projectType,
          coPackingState: detail.coPackingState,
          coPackingProcesses: detail.coPackingProcesses,
          additionalFees: detail.additionalFees,
          crmAccountId: detail.crmAccountId,
          crmContactId: detail.crmContactId,
          quoteApproval: detail.quoteApproval,
          moqMargins: detail.moqMargins,
          moqPpuInputs: detail.moqPpuInputs,
          moqLastEdited: detail.moqLastEdited,
          whatIfPpus: detail.whatIfPpus,
          costPpuOverrides: detail.costPpuOverrides,
        }, data.id, data.quote_name);
        setSharedQuoteLoadStatus("loaded");
        setRevisionNotice(`Loaded shared quote "${data.quote_name}".`);
      })
      .catch((err) => {
        if (!cancelled) {
          setSharedQuoteLoadStatus("failed");
          setRevisionError(err instanceof Error ? err.message : "Could not load the shared quote.");
        }
      })
      .finally(() => {
        if (!cancelled) setCrmLoading(false);
      });

    return () => { cancelled = true; };
  }, [loadQuoteState]);

  useEffect(() => {
    if (!saveState.savedQuoteId) return;
    if (sharedQuoteLoadStatus === "pending" || sharedQuoteLoadStatus === "failed") return;
    const params = crmLaunchParams(window.location.search, window.location.hash);
    if (params.get("source") === "crm") return;
    replaceCurrentUrlWithSavedQuote(saveState.savedQuoteId, "/");
  }, [saveState.savedQuoteId, sharedQuoteLoadStatus]);



  useEffect(() => {
    const params = crmLaunchParams(window.location.search, window.location.hash);
    if (params.get("source") !== "crm") return;

    const mode        = params.get("mode");
    const company     = params.get("company");
    const contactName = params.get("contactName");
    const email       = params.get("email");
    const phone       = params.get("phone");
    const crmDealId   = params.get("crmDealId");
    const crmContactId = params.get("crmContactId") || params.get("contactId");
    const crmQuoteId  = params.get("crmQuoteId") || params.get("quoteId");

    const initialParams: CrmStartParams = { company, contactName, email, phone, salesRep: null, crmDealId, crmDealName: null, crmAccountId: null, crmContactId, customerId: null };

    const withContact = async (contactId = crmContactId, paramsBase = initialParams) => {
      if (!contactId) return paramsBase;
      const response = await fetch(`/server/quotes-api/crm/contact?contactId=${encodeURIComponent(contactId)}`);
      const result = await response.json();
      if (!response.ok || !result?.data) throw new Error(result?.error || "Could not load the CRM contact.");
      const data = result.data;
      return {
        ...paramsBase,
        company: data.company || paramsBase.company,
        contactName: data.contactName || paramsBase.contactName,
        email: data.email || paramsBase.email,
        phone: data.phone || paramsBase.phone,
        crmAccountId: data.accountId || paramsBase.crmAccountId,
        crmContactId: data.contactId || contactId,
        customerId: data.customerId || paramsBase.customerId,
      };
    };

    const withDealContact = async (dealId = crmDealId, paramsBase = initialParams) => {
      if (!dealId) return paramsBase;
      const response = await fetch(`/server/quotes-api/crm/deal-contact?dealId=${encodeURIComponent(dealId)}`);
      const result = await response.json();
      if (!response.ok || !result?.data) {
        throw new Error(result?.error || "Could not load the CRM deal contact.");
      }
      const data = result?.data;
      const dealParams = {
        ...paramsBase,
        ...(data?.accountName ? { company: data.accountName } : {}),
        ...(data?.phone ? { phone: data.phone } : {}),
        ...(data?.email ? { email: data.email } : {}),
        ...(data?.contactName ? { contactName: data.contactName } : {}),
        crmDealName: data?.dealName || paramsBase.crmDealName,
        crmAccountId: data?.accountId || paramsBase.crmAccountId,
        crmContactId: data?.contactId || paramsBase.crmContactId,
        ...(data?.accountNumber ? { customerId: data.accountNumber } : {}),
      };

      if (!dealParams.crmContactId) return dealParams;

      try {
        return await withContact(dealParams.crmContactId, dealParams);
      } catch (contactError) {
        console.error("CRM deal contact detail fetch error:", contactError);
        return dealParams;
      }
    };

    const loadFromCrmQuote = async (quoteStateUrl: string, fallbackDealId = crmDealId, asRevision = false) => {
      if(!await confirmLoss())return;
      const quoteRes = await fetch(quoteStateUrl);
      const quoteJson = await quoteRes.json();
      if (!quoteRes.ok || !quoteJson.success || !quoteJson.quote?.quote_data) {
        throw new Error(quoteJson.error || "No previous app quote was found.");
      }

      const source = quoteJson.quote;
      const detail = source.quote_data;
      if(detail?.kind==='bulk'&&source.id){
        window.location.hash=`/bulk?quoteId=${encodeURIComponent(source.id)}`;
        return;
      }
      if (!detail?.moqRows || !detail?.columns || !detail?.formData) {
        throw new Error("The selected quote is missing pricing-tool source data.");
      }

      const resolvedDealId = detail.crmDealId || detail.crmAccountId || fallbackDealId || "";
      const mergedParams = await withDealContact(resolvedDealId, { ...initialParams, crmDealId: resolvedDealId || initialParams.crmDealId });
      const mergedCustomer = {
        ...(detail.customer ?? {}),
        ...(mergedParams.company     && { customer: mergedParams.company }),
        ...(mergedParams.contactName && { name: mergedParams.contactName }),
        ...(mergedParams.email       && { email: mergedParams.email }),
        ...(mergedParams.phone       && { phone: mergedParams.phone }),
        ...(mergedParams.customerId  && { customerId: mergedParams.customerId }),
      };

      const loadedState = {
        ...detail,
        customer: mergedCustomer,
        crmAccountId: resolvedDealId,
        crmContactId: mergedParams.crmContactId || detail.crmContactId || "",
        ...(asRevision ? { quoteApproval: {
          status: "Draft",
          decidedAt: "",
          decidedBy: "",
          decidedByEmail: "",
          decidedByCrmUserId: "",
        } } : {}),
      };
      loadQuoteState(loadedState, asRevision ? undefined : source.id, asRevision ? undefined : source.quote_name);
      if (resolvedDealId) setCrmAccountId(resolvedDealId);
      setCrmDealId(resolvedDealId);
      if (mergedParams.crmContactId) setCrmContactId(mergedParams.crmContactId);
      if (asRevision) {
        localStorage.setItem(REVISION_SOURCE_STORAGE_KEY, JSON.stringify({
          crmDealId: resolvedDealId,
          crmQuoteId: source.crmQuoteId || detail.crmQuoteId || crmQuoteId || "",
          crmQuoteNumber: source.crmQuoteNumber || detail.crmQuoteNumber || "",
          sourceSavedQuoteId: source.id || "",
          sourceSavedQuoteName: source.quote_name || "",
          sourceQuoteVersion: source.quoteVersion || detail.quoteVersion || "",
          startedAt: new Date().toISOString(),
        }));
        setRevisionNotice(`Revision started from ${source.crmQuoteNumber || source.quote_name || "the selected CRM quote"}. Use Save New before sending if this should become a separate quote.`);
      } else {
        localStorage.removeItem(REVISION_SOURCE_STORAGE_KEY);
        setRevisionNotice(`Loaded ${source.crmQuoteNumber || source.quote_name || "the CRM quote"}. Save and Send to CRM will update this same quote.`);
      }
      window.history.replaceState({}, "", window.location.pathname);
    };

    if ((mode === "edit" || mode === "revise") && (crmQuoteId || crmDealId)) {
      setCrmLoading(true);
      setRevisionError(null);
      if (!crmQuoteId && crmDealId) {
        const dealQuoteUrl = `/server/quotes-api/crm/deal-latest-quote-state?dealId=${encodeURIComponent(crmDealId)}`;
        fetch(dealQuoteUrl)
          .then(async response => {
            const result = await response.json();
            if (!response.ok || !result.success) {
              throw new Error(result.error || "Could not find quotes for this CRM deal.");
            }
            const quotes = Array.isArray(result.quotes) ? result.quotes as CrmQuoteChoice[] : [];
            const onlyQuote = quotes.length === 1 ? quotes[0] : null;
            if (!onlyQuote || !onlyQuote.editable) {
              setCrmQuoteSelection({
                dealId: crmDealId,
                dealName: result.dealName || params.get("crmDealName") || "",
                quotes,
                loading: false,
                error: null,
              });
              return;
            }
            setCrmQuoteSelection(null);
            await loadFromCrmQuote(
              `/server/quotes-api/crm/quote-state?quoteId=${encodeURIComponent(onlyQuote.crmQuoteId)}`,
              crmDealId,
              mode === "revise",
            );
          })
          .catch((err) => {
            console.error("CRM deal quote lookup error:", err);
            setCrmQuoteSelection({
              dealId: crmDealId,
              dealName: params.get("crmDealName") || "",
              quotes: [],
              loading: false,
              error: err instanceof Error ? err.message : "Could not load quotes for this CRM deal.",
            });
          })
          .finally(() => setCrmLoading(false));
        return;
      }

      const quoteStateUrl = `/server/quotes-api/crm/quote-state?quoteId=${encodeURIComponent(crmQuoteId || "")}`;
      loadFromCrmQuote(quoteStateUrl, crmDealId, mode === "revise")
        .catch((err) => {
          console.error("CRM revision load error:", err);
          setRevisionError(err instanceof Error ? err.message : "Could not start quote revision.");
        })
        .finally(() => setCrmLoading(false));
      return;
    }

    localStorage.removeItem(REVISION_SOURCE_STORAGE_KEY);
    if (crmDealId) {
      setCrmLoading(true);
      withDealContact()
        .then(setCrmParams)
        .catch(err => {
          console.error("Contact fetch error:", err);
          setCrmParams(initialParams);
        })
        .finally(() => setCrmLoading(false));
    } else if (crmContactId) {
      setCrmLoading(true);
      withContact()
        .then(setCrmParams)
        .catch(err => {
          console.error("CRM contact launch error:", err);
          setRevisionError(err instanceof Error ? err.message : "Could not load the CRM contact.");
          setCrmParams(initialParams);
        })
        .finally(() => setCrmLoading(false));
    } else {
      setCrmParams(initialParams);
    }
    // Run only once on initial CRM launch. Context setters are intentionally not dependencies here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCrmModalComplete = useCallback(() => {
    setCrmParams(null);
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  const handleCrmQuoteSelect = useCallback((quote: CrmQuoteChoice) => {
    const params = crmLaunchParams(window.location.search, window.location.hash);
    params.set("source", "crm");
    params.set("mode", params.get("mode") === "revise" ? "revise" : "edit");
    params.set("crmQuoteId", quote.crmQuoteId);
    if (crmQuoteSelection?.dealId) params.set("crmDealId", crmQuoteSelection.dealId);
    window.location.assign(`${window.location.pathname}#/?${params.toString()}`);
  }, [crmQuoteSelection?.dealId]);

  if (crmQuoteSelection) {
    return (
      <CrmQuoteSelectorPage
        loading={crmQuoteSelection.loading}
        dealName={crmQuoteSelection.dealName}
        quotes={crmQuoteSelection.quotes}
        error={crmQuoteSelection.error}
        onSelect={handleCrmQuoteSelect}
      />
    );
  }

  const activeRow   = moqRows.find(r => r.id === activeMoqId) ?? moqRows[0];
  const moqQty      = activeRow ? (parseFloat(activeRow.individualUnits) || parseFloat(activeRow.moq) || 0) : 0;
  const sections: SidebarSection[] = [
    { id: "section-project-info",       label: "Project Inputs and Schedule", visible: true },
    { id: "section-cpo",                label: "Purchasing and Materials", visible: true },
    { id: "section-processes",          label: "Production", visible: true },
    { id: "section-packaging-summary",  label: "Post-Production",    visible: true },
    { id: "section-palletization",      label: "Distribution",      visible: true },
    { id: "section-additional-costs",   label: "Additional Costs and Fees", visible: true },
    { id: "section-price-adjustment",   label: "Economics and Summary", visible: true },
  ];

  return (
    <main className="pricing-workspace min-h-screen flex flex-col">
      {crmParams && !crmLoading && (
        <CrmStartModal crmParams={crmParams} onComplete={handleCrmModalComplete} />
      )}
      {revisionNotice&&<ToastFeedback message={revisionNotice}/>}
      {revisionError&&<ToastFeedback message={revisionError} error/>}
      <Navbar internalCostWorksheet />
      <QuotePage embedded headlessCrmSync={stage==='build'} approvalBar={<QuoteApprovalBar internal={crmApproval.internal} onInternalChange={status=>void crmApproval.change(status)} customerStatus={crmApproval.customerStatus} crmQuoteNumber={saveState.crmQuoteNumber} disabled={crmApproval.busy}/>} />
      <div style={{display:stage==='build'?'contents':'none'}}>
      <SectionSidebar sections={sections} />

      <div className="layout-shell flex flex-1">
        <div id="main-sections" className="layout-main min-w-0 flex-1">
          <div className="pb-[55vh]">
          <div className="mx-4 pt-4 md:mx-6 lg:mx-0">
            <div className="px-1 sm:px-5 lg:px-0">
            {crmApproval.error&&<p role="alert" className="mb-2 text-xs text-red-700">{crmApproval.error}</p>}
            <QuoteApprovalBar internal={crmApproval.internal} onInternalChange={status=>void crmApproval.change(status)} customerStatus={crmApproval.customerStatus} crmQuoteNumber={saveState.crmQuoteNumber} disabled={crmApproval.busy}/>
            </div>
          </div>
          <LeftContent
            expanded={false}
            moqRows={moqRows}
            setMoqRows={setMoqRows}
            formData={formData}
            setFormField={setFormField}
            packagingLevels={packagingLevels}
            setPackagingLevels={setPackagingLevels}
            selectedPpuLevelId={selectedPpuLevelId}
            setSelectedPpuLevelId={setSelectedPpuLevelId}
            scaledColumns={scaledColumns}
            moqQty={moqQty}
            projectType={projectType}
            setProjectType={setProjectType}
            coPackingProcesses={coPackingProcesses}
            setCoPackingProcesses={setCoPackingProcesses}
            summaryRows={summaryRows}
            summaryTableRows={summaryTableRows}
            ppuUnits={ppuUnits}
            allMoqResults={allMoqResults}
            whatIfPpus={whatIfPpus}
            setWhatIfPpus={setWhatIfPpus}
            costPpuOverrides={costPpuOverrides}
            additionalFees={additionalFees}
            setAdditionalFees={setAdditionalFees}
            processLevels={processLevels}
            setProcessLevels={setProcessLevels}
            activeMoqId={activeMoqId}
            packagingCostItems={packagingCostItems}
            onOpenPackagingCostDatabase={() => setPackagingDbOpen(true)}
          />
          </div>
        </div>
        <aside id="output-window" aria-label="Output Window" className="hidden min-w-0 flex-1 lg:block" />
      </div>

      </div>
      {packagingDbOpen && (
        <PackagingCostDatabaseModal
          items={packagingCostItems}
          setItems={setPackagingCostItems}
          audit={packagingCostAudit}
          setAudit={setPackagingCostAudit}
          onClose={() => setPackagingDbOpen(false)}
        />
      )}

    </main>
  );
}
