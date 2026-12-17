import {useUnsavedSource} from "@/lib/UnsavedChanges";
import UnsavedChangesFlag from "./UnsavedChangesFlag";
import EditableQuoteName from "./EditableQuoteName";
import Modal from "@/components/design-system/Dialog";
import {ActionButton} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import {readQuoteNames} from "@/lib/quoteReads";
import {fetchApi} from "@/lib/readCache";
import { useState, useEffect, useRef } from "react";
import { Save, Check, AlertCircle, BookmarkPlus, MoreVertical } from "lucide-react";
import { useProject } from "@/lib/ProjectContext";
import { apiUrl } from "@/lib/api";
import { buildQuoteBaseName, buildVersionedQuoteName, nextQuoteVersion, quoteFamilyKey, quoteNameCustomSuffix, resolveUpdatedQuoteIdentity } from "@/lib/quoteVersioning";
import { replaceCurrentUrlWithSavedQuote } from "@/lib/quoteShareLinks";
import { baseDeliverableUnits } from "@/lib/projectCostRows";

const API = apiUrl("/quotes");
let customerSaveInFlight=false;

interface QuoteListItem {
  id: string;
  quote_name: string;
}

type ToastState = { type: "success" | "error"; message: string } | null;

export default function NavbarSaveButton() {
  const { moqRows, columns, formData, customer, selectedBrand, crmAccountId, crmDealId, crmDealName, crmContactId, packagingLevels, selectedPpuLevelId, projectType, coPackingState, coPackingProcesses, additionalFees, quoteApproval, moqMargins, moqPpuInputs, moqLastEdited, whatIfPpus, costPpuOverrides, ppuUnits, currentUser, saveState, markSaved, discardChanges } = useProject();
  const { savedQuoteId, savedQuoteName, hasUnsavedChanges } = saveState;

  const [modalOpen,    setModalOpen]    = useState(false);
  const [renameOpen,   setRenameOpen]   = useState(false);
  const [quoteMenuOpen, setQuoteMenuOpen] = useState(false);
  const [quoteName,    setQuoteName]    = useState("");
  const [renameName,   setRenameName]   = useState("");
  const [saving,       setSaving]       = useState(false);
  const [toast,        setToast]        = useState<ToastState>(null);
  const [existing,     setExisting]     = useState<QuoteListItem[]>([]);
  const [,  setLoadingList]  = useState(false);
  const quoteMenuRef = useRef<HTMLDivElement>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  };

  const syncSavedQuoteToCrm = (quoteId: string) => {
    if (!crmDealId) return false;
    showToast("success", "Saved. Syncing to CRM...");
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent("jdi:crm-sync-request", { detail: { quoteId } }));
    }, 0);
    return true;
  };

  // Fetch quote list when modal opens
  useEffect(() => {
    if (!modalOpen) return;
    setLoadingList(true);
    readQuoteNames()
      .then((data: QuoteListItem[]) =>
        setExisting(Array.isArray(data) ? data.sort((a, b) => a.quote_name.localeCompare(b.quote_name)) : [])
      )
      .catch(() => setExisting([]))
      .finally(() => setLoadingList(false));
  }, [modalOpen]);

  useEffect(() => {
    const closeMenu = (event: PointerEvent) => {
      if (!quoteMenuRef.current?.contains(event.target as Node)) setQuoteMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeMenu);
    return () => document.removeEventListener("pointerdown", closeMenu);
  }, []);

  useEffect(() => {
    const handleCrmResult = (event: Event) => {
      const detail = (event as CustomEvent<{ success?: boolean; error?: string; operation?: string }>).detail;
      if (detail?.success) {
        showToast("success", detail.operation === "created" ? "Saved and created in CRM" : "Saved and updated in CRM");
      } else {
        showToast("error", `Saved locally. CRM sync failed${detail?.error ? `: ${detail.error}` : "."}`);
      }
    };
    window.addEventListener("jdi:crm-sync-result", handleCrmResult);
    return () => window.removeEventListener("jdi:crm-sync-result", handleCrmResult);
  }, []);

  const currentUserName = currentUser?.name || currentUser?.email || "";
  const quoteUnits = baseDeliverableUnits(formData, packagingLevels) || ppuUnits;
  const generatedBaseName = () => buildQuoteBaseName({ formData, customer, ppuDenominator: quoteUnits });
  const openSaveNew = () => {
    setQuoteName(savedQuoteName || `${generatedBaseName()}_v1`);
    setModalOpen(true);
  };
  const normalizedCoPackingProcesses = () => coPackingProcesses.map(proc => ({ ...proc, quantityStoredAs: "grams" as const }));
  const quoteData = (meta: Record<string, unknown> = {}) => JSON.stringify({ moqRows, columns, formData, customer, selectedBrand, crmAccountId, crmDealId, crmDealName, crmContactId, packagingLevels, selectedPpuLevelId, projectType, coPackingState, coPackingProcesses: normalizedCoPackingProcesses(), additionalFees, quoteApproval, moqMargins, moqPpuInputs, moqLastEdited, whatIfPpus, costPpuOverrides, createdBy: currentUserName, modifiedBy: currentUserName, savedBy: currentUserName, ...meta });

  const existingMetadata = async (id: string) => {
    const res = await fetchApi(`${API}/${id}`);
    if (!res.ok) return { quoteName: savedQuoteName, createdBy: currentUserName, quoteAuditLog: [] as unknown[], previousData: {} as Record<string, unknown>, crmQuoteId: saveState.crmQuoteId || "", crmQuoteNumber: saveState.crmQuoteNumber || "", quoteVersion: undefined, quoteBaseName: undefined, quoteFamilyKey: undefined, quoteNameMode: undefined, quoteNameManuallyRenamed: false, quoteNameSuffix: "", sentToCrm: !!saveState.crmQuoteId };
    const record = await res.json();
    try {
      const data = typeof record.quote_data === "string" ? JSON.parse(record.quote_data) : record.quote_data;
      return {
        quoteName: String(record.quote_name || savedQuoteName),
        createdBy: data?.createdBy || currentUserName,
        quoteAuditLog: Array.isArray(data?.quoteAuditLog) ? data.quoteAuditLog : [],
        crmQuoteId: data?.crmQuoteId || saveState.crmQuoteId || "",
        crmQuoteNumber: data?.crmQuoteNumber || saveState.crmQuoteNumber || "",
        quoteVersion: data?.quoteVersion,
        quoteBaseName: data?.quoteBaseName,
        quoteFamilyKey: data?.quoteFamilyKey,
        quoteNameMode: data?.quoteNameMode,
        quoteNameManuallyRenamed: !!data?.quoteNameManuallyRenamed,
        quoteNameSuffix: data?.quoteNameSuffix || "",
        sentToCrm: !!data?.sentToCrm,
        previousData: (data || {}) as Record<string, unknown>,
      };
    } catch {
      return { quoteName: String(record.quote_name || savedQuoteName), createdBy: currentUserName, quoteAuditLog: [] as unknown[], previousData: {} as Record<string, unknown>, crmQuoteId: saveState.crmQuoteId || "", crmQuoteNumber: saveState.crmQuoteNumber || "", quoteVersion: undefined, quoteBaseName: undefined, quoteFamilyKey: undefined, quoteNameMode: undefined, quoteNameManuallyRenamed: false, quoteNameSuffix: "", sentToCrm: !!saveState.crmQuoteId };
    }
  };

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

  const fetchExistingNames = async () => {
    const data=await readQuoteNames(true);
    return Array.isArray(data) ? data.map(q => q.quote_name) : [];
  };

  const saveNewGeneratedVersion = async (sentToCrm = false, requestedName = quoteName) => {
    const baseName = generatedBaseName();
    const existingNames = await fetchExistingNames();
    const version = nextQuoteVersion(baseName, existingNames);
    const generatedName = buildVersionedQuoteName(baseName, version);
    const name = requestedName.trim() || generatedName;
    if(existingNames.some(item=>item.trim().toLowerCase()===name.toLowerCase()))throw new Error("A quote with this name already exists. Choose another name.");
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
          sentToCrm,
          quoteAuditLog: [auditEntry("created")],
        }),
      }),
    });
    if (res.status === 409) throw new Error("A quote with this generated name already exists");
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const created: { id: string } = await res.json();
    markSaved(created.id, name, { crmQuoteId: "", crmQuoteNumber: "" });
    replaceCurrentUrlWithSavedQuote(created.id);
    return { id: created.id, name, version, baseName, familyKey };
  };

  // Save updates the current quote in place. Only Save New creates another record.
  const handleAutoSave = async (requestedName?:string):Promise<boolean> => {
    if(customerSaveInFlight)return false;
    if (!savedQuoteId) {
      if(!requestedName){openSaveNew();return false;}
      customerSaveInFlight=true;setSaving(true);
      try{const saved=await saveNewGeneratedVersion(false,requestedName);showToast("success",`"${saved.name}" saved`);return true;}catch(err){throw err;}finally{customerSaveInFlight=false;setSaving(false);}
    }
    customerSaveInFlight=true;setSaving(true);
    try {
      const metadata = await existingMetadata(savedQuoteId);
      const { previousData, quoteName: _quoteName, ...persistedMetadata } = metadata;
      const hasExplicitRename = metadata.quoteAuditLog.some((entry: unknown) => {
        const changes = (entry as { changes?: unknown }).changes;
        return Array.isArray(changes) && changes.includes("Quote name");
      });
      const identity = resolveUpdatedQuoteIdentity({
        currentName: metadata.quoteName || savedQuoteName || generatedBaseName(),
        previousBaseName: metadata.quoteBaseName,
        storedVersion: metadata.quoteVersion,
        nameMode: metadata.quoteNameMode,
        manuallyRenamed: metadata.quoteNameManuallyRenamed && hasExplicitRename,
        customSuffix: metadata.quoteNameSuffix,
        formData,
        customer,
        ppuDenominator: quoteUnits,
        dealId: crmDealId || crmAccountId,
      });
      const res = await fetchApi(`${API}/${savedQuoteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote_name: identity.name,
          quote_data: quoteData({
            ...persistedMetadata,
            quoteVersion: identity.version,
            quoteBaseName: identity.baseName,
            quoteFamilyKey: identity.familyKey,
            quoteNameMode: identity.nameMode,
            quoteNameManuallyRenamed: identity.manuallyRenamed,
            quoteNameSuffix: identity.customSuffix,
            modifiedBy: currentUserName,
            savedBy: currentUserName,
            quoteAuditLog: [...metadata.quoteAuditLog, auditEntry("updated", changedSections(previousData))],
          }),
        }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => ({}));
        throw new Error(result.error || `Server error ${res.status}`);
      }
      markSaved(savedQuoteId, identity.name, {
        crmQuoteId: metadata.crmQuoteId || "",
        crmQuoteNumber: metadata.crmQuoteNumber || "",
      });
      if (!syncSavedQuoteToCrm(savedQuoteId)) {
        showToast("success", `"${identity.name}" updated`);
      }
      return true;
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Save failed");
      return false;
    } finally {
      customerSaveInFlight=false;setSaving(false);
    }
  };
  useUnsavedSource({projectId:savedQuoteId||undefined,dirty:hasUnsavedChanges,name:savedQuoteName||generatedBaseName(),isNew:!savedQuoteId,busy:saving,save:handleAutoSave,discard:discardChanges});
  // Save as new (POST)
  const handleSaveNew = async () => {
    if(customerSaveInFlight)return;
    const duplicate = existing.some(item => item.quote_name.trim().toLowerCase() === quoteName.trim().toLowerCase());
    if (duplicate) {
      showToast("error", "Change the quote name before saving a new copy");
      return;
    }
    customerSaveInFlight=true;setSaving(true);
    try {
      const saved = await saveNewGeneratedVersion(false);
      setModalOpen(false);
      setQuoteName("");
      if (!syncSavedQuoteToCrm(saved.id)) {
        showToast("success", `"${saved.name}" saved`);
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Save failed");
    } finally {
      customerSaveInFlight=false;setSaving(false);
    }
  };

  const handleRename = async (nextName=renameName):Promise<boolean> => {
    const name = nextName.trim();
    if (!savedQuoteId || !name || name === savedQuoteName) {
      setRenameOpen(false);
      return !!savedQuoteId&&!!name;
    }
    if(saving)return false;
    setSaving(true);
    try {
      const metadata = await existingMetadata(savedQuoteId);
      const { previousData, quoteName: _quoteName, ...persistedMetadata } = metadata;
      const customSuffix = quoteNameCustomSuffix(name, metadata.quoteBaseName);
      const res = await fetchApi(`${API}/${savedQuoteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote_name: name,
          quote_data: quoteData({
            ...persistedMetadata,
            quoteNameMode: customSuffix ? "auto" : "manual",
            quoteNameManuallyRenamed: !customSuffix,
            quoteNameSuffix: customSuffix,
            quoteAuditLog: [...metadata.quoteAuditLog, auditEntry("updated", ["Quote name"])],
          }),
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || `Server error ${res.status}`);
      markSaved(savedQuoteId, name);
      setRenameOpen(false);
      if (!syncSavedQuoteToCrm(savedQuoteId)) {
        showToast("success", `Renamed to "${name}"`);
      }
      return true;
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Rename failed");
      return false;
    } finally {
      setSaving(false);
    }
  };
  // Determine button label and state
  const isKnown = !!savedQuoteId;
  const duplicateEntry = !!quoteName.trim() && existing.some(item => item.quote_name.trim().toLowerCase() === quoteName.trim().toLowerCase());

  return (
    <>
      {/* -- Toast -- */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-60 flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-xl text-sm font-semibold text-white transition-[color,background-color,border-color,box-shadow] ${
          toast.type === "success" ? "bg-green-600" : "bg-red-500"
        }`}>
          {toast.type === "success" ? <Check size={15} /> : <AlertCircle size={15} />}
          {toast.message}
        </div>
      )}

      <Modal open={renameOpen} title="Rename Quote" width={420} closable={!saving} onCancel={()=>setRenameOpen(false)}><p className="mb-4 text-xs text-zinc-500">This keeps the same saved quote and CRM connection.</p>
            <label className="mb-1.5 block text-[0.65rem] font-semibold uppercase text-zinc-600">Quote Name</label>
            <TextInput
              autoFocus
              type="text"
              value={renameName}
              onKeyDown={e=>{if(e.key==='Enter'&&!saving)void handleRename();}}
              onChange={(event) => setRenameName(event.target.value)}
              aria-label="Quote name"
              className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm focus:border-[#e8473f] focus:outline-none focus:ring-1 focus:ring-red-100"
            />
            <div className="mt-4 flex justify-end gap-2">
              <ActionButton type="button" onClick={() => setRenameOpen(false)} className="h-9 rounded-md border border-gray-300 px-3 text-xs font-semibold text-zinc-700 hover:bg-gray-50">Cancel</ActionButton>
              <ActionButton type="button" tone="primary" onClick={()=>void handleRename()} disabled={saving || !renameName.trim()} className="h-9 px-4">
                {saving ? "Renaming..." : "Rename"}
              </ActionButton>
            </div>
      </Modal>

      <Modal open={modalOpen} title="Save New Quote" width={480} closable={!saving} onCancel={()=>setModalOpen(false)}><p className="text-xs text-zinc-500">Create a separate quote with its own name and CRM identity.</p>
            <div className="pt-3">
              <label className="block text-[0.65rem] font-semibold text-zinc-600 uppercase tracking-wider mb-2">
                Quote Name
              </label>
              <TextInput
                autoFocus
                type="text"
                placeholder={`${generatedBaseName()}_v1`}
                value={quoteName}
                onKeyDown={e=>{if(e.key==='Enter'&&!saving)void handleSaveNew();}}
                onChange={(e) => setQuoteName(e.target.value)}
                aria-label="Quote name"
                className={`w-full h-11 px-4 text-sm border-2 rounded-xl focus:outline-none mb-2 ${duplicateEntry ? "border-amber-400 bg-amber-50 focus:border-amber-500" : "border-gray-200 focus:border-[#e8473f]"}`}
              />
              <p className={`mb-4 min-h-4 text-[0.65rem] ${duplicateEntry ? "font-medium text-amber-700" : "text-zinc-500"}`}>
                {duplicateEntry ? "This is the existing quote name. Replace it with the new product name or another unique name." : "The new quote keeps its own name and CRM identity."}
              </p>
              <div className="flex gap-3">
                <ActionButton type="button" onClick={() => setModalOpen(false)}
                  className="h-9 flex-1">
                  Cancel
                </ActionButton>
                <ActionButton type="button" tone="primary" onClick={handleSaveNew} disabled={saving || duplicateEntry || !quoteName.trim()}
                  className="h-9 flex-1">
                  {saving ? "Saving..." : <><BookmarkPlus size={15} /> Save New</>}
                </ActionButton>
              </div>
            </div>
      </Modal>

      {/* -- Navbar button group -- */}
      <div className="navbar-quote-actions flex min-w-0 flex-wrap items-center gap-1">
        {/* Current quote name and save actions */}
        {isKnown ? (
          <>
            <div
              ref={quoteMenuRef}
              className="current-quote-identity relative flex h-9 min-w-0 max-w-[32rem] items-center text-xs font-medium text-zinc-700"
              title={savedQuoteName ?? undefined}
            >
              <EditableQuoteName name={savedQuoteName||""} disabled={saving} onRename={handleRename}/>
              <ActionButton
                type="button"
                onClick={() => setQuoteMenuOpen(open => !open)}
                className="flex h-full w-8 shrink-0 items-center justify-center border-0 bg-transparent text-zinc-500 hover:bg-gray-50 hover:text-zinc-800"
                aria-label="Quote options"
                aria-expanded={quoteMenuOpen}
              >
                <MoreVertical size={14} />
              </ActionButton>
              {quoteMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-1 w-36 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
                  <ActionButton
                    type="button"
                    onClick={() => {
                      setRenameName(savedQuoteName ?? "");
                      setQuoteMenuOpen(false);
                      setRenameOpen(true);
                    }}
                    tone="text" className="w-full justify-start px-3 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-gray-50"
                  >
                    Rename Quote
                  </ActionButton>
                </div>
              )}
            </div>
            <ActionButton
              type="button"
              tone="primary" onClick={()=>void handleAutoSave()}
              disabled={saving}
              title={hasUnsavedChanges ? "Save changes" : "Saved"}
              className="h-9 px-3"
            >
              <Save size={13} />
              <span>{saving ? "Saving..." : "Save"}</span>
            </ActionButton>
          </>
        ) : (
          // New quote: show Save button
          <ActionButton
            type="button"
            tone="primary" onClick={()=>void handleAutoSave()}
            disabled={saving}
            title="Save current quote"
            className="h-9 px-4"
          >
            <Save size={13} />
            <span>Save</span>
          </ActionButton>
        )}
        <div className="flex max-w-full items-center gap-2">        <ActionButton
          type="button"
          onClick={openSaveNew}
          disabled={saving}
          title="Save as a separate quote"
          className="h-9 px-2.5 text-xs"
        >
          <span className="whitespace-nowrap">Save New</span>
        </ActionButton><UnsavedChangesFlag visible={hasUnsavedChanges}/></div>
      </div>
    </>
  );
}
