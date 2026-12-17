import type { PackagingLevel } from "./types";
import { hasAppliedPackagingLabel, isIndividualPackagingStep } from "./packagingJourney";

export type PackagingProcessSpeedField = "fillRatePerMin" | "labelApplyRate" | "tabApplyRate";


export function packagingStepProcesses(level: PackagingLevel, index: number): Array<{
  key: string;
  name: string;
  description: string;
  speedField: PackagingProcessSpeedField;
}> {
  return [
    ...(hasAppliedPackagingLabel(level) ? [{ key: "label", name: "Label application", description: level.labelTypeName || "Apply the label selected for this component.", speedField: "labelApplyRate" as const }] : []),
    ...(level.tabsEnabled ? [{ key: "tab", name: "Tab application", description: level.tabTypeName || "Apply the tab selected for this component.", speedField: "tabApplyRate" as const }] : []),
    ...(!isIndividualPackagingStep(level, index) ? [{ key: "packing", name: "Packing & assembly", description: "Complete the physical packaging action for this step.", speedField: "fillRatePerMin" as const }] : []),
  ];
}
