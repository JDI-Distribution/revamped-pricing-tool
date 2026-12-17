import {assortmentActive, coPackingAssortment} from "./rawMaterialAssortment";
import { CoPackingState, CoPackingResult, CoPackingProcess, PricingTier } from "./types";
import { qtyWithOverage } from "./quantityMath";
import { processSpeedToGramsPerHour, toGrams } from "./weightUnits";

function batchSizeInGrams(proc: CoPackingProcess, unitWeightG: number): number {
  if (proc.batchSizeValue <= 0) return 0;
  if (proc.batchSizeUnit === "units") {
    return unitWeightG > 0 ? proc.batchSizeValue * unitWeightG : proc.batchSizeValue;
  }
  return toGrams(proc.batchSizeValue, proc.batchSizeUnit);
}

// -- Process speed -> labor hours -----------------------------------------------
export function calculateProcessHours(
  proc: CoPackingProcess,
  totalWeightG: number,
  unitWeightG = 0,
): number {
  const { processSpeedValue: speed, processSpeedUnit: unit, efficiencyBuffer } = proc;
  if (speed === 0) return 0;
  const buffer = 1 - efficiencyBuffer / 100;
  if (buffer <= 0) return 0;
  const gramsPerHour = processSpeedToGramsPerHour(speed, unit);
  if (gramsPerHour > 0) return totalWeightG / (gramsPerHour * buffer);

  const totalUnits = unitWeightG > 0 ? totalWeightG / unitWeightG : totalWeightG;
  const totalBatches = () => {
    const batchWeightG = batchSizeInGrams(proc, unitWeightG);
    return batchWeightG > 0 ? Math.ceil(totalWeightG / batchWeightG) : 1;
  };

  switch (unit) {
    case "units / min":
      return (totalUnits / (speed * buffer)) / 60;
    case "units / hr":
      return totalUnits / (speed * buffer);
    case "batches / hr":
      return totalBatches() / (speed * buffer);
    case "min / unit":
      return (totalUnits * (speed / buffer)) / 60;
    case "min / batch":
      return (totalBatches() * (speed / buffer)) / 60;
    case "hrs / batch":
      return totalBatches() * (speed / buffer);
    default:
      return 0;
  }
}

export function processCapacityMultiplier(proc: CoPackingProcess): number {
  const operators = proc.numStaff > 0 ? proc.numStaff : 1;
  const machines = proc.numMachines > 0 ? proc.numMachines : 1;
  return operators * machines;
}

export function calculateProcessLaborHours(proc: CoPackingProcess, totalWeightG: number, unitWeightG = 0): number {
  const baseHours = calculateProcessHours(proc, totalWeightG, unitWeightG);
  return proc.minLaborHrs > 0 ? Math.max(baseHours, proc.minLaborHrs) : baseHours;
}

export function calculateProcessElapsedHours(proc: CoPackingProcess, totalWeightG: number, unitWeightG = 0): number {
  return calculateProcessLaborHours(proc, totalWeightG, unitWeightG) / processCapacityMultiplier(proc);
}

