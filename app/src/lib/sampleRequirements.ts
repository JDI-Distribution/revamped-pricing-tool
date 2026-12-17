import { PackagingLevel, ProjectFormData } from "./types";
import { toGrams } from "./weightUnits";

export const SAMPLE_REQUIREMENT_UNITS = [
  "units", "cases", "mg", "g", "kg", "oz", "lbs", "mL", "L", "fl oz", "cup", "pt", "qt", "gal",
] as const;

export type SampleRequirementField =
  | "customerSamples"
  | "fsqRetainedSamples"
  | "photographyBulkTestingSamples"
  | "laboratoryPreShipmentSamples"
  | "mockCases";

export const SAMPLE_REQUIREMENTS: Array<{ field: SampleRequirementField; label: string }> = [
  { field: "customerSamples", label: "Customer Samples" },
  { field: "fsqRetainedSamples", label: "FSQ Retained Samples" },
  { field: "photographyBulkTestingSamples", label: "Photography/Bulk-testing Samples" },
  { field: "laboratoryPreShipmentSamples", label: "Laboratory/Pre-shipment Samples" },
  { field: "mockCases", label: "Mock Cases" },
];

const VOLUME_TO_ML: Record<string, number> = {
  mL: 1,
  L: 1000,
  "fl oz": 29.5735,
  cup: 236.5882365,
  pt: 473.176473,
  qt: 946.352946,
  gal: 3785.411784,
};

function n(value: unknown) {
  const parsed = parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function packagingCaseSize(levels: PackagingLevel[]) {
  const first = levels[0];
  const linkedCase = first
    ? levels.slice(1).find(level => level.unitsRefId === first.id && level.units > 0)
    : undefined;
  return linkedCase?.units || levels.slice(1).find(level => level.casePack > 0)?.casePack || 1;
}

export function sampleAmountToGrams(
  amount: number,
  uom: string,
  unitWeightG: number,
  caseSize: number,
  densityGPerMl: number,
) {
  if (amount <= 0) return 0;
  if (uom === "units") return amount * unitWeightG;
  if (uom === "cases") return amount * caseSize * unitWeightG;
  if (VOLUME_TO_ML[uom]) return amount * VOLUME_TO_ML[uom] * densityGPerMl;
  return toGrams(amount, uom);
}

export function sampleRequirementBreakdown(formData: ProjectFormData, levels: PackagingLevel[]) {
  const unitWeightG = toGrams(n(formData.unitWeight), formData.unitWeightUnit || "g");
  const caseSize = packagingCaseSize(levels);
  const densityGPerMl = n(formData.rawMaterialDensityGPerMl) || 1;
  const baseUnits = n(formData.ppuDenominator) || levels[0]?.cpoRequiredQty || levels[0]?.units || 0;

  return SAMPLE_REQUIREMENTS.reduce<Record<SampleRequirementField, number>>((result, requirement) => {
    const field = requirement.field;
    if (field === "fsqRetainedSamples" && formData.fsqRetainedSamplesMethod === "percentage") {
      const calculated = baseUnits * n(formData.fsqRetainedSamplesPercentage) / 100;
      const minimum = n(formData.fsqRetainedSamplesMin);
      const maximum = n(formData.fsqRetainedSamplesMax);
      const cappedUnits = Math.min(maximum > 0 ? maximum : Number.POSITIVE_INFINITY, Math.max(minimum, calculated));
      result[field] = cappedUnits * unitWeightG;
      return result;
    }

    result[field] = sampleAmountToGrams(
      n(formData[`${field}Qty` as keyof ProjectFormData]),
      String(formData[`${field}Uom` as keyof ProjectFormData] || "units"),
      unitWeightG,
      caseSize,
      densityGPerMl,
    );
    return result;
  }, {} as Record<SampleRequirementField, number>);
}

export function totalSampleRequirementGrams(formData: ProjectFormData, levels: PackagingLevel[]) {
  return Object.values(sampleRequirementBreakdown(formData, levels)).reduce((sum, grams) => sum + grams, 0);
}
