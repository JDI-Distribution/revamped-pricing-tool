import { describe, expect, it } from "vitest";
import { computeColumnOutputs, computeDetailSections } from "./calculations";
import { computeCoPackingResults } from "./coPackingCalculations";
import { applyAdjustedRevenueToProjectCostRows, buildProjectCostRows, calculateProjectProcessCosts } from "./projectCostRows";
import type { Column, CoPackingProcess, CoPackingState, PackagingLevel, ProjectFormData } from "./types";

const process = { id: "fill", name: "Filling", units: 1000, overageRate: 10, processSpeedValue: 10, processSpeedUnit: "units / min", laborRate: 30, laborMarkup: 300, costMarkup: 250, efficiencyBuffer: 0, minLaborHrs: 0, numStaff: 1, numMachines: 1 } as CoPackingProcess;
const form = { unitWeight: "10", unitWeightUnit: "g", ppuDenominator: "100", rawMaterialProvider: "jdi", costPerGram: "0.1", materialOverage: "10", rawMaterialMarkup: "900", intakeFeeMarkup: "200", testingMarkup: "100", outboundFeeMarkup: "500", setupFeeOur: "50", setupFeeCustomer: "5000", projectManagementFee: "500", inventoryHandlingFee: "10", numIntakePallets: "1", numSkus: "1", testingRows: [{ id: "test", testType: "QA", cost: 20, numSkus: 1 }], outboundFee: "10", manualPallets: "1", distributionCharges: [{ id: "charge", description: "Handling", basis: "per_unit", amount: 1, markup: 999, separateLineItem: true }] } as unknown as ProjectFormData;
const column = { id: 1, level: "Individual Units", type: "Pump", units: "100", labor: "900", unitCost: "900", efficiency: "0", rows: { "Overage Rate": "10", "Unit Fill Rate / min": "10", "Wage Rate": "30", "Packaging Cost / unit": "1", "Hrs / Shift": "7", "No. of Staff / Stations": "1" } } as unknown as Column;
const levels = [{ id: "pump", units: 100, cpoRequiredQty: 100, overageRate: 10, fillRatePerMin: 10, efficiencyBuffer: 0, wageRate: 30, numStaff: 1, hrsPerShift: 7, workingDays: 5, packagingWeightG: 1, costPerUnit: 1, labelPrintCost: 0, manualCharges: [] }] as unknown as PackagingLevel[];

describe("price adjustments are the only source of profit", () => {
  it("ignores legacy labor markups without changing packaging labor cost or throughput", () => {
    const run = (markup: number) => computeColumnOutputs(10, 0, 30, 1, 7, 5, 1, 100, 10, 1, markup);
    expect(run(900)).toEqual(run(0));
    expect(run(900).customerLaborCost).toBe(run(900).ourLaborCost);
  });
  it("ignores every saved material, testing, setup, distribution, and packaging price loading", () => {
    const result = computeDetailSections([column], [], form, levels);
    expect(result.summaryRows.length).toBeGreaterThan(4);
    for (const row of result.summaryRows) expect(row.customerPrice, row.label).toBeCloseTo(row.ourCosts, 8);
    const clean = computeDetailSections([{ ...column, labor: "0", unitCost: "0" }], [], { ...form, rawMaterialMarkup: "0", intakeFeeMarkup: "0", testingMarkup: "0", outboundFeeMarkup: "0", setupFeeCustomer: "50", distributionCharges: form.distributionCharges?.map(c => ({ ...c, markup: 0 })) }, levels);
    expect(result.summaryRows).toEqual(clean.summaryRows);
  });
  it("keeps saved co-packing markups inert across receiving, raw materials, production, setup and overhead", () => {
    const state = { unitsDelivered: 100, sachetSizeG: 10, inboundPallets: 1, inboundOverage: 0.1, numSkus: 1, intakeFeePerPallet: 10, testingEnabled: true, testingRows: [{ cost: 20 }], rawMaterialSource: "jdi", costPerGram: 0.1, rawOverage: 0.1, setupFeeOurCost: 50, setupFeeCustomer: 5000, outboundPallets: 1, outboundFeePerPallet: 10, overheadEnabled: true, overheadRate: 0.1, fixedOverheadFee: 5, intakeMarkup: 10, testingMarkup: 10, rawMaterialMarkup: 10, outboundMarkup: 10, overheadMarkup: 10, fixedOverheadMarkup: 10 } as unknown as CoPackingState;
    for (const row of computeCoPackingResults(state, [process])) expect(row.customerPrice, row.label).toBe(row.ourCost);
    const costs = calculateProjectProcessCosts([process], 10);
    expect(costs.totals.selling).toBe(costs.totals.our);
  });
  it("starts at cost, derives profit only from Sell PPU, and preserves all costs through adjustment and JSON reload", () => {
    const run = (data = form) => { const detail = computeDetailSections([column], [], data, levels); const costs = calculateProjectProcessCosts([process], 10); return buildProjectCostRows({ formData: data, summaryRows: detail.summaryRows, summaryTableRows: detail.summaryTableRows, packagingLevels: levels, processes: [process], processRows: costs.rows, processCostTotals: costs.totals, additionalFees: [{ id: "fee", type: "Fee", mode: "%", amount: 0.1 }], notRequired: {} }); };
    const base = run();
    expect(base.totals.ourCost).toBeCloseTo(run({ ...form, projectManagementFee: "0", setupFeeCustomer: "0" }).totals.ourCost, 8);
    expect(base.totals.sellingPrice).toBeCloseTo(base.totals.ourCost, 8);
    const revenue = base.totals.ourCost * 2;
    const adjusted = applyAdjustedRevenueToProjectCostRows(base, revenue);
    expect(adjusted.reduce((s, r) => s + r.sellingPrice, 0)).toBeCloseTo(revenue, 8);
    expect(adjusted.map(r => r.ourCost)).toEqual(base.rows.map(r => r.ourCost));
    expect(adjusted.reduce((s, r) => s + r.marginDollars, 0) / revenue).toBeCloseTo(0.5, 8);
    expect(applyAdjustedRevenueToProjectCostRows(JSON.parse(JSON.stringify(base)), revenue)).toEqual(adjusted);
  });
});