// -- Core calc engine ---------------------------------------------------------
// Accepts an optional units override for scaled-pricing tiers.
export function computeCoPackingResults(
  s: CoPackingState,
  coPackingProcesses: CoPackingProcess[],
  unitsOverride?: number,
  inboundPalletsOverride?: number,
): CoPackingResult[] {
  const results: CoPackingResult[] = [];

  const units = unitsOverride ?? s.unitsDelivered;
  const pallets = inboundPalletsOverride ?? s.inboundPallets;

  const gramsDelivered = units * s.sachetSizeG;
  const gramsRequired  = gramsDelivered * (1 + s.inboundOverage);

  // -- 1. Inbound Material Handling -----------------------------------------
  // Testing cost: sum of testingRows (new structured approach), or 0 if disabled
  const testingCostPerSku = s.testingEnabled && s.testingRows?.length
    ? s.testingRows.reduce((sum, row) => sum + (row.cost ?? 0), 0)
    : 0;
  const testingOur = testingCostPerSku * s.numSkus;
  const testingCx  = testingOur ;

  // Auto-calculate intake pallets: raw material grams -> lbs / pallet weight
  const rawGramsRequired   = units * s.sachetSizeG * (1 + s.inboundOverage);
  const rawLbsRequired     = rawGramsRequired / 453.592;
  const palletWeightLbs    = s.intakePalletWeightLbs ?? 1200;
  const autoPallets        = palletWeightLbs > 0 ? Math.ceil(rawLbsRequired / palletWeightLbs) : pallets;
  const inboundHandlingOur = s.intakeFeePerPallet * autoPallets + testingOur;
  const inboundHandlingCx  = s.intakeFeePerPallet * autoPallets  + testingCx;

  // JDI-supplied raw materials (rawMaterialSource replaces old materialModel)
  let rawMaterialOur = 0;
  let rawMaterialCx  = 0;
  const isJdiSupplied = s.rawMaterialSource === "jdi" || (s as any).materialModel === "jdi-supplied";
  if (isJdiSupplied) {
    const rawReq = gramsDelivered * (1 + (s.rawOverage ?? 0));
    rawMaterialOur = assortmentActive(s.rawMaterialAssortment) ? coPackingAssortment(s, units).knownCost : rawReq * (s.costPerGram ?? 0);
    rawMaterialCx  = rawMaterialOur ;
  }

  const inboundOur = inboundHandlingOur + rawMaterialOur;
  const inboundCx  = inboundHandlingCx  + rawMaterialCx;
  const inboundPPU = gramsDelivered > 0 ? inboundCx / gramsDelivered : 0;

  const inboundDesc = isJdiSupplied
    ? "Receiving, inspection, staging & raw materials"
    : "Receiving, inspection & staging";

  results.push({
    label:         "Inbound Material Handling & Intake",
    description:   inboundDesc,
    deliveredQty:  gramsDelivered,
    requiredQty:   gramsRequired,
    ourCost:       inboundOur,
    customerPrice: inboundCx,
    ppu:           inboundPPU,
  });

  // -- 2. Project Setup + QA (fixed - not scaled with units) ----------------
  results.push({
    label:         "Project Setup, Line Dial-In & QA",
    description:   "",
    deliveredQty:  1,
    requiredQty:   1,
    ourCost:       s.setupFeeOurCost,
    customerPrice: s.setupFeeOurCost,
    ppu:           s.setupFeeOurCost,
  });

  // -- 3b. Processes - co-packing labor steps -------------------------------
  let processesLaborOur = 0;

  for (let i = 0; i < coPackingProcesses.length; i++) {
    const proc = coPackingProcesses[i];
    const deliveredQty = proc.units;
    const totalQtyWithOverage = qtyWithOverage(deliveredQty, proc.overageRate);

    const calculatedHours = calculateProcessHours(proc, totalQtyWithOverage, s.sachetSizeG);
    const laborHours = calculateProcessLaborHours(proc, totalQtyWithOverage, s.sachetSizeG);

    // min labor floor
    const minimumApplied = proc.minLaborHrs > 0 && calculatedHours < proc.minLaborHrs;

    const laborOur = laborHours * proc.laborRate;
    const laborCx  = laborOur ;
    const ppu      = deliveredQty > 0 ? laborCx / deliveredQty : 0;
    processesLaborOur += laborOur;

    const minNote = minimumApplied ? ` (min ${proc.minLaborHrs.toFixed(2)} hrs applied)` : "";
    results.push({
      label:         proc.pdfLabel || proc.name || `Process ${i + 1}`,
      description:   (proc.name || `Process ${i + 1}`) + minNote,
      deliveredQty,
      requiredQty:   totalQtyWithOverage,
      ourCost:       laborOur,
      customerPrice: laborCx,
      ppu,
    });
  }

  // -- 6. Palletization & Outbound -------------------------------------------
  const palletOur = s.outboundPallets * s.outboundFeePerPallet;
  const palletCx  = palletOur ;
  const palletPPU = s.outboundPallets > 0 ? palletCx / s.outboundPallets : 0;
  results.push({
    label:         "Palletization & Outbound Staging",
    description:   `${pallets} inbound / ${s.outboundPallets} outbound`,
    deliveredQty:  s.outboundPallets,
    requiredQty:   pallets,
    ourCost:       palletOur,
    customerPrice: palletCx,
    ppu:           palletPPU,
  });

  // -- Addition 3 - Overhead -------------------------------------------------
  if (s.overheadEnabled) {
    const totalLaborOur = processesLaborOur;
    const ovhVarOur  = totalLaborOur * (s.overheadRate ?? 0.15);
    const ovhVarCx   = ovhVarOur    ;
    const ovhFixOur  = s.fixedOverheadFee ?? 0;
    const ovhFixCx   = ovhFixOur ;
    const ovhOur     = ovhVarOur  + ovhFixOur;
    const ovhCx      = ovhVarCx   + ovhFixCx;
    const ovhPPU     = units > 0 ? ovhCx / units : 0;
    results.push({
      label:         "Overhead & Indirect Costs",
      description:   `${((s.overheadRate ?? 0.15) * 100).toFixed(0)}% of labor + fixed`,
      deliveredQty:  units,
      requiredQty:   units,
      ourCost:       ovhOur,
      customerPrice: ovhCx,
      ppu:           ovhPPU,
    });
  }


  return results;
}

export function computeCoPackingTotals(results: CoPackingResult[]): {
  totalOur: number;
  totalCustomer: number;
  margin: number;
} {
  const totalOur      = results.reduce((s, r) => s + r.ourCost,       0);
  const totalCustomer = results.reduce((s, r) => s + r.customerPrice, 0);
  const margin        = totalCustomer > 0 ? ((totalCustomer - totalOur) / totalCustomer) * 100 : 0;
  return { totalOur, totalCustomer, margin };
}

// -- Addition 5 - Scaled Pricing Tiers ----------------------------------------
export interface TierResult {
  tier:          PricingTier;
  results:       CoPackingResult[];
  totalOur:      number;
  totalCustomer: number;
  margin:        number;
  ppu:           number;
}

export function computePricingTiers(s: CoPackingState, coPackingProcesses: CoPackingProcess[]): TierResult[] {
  if (!s.tiersEnabled || !s.pricingTiers || s.pricingTiers.length === 0) return [];
  return s.pricingTiers.map(tier => {
    const units = tier.units > 0 ? tier.units : s.unitsDelivered;
    const results = computeCoPackingResults(
      s,
      coPackingProcesses,
      units,
      tier.inboundPalletsOverride ?? undefined,
    );
    const { totalOur, totalCustomer, margin } = computeCoPackingTotals(results);
    const ppu = units > 0 ? totalCustomer / units : 0;
    return { tier, results, totalOur, totalCustomer, margin, ppu };
  });
}
