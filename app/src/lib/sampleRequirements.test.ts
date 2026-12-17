import { describe, expect, it } from "vitest";
import { PackagingLevel, ProjectFormData } from "./types";
import { sampleRequirementBreakdown, totalSampleRequirementGrams } from "./sampleRequirements";

const formData = {
  unitWeight: "95",
  unitWeightUnit: "g",
  ppuDenominator: "1000",
  rawMaterialDensityGPerMl: "1.2",
  customerSamplesQty: "10",
  customerSamplesUom: "units",
  fsqRetainedSamplesQty: "2",
  fsqRetainedSamplesUom: "cases",
  fsqRetainedSamplesMethod: "fixed",
  photographyBulkTestingSamplesQty: "1",
  photographyBulkTestingSamplesUom: "kg",
  laboratoryPreShipmentSamplesQty: "100",
  laboratoryPreShipmentSamplesUom: "mL",
  mockCasesQty: "1",
  mockCasesUom: "cases",
} as ProjectFormData;

const levels = [
  { id: "unit", units: 1000, casePack: 0 },
  { id: "case", units: 12, unitsRefId: "unit", casePack: 12 },
] as PackagingLevel[];

describe("sample requirements", () => {
  it("converts units, cases, weight, and density-based volume to grams", () => {
    const result = sampleRequirementBreakdown(formData, levels);
    expect(result.customerSamples).toBe(950);
    expect(result.fsqRetainedSamples).toBe(2280);
    expect(result.photographyBulkTestingSamples).toBe(1000);
    expect(result.laboratoryPreShipmentSamples).toBe(120);
    expect(result.mockCases).toBe(1140);
    expect(totalSampleRequirementGrams(formData, levels)).toBe(5490);
  });

  it("supports an FSQ percentage policy with minimum and maximum unit caps", () => {
    const result = sampleRequirementBreakdown({
      ...formData,
      fsqRetainedSamplesMethod: "percentage",
      fsqRetainedSamplesPercentage: "10",
      fsqRetainedSamplesMin: "25",
      fsqRetainedSamplesMax: "60",
    }, levels);
    expect(result.fsqRetainedSamples).toBe(60 * 95);
  });
});
