import {ActionButton} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import {readQuoteNames} from "@/lib/quoteReads";
import {fetchApi} from "@/lib/readCache";
import { useState, useEffect } from "react";
import { Save, X, Check, AlertCircle, BookmarkPlus, RefreshCw, Pencil } from "lucide-react";
import { useProject } from "@/lib/ProjectContext";
import { apiUrl } from "@/lib/api";
import { buildQuoteBaseName, buildVersionedQuoteName, nextQuoteVersion, quoteFamilyKey, resolveUpdatedQuoteIdentity } from "@/lib/quoteVersioning";
import { replaceCurrentUrlWithSavedQuote } from "@/lib/quoteShareLinks";
import { baseDeliverableUnits } from "@/lib/projectCostRows";

const API = apiUrl("/quotes");

interface Props {
  quotePageState:  Record<string, unknown>;
  disabled?:       boolean;
  disabledReason?: string;
}

interface QuoteListItem {
  id: string;
  quote_name: string;
}

type ToastState = { type: "success" | "error"; message: string } | null;

export default function SaveQuoteButton({ quotePageState, disabled = false, disabledReason }: Props) {
  const { moqRows, columns, formData, customer, selectedBrand, crmAccountId, crmDealId, crmDealName, crmContactId, packagingLevels, selectedPpuLevelId, projectType, coPackingState, coPackingProcesses, ppuUnits, currentUser, saveState, markSaved } = useProject();

  const [open,       setOpen]       = useState(false);
  const [quoteName,  setQuoteName]  = useState("");
  const [saving,     setSaving]     = useState(false);
  const [toast,      setToast]      = useState<ToastState>(null);

  // Existing quotes list (fetched on open)
  const [existing,    setExisting]    = useState<QuoteListItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [updateFilter, setUpdateFilter] = useState("");

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  };

  // Fetch existing quotes when modal opens
  useEffect(() => {
    if (!open) return;
    setLoadingList(true);
    readQuoteNames()
      .then((data: QuoteListItem[]) => {
        setExisting(Array.isArray(data) ? data.sort((a, b) => a.quote_name.localeCompare(b.quote_name)) : []);
      })
      .catch(() => setExisting([]))
      .finally(() => setLoadingList(false));
  }, [open]);

  const currentUserName = currentUser?.name || currentUser?.email || "";
  const quoteUnits = baseDeliverableUnits(formData, packagingLevels) || ppuUnits;
  const normalizedCoPackingProcesses = () => coPackingProcesses.map(proc => ({ ...proc, quantityStoredAs: "grams" as const }));
  const quoteData = (meta: Record<string, unknown> = {}) => JSON.stringify({ moqRows, columns, formData, customer, selectedBrand, crmAccountId, crmDealId, crmDealName, crmContactId, packagingLevels, selectedPpuLevelId, projectType, coPackingState, coPackingProcesses: normalizedCoPackingProcesses(), createdBy: currentUserName, modifiedBy: currentUserName, savedBy: currentUserName, ...quotePageState, ...meta });
  const changedSections = (previous: Record<string, unknown>) => {
    const current = JSON.parse(quoteData()) as Record<string, unknown>;
    const sections: Array<[string, string]> = [
      ["customer", "Project information"], ["formData", "Project settings"], ["moqRows", "MOQ"],
      ["packagingLevels", "Packaging structure"], ["coPackingProcesses", "Production/Manufacturing"],
      ["additionalFees", "Additional fees"], ["whatIfPpus", "Price adjustment"], ["quoteApproval", "Approval"],
    ];
    return sections.filter(([key]) => JSON.stringify(previous?.[key]) !== JSON.stringify(current[key])).map(([, label]) => label);
  };

  const auditEntry = (action: "created" | "updated", changes: string[] = []) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    action,
    timestamp: new Date().toISOString(),
    user: currentUserName,
    changes,
  });

  const handleSave = async () => {
    if (!saveState.savedQuoteId) {
      setQuoteName(`${generatedBaseName()}_v1`);
      setOpen(true);
      return;
    }
    if (!saveState.hasUnsavedChanges) {
      showToast("success", `"${saveState.savedQuoteName}" is already saved`);
      return;
    }
    setSaving(true);
    try {
      const currentRes = await fetchApi(`${API}/${saveState.savedQuoteId}`);
      if (!currentRes.ok) throw new Error(`Server error ${currentRes.status}`);
      const currentRecord = await currentRes.json();
      const currentData = typeof currentRecord.quote_data === "string" ? JSON.parse(currentRecord.quote_data) : currentRecord.quote_data;
      const quoteAuditLog = Array.isArray(currentData?.quoteAuditLog) ? currentData.quoteAuditLog : [];
      const persistedQuoteName = String(currentRecord.quote_name || saveState.savedQuoteName).trim();
      const hasExplicitRename = quoteAuditLog.some((entry: unknown) => {
        const changes = (entry as { changes?: unknown }).changes;
        return Array.isArray(changes) && changes.includes("Quote name");
      });
      const identity = resolveUpdatedQuoteIdentity({
        currentName: persistedQuoteName,
        previousBaseName: currentData?.quoteBaseName,
        storedVersion: currentData?.quoteVersion,
        nameMode: currentData?.quoteNameMode,
        manuallyRenamed: currentData?.quoteNameManuallyRenamed && hasExplicitRename,
        customSuffix: currentData?.quoteNameSuffix,
        formData,
        customer,
        ppuDenominator: quoteUnits,
        dealId: crmDealId || crmAccountId,
      });
      const res = await fetchApi(`${API}/${saveState.savedQuoteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote_name: identity.name,
          quote_data: quoteData({
            createdBy: currentData?.createdBy || currentUserName,
            crmQuoteId: currentData?.crmQuoteId || saveState.crmQuoteId || "",
            crmQuoteNumber: currentData?.crmQuoteNumber || saveState.crmQuoteNumber || "",
            sentToCrm: !!currentData?.sentToCrm,
            quoteVersion: identity.version,
            quoteBaseName: identity.baseName,
            quoteFamilyKey: identity.familyKey,
            quoteNameMode: identity.nameMode,
            quoteNameManuallyRenamed: identity.manuallyRenamed,
            quoteNameSuffix: identity.customSuffix,
            quoteAuditLog: [...quoteAuditLog, auditEntry("updated", changedSections(currentData ?? {}))],
          }),
        }),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      markSaved(saveState.savedQuoteId, identity.name, {
        crmQuoteId: currentData?.crmQuoteId || saveState.crmQuoteId || "",
        crmQuoteNumber: currentData?.crmQuoteNumber || saveState.crmQuoteNumber || "",
      });
      showToast("success", `"${identity.name}" updated`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  // Duplicate name check (client-side against fetched list)
  const generatedBaseName = () => buildQuoteBaseName({ formData, customer, ppuDenominator: quoteUnits });
  const duplicateEntry = quoteName.trim()
    ? existing.find((q) => q.quote_name.toLowerCase() === quoteName.trim().toLowerCase())
    : null;

  const handleSaveNew = async () => {
    if (duplicateEntry) {
      showToast("error", "Change the quote name before saving a new copy");
      return;
    }
    setSaving(true);
    try {
      const baseName = generatedBaseName();
      const existingNames = (await readQuoteNames(true)).map((q) => q.quote_name);
      const version = nextQuoteVersion(baseName, existingNames);
      const generatedName = buildVersionedQuoteName(baseName, version);
      const name = quoteName.trim() || generatedName;
      const manuallyNamed = name.toLowerCase() !== generatedName.toLowerCase();
      const familyKey = quoteFamilyKey(baseName, crmDealId || crmAccountId);
      const res = await fetchApi(API, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          quote_name: name,
          quote_data: quoteData({
            quoteVersion: version,
            quoteBaseName: baseName,
            quoteFamilyKey: familyKey,
            quoteNameMode: manuallyNamed ? "manual" : "auto",
            quoteNameManuallyRenamed: manuallyNamed,
            quoteNameSuffix: "",
            crmDealId,
            crmQuoteId: "",
            crmQuoteNumber: "",
            sentToCrm: false,
            quoteAuditLog: [auditEntry("created")],
          }),
        }),
      });
      if (res.status === 409) {
        const body = await res.json();
        showToast("error", body.error ?? "A quote with this name already exists");
        return;
      }
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const created: { id: string } = await res.json();
      markSaved(created.id, name, { crmQuoteId: "", crmQuoteNumber: "" });
      replaceCurrentUrlWithSavedQuote(created.id);
      close();
      showToast("success", `"${name}" saved`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    setOpen(false);
    setQuoteName("");
    setUpdateFilter("");
  };

  const filteredExisting = existing.filter((q) =>
    q.quote_name.toLowerCase().includes(updateFilter.toLowerCase())
  );

  return (
    <>
      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[60] flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-xl text-sm font-semibold text-white ${
          toast.type === "success" ? "bg-green-600" : "bg-red-500"
        }`}>
          {toast.type === "success" ? <Check size={15} /> : <AlertCircle size={15} />}
          {toast.message}
        </div>
      )}

      {/* Triggers */}
      <div className="flex items-center gap-2">
        <ActionButton
          type="button"
          onClick={() => !disabled && void handleSave()}
          disabled={disabled || saving}
          title={disabledReason || (saveState.savedQuoteId ? "Update this quote" : "Name and save this quote")}
          className="flex items-center gap-2 border border-zinc-300 bg-white hover:bg-zinc-50 disabled:opacity-40 text-zinc-700 text-xs font-semibold px-4 h-7 rounded-lg transition-colors"
        >
          <Save size={12} />
          Save
        </ActionButton>
        <ActionButton
          type="button"
          onClick={() => { if (!disabled) { setQuoteName(saveState.savedQuoteName || `${generatedBaseName()}_v1`); setOpen(true); } }}
          disabled={disabled || saving}
          title={disabledReason || "Save as a separate quote"}
          className="flex items-center gap-2 border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-40 text-zinc-800 text-xs font-semibold px-3 h-7 rounded-lg transition-colors"
        >
          <BookmarkPlus size={12} />
          Save New
        </ActionButton>
      </div>

      {/* Modal */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">

            {/* Header + tabs */}
            <div className="bg-[#e8473f] px-6 pt-5 pb-0">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="bg-white/20 rounded-xl p-2.5">
                    <BookmarkPlus size={20} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white leading-tight">Save New Quote</h2>
                    <p className="text-[0.7rem] text-white/70 mt-0.5">Create a separate quote with its own CRM identity</p>
                  </div>
                </div>
                <ActionButton type="button" onClick={close} className="text-white/60 hover:text-white transition-colors mt-0.5">
                  <X size={18} />
                </ActionButton>
              </div>
            </div>

            {/* Body */}
            <div className="px-6 py-6">

              {/* -- Save as New -- */}
              {(
                <>
                  <label className="block text-[0.65rem] font-semibold text-zinc-600 uppercase tracking-wider mb-2">
                    Quote Name
                  </label>
                  <TextInput
                    autoFocus
                    type="text"
                    placeholder={`${generatedBaseName()}_v1`}
                    value={quoteName}
                    onChange={(e) => setQuoteName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !duplicateEntry && handleSaveNew()}
                    className={`w-full h-11 px-4 text-sm border-2 rounded-xl focus:outline-none transition-colors placeholder:text-zinc-500 ${
                      duplicateEntry ? "border-amber-400 focus:border-amber-400 bg-amber-50" : "border-gray-200 focus:border-[#e8473f]"
                    }`}
                  />

                  <p className={`mt-2 text-[0.65rem] ${duplicateEntry ? "font-medium text-amber-700" : "text-zinc-500"}`}>
                    {duplicateEntry ? "This is the existing quote name. Replace it with the new product name or another unique name." : "The new quote keeps its own name and CRM identity."}
                  </p>

                  {/* Duplicate warning */}
                  {duplicateEntry && (
                    <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                      <p className="text-xs text-amber-800 font-medium mb-2">
                        A quote with this name already exists. Save as a new copy or update the existing one?
                      </p>
                      <div className="flex gap-2">
                        <ActionButton
                          type="button"
                          onClick={handleSaveNew}
                          disabled={saving}
                          className="flex-1 h-8 text-xs font-semibold text-amber-800 border border-amber-300 bg-white hover:bg-amber-50 rounded-lg transition-colors disabled:opacity-40"
                        >
                          Save as New Copy
                        </ActionButton>
                        <ActionButton
                          type="button"
                          onClick={() => {
                            setQuoteName("");
                          }}
                          className="flex-1 h-8 text-xs font-semibold text-white bg-amber-500 hover:bg-amber-600 rounded-lg transition-colors"
                        >
                          Regenerate
                        </ActionButton>
                      </div>
                    </div>
                  )}

                  {!duplicateEntry && (
                    <div className="flex gap-3 mt-5">
                      <ActionButton
                        type="button"
                        onClick={close}
                        className="flex-1 h-11 text-sm font-medium text-zinc-700 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                      >
                        Cancel
                      </ActionButton>
                      <ActionButton
                        type="button"
                        onClick={handleSaveNew}
                        disabled={saving}
                        className="flex-1 h-11 text-sm font-bold text-white bg-[#e8473f] hover:bg-[#d43f37] disabled:opacity-40 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm shadow-[#e8473f]/30"
                      >
                        {saving ? "Saving..." : <><BookmarkPlus size={15} /> Save New</>}
                      </ActionButton>
                    </div>
                  )}
                </>
              )}

              {/* -- Update Existing -- */}
              {false && (
                <>
                  <label className="block text-[0.65rem] font-semibold text-zinc-600 uppercase tracking-wider mb-2">
                    Select Quote to Update
                  </label>

                  {/* Search filter */}
                  <TextInput
                    autoFocus
                    type="text"
                    placeholder="Search quotes..."
                    value={updateFilter}
                    onChange={(e) => setUpdateFilter(e.target.value)}
                    className="w-full h-9 px-3 text-sm border-2 border-gray-200 rounded-xl focus:outline-none focus:border-[#e8473f] transition-colors placeholder:text-zinc-500 mb-2"
                  />

                  {/* Quote list */}
                  <div className="border-2 border-gray-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                    {loadingList ? (
                      <div className="flex items-center justify-center py-6 text-xs text-zinc-600">
                        <RefreshCw size={12} className="animate-spin mr-2" /> Loading...
                      </div>
                    ) : filteredExisting.length === 0 ? (
                      <p className="py-6 text-center text-xs text-zinc-600 italic">
                        {updateFilter ? "No quotes match" : "No saved quotes"}
                      </p>
                    ) : filteredExisting.map((q) => (
                      <ActionButton
                        type="button"
                        key={q.id}
                          onClick={() => undefined}
                          className={`w-full text-left px-4 py-2.5 text-sm border-b border-gray-100 last:border-0 transition-colors ${
                          false
                            ? "bg-[#e8473f]/8 text-[#e8473f] font-semibold"
                            : "text-zinc-800 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            false ? "border-[#e8473f]" : "border-gray-300"
                          }`}>
                            {false && <div className="w-1.5 h-1.5 rounded-full bg-[#e8473f]" />}
                          </div>
                          {q.quote_name}
                        </div>
                      </ActionButton>
                    ))}
                  </div>

                  <div className="flex gap-3 mt-4">
                    <ActionButton
                      type="button"
                      onClick={close}
                      className="flex-1 h-11 text-sm font-medium text-zinc-700 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                    >
                      Cancel
                    </ActionButton>
                    <ActionButton
                      type="button"
                      onClick={handleSaveNew}
                      disabled={saving}
                      className="flex-1 h-11 text-sm font-bold text-white bg-[#e8473f] hover:bg-[#d43f37] disabled:opacity-40 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm shadow-[#e8473f]/30"
                    >
                      {saving ? "Updating..." : <><Pencil size={14} /> Update Quote</>}
                    </ActionButton>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
