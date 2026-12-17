import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { calculateDistributionCharges } from "./distributionCharges";
import { addDistributionChargesWorksheet } from "./distributionWorkbook";
import { computeDetailSections } from "./calculations";
import { applyAdjustedRevenueToProjectCostRows, buildProjectCostRows } from "./projectCostRows";
import type { DistributionCharge, PackagingLevel, ProjectFormData } from "./types";

const charges: DistributionCharge[] = [
  { id: "fixed", description: "Staging", basis: "fixed", separateLineItem: false, amount: 10, markup: 50 },
  { id: "unit", description: "Case labeling", basis: "per_unit", separateLineItem: false, amount: 2, markup: 25 },
  { id: "line", description: "Special handling", basis: "fixed", separateLineItem: true, amount: 30, markup: 10 },
];
const form = { unitWeight: "1", unitWeightUnit: "g", ppuDenominator: "100", outboundFee: "10", outboundFeeMarkup: "20", manualPallets: "2", rawMaterialProvider: "customer", testingRows: [], distributionCharges: charges } as unknown as ProjectFormData;
const levels = [{ id: "units", units: 100, cpoRequiredQty: 100 }] as PackagingLevel[];
const run = (data = form, qty?: number) => computeDetailSections([], [], data, levels, qty);
const sum = (data: ReturnType<typeof run>) => data.summaryRows.reduce((total, row) => ({ cost: total.cost + row.ourCosts, selling: total.selling + row.customerPrice }), { cost: 0, selling: 0 });
const build = (data: ReturnType<typeof run>, notRequired = {}) => buildProjectCostRows({ formData: form, summaryRows: data.summaryRows, summaryTableRows: data.summaryTableRows, packagingLevels: levels, processes: [], processRows: [], processCostTotals: { our: 0, selling: 0 }, additionalFees: [], notRequired });

describe("Distribution manual charges", () => {
  it("counts included and separate charges exactly once, at cost until a project price adjustment", () => {
    const result = run();
    expect(sum(result)).toEqual({ cost: 260, selling: 260 });
    expect(result.summaryRows.find(row => row.label === "Pallets & Fees")).toEqual({ label: "Pallets & Fees", ourCosts: 230, customerPrice: 230 });
    expect(result.summaryRows.find(row => row.label === "Distribution - Special handling")?.ourCosts).toBe(30);
    const summary = build(result);
    expect(summary.totals.ourCost).toBe(260);
    expect(summary.totals.sellingPrice).toBe(260);
    expect(summary.rows.find(row => row.label === "Distribution - Special handling")?.ourPpu).toBe(0.3);
  });
  it("supports per-unit separate line items without changing their cost", () => {
    const separate = run({ ...form, distributionCharges: charges.map(charge => ({ ...charge, separateLineItem: true })) });
    expect(sum(separate)).toEqual(sum(run()));
    expect(separate.summaryRows.find(row => row.label === "Distribution - Case labeling")?.ourCosts).toBe(200);
  });
  it("scales only per-unit charges for MOQ/custom quantities", () => {
    expect(sum(run(form, 50))).toEqual({ cost: 160, selling: 160 });
    expect(sum(run(form, 0))).toEqual({ cost: 60, selling: 60 });
  });
  it("uses finished units rather than packaging waste or a display-level denominator", () => {
    const result = run({ ...form, ppuDenominator: "10" });
    expect(sum(result)).toEqual({ cost: 260, selling: 260 });
  });
  it("retains Distribution when Post-Production is not required and removes all Distribution when disabled", () => {
    expect(build(run(), { "section-packaging-summary": true }).totals.ourCost).toBe(260);
    expect(build(run(), { "section-palletization": true }).totals.ourCost).toBe(0);
  });
  it("keeps cost unchanged when markup or Sell PPU changes", () => {
    const marked = run({ ...form, distributionCharges: charges.map(charge => ({ ...charge, markup: 100 })) });
    expect(sum(marked).cost).toBe(sum(run()).cost);
    expect(sum(marked)).toEqual(sum(run()));
    expect(applyAdjustedRevenueToProjectCostRows(build(run()), 1000).reduce((sum, row) => sum + row.ourCost, 0)).toBe(260);
  });
  it("preserves legacy totals without manual charges and handles deleted charges", () => {
    expect(sum(run({ ...form, distributionCharges: undefined }))).toEqual({ cost: 20, selling: 20 });
    expect(sum(run({ ...form, distributionCharges: [] }))).toEqual({ cost: 20, selling: 20 });
  });
  it("handles duplicate descriptions and invalid amounts safely", () => {
    const results = calculateDistributionCharges(charges.map(charge => ({ ...charge, description: "Same" })), 100);
    expect(new Set(results.map(result => result.label)).size).toBe(3);
    expect(calculateDistributionCharges([{ ...charges[0], amount: NaN, markup: -1 }], 0)[0].ourCost).toBe(0);
  });
  it("keeps the persisted typed payload compatible with JSON quote saves", () => {
    expect(sum(run(JSON.parse(JSON.stringify(form))))).toEqual(sum(run()));
  });
  it("exports an auditable worksheet with per-unit and fixed charges, cost and baseline selling, without markup", async () => {
    const workbook = new ExcelJS.Workbook();
    const rows = addDistributionChargesWorksheet(workbook, charges, 100);
    const output = new ExcelJS.Workbook();
    await output.xlsx.load(await workbook.xlsx.writeBuffer());
    const sheet = output.getWorksheet("Distribution Charges")!;
    expect(rows.reduce((sum, row) => sum + row.ourCost, 0)).toBe(240);
    expect(sheet.getCell("E3").value).toBe(100);
    expect(sheet.getCell("G3").value).toBe(200);
    expect(sheet.getCell("F3").value).toBe(200);
    expect(sheet.getCell("G3").value).toBe(200);
    expect(sheet.getRow(1).values).not.toContain("Markup");
    expect(sheet.getCell("C4").value).toBe("Own line item");
  });
});
