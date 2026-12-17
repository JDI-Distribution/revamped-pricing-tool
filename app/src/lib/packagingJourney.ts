import type { PackagingLevel } from "./types";


export function hasAppliedPackagingLabel(level: PackagingLevel) {
  const hasLabels = level.labelsSelected ?? (level.labelEnabled || level.decorationMethod === "custom_artwork" || level.decorationMethod === "applied_label");
  return !!hasLabels && (level.decorationMethod === "applied_label" || (level.decorationMethod !== "custom_artwork" && level.labelEnabled));
}

export function isIndividualPackagingStep(level: PackagingLevel, index: number) {
  const role = level.journeyRole && level.journeyRole !== "custom" ? level.journeyRole : inferPackagingJourneyRole(level);
  return index === 0 && (role === "unit" || role === "custom");
}

export type PackagingJourneyRole = NonNullable<PackagingLevel["journeyRole"]>;
export type PackagingDepartment = NonNullable<PackagingLevel["department"]>;

export const PACKAGING_JOURNEY_ROLES: Array<{ value: PackagingJourneyRole; label: string }> = [
  { value: "unit", label: "Unit" },
  { value: "carton", label: "Carton" },
  { value: "inner_shipper", label: "Inner Shipper / SRD" },
  { value: "master_shipper", label: "Master Shipper" },
  { value: "pallet", label: "Pallet" },
  { value: "custom", label: "Custom" },
];

export const PACKAGING_DEPARTMENTS: PackagingDepartment[] = [
  "Production",
  "Retail Packaging",
  "Warehouse/Palletization",
  "Custom",
];

export const PACKAGING_ROLE_ORDER: Record<PackagingJourneyRole, number> = {
  unit: 0,
  carton: 1,
  inner_shipper: 2,
  master_shipper: 3,
  pallet: 4,
  custom: 5,
};

export function inferPackagingJourneyRole(level: Pick<PackagingLevel, "customLevelName" | "packagingType" | "packagingCategory" | "packagingSubcategory">): PackagingJourneyRole {
  const value = [level.customLevelName, level.packagingType, level.packagingCategory, level.packagingSubcategory]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (/pallet/.test(value)) return "pallet";
  if (/srd|inner shipper|display/.test(value)) return "inner_shipper";
  if (/master|shipper|outer|case/.test(value)) return "master_shipper";
  if (/carton|small box|retail box/.test(value)) return "carton";
  if (/sachet|stick|pouch|jar|bottle|pump|bag|tin|unit/.test(value)) return "unit";
  return "custom";
}

export function defaultDepartmentForRole(role: PackagingJourneyRole): PackagingDepartment {
  if (role === "unit") return "Retail Packaging";
  if (role === "pallet") return "Warehouse/Palletization";
  if (role === "carton" || role === "inner_shipper" || role === "master_shipper") return "Retail Packaging";
  return "Custom";
}

export function packagingDepartment(level: PackagingLevel): PackagingDepartment {
  const saved = level.department as string | undefined;
  if (saved === "Primary Packaging" || saved === "Secondary Packout") return "Retail Packaging";
  if (saved === "Quality") return "Custom";
  return PACKAGING_DEPARTMENTS.includes(saved as PackagingDepartment)
    ? saved as PackagingDepartment
    : defaultDepartmentForRole(level.journeyRole || inferPackagingJourneyRole(level));
}

export function packagingLevelName(level: PackagingLevel, index: number) {
  return level.customLevelName?.trim()
    || (level.packagingType === "custom_mode" ? level.customTypeName?.trim() : level.packagingType?.trim())
    || level.packagingLevel?.trim()
    || `Level ${index + 1}`;
}

export function packagingSourceIndex(levels: PackagingLevel[], index: number) {
  const referencedIndex = levels[index]?.unitsRefId ? levels.findIndex(candidate => candidate.id === levels[index].unitsRefId) : -1;
  return referencedIndex >= 0 && referencedIndex < index ? referencedIndex : index - 1;
}

export function generatedPackagingActionDescription(levels: PackagingLevel[], index: number) {
  const level = levels[index];
  if (!level) return "";
  const target = packagingLevelName(level, index);
  const role = level.journeyRole && level.journeyRole !== "custom" ? level.journeyRole : inferPackagingJourneyRole(level);
  const referencedIndex = level.unitsRefId ? levels.findIndex(candidate => candidate.id === level.unitsRefId) : -1;
  const validReference = referencedIndex >= 0 && referencedIndex < index;
  const sourceIndex = packagingSourceIndex(levels, index);
  const source = sourceIndex >= 0 ? packagingLevelName(levels[sourceIndex], sourceIndex) : "filled units";
  // A standalone unit count is a project quantity, not a pack ratio.
  const packRatio = validReference && Number.isFinite(level.units) && level.units > 0
    ? level.units
    : Number.isFinite(level.perOuter) && level.perOuter > 0 ? level.perOuter : null;
  const contents = packRatio ? `${packRatio.toLocaleString("en-US", { maximumFractionDigits: 4 })} × ${source}` : source;
  const finishing = [
    ...(hasAppliedPackagingLabel(level) ? [`Apply ${level.labelTypeName?.trim() || "label"} to ${target}`] : []),
    ...(level.tabsEnabled ? [`Apply ${level.tabTypeName?.trim() || "tab"} to ${target}`] : []),
  ];
  if (index === 0 && (role === "unit" || role === "custom")) return finishing.join("; then ") || `No label or tab application selected for ${target}`;
  if (level.fillRatePerMin === 0) return [...finishing, `Handle ${target} (no packing labor)`].join("; then ");
  if (role === "pallet") return sourceIndex >= 0 ? `Stack ${contents} on ${target} and wrap` : `Build and wrap ${target}`;
  return [...finishing, `Pack ${contents} into ${target}`].join("; then ");
}

export function packagingActionDescription(levels: PackagingLevel[], index: number) {
  return levels[index]?.actionDescription?.trim() || generatedPackagingActionDescription(levels, index);
}

export function normalizePackagingJourney(levels: PackagingLevel[]) {
  return levels.map((level, index) => {
    const journeyRole = level.journeyRole || inferPackagingJourneyRole(level);
    return {
      ...level,
      journeyRole,
      department: packagingDepartment({ ...level, journeyRole }),
      unitsRefId: index === 0 ? undefined : (level.unitsRefId || levels[index - 1]?.id),
    };
  });
}

export function packagingJourneyIssues(levels: PackagingLevel[]) {
  const issues: string[] = [];
  let lastRank = -1;
  levels.forEach((level, index) => {
    const role = level.journeyRole || inferPackagingJourneyRole(level);
    const rank = PACKAGING_ROLE_ORDER[role];
    if (role !== "custom" && rank < lastRank) {
      issues.push(`${packagingLevelName(level, index)} is out of chronological order.`);
    }
    if (role !== "custom") lastRank = Math.max(lastRank, rank);
  });
  return issues;
}
