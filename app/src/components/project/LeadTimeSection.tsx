import {TextMorph} from "@/components/motion-primitives/text-morph";
import {TextInput} from "@/components/design-system/controls";
import { useMemo, useState } from "react";
import { format, isValid, parseISO } from "date-fns";
import DatePicker from "@/components/ui/DatePicker";
import { CoPackingProcess, ProjectFormData, SummaryTableRow } from "@/lib/types";
import {
  buildLeadTimeSchedule,
  calculateLeadTimeEndDate,
  calculateRequestedLeadTimeDays,
  effectiveLeadTimeStartDate,
} from "@/lib/leadTime";

const formatDate = (value: string) => {
  const date = parseISO(value);
  return value && isValid(date) ? format(date, "MMM d, yyyy") : "Not set";
};

const formatDuration = (days: number, unit: "days" | "weeks") => {
  const value = unit === "weeks" ? days / 5 : days;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: unit === "weeks" ? 2 : 1,
    maximumFractionDigits: unit === "weeks" ? 2 : 1,
  });
};

interface Props {
  formData: ProjectFormData;
  setFormField?: (field: keyof ProjectFormData, value: string) => void;
  processes: CoPackingProcess[];
  summaryTableRows: SummaryTableRow[];
  includeProcesses?: boolean;
  includePackaging?: boolean;
  excludedProcessIds?: Set<string>;
  editable?: boolean;
  sectionId?: string;
  embedded?: boolean;
}

export default function LeadTimeSection({
  formData,
  setFormField,
  processes,
  summaryTableRows,
  includeProcesses = true,
  includePackaging = true,
  excludedProcessIds,
  editable = true,
  sectionId,
  embedded = false,
}: Props) {
  const [displayUnit, setDisplayUnit] = useState<"days" | "weeks">("days");
  const schedule = useMemo(() => buildLeadTimeSchedule({
    formData,
    processes,
    summaryTableRows,
    includeProcesses,
    includePackaging,
    excludedProcessIds,
  }), [formData, processes, summaryTableRows, includeProcesses, includePackaging, excludedProcessIds]);

  const effectiveStartDate = effectiveLeadTimeStartDate(formData);
  const defaultRequestedEndDate = calculateLeadTimeEndDate(effectiveStartDate, schedule.originalDays);
  const requestedEndDate = formData.endDateOverride || defaultRequestedEndDate;
  const requestedDays = calculateRequestedLeadTimeDays(effectiveStartDate, requestedEndDate);
  const bufferDays = Math.max(0, parseFloat(formData.leadTimeBufferDays) || 0);
  const newLeadTimeDays = requestedDays + bufferDays;
  const unitLabel = displayUnit === "weeks" ? "weeks" : "days";

  const panelClass = "min-w-0 border-b border-zinc-100 py-2";
  const labelClass = "mb-2 block text-xs font-medium text-zinc-600";

  return (
    <section data-sidebar-label="Lead Time" id={sectionId} className={`surface ${(embedded ? "worksheet-subsection scroll-mt-20" : "mx-4 mb-4 scroll-mt-20 md:mx-6 lg:mx-0")}`}>
      <div className={`max-w-6xl overflow-visible bg-white ${embedded?"":"rounded border border-zinc-200"}`}>
        <div className="field-group-header flex flex-wrap items-center gap-3 px-4 py-4">
          <h2 className="text-xs font-semibold text-zinc-950">Lead Time</h2>
          <span className="subsection-divider" aria-hidden="true"/><div className="inline-flex h-8 overflow-hidden rounded-md border border-zinc-200 bg-white" aria-label="Lead time display unit">
            {(["days", "weeks"] as const).map(unit => (
              <button
                key={unit}
                type="button"
                onClick={() => setDisplayUnit(unit)}
                aria-pressed={displayUnit === unit}
                className={`px-3 text-[0.65rem] font-semibold capitalize transition-colors ${displayUnit === unit ? "bg-zinc-200 text-zinc-900" : "text-zinc-600 hover:bg-zinc-50"}`}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div className={`${panelClass} space-y-3`}>
            <div>
              <span className={labelClass}>Start Date</span>
              {editable ? (
                <DatePicker
                  value={effectiveStartDate}
                  onChange={value => {
                    setFormField?.("startDate", value);
                    setFormField?.("startDateManuallySet", "true");
                  }}
                />
              ) : (
                <div className="text-sm font-semibold text-zinc-950">{formatDate(effectiveStartDate)}</div>
              )}
            </div>
            <div>
              <span className={labelClass}>End Date</span>
              {editable ? (
                <DatePicker
                  value={requestedEndDate}
                  highlightedValue={defaultRequestedEndDate}
                  onChange={value => setFormField?.("endDateOverride", value)}
                />
              ) : (
                <div className="text-sm font-semibold text-zinc-950">{formatDate(requestedEndDate)}</div>
              )}
            </div>
          </div>

          <div className={`${panelClass} flex flex-col`}>
            <span className={labelClass}>Requested Lead Time</span>
            <div className="mt-3 pt-1">
              <strong className="block text-lg font-semibold tabular-nums text-zinc-950"><TextMorph>{formatDuration(requestedDays, displayUnit)}</TextMorph></strong>
              <span className="mt-1 block text-[0.68rem] font-medium text-zinc-500"><TextMorph>{unitLabel}</TextMorph></span>
            </div>
          </div>

          <div className={`${panelClass} flex flex-col`}>
            <div>
              <span className={labelClass}>Buffer</span>
              {editable ? (
                <div className="field-control-group flex h-9 overflow-hidden rounded-md border border-zinc-200 bg-white focus-within:border-[#e8473f] focus-within:ring-2 focus-within:ring-[#e8473f]/10">
                  <TextInput
                    type="number"
                    min="0"
                    step={displayUnit === "weeks" ? "0.5" : "1"}
                    value={displayUnit === "weeks" ? Number((bufferDays / 5).toFixed(2)) : formData.leadTimeBufferDays}
                    onChange={event => {
                      const raw = parseFloat(event.target.value);
                      const days = Number.isNaN(raw) ? "" : String(displayUnit === "weeks" ? raw * 5 : raw);
                      setFormField?.("leadTimeBufferDays", days);
                    }}
                    className="min-w-0 flex-1 bg-transparent px-3 text-right text-sm font-semibold tabular-nums text-zinc-950 outline-none"
                  />
                  <span className="flex items-center border-l border-zinc-200 bg-zinc-50 px-3 text-[0.65rem] font-semibold text-zinc-500"><TextMorph>{unitLabel}</TextMorph></span>
                </div>
              ) : (
                <div className="text-sm font-semibold text-zinc-950"><TextMorph>{formatDuration(bufferDays, displayUnit)}</TextMorph> <TextMorph>{unitLabel}</TextMorph></div>
              )}
            </div>
            <div className="mt-auto border-t border-zinc-100 pt-3">
              <span className="block text-xs font-medium text-zinc-600">New Lead Time</span>
              <strong className="mt-1 block text-lg font-semibold tabular-nums text-[#e8473f]">
                <TextMorph>{formatDuration(newLeadTimeDays, displayUnit)}</TextMorph> <TextMorph>{unitLabel}</TextMorph>
              </strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
