import { addBusinessDays, differenceInBusinessDays, format, isValid, parseISO } from "date-fns";
import { calculateProcessElapsedHours } from "./coPackingCalculations";
import { CoPackingProcess, ProjectFormData, SummaryTableRow } from "./types";
import { qtyWithOverage } from "./quantityMath";
import { toGrams } from "./weightUnits";

export type LeadTimeRow = {
  label: string;
  days: number;
  weeks: number;
  kind?: "original" | "buffer" | "total";
};

const isPackagingCostRow = (label: string) =>
  label !== "Setup / QA Fee"
  && label !== "Materials"
  && label !== "Pallets & Fees"
  && !label.startsWith("Testing");

export function buildLeadTimeSchedule({
  formData,
  processes,
  summaryTableRows,
  includeProcesses = true,
  includePackaging = true,
  excludedProcessIds = new Set<string>(),
}: {
  formData: ProjectFormData;
  processes: CoPackingProcess[];
  summaryTableRows: SummaryTableRow[];
  includeProcesses?: boolean;
  includePackaging?: boolean;
  excludedProcessIds?: Set<string>;
}) {
  const rows: LeadTimeRow[] = [];
  const processRows = includeProcesses
    ? processes
        .filter((process) => !excludedProcessIds.has(process.id))
        .map((process, index) => {
          const totalWeightG = qtyWithOverage(process.units, process.overageRate);
          const unitWeightG = toGrams(parseFloat(formData.unitWeight) || 0, formData.unitWeightUnit || "g");
          const hours = calculateProcessElapsedHours(process, totalWeightG, unitWeightG);
          const hoursPerDay = Math.max(process.hrsPerShift || 7, 1);
          const workingDays = Math.max(process.workingDays || 5, 1);
          const days = hours / hoursPerDay;
          return { label: process.name || `Process ${index + 1}`, days, weeks: days / workingDays };
        })
        .filter((row) => row.weeks > 0)
    : [];

  const processWeeks = processRows.reduce((sum, row) => sum + row.weeks, 0);
  if (processWeeks > 0) rows.push({ label: "Production/Manufacturing", days: processWeeks * 5, weeks: processWeeks });

  const packoutWeeks = includePackaging
    ? Math.max(0, ...summaryTableRows
        .filter((row) => !row.isLeadTimeSummary && isPackagingCostRow(row.label) && row.leadTimeWeeks != null)
        .map((row) => row.leadTimeWeeks ?? 0))
    : 0;
  if (packoutWeeks > 0) rows.push({ label: "Packout", days: packoutWeeks * 5, weeks: packoutWeeks });

  const originalWeeks = processWeeks + packoutWeeks;
  const originalDays = originalWeeks * 5;
  if (originalWeeks > 0) rows.push({ label: "Original Lead Time", days: originalDays, weeks: originalWeeks, kind: "original" });

  const bufferDays = parseFloat(formData.leadTimeBufferDays) || 0;
  if (bufferDays !== 0) rows.push({ label: "Buffer", days: bufferDays, weeks: bufferDays / 5, kind: "buffer" });

  const finalDays = Math.max(0, originalDays + bufferDays);
  if (finalDays > 0) rows.push({ label: "Final Lead Time", days: finalDays, weeks: finalDays / 5, kind: "total" });

  return { rows, originalDays, originalWeeks, bufferDays, finalDays, finalWeeks: finalDays / 5 };
}

export function calculateLeadTimeEndDate(startDate: string, finalDays: number) {
  const start = parseISO(startDate);
  if (!startDate || !isValid(start) || !Number.isFinite(finalDays)) return "";
  const end = addBusinessDays(start, Math.round(Math.max(0, finalDays)));
  return isValid(end) ? format(end, "yyyy-MM-dd") : "";
}

export function effectiveLeadTimeStartDate(formData: Pick<ProjectFormData, "startDate" | "startDateManuallySet">, now = new Date()) {
  if (formData.startDateManuallySet === "true" && formData.startDate) return formData.startDate;
  return format(now, "yyyy-MM-dd");
}

export function calculateBufferForEndDate(startDate: string, endDate: string, originalDays: number) {
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (!startDate || !endDate || !isValid(start) || !isValid(end)) return null;
  return differenceInBusinessDays(end, start) - originalDays;
}

export function calculateRequestedLeadTimeDays(startDate: string, endDate: string) {
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (!startDate || !endDate || !isValid(start) || !isValid(end)) return 0;
  return Math.max(0, differenceInBusinessDays(end, start));
}
