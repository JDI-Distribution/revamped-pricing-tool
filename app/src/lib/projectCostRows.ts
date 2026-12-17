import {assortmentActive, standardAssortment} from "@/lib/rawMaterialAssortment";
import { isDistributionRow } from "@/lib/distributionCharges";
import { computeColumnOutputs } from "@/lib/calculations";
import { applySequentialOverages, qtyWithOverage } from "@/lib/quantityMath";
import { packagingOperationalQuantities } from "@/lib/packagingLevelsCompat";
import { AdditionalFeeRow, CoPackingProcess, MoqRow, PackagingLevel, ProjectFormData, SummaryRow, SummaryTableRow } from "@/lib/types";
import { totalSampleRequirementGrams } from "@/lib/sampleRequirements";
import { calculateProcessLaborHours } from "@/lib/coPackingCalculations";

export type ProcessCostTotals = { our: number; selling: number };

export type ProjectCostBreakdownRow = {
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

export type ProjectCostRow = ProjectCostBreakdownRow & {
  isFirstPackaging?: boolean;
  breakdownRows?: ProjectCostBreakdownRow[];
};

type ProjectCostBuildArgs = {
  formData: ProjectFormData;
  summaryRows: SummaryRow[];
  summaryTableRows: SummaryTableRow[];
  packagingLevels: PackagingLevel[];
  processes: CoPackingProcess[];
  processRows: ReturnType<typeof calculateProjectProcessCosts>["rows"];
  processCostTotals: ProcessCostTotals;
  additionalFees: AdditionalFeeRow[];
  notRequired: Record<string, boolean>;
};

function n(value: unknown) {
  const parsed = parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function unitToGrams(unit: string) {
  return ({ g: 1, oz: 28.3495, lb: 453.592, lbs: 453.592, kg: 1000, mg: 0.001, mL: 1, L: 1000, "fl oz": 29.5735, tsp: 4.928921594, tbsp: 14.786764781, cup: 236.5882365, pt: 473.176473, qt: 946.352946, gal: 3785.411784, "metric ton": 1000000, "US ton": 907184.74 }[unit] ?? 1);
}

function palletUnitToLbs(unit: string) {
  return ({ lbs: 1, kg: 2.20462, g: 0.00220462, oz: 0.0625, "metric ton": 2204.62, t: 2204.62 }[unit] ?? 1);
}

export function calculateProjectProcessCosts(processes: CoPackingProcess[], unitWeightG: number) {
  const rows = processes.map(proc => {
    const totalWeightG = qtyWithOverage(proc.units, proc.overageRate);
    const totalUnits = unitWeightG > 0 ? totalWeightG / unitWeightG : totalWeightG;
    const laborHours = calculateProcessLaborHours(proc, totalWeightG, unitWeightG);
    const laborOur = laborHours * proc.laborRate;
    const laborCust = laborOur  ;
    const baselineOur = calculateProcessLaborHours(proc, proc.units, unitWeightG) * proc.laborRate;
    const margin = laborCust > 0 ? ((laborCust - laborOur) / laborCust) * 100 : 0;
    return { totalUnits, totalWeightG, laborOur, laborCust, baselineOur, margin };
  });

  const totals: ProcessCostTotals = rows.reduce(
    (sum, row) => ({ our: sum.our + row.laborOur, selling: sum.selling + row.laborCust }),
    { our: 0, selling: 0 },
  );

  return { rows, totals };
}

export function makeProjectCostRow(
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

export function applyPpuDenominatorToProjectCostRows(rows: ProjectCostRow[], ppuDenominator: number) {
  if (!(ppuDenominator > 0)) return rows;
  const applyToBreakdown = (row: ProjectCostBreakdownRow): ProjectCostBreakdownRow => ({
    ...row,
    sellingPpu: row.sellingPrice / ppuDenominator,
    ourPpu: row.ourCost / ppuDenominator,
  });
  return rows.map(row => ({
    ...applyToBreakdown(row),
    isFirstPackaging: row.isFirstPackaging,
    breakdownRows: row.breakdownRows?.map(applyToBreakdown),
  }));
}

export type PriceAdjustmentValidation = {
  invalid: boolean;
  targetLabel: string;
  adjustedRevenue: number;
  adjustedPpu: number;
  minimumRevenue: number;
  minimumPpu: number;
  adjustedTargetPrice: number;
  adjustedTargetPpu: number;
};

type PriceAdjustmentCandidate = Pick<ProjectCostRow, "label" | "sellingPrice" | "isFirstPackaging">;
const MINIMUM_ADJUSTABLE_LINE_PRICE = 0.01;

function priceAdjustmentCandidateIndexes(rows: PriceAdjustmentCandidate[]) {
  const materialIndex = rows.findIndex(row => row.label.toLowerCase().includes("material"));
  const firstPackagingIndex = rows.findIndex(row => row.isFirstPackaging);
  const candidateIndexes = [...new Set([materialIndex, firstPackagingIndex].filter(index => index >= 0))];

  if (candidateIndexes.length === 0 && rows.length > 0) {
    candidateIndexes.push(rows.reduce((largestIndex, row, index) =>
      row.sellingPrice > rows[largestIndex].sellingPrice ? index : largestIndex, 0));
  }

  return candidateIndexes.sort((a, b) => rows[b].sellingPrice - rows[a].sellingPrice);
}

export function calculatePriceAdjustmentAllocations(
  rows: PriceAdjustmentCandidate[],
  delta: number,
) {
  const candidates = priceAdjustmentCandidateIndexes(rows);
  if (candidates.length === 0 || Math.abs(delta) < 0.005) return [];

  if (delta > 0) return [{ index: candidates[0], amount: delta }];

  let remainingReduction = -delta;
  const allocations: Array<{ index: number; amount: number }> = [];
  for (const index of candidates) {
    const availableReduction = Math.max(0, rows[index].sellingPrice - MINIMUM_ADJUSTABLE_LINE_PRICE);
    const reduction = Math.min(availableReduction, remainingReduction);
    if (reduction > 0) allocations.push({ index, amount: -reduction });
    remainingReduction -= reduction;
    if (remainingReduction < 0.005) break;
  }
  return allocations;
}

export function validatePriceAdjustment(
  projectCostSummary: { rows: ProjectCostRow[]; totals: { sellingPrice: number }; totalPpuDenom: number },
  adjustedRevenue?: number,
): PriceAdjustmentValidation | null {
  if (adjustedRevenue === undefined || projectCostSummary.rows.length === 0) return null;

  const candidateIndexes = priceAdjustmentCandidateIndexes(projectCostSummary.rows);
  if (candidateIndexes.length === 0) return null;

  const adjustableRevenue = candidateIndexes.reduce(
    (sum, index) => sum + Math.max(0, projectCostSummary.rows[index].sellingPrice),
    0,
  );
  const nonAdjustableRevenue = projectCostSummary.totals.sellingPrice - adjustableRevenue;
  const minimumRevenue = nonAdjustableRevenue + candidateIndexes.length * MINIMUM_ADJUSTABLE_LINE_PRICE;
  const adjustedTargetPrice = adjustedRevenue - nonAdjustableRevenue;
  const denominator = projectCostSummary.totalPpuDenom;
  return {
    invalid: adjustedRevenue < minimumRevenue - 0.005,
    targetLabel: candidateIndexes.map(index => projectCostSummary.rows[index].label).join(" and "),
    adjustedRevenue,
    adjustedPpu: denominator > 0 ? adjustedRevenue / denominator : 0,
    minimumRevenue,
    minimumPpu: denominator > 0 ? minimumRevenue / denominator : 0,
    adjustedTargetPrice,
    adjustedTargetPpu: denominator > 0 ? adjustedTargetPrice / denominator : 0,
  };
}

export function buildProjectCostRows({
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
  const summaryTableFor = (label: string) =>
    summaryTableRows.find(row => row.label === label && !row.isLeadTimeSummary);

  const materialTableRow = summaryTableFor("Materials");
  const materialBaseUnits = baseDeliverableUnits(formData, packagingLevels)
    || materialTableRow?.totalUnits
    || 0;
  const unitWeightG = n(formData.unitWeight) * unitToGrams(formData.unitWeightUnit ?? "g");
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
  const intakePalletWeightLbs = intakePalletWeightValue * palletUnitToLbs(intakePalletWeightUom);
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

      if (isMaterial) return materialTotalRow ? [materialTotalRow] : [];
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

export function projectPpuUnits(
  formData: Pick<ProjectFormData, "ppuDenominator">,
  packagingLevels: PackagingLevel[],
  rows: ProjectCostRow[],
) {
  const configuredUnits = n(formData.ppuDenominator);
  if (configuredUnits > 0) return configuredUnits;

  const baseUnits = baseDeliverableUnits(formData, packagingLevels);
  if (baseUnits > 0) return baseUnits;

  return ppuUnitsFromRows(rows);
}

export function baseDeliverableUnits(
  formData: Pick<ProjectFormData, "ppuDenominator">,
  packagingLevels: PackagingLevel[],
) {
  const firstLevel = packagingLevels[0];
  const firstLevelUnits = firstLevel?.cpoRequiredQty != null && firstLevel.cpoRequiredQty > 0
    ? firstLevel.cpoRequiredQty
    : firstLevel?.units ?? 0;
  if (firstLevelUnits > 0) return firstLevelUnits;

  const configuredUnits = n(formData.ppuDenominator);
  if (configuredUnits > 0) return configuredUnits;

  return 0;
}

export type PackagingLevelPpuOption = {
  id: string;
  label: string;
  quantity: number;
};

export function packagingLevelPpuOptions(
  packagingLevels: PackagingLevel[],
  finishedUnitDenominator: number,
): PackagingLevelPpuOption[] {
  const quantities: number[] = [];

  return packagingLevels.map((level, index) => {
    const referencedIndex = level.unitsRefId
      ? packagingLevels.findIndex(candidate => candidate.id === level.unitsRefId)
      : -1;
    const referencedQuantity = referencedIndex >= 0 ? quantities[referencedIndex] ?? 0 : 0;
    const configuredQuantity = level.cpoRequiredQty != null && level.cpoRequiredQty > 0
      ? level.cpoRequiredQty
      : 0;

    let quantity = 0;
    if (index === 0) {
      // A pricing denominator is a view choice, not a packaging quantity.
      // Saved quotes can retain a denominator from a case/pallet view.
      quantity = configuredQuantity || level.units || Math.max(0, finishedUnitDenominator);
    } else if (configuredQuantity > 0) {
      quantity = configuredQuantity;
    } else if (referencedQuantity > 0 && level.units > 0) {
      quantity = Math.ceil(referencedQuantity / level.units);
    }

    quantities.push(quantity);
    return {
      id: level.id,
      label: level.customLevelName?.trim() || level.packagingLevel?.trim() || `Level ${index + 1}`,
      quantity,
    };
  });
}

export function moqDeliverableUnits(
  moqRow: Pick<MoqRow, "individualUnits" | "moq">,
  fallback = 0,
) {
  return n(moqRow.individualUnits) || n(moqRow.moq) || fallback;
}

export function ppuUnitsFromRows(rows: ProjectCostRow[]) {
  return rows.find(row => row.deliverableQty && row.deliverableQty > 1)?.deliverableQty
    ?? rows.find(row => row.intakeQty && row.intakeQty > 1)?.intakeQty
    ?? 1;
}

export function applyAdjustedRevenueToProjectCostRows(projectCostSummary: ReturnType<typeof buildProjectCostRows>, adjustedRevenue?: number) {
  const baseRows = projectCostSummary.rows;
  if (adjustedRevenue === undefined || baseRows.length === 0) return baseRows;
  const delta = adjustedRevenue - projectCostSummary.totals.sellingPrice;
  if (Math.abs(delta) < 0.005) return baseRows;
  const allocations = calculatePriceAdjustmentAllocations(baseRows, delta);
  const adjustmentByIndex = new Map(allocations.map(allocation => [allocation.index, allocation.amount]));
  const adjustedRows = baseRows.map((row, index) => {
    const rowAdjustment = adjustmentByIndex.get(index);
    if (rowAdjustment === undefined) return row;
    const adjustmentRow = makeProjectCostRow(
      "Price Adjustment",
      row.intakeQty,
      row.deliverableQty,
      rowAdjustment,
      0,
      { id: `${row.id}-price-adjustment`, baselineQty: row.baselineQty, baselineOurCost: 0 },
    );
    return makeProjectCostRow(
      row.label,
      row.intakeQty,
      row.deliverableQty,
      Math.max(MINIMUM_ADJUSTABLE_LINE_PRICE, row.sellingPrice + rowAdjustment),
      row.ourCost,
      {
        id: row.id,
        baselineQty: row.baselineQty,
        isFirstPackaging: row.isFirstPackaging,
        breakdownRows: [...(row.breakdownRows ?? []), adjustmentRow],
        baselineOurCost: row.baselineOurCost,
      },
    );
  });
  return applyPpuDenominatorToProjectCostRows(adjustedRows, projectCostSummary.totalPpuDenom);
}
