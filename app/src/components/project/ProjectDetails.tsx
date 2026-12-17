import {standardAssortment} from "@/lib/rawMaterialAssortment";
import ProjectAssortmentEditor, {assortmentActive} from "./ProjectAssortmentEditor";
import {manualPackagingRate} from "@/lib/manualCostStatus";
import CostStatusField from "@/components/project/CostStatusField";
import {SelectInput} from "@/components/design-system/controls";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import FieldGroupHeader from "@/components/design-system/FieldGroupHeader";
import {ActionButton,WorksheetTable,TextArea,TextInput} from "@/components/design-system/controls";
import PackagingItemPicker from "@/components/project/PackagingItemPicker";
import InputHelp from "@/components/InputHelp";
import RecipeNameField from "@/components/project/RecipeNameField";
import { packagingInputHelp } from "@/lib/inputHelp";
import MainSectionHeader from "@/components/MainSectionHeader";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Boxes, ClipboardCheck, FlaskConical, History, Info, Plus, Trash2, ChevronDown, ChevronUp, Database, Download, LogOut, PackageCheck, Search, Upload, UserCircle, X, type LucideIcon } from "lucide-react";
import { MoqRow, ProjectFormData, TestingRow, PackagingLevel } from "@/lib/types";
import { useProject } from "@/lib/ProjectContext";
import CurrencyInput, { CurrencyInputType } from "@/components/ui/CurrencyInput";
import { uid } from "@/lib/uid";
import PalletToolPopover from "@/components/project/PalletToolPopover";
import FillRateOverridePopover from "@/components/project/FillRateOverridePopover";
import { defaultPackagingLevel } from "@/components/project/PackagingLevels";
import { RequiredToggle, useSectionRequired } from "@/lib/SectionRequiredContext";
import { signOutOfCatalyst } from "@/lib/catalystAuth";
import { SAMPLE_REQUIREMENTS, SAMPLE_REQUIREMENT_UNITS, sampleRequirementBreakdown } from "@/lib/sampleRequirements";
import {
  defaultDepartmentForRole,
  inferPackagingJourneyRole,
  packagingJourneyIssues,
  PACKAGING_DEPARTMENTS,
  packagingDepartment,
  PACKAGING_JOURNEY_ROLES,
} from "@/lib/packagingJourney";
import {
  createPackagingCostItem,
  deletePackagingCostItem,
  fetchPackagingCostAudit,
  fetchPackagingCostItemAudit,
  fetchPackagingCostItems,
  parsePackagingCostCsv,
  PackagingCostAuditEntry,
  PackagingCostImportItem,
  PackagingCostItem,
  replacePackagingCostItems,
  updatePackagingCostItem,
} from "@/lib/packagingCostDatabase";

// Grams per display unit â€” for converting when the unit dropdown changes
const GRAMS_PER: Record<string, number> = { g: 1, kg: 1000, oz: 28.3495, lbs: 453.592, "fl oz": 29.5735, mL: 1, L: 1000, tsp: 4.928921594, tbsp: 14.786764781, cup: 236.5882365, pt: 473.176473, qt: 946.352946, gal: 3785.411784, lb: 453.592, mg: 0.001, "metric ton": 1000000, "US ton": 907184.74 };
const MANUFACTURING_MOQ_UNITS = ["g", "kg", "lb", "lbs", "oz", "metric ton"] as const;
const RAW_MATERIAL_COST_UNITS = ["g", "kg", "lb", "oz", "mL", "L", "fl oz", "gal"] as const;
const RAW_MATERIAL_VOLUME_UNITS = new Set(["mL", "L", "fl oz", "gal"]);
const DENSITY_UNITS = [
  { value: "g/mL", label: "g/mL", toGPerMl: 1 },
  { value: "g/cm3", label: "g/cm3", toGPerMl: 1 },
  { value: "kg/L", label: "kg/L", toGPerMl: 1 },
  { value: "g/L", label: "g/L", toGPerMl: 0.001 },
  { value: "kg/m3", label: "kg/m3", toGPerMl: 0.001 },
  { value: "lb/gal", label: "lb/US gal", toGPerMl: 453.59237 / 3785.411784 },
  { value: "lb/ft3", label: "lb/ft3", toGPerMl: 453.59237 / 28316.846592 },
] as const;

const emptyMoqRow = (): MoqRow => ({
  id: uid(),
  moq: "",
  individualUnits: "",
  unitsPerInner: "",
  innersPerMaster: "",
});

/* â”€â”€ Design tokens (module-level so they never change reference) â”€â”€ */
const inputBase =
  "h-9 w-full border border-zinc-200 bg-white px-3 text-xs text-zinc-950  transition placeholder:text-zinc-400 hover:border-zinc-300 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10";
const inputKey        = `${inputBase} rounded-md`;
const inputWithPrefix = `${inputBase} rounded-r-md flex-1`;
const inputWithSuffix = `${inputBase} rounded-l-md flex-1`;
const manualBase =
  "border-zinc-200 bg-white placeholder:text-zinc-400";
const manualInputKey =
  `h-9 w-full px-3 border text-xs text-zinc-950 ${manualBase} focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20 focus:border-[#e8473f] transition rounded-md`;
const manualInputWithPrefix =
  `h-9 w-full px-3 border border-l-0 text-xs text-zinc-950 ${manualBase} focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20 focus:border-[#e8473f] transition rounded-r-md flex-1`;
const manualInputWithSuffix =
  `h-9 w-full px-3 border border-r-0 text-xs text-zinc-950 ${manualBase} focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20 focus:border-[#e8473f] transition rounded-l-md flex-1`;
const manualPrefixBadge =
  "text-[0.6rem] font-medium text-zinc-500 border border-r-0 border-zinc-200 h-9 flex items-center px-2.5 bg-zinc-50 shrink-0 rounded-l-md select-none";
const manualSuffixBadge =
  "text-[0.6rem] font-medium text-zinc-500 border border-l-0 border-zinc-200 h-9 flex items-center px-2.5 bg-zinc-50 shrink-0 rounded-r-md select-none";
const prefixBadge =
  "text-[0.6rem] font-medium text-zinc-500 border border-r-0 border-zinc-200 h-9 flex items-center px-2.5 bg-zinc-50 shrink-0 rounded-l-md select-none";
const suffixBadge =
  "text-[0.6rem] font-medium text-zinc-500 border border-l-0 border-zinc-200 h-9 flex items-center px-2.5 bg-zinc-50 shrink-0 rounded-r-md select-none";
const cpoInput =
  "h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-950  transition placeholder:text-zinc-400 hover:border-zinc-300 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10";
const cpoAutoReadout =
  "border-zinc-200 bg-zinc-50/70 text-zinc-800";

function SectionHeader({ title, open, onToggle, action, sectionId }: { title: string; open: boolean; onToggle: () => void; action?: React.ReactNode; sectionId?: string }) {
  return <FieldGroupHeader title={title} open={open} onToggle={onToggle} actions={<>{action}{sectionId&&<RequiredToggle sectionId={sectionId}/>}</>}/>;
}

function CpoSubsectionHeader({
  title,
  icon: Icon,
  action,
  open,
  onToggle,
}: {
  title: string;
  icon: LucideIcon;
  tone: "coral" | "blue" | "violet";
  action?: React.ReactNode;
  open?: boolean;
  onToggle?: () => void;
}) {
  return <FieldGroupHeader title={title} icon={Icon} open={open} onToggle={onToggle} actions={action}/>;
}
/* â”€â”€ SymInput lifted outside component so its identity is stable â”€â”€ */
interface SymInputProps {
  field: Exclude<keyof ProjectFormData, "testingRows" | "distributionCharges">;
  type: "text" | "number";
  sym: string;
  formData: ProjectFormData;
  setFormField: (field: keyof ProjectFormData, value: string) => void;
  fullWidth?: boolean;
  tone?: "auto" | "manual";
}
function SymInput({ field, type, sym, formData, setFormField, fullWidth, tone = "auto" }: SymInputProps) {
  const isPrefix = sym === "$";
  const rawVal   = formData[field] ?? "";
  const plainCls = tone === "manual" ? manualInputKey : inputKey;
  const prefixCls = tone === "manual" ? manualInputWithPrefix : inputWithPrefix;
  const suffixCls = tone === "manual" ? manualInputWithSuffix : inputWithSuffix;
  const leftBadge = tone === "manual" ? manualPrefixBadge : prefixBadge;
  const rightBadge = tone === "manual" ? manualSuffixBadge : suffixBadge;

  if (type === "number") {
    // Use CurrencyInput for all numeric fields
    const numVal: number = parseFloat(rawVal as string) || 0;
    const ciType: CurrencyInputType = sym === "$" ? "dollar" : sym === "%" ? "percent" : "integer";
    return (
      <div className={`flex items-center ${fullWidth ? "w-full" : "w-full sm:w-44 shrink-0"}`}>
      {sym && isPrefix && <span className={leftBadge}>{sym}</span>}
        <CurrencyInput
          type={ciType}
          value={numVal}
          onChange={(v) => setFormField(field, String(v))}
          className={!sym ? plainCls : isPrefix ? prefixCls : suffixCls}
        />
        {sym && !isPrefix && <span className={rightBadge}>{sym}</span>}
      </div>
    );
  }

  return (
    <div className={`flex items-center ${fullWidth ? "w-full" : "w-full sm:w-44 shrink-0"}`}>
      {sym && isPrefix  && <span className={prefixBadge}>{sym}</span>}
      <TextInput
        type="text"
        value={rawVal}
        onChange={(e) => setFormField(field, e.target.value)}
        className={!sym ? plainCls : isPrefix ? prefixCls : suffixCls}
      />
      {sym && !isPrefix && <span className={rightBadge}>{sym}</span>}
    </div>
  );
}

export function PackagingCostDatabaseModal({
  items,
  setItems,
  audit,
  setAudit,
  onClose,
  standalone = false,
}: {
  items: PackagingCostItem[];
  setItems: React.Dispatch<React.SetStateAction<PackagingCostItem[]>>;
  audit: PackagingCostAuditEntry[];
  setAudit: React.Dispatch<React.SetStateAction<PackagingCostAuditEntry[]>>;
  onClose: () => void;
  standalone?: boolean;
}) {
  const { currentUser } = useProject();
  const [showAudit, setShowAudit] = useState(false);
  const [databaseError, setDatabaseError] = useState("");
  const [databaseNotice, setDatabaseNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [savingNewItem, setSavingNewItem] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [creatingSubcategory, setCreatingSubcategory] = useState(false);
  const [rowDetailItem, setRowDetailItem] = useState<PackagingCostItem | null>(null);
  const [trackChangesOpen, setTrackChangesOpen] = useState(false);
  const [trackChangesLoading, setTrackChangesLoading] = useState(false);
  const [trackChangesError, setTrackChangesError] = useState("");
  const [trackChangeEvents, setTrackChangeEvents] = useState<PackagingCostAuditEntry[]>([]);
  const [newItem, setNewItem] = useState<PackagingCostImportItem>({
    category: "Packaging",
    subcategory: "",
    itemName: "",
    vendor: "",
    description: "",
    moq: "",
    landedCostEa: 0,
    intakePackoutConfig: "",
  });
  const [databaseQuery, setDatabaseQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [subcategoryFilter, setSubcategoryFilter] = useState("All");
  const [dateSort, setDateSort] = useState<"modified-desc" | "modified-asc" | "created-desc" | "created-asc">("modified-desc");
  const importInputRef = useRef<HTMLInputElement>(null);
  const categories = Array.from(new Set(items.map(item => item.category).filter(Boolean))).sort();
  const filterSubcategories = Array.from(new Set(items
    .filter(item => categoryFilter === "All" || item.category === categoryFilter)
    .map(item => item.subcategory)
    .filter(Boolean))).sort();
  const addRowCategories = Array.from(new Set(["Packaging", "Labels", "Shippers", ...categories])).sort();
  const addRowSubcategories = Array.from(new Set(items
    .filter(item => item.category === newItem.category)
    .map(item => item.subcategory)
    .filter(Boolean))).sort();
  const normalizedQuery = databaseQuery.trim().toLowerCase();
  const packagingDateValue = (value?: string) => {
    if (!value) return 0;
    const normalized = value.replace(" ", "T").replace(/:(\d{3})$/, ".$1");
    const parsed = Date.parse(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const filteredItems = items
    .filter(item => (
      (categoryFilter === "All" || item.category === categoryFilter) &&
      (subcategoryFilter === "All" || item.subcategory === subcategoryFilter) &&
      (!normalizedQuery || [item.category, item.subcategory, item.itemName, item.vendor, item.description, item.moq, item.intakePackoutConfig]
        .some(value => String(value).toLowerCase().includes(normalizedQuery)))
    ))
    .sort((a, b) => {
      const [field, direction] = dateSort.split("-") as ["created" | "modified", "asc" | "desc"];
      const aDate = packagingDateValue(field === "created" ? a.createdAt : a.modifiedAt);
      const bDate = packagingDateValue(field === "created" ? b.createdAt : b.modifiedAt);
      const dateDifference = direction === "asc" ? aDate - bDate : bDate - aDate;
      return dateDifference || a.itemName.localeCompare(b.itemName);
    });
  const handleSignOut = async () => {
    const signedOut = await signOutOfCatalyst();
    if (!signedOut) window.location.href = "/app/";
  };
  const syncAuditFromServer = () => {
    fetchPackagingCostAudit()
      .then(setAudit)
      .catch(error => setDatabaseError(error instanceof Error ? error.message : "Could not load the audit log"));
  };
  const updateItem = (id: string, patch: Partial<PackagingCostItem>) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item));
  };
  const syncItem = (id: string) => {
    const item = items.find(row => row.id === id);
    if (!item) return;
    setDatabaseError("");
    updatePackagingCostItem(item)
      .then(saved => {
        setItems(prev => prev.map(row => row.id === id ? saved : row));
        syncAuditFromServer();
      })
      .catch(error => setDatabaseError(error instanceof Error ? error.message : "Could not update the row"));
  };
  const openRowDetails = (item: PackagingCostItem) => {
    setRowDetailItem(item);
    setTrackChangesOpen(false);
    setTrackChangesError("");
    setTrackChangeEvents([]);
  };
  const closeRowDetails = () => {
    setRowDetailItem(null);
    setTrackChangesOpen(false);
    setTrackChangesError("");
    setTrackChangeEvents([]);
  };
  const toggleTrackChanges = async () => {
    if (trackChangesOpen) {
      setTrackChangesOpen(false);
      return;
    }
    if (!rowDetailItem) return;
    setTrackChangesOpen(true);
    setTrackChangesError("");
    setTrackChangesLoading(true);
    try {
      setTrackChangeEvents(await fetchPackagingCostItemAudit(rowDetailItem.id));
    } catch (error) {
      setTrackChangesError(error instanceof Error ? error.message : "Could not load item history");
    } finally {
      setTrackChangesLoading(false);
    }
  };
  const openAddDialog = () => {
    setNewItem({
      category: "Packaging",
      subcategory: "",
      itemName: "",
      vendor: "",
      description: "",
      moq: "",
      landedCostEa: 0,
      intakePackoutConfig: "",
    });
    setCreatingCategory(false);
    setCreatingSubcategory(false);
    setDatabaseError("");
    setAddDialogOpen(true);
  };
  const addRow = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newItem.category.trim() || !newItem.itemName.trim() || !Number.isFinite(newItem.landedCostEa) || newItem.landedCostEa < 0) {
      setDatabaseError("Category, Item Name, and a valid Current Landed Cost are required.");
      return;
    }
    setDatabaseError("");
    setSavingNewItem(true);
    try {
      const saved = await createPackagingCostItem(newItem);
      setItems(prev => [saved, ...prev]);
      setAddDialogOpen(false);
      setDatabaseNotice(`${saved.itemName} was added to Catalyst Data Store.`);
      syncAuditFromServer();
    } catch (error) {
      setDatabaseError(error instanceof Error ? error.message : "Could not add the row");
    } finally {
      setSavingNewItem(false);
    }
  };
  const deleteRow = async (id: string) => {
    const item = items.find(row => row.id === id);
    if (!item) return;
    setDatabaseError("");
    try {
      await deletePackagingCostItem(item);
      setItems(prev => prev.filter(row => row.id !== id));
      syncAuditFromServer();
    } catch (error) {
      setDatabaseError(error instanceof Error ? error.message : "Could not delete the row");
    }
  };
  const importCsv = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setDatabaseError("");
    setDatabaseNotice("");
    setImporting(true);
    try {
      const importedItems = await parsePackagingCostCsv(file);
      const confirmed = window.confirm(
        `Replace all ${items.length} Catalyst packaging cost rows with ${importedItems.length} rows from ${file.name}?`,
      );
      if (!confirmed) return;
      const savedItems = await replacePackagingCostItems(importedItems);
      setItems(savedItems);
      setDatabaseNotice(`${savedItems.length} rows imported into Catalyst Data Store.`);
      syncAuditFromServer();
    } catch (error) {
      setDatabaseError(error instanceof Error ? error.message : "Could not import the CSV");
    } finally {
      setImporting(false);
    }
  };
  const exportCsv = () => {
    const headers = ["Category", "Subcategory", "Item name", "Vendor", "Description", "MOQ", "Landed cost/ea", "Intake packout config"];
    const esc = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [headers.map(esc).join(","), ...items.map(item => [
      item.category,
      item.subcategory,
      item.itemName,
      item.vendor,
      item.description,
      item.moq,
      item.landedCostEa,
      item.intakePackoutConfig,
    ].map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "packaging_cost_database.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  const sheetCell = "border border-gray-200 p-0 bg-white";
  const sheetInput = "h-7 w-full px-2 text-[0.72rem] text-zinc-900 bg-transparent border-0 rounded-none focus:outline-none focus:bg-amber-50 focus:ring-1 focus:ring-[#e8473f]/30";
  const sheetHead = "px-2 py-1.5 text-left text-[0.58rem] uppercase tracking-wider text-zinc-600 border border-gray-300 bg-zinc-100";
  const formatPackagingCost = (value: number | null) => value === null
    ? "-"
    : value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });

  return createPortal(
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${standalone ? "bg-[#f3f5f7] p-3 md:p-6" : "bg-black/45 backdrop-blur-sm p-5"}`}>
      <div className={`w-full bg-white shadow-2xl overflow-hidden flex flex-col ${standalone ? "max-w-[1500px] h-full max-h-[calc(100vh-24px)] md:max-h-[calc(100vh-48px)] rounded-lg" : "max-w-6xl max-h-[86vh] rounded-xl"}`}>
        <div className="min-h-12 px-4 py-2 border-b border-gray-200 flex flex-wrap items-center gap-3 shrink-0">
          <Database size={15} className="text-blue-700" />
          <div>
            <p className="text-sm font-bold text-zinc-950">{standalone ? "Purchasing | Packaging Cost Database" : "Packaging Cost Database"}</p>
            <p className="text-[0.6rem] text-zinc-600">{items.length} centrally managed items in Catalyst Data Store</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <input ref={importInputRef} type="file" accept=".csv,text/csv" onChange={importCsv} className="hidden" />
            <button type="button" onClick={() => importInputRef.current?.click()} disabled={importing} className="h-8 px-3 rounded-md border border-blue-300 text-blue-700 hover:bg-blue-50 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5">
              <Upload size={12} /> {importing ? "Importing..." : "Import CSV"}
            </button>
            <button type="button" onClick={openAddDialog} className="h-8 px-3 rounded-md border border-[#e8473f]/40 text-[#e8473f] hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5">
              <Plus size={12} /> Add Row
            </button>
            <button type="button" onClick={() => setShowAudit(open => !open)} className="h-8 px-3 rounded-md border border-gray-200 text-zinc-700 hover:border-blue-300 hover:text-blue-700 text-xs font-semibold">
              Audit Log
            </button>
            <button type="button" onClick={exportCsv} className="h-8 px-3 rounded-md border border-gray-200 text-zinc-700 hover:border-blue-300 hover:text-blue-700 text-xs font-semibold flex items-center gap-1.5">
              <Download size={12} /> Export
            </button>
            {standalone ? (
              <>
                <div className="h-8 px-2.5 border border-gray-200 bg-gray-50 rounded-md flex items-center gap-1.5" title={currentUser?.email}>
                  <UserCircle size={13} className="text-zinc-500" />
                  <span className="max-w-40 truncate text-[0.65rem] font-semibold text-zinc-700">{currentUser?.name || currentUser?.email}</span>
                </div>
                <button type="button" onClick={handleSignOut} title="Sign out" className="h-8 w-8 rounded-md border border-gray-200 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-zinc-600">
                  <LogOut size={14} />
                </button>
              </>
            ) : (
              <button type="button" onClick={onClose} className="h-8 w-8 rounded-md hover:bg-gray-100 flex items-center justify-center text-zinc-500">
                <X size={15} />
              </button>
            )}
          </div>
        </div>
        {(databaseError || databaseNotice) && (
          <div className={`px-4 py-2 text-xs border-b ${databaseError ? "border-red-200 bg-red-50 text-red-700" : "border-green-200 bg-green-50 text-green-700"}`}>
            {databaseError || databaseNotice}
          </div>
        )}
        <div className="px-4 py-2 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative w-full sm:w-72">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <TextInput
              value={databaseQuery}
              onChange={event => setDatabaseQuery(event.target.value)}
              placeholder="Search category, subcategory, item, or vendor"
              className="h-8 w-full rounded-md border border-gray-300 bg-white pl-8 pr-3 text-xs text-zinc-900 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200"
            />
          </div>
          <SelectInput
            value={categoryFilter}
            onChange={event => {
              setCategoryFilter(event.target.value);
              setSubcategoryFilter("All");
            }}
            className="worksheet-select h-[34px] h-8 min-w-36 rounded-md border border-gray-300 bg-white px-2 text-xs text-zinc-800 focus:border-blue-400 focus:outline-none"
          >
            <option value="All">All categories</option>
            {categories.map(category => <option key={category} value={category}>{category}</option>)}
          </SelectInput>
          <SelectInput
            value={subcategoryFilter}
            onChange={event => setSubcategoryFilter(event.target.value)}
            className="worksheet-select h-[34px] h-8 min-w-44 rounded-md border border-gray-300 bg-white px-2 text-xs text-zinc-800 focus:border-blue-400 focus:outline-none"
          >
            <option value="All">All subcategories</option>
            {filterSubcategories.map(subcategory => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
          </SelectInput>
          <SelectInput
            value={dateSort}
            onChange={event => setDateSort(event.target.value as typeof dateSort)}
            aria-label="Sort packaging costs by date"
            className="worksheet-select h-[34px] h-8 min-w-44 rounded-md border border-gray-300 bg-white px-2 text-xs text-zinc-800 focus:border-blue-400 focus:outline-none"
          >
            <option value="modified-desc">Recently updated</option>
            <option value="modified-asc">Least recently updated</option>
            <option value="created-desc">Newest added</option>
            <option value="created-asc">Oldest added</option>
          </SelectInput>
          <span className="ml-auto text-[0.65rem] text-zinc-500">Showing {filteredItems.length} of {items.length}</span>
        </div>
        <div className="overflow-auto bg-white">
          <WorksheetTable className="w-full min-w-[1320px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                {["Category", "Subcategory", "Item Name", "Vendor", "MOQ", "Current Landed Cost/Ea", "Average Landed Cost/Ea", "Description", "Intake Packout Config", ""].map(label => (
                  <th key={label} className={sheetHead}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr><td colSpan={10} className="px-3 py-8 text-center text-zinc-500 border border-gray-200">{items.length === 0 ? "No packaging costs are stored in Catalyst yet. Import a CSV or add a row." : "No items match the current filters."}</td></tr>
              ) : filteredItems.map(item => (
                <tr key={item.id} className="hover:bg-blue-50/30">
                  <td className={sheetCell} title={item.itemName}><TextInput value={item.category} onChange={e => updateItem(item.id, { category: e.target.value })} onBlur={() => syncItem(item.id)} className={sheetInput} aria-label={`${item.itemName} category`} /></td>
                  <td className={sheetCell}><TextInput value={item.subcategory || ""} onChange={e => updateItem(item.id, { subcategory: e.target.value })} onBlur={() => syncItem(item.id)} className={sheetInput} /></td>
                  <td className={sheetCell}><TextInput value={item.itemName} onChange={e => updateItem(item.id, { itemName: e.target.value })} onBlur={() => syncItem(item.id)} className={`${sheetInput} font-semibold`} /></td>
                  <td className={sheetCell}><TextInput value={item.vendor || ""} onChange={e => updateItem(item.id, { vendor: e.target.value })} onBlur={() => syncItem(item.id)} className={sheetInput} /></td>
                  <td className={sheetCell}><TextInput value={item.moq} onChange={e => updateItem(item.id, { moq: e.target.value })} onBlur={() => syncItem(item.id)} className={sheetInput} /></td>
                  <td className={sheetCell}><div onBlur={() => syncItem(item.id)}><CurrencyInput type="dollar" value={item.landedCostEa} onChange={v => updateItem(item.id, { landedCostEa: v })} className={`${sheetInput} text-right tabular-nums`} /></div></td>
                  <td className="border border-gray-200 bg-gray-50 px-2 text-right text-[0.72rem] font-semibold tabular-nums text-zinc-700">{formatPackagingCost(item.averageLandedCostEa)}</td>
                  <td className={sheetCell}><TextInput value={item.description} onChange={e => updateItem(item.id, { description: e.target.value })} onBlur={() => syncItem(item.id)} className={sheetInput} /></td>
                  <td className={sheetCell}><TextInput value={item.intakePackoutConfig} onChange={e => updateItem(item.id, { intakePackoutConfig: e.target.value })} onBlur={() => syncItem(item.id)} className={sheetInput} /></td>
                  <td className="border border-gray-200 p-0 text-center bg-white w-16">
                    <div className="flex items-center justify-center">
                    <button type="button" onClick={() => openRowDetails(item)} title={`View ${item.itemName} details`} className="h-7 w-8 inline-flex items-center justify-center text-blue-600 hover:bg-blue-50">
                      <Info size={13} />
                    </button>
                    <button type="button" onClick={() => deleteRow(item.id)} title="Delete item" className="h-7 w-8 inline-flex items-center justify-center text-red-500 hover:bg-red-50">
                      <Trash2 size={13} />
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </WorksheetTable>
        </div>
      </div>
      {showAudit && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6 pointer-events-none">
          <div className="w-full max-w-4xl max-h-[60vh] bg-white rounded-xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col pointer-events-auto">
            <div className="h-11 px-4 border-b border-gray-200 flex items-center gap-3 shrink-0">
              <p className="text-sm font-bold text-zinc-950">Audit Log</p>
              <button type="button" onClick={() => setShowAudit(false)} className="ml-auto h-8 w-8 rounded-md hover:bg-gray-100 flex items-center justify-center text-zinc-500">
                <X size={15} />
              </button>
            </div>
            <div className="overflow-auto">
              <WorksheetTable className="w-full min-w-[760px] border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    {["Timestamp", "Date", "User", "Action", "Details"].map(label => (
                      <th key={label} className={sheetHead}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {audit.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-5 text-center text-zinc-500 italic border border-gray-200">No audit events yet.</td></tr>
                  ) : audit.map(entry => {
                    const parsedDate = new Date(entry.at);
                    const validDate = !Number.isNaN(parsedDate.getTime());
                    return (
                      <tr key={entry.id}>
                        <td className="border border-gray-200 px-2 py-1.5 tabular-nums">{validDate ? parsedDate.toLocaleTimeString() : entry.at}</td>
                        <td className="border border-gray-200 px-2 py-1.5 tabular-nums">{validDate ? parsedDate.toLocaleDateString() : "-"}</td>
                        <td className="border border-gray-200 px-2 py-1.5">{entry.user || "Email unavailable (legacy entry)"}</td>
                        <td className="border border-gray-200 px-2 py-1.5 font-semibold">{entry.action}</td>
                        <td className="border border-gray-200 px-2 py-1.5">{entry.details || entry.itemName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </WorksheetTable>
            </div>
          </div>
        </div>
      )}
      {addDialogOpen && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35 p-4">
          <form onSubmit={addRow} className="w-full max-w-2xl overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
              <Plus size={15} className="text-[#e8473f]" />
              <div>
                <h2 className="text-sm font-bold text-zinc-950">Add Packaging Cost</h2>
                <p className="text-[0.65rem] text-zinc-500">Create a centrally managed purchasing record.</p>
              </div>
              <button type="button" onClick={() => setAddDialogOpen(false)} className="ml-auto h-8 w-8 rounded-md text-zinc-500 hover:bg-gray-100 inline-flex items-center justify-center" title="Close">
                <X size={15} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Category <span className="text-red-500">*</span></span>
                <SelectInput
                  required
                  value={creatingCategory ? "__new__" : newItem.category}
                  onChange={event => {
                    if (event.target.value === "__new__") {
                      setCreatingCategory(true);
                      setCreatingSubcategory(false);
                      setNewItem(item => ({ ...item, category: "", subcategory: "" }));
                    } else {
                      setCreatingCategory(false);
                      setCreatingSubcategory(false);
                      setNewItem(item => ({ ...item, category: event.target.value, subcategory: "" }));
                    }
                  }}
                  className="worksheet-select h-[34px] h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200"
                >
                  {addRowCategories.map(category => <option key={category} value={category}>{category}</option>)}
                  <option value="__new__">Create new category...</option>
                </SelectInput>
                {creatingCategory && (
                  <TextInput
                    required
                    autoFocus
                    value={newItem.category}
                    onChange={event => setNewItem(item => ({ ...item, category: event.target.value }))}
                    placeholder="New category name"
                    className="h-9 w-full rounded-md border border-blue-300 bg-blue-50/40 px-3 text-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200"
                  />
                )}
              </label>
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Subcategory</span>
                <SelectInput
                  value={creatingSubcategory ? "__new__" : newItem.subcategory}
                  onChange={event => {
                    if (event.target.value === "__new__") {
                      setCreatingSubcategory(true);
                      setNewItem(item => ({ ...item, subcategory: "" }));
                    } else {
                      setCreatingSubcategory(false);
                      setNewItem(item => ({ ...item, subcategory: event.target.value }));
                    }
                  }}
                  className="worksheet-select h-[34px] h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200"
                >
                  <option value="">No subcategory</option>
                  {addRowSubcategories.map(subcategory => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
                  <option value="__new__">Create new subcategory...</option>
                </SelectInput>
                {creatingSubcategory && (
                  <TextInput
                    autoFocus
                    value={newItem.subcategory}
                    onChange={event => setNewItem(item => ({ ...item, subcategory: event.target.value }))}
                    placeholder="New subcategory name"
                    className="h-9 w-full rounded-md border border-blue-300 bg-blue-50/40 px-3 text-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200"
                  />
                )}
              </label>
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Item Name <span className="text-red-500">*</span></span>
                <TextInput required value={newItem.itemName} onChange={event => setNewItem(item => ({ ...item, itemName: event.target.value }))} className="h-9 w-full rounded-md border border-gray-300 px-3 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </label>
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Current Landed Cost / Ea <span className="text-red-500">*</span></span>
                <CurrencyInput type="dollar" min={0} value={newItem.landedCostEa} onChange={value => setNewItem(item => ({ ...item, landedCostEa: value }))} className="h-9 w-full rounded-md border border-gray-300 px-3 text-xs tabular-nums focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </label>
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Vendor</span>
                <TextInput value={newItem.vendor} onChange={event => setNewItem(item => ({ ...item, vendor: event.target.value }))} className="h-9 w-full rounded-md border border-gray-300 px-3 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </label>
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">MOQ</span>
                <TextInput value={newItem.moq} onChange={event => setNewItem(item => ({ ...item, moq: event.target.value }))} className="h-9 w-full rounded-md border border-gray-300 px-3 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </label>
              <label className="space-y-1">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Intake Packout Configuration</span>
                <TextInput value={newItem.intakePackoutConfig} onChange={event => setNewItem(item => ({ ...item, intakePackoutConfig: event.target.value }))} className="h-9 w-full rounded-md border border-gray-300 px-3 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[0.65rem] font-semibold text-zinc-700">Description</span>
                <TextArea value={newItem.description} onChange={event => setNewItem(item => ({ ...item, description: event.target.value }))} rows={3} className="w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </label>
            </div>
            {databaseError && <div className="mx-4 mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{databaseError}</div>}
            <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3">
              <button type="button" onClick={() => setAddDialogOpen(false)} className="h-9 rounded-md border border-gray-300 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-gray-100">Cancel</button>
              <button type="submit" disabled={savingNewItem} className="h-9 rounded-md bg-[#e8473f] px-4 text-xs font-semibold text-white hover:bg-[#d43f37] disabled:opacity-50">{savingNewItem ? "Adding..." : "Add Item"}</button>
            </div>
          </form>
        </div>
      )}
      {rowDetailItem && (() => {
        const recordEvents = audit.filter(entry => entry.recordId === rowDetailItem.id || (!entry.recordId && entry.itemName === rowDetailItem.itemName));
        const createdEvent = recordEvents.find(entry => entry.action === "Added row" || entry.action === "Imported row");
        const latestEvent = recordEvents[0];
        const formatDateTime = (value?: string) => {
          if (!value) return "Unavailable";
          const date = new Date(value);
          return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
        };
        return (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35 p-4">
            <div className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl">
              <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
                <Info size={15} className="text-blue-700" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-zinc-950">{rowDetailItem.itemName}</h2>
                  <p className="text-[0.65rem] text-zinc-500">Purchasing record details</p>
                </div>
                <button type="button" onClick={closeRowDetails} className="ml-auto h-8 w-8 rounded-md text-zinc-500 hover:bg-gray-100 inline-flex items-center justify-center" title="Close">
                  <X size={15} />
                </button>
              </div>
              <div className="overflow-auto">
              <div className="grid grid-cols-1 gap-2 border-b border-gray-200 bg-gray-50 px-4 py-3 sm:grid-cols-3">
                {[
                  ["Current Landed Cost/Ea", formatPackagingCost(rowDetailItem.landedCostEa)],
                  ["Recent Landed Cost/Ea", formatPackagingCost(rowDetailItem.recentLandedCostEa)],
                  ["Average Cost/Ea", formatPackagingCost(rowDetailItem.averageLandedCostEa)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border border-gray-200 bg-white px-3 py-2">
                    <p className="text-[0.58rem] font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
                    <p className="mt-1 text-base font-bold tabular-nums text-zinc-950"><TextMorph>{value}</TextMorph></p>
                  </div>
                ))}
              </div>
              <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-0 px-4 py-3 text-xs">
                {[
                  ["Category", rowDetailItem.category],
                  ["Subcategory", rowDetailItem.subcategory || "Not provided"],
                  ["Vendor", rowDetailItem.vendor || "Not provided"],
                  ["Record ID", rowDetailItem.id],
                  ["Added by", createdEvent?.user || "Email unavailable for this legacy record"],
                  ["Added at", formatDateTime(rowDetailItem.createdAt || createdEvent?.at)],
                  ["Last modified", formatDateTime(rowDetailItem.modifiedAt || latestEvent?.at)],
                  ["Latest action", latestEvent?.action || "No audit event available"],
                ].map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="border-b border-gray-100 py-2 font-semibold text-zinc-500">{label}</dt>
                    <dd className="break-words border-b border-gray-100 py-2 text-zinc-900"><TextMorph>{value}</TextMorph></dd>
                  </div>
                ))}
              </dl>
              {trackChangesOpen && (
                <div className="border-t border-gray-200 px-4 py-3">
                  <h3 className="mb-2 text-xs font-bold text-zinc-900">Change History</h3>
                  {trackChangesLoading && <p className="py-4 text-center text-xs text-zinc-500">Loading changes...</p>}
                  {trackChangesError && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{trackChangesError}</p>}
                  {!trackChangesLoading && !trackChangesError && trackChangeEvents.length === 0 && (
                    <p className="py-4 text-center text-xs text-zinc-500">No item-specific history is available for this record.</p>
                  )}
                  <div className="divide-y divide-gray-100">
                    {trackChangeEvents.map(entry => (
                      <div key={entry.id} className="py-3 text-xs">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-semibold text-zinc-900">{entry.action}</span>
                          <span className="text-[0.65rem] text-zinc-500">{formatDateTime(entry.at)}</span>
                        </div>
                        <p className="mt-0.5 text-[0.65rem] text-zinc-500">{entry.user || "Email unavailable (legacy entry)"}</p>
                        {entry.changes && entry.changes.length > 0 ? (
                          <dl className="mt-2 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5">
                            {entry.changes.map(change => (
                              <div key={`${entry.id}-${change.field}`} className="contents">
                                <dt className="font-semibold text-zinc-600"><TextMorph>{change.label}</TextMorph></dt>
                                <dd className="break-words text-zinc-800">
                                  <span className="text-red-700 line-through">{String(change.before) || "Blank"}</span>
                                  <span className="px-2 text-zinc-400">to</span>
                                  <span className="font-semibold text-green-700">{String(change.after) || "Blank"}</span>
                                </dd>
                              </div>
                            ))}
                          </dl>
                        ) : (
                          <p className="mt-1 text-zinc-600">{entry.details || entry.itemName}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
              <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3">
                <button type="button" onClick={toggleTrackChanges} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-blue-300 bg-white px-4 text-xs font-semibold text-blue-700 hover:bg-blue-50">
                  <History size={13} /> {trackChangesOpen ? "Hide Changes" : "Track Changes"}
                </button>
                <button type="button" onClick={closeRowDetails} className="h-9 rounded-md border border-gray-300 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-gray-100">Close</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>,
    document.body,
  );
}


function PackagingMaterialsMatrix({
  levels,
  requiredQtys,
  items,
  updateLevel,
  removeLevel,
  moveLevel,
}: {
  levels: PackagingLevel[];
  requiredQtys: number[];
  items: PackagingCostItem[];
  updateLevel: (id: string, updates: Partial<PackagingLevel>) => void;
  removeLevel: (id: string) => void;
  moveLevel: (id: string, direction: -1 | 1) => void;
}) {
  const topScrollRef = useRef<HTMLDivElement>(null);
  const matrixScrollRef = useRef<HTMLDivElement>(null);
  const [scrollWidth, setScrollWidth] = useState(0);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);

  useEffect(() => {
    const scroller = matrixScrollRef.current;
    const table = scroller?.querySelector("table");
    if (!scroller || !table) return;

    const updateScrollSize = () => {
      setScrollWidth(scroller.scrollWidth);
      setHasHorizontalOverflow(scroller.scrollWidth > scroller.clientWidth);
      if (topScrollRef.current) topScrollRef.current.scrollLeft = scroller.scrollLeft;
    };
    const observer = new ResizeObserver(updateScrollSize);
    observer.observe(scroller);
    observer.observe(table);
    updateScrollSize();
    return () => observer.disconnect();
  }, []);

  const syncScroll = (source: HTMLDivElement, target: HTMLDivElement | null) => {
    if (target && target.scrollLeft !== source.scrollLeft) target.scrollLeft = source.scrollLeft;
  };

  const categories = Array.from(new Set(items.map(item => item.category).filter(Boolean))).sort();
  const fmtD = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  const matrixWidth = 136 + Math.max(1, levels.length) * 210;
  const labelCell = "sticky left-0 z-10 w-[136px] min-w-[136px] border-b border-r border-zinc-200 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide";
  const valueCell = "w-[210px] min-w-[210px] border-b border-r border-zinc-200 bg-white p-2 align-middle last:border-r-0";
  const selectClass = "h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none";

  const selectItem = (level: PackagingLevel, item: PackagingCostItem) => {
    const journeyRole = inferPackagingJourneyRole({
      customLevelName: item.itemName,
      packagingType: item.itemName,
      packagingCategory: item.category,
      packagingSubcategory: item.subcategory,
    });
    updateLevel(level.id, {
      customLevelName: item.itemName,
      costPerUnit: item.landedCostEa,
      packagingCostItemId: item.id,
      packagingCategory: item.category,
      packagingSubcategory: item.subcategory,
      journeyRole,
      department: level.department && level.department !== "Custom"
        ? level.department
        : defaultDepartmentForRole(journeyRole),
    });
  };

  const row = (label: string, render: (level: PackagingLevel, index: number) => React.ReactNode, editable = true) => (
    <tr key={label}>
      <th scope="row" className={`${labelCell} ${editable ? "bg-red-50 text-[#cf3f38]" : "bg-zinc-50 text-zinc-500"}`} aria-label={label}><span className="flex items-center justify-between gap-1"><span>{label}</span>{editable && <InputHelp label={label}>{packagingInputHelp[label]}</InputHelp>}</span></th>
      {levels.map((level,index)=>{const kind=label==='Label Cost / Unit'&&(level.labelsSelected||level.labelEnabled)?'label':label==='Tab Cost / Unit'&&level.tabsEnabled?'tab':null;return <td key={level.id} className={valueCell}>{kind?<CostStatusField manual={manualPackagingRate(level,kind)} costId={`packaging:${level.id}:${kind}`} label={`${level.customLevelName||'Packaging'} ${kind}`}>{render(level,index)}</CostStatusField>:render(level,index)}</td>;})}
    </tr>
  );

  return (
    <div aria-label="Packaging component matrix" className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <div
        ref={topScrollRef}
        role="region"
        aria-label="Scroll packaging steps horizontally"
        tabIndex={0}
        onScroll={event => syncScroll(event.currentTarget, matrixScrollRef.current)}
        className={`${hasHorizontalOverflow ? "block" : "hidden"} h-5 overflow-x-auto overflow-y-hidden border-b border-zinc-200 bg-zinc-50`}
      >
        <div aria-hidden="true" style={{ width: scrollWidth, height: 1 }} />
      </div>
      <div ref={matrixScrollRef} className="overflow-x-auto" onScroll={event => syncScroll(event.currentTarget, topScrollRef.current)}>
        <WorksheetTable className="table-fixed border-collapse text-xs" style={{ width: matrixWidth, minWidth: "100%" }}>
          <thead>
            <tr>
              <th className="sticky left-0 z-20 w-[136px] min-w-[136px] border-b-2 border-r border-zinc-300 bg-zinc-100 px-3 py-2 text-left text-[0.58rem] font-bold uppercase tracking-wide text-zinc-600">Component Field</th>
              {levels.map((level, index) => (
                <th key={level.id} className="w-[210px] min-w-[210px] border-b-2 border-r border-zinc-300 bg-zinc-100 p-2 text-left text-zinc-900 last:border-r-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-zinc-200 text-zinc-700 text-[0.65rem] font-bold">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-[0.68rem] font-semibold">{level.customLevelName || `Component ${index + 1}`}</span>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" disabled={index === 0} onClick={() => moveLevel(level.id, -1)} className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 disabled:opacity-25" title="Move component left"><ChevronUp size={12} className="-rotate-90" /></button>
                      <button type="button" disabled={index === levels.length - 1} onClick={() => moveLevel(level.id, 1)} className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 disabled:opacity-25" title="Move component right"><ChevronDown size={12} className="-rotate-90" /></button>
                      <button type="button" onClick={() => removeLevel(level.id)} className="flex h-6 w-6 items-center justify-center rounded text-red-600 hover:bg-red-50 hover:text-red-700" title="Remove component"><Trash2 size={11} /></button>
                    </div>
                  </div>
                  <div className="mt-1 text-[0.55rem] font-medium text-zinc-400">Step {index + 1} of {levels.length}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row("Category", level => {
              const item = items.find(candidate => candidate.id === level.packagingCostItemId);
              const category = level.packagingCategory || item?.category || "";
              return <SelectInput value={category} onChange={event => updateLevel(level.id, { packagingCategory: event.target.value, packagingSubcategory: "" })} className={`worksheet-select h-[34px] ${(selectClass)}`}><option value="">All categories</option>{categories.map(value => <option key={value} value={value}>{value}</option>)}</SelectInput>;
            })}
            {row("Subcategory", level => {
              const item = items.find(candidate => candidate.id === level.packagingCostItemId);
              const category = level.packagingCategory || item?.category || "";
              const subcategory = level.packagingSubcategory || item?.subcategory || "";
              const options = Array.from(new Set(items.filter(candidate => !category || candidate.category === category).map(candidate => candidate.subcategory).filter(Boolean))).sort();
              return <SelectInput value={subcategory} onChange={event => updateLevel(level.id, { packagingSubcategory: event.target.value })} className={`worksheet-select h-[34px] ${(selectClass)}`}><option value="">All subcategories</option>{options.map(value => <option key={value} value={value}>{value}</option>)}</SelectInput>;
            })}
            {row("Component", level => {
              const item = items.find(candidate => candidate.id === level.packagingCostItemId);
              return <PackagingItemPicker items={items} value={level.packagingCostItemId || level.customLevelName} initialCategory={level.packagingCategory || item?.category} initialSubcategory={level.packagingSubcategory || item?.subcategory} onSelect={selected => selectItem(level, selected)} />;
            })}
            {row("Vendor", level => <span className="block truncate px-1 text-[0.65rem] text-zinc-700">{items.find(item => item.id === level.packagingCostItemId)?.vendor || "-"}</span>, false)}
            {row("MOQ", level => <span className="block px-1 text-[0.65rem] tabular-nums text-zinc-700">{items.find(item => item.id === level.packagingCostItemId)?.moq || "-"}</span>, false)}
            {row("Journey Stage", level => <SelectInput value={level.journeyRole || inferPackagingJourneyRole(level)} onChange={event => { const journeyRole = event.target.value as NonNullable<PackagingLevel["journeyRole"]>; updateLevel(level.id, { journeyRole, department: defaultDepartmentForRole(journeyRole) }); }} className={`worksheet-select h-[34px] ${(selectClass)}`}>{PACKAGING_JOURNEY_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}</SelectInput>)}
            {row("Department", level => <SelectInput value={packagingDepartment(level)} onChange={event => updateLevel(level.id, { department: event.target.value as PackagingLevel["department"] })} className={`worksheet-select h-[34px] ${(selectClass)}`}>{PACKAGING_DEPARTMENTS.map(department => <option key={department} value={department}>{department}</option>)}</SelectInput>)}
            {row("Number of Units", (level, index) => {
              const prior = levels.slice(0, index).filter(candidate => candidate.customLevelName.trim());
              return index === 0 ? (
                <div className="field-control-group flex h-8 overflow-hidden rounded-md border border-zinc-200 bg-white"><CurrencyInput type="integer" value={level.units} onChange={value => updateLevel(level.id, { units: value, unitsRefId: undefined })} className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 text-xs tabular-nums focus:outline-none" /><span className="flex items-center border-l border-zinc-200 bg-zinc-50 px-2 text-[0.55rem] font-medium text-zinc-600">finished units</span></div>
              ) : (
                <div className="grid grid-cols-[4rem_1fr] gap-1"><CurrencyInput type="integer" value={level.units} onChange={value => updateLevel(level.id, { units: value })} className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-xs tabular-nums focus:border-[#e8473f] focus:outline-none" /><SelectInput value={level.unitsRefId || ""} onChange={event => updateLevel(level.id, { unitsRefId: event.target.value || undefined })} className={`worksheet-select h-[34px] ${(selectClass)}`}><option value="">items per package</option>{prior.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.customLevelName}</option>)}</SelectInput></div>
              );
            })}
            {row("Required Qty", (_level, index) => <div className="flex h-8 items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-semibold tabular-nums text-zinc-800"><TextMorph>{requiredQtys[index] > 0 ? requiredQtys[index].toLocaleString() : "-"}</TextMorph></div>, false)}
            {row("PKG Costing", level => <div className="flex h-8 items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-semibold tabular-nums text-zinc-800"><TextMorph>{level.costPerUnit > 0 ? fmtD(level.costPerUnit) : "-"}</TextMorph></div>, false)}
            {row("Extended Cost", (level, index) => <span className="block px-1 text-xs font-semibold tabular-nums text-zinc-900"><TextMorph>{fmtD((requiredQtys[index] || 0) * level.costPerUnit)}</TextMorph></span>, false)}
            {row("Component Weight", level => <div className="field-control-group flex h-8 overflow-hidden rounded-md border border-zinc-200 bg-white"><TextInput type="number" min="0" value={level.packagingWeightG > 0 ? level.packagingWeightG / (GRAMS_PER[level.packagingWeightUnit || "g"] || 1) : ""} onChange={event => updateLevel(level.id, { packagingWeightG: (parseFloat(event.target.value) || 0) * (GRAMS_PER[level.packagingWeightUnit || "g"] || 1) })} className="h-full min-w-0 flex-1 bg-transparent px-2 text-xs tabular-nums focus:outline-none" placeholder="0" /><SelectInput value={level.packagingWeightUnit || "g"} onChange={event => updateLevel(level.id, { packagingWeightUnit: event.target.value })} className="worksheet-select h-[34px] h-full w-14 border-l border-zinc-200 bg-zinc-50 px-1 text-[0.62rem] text-zinc-700 focus:outline-none">{(["g", "kg", "oz", "lbs"] as const).map(unit => <option key={unit} value={unit}>{unit}</option>)}</SelectInput></div>)}
            {row("Components", level => {
              const labelType = level.decorationMethod === "custom_artwork" || level.decorationMethod === "applied_label" ? level.decorationMethod : level.labelEnabled ? "applied_label" : "";
              const labels = level.labelsSelected ?? (level.labelEnabled || labelType !== "");
              return <div className="flex h-8 items-center gap-1"><label className={`flex h-8 flex-1 cursor-pointer items-center gap-1 rounded border px-2 text-[0.6rem] font-semibold ${labels ? "border-blue-300 bg-blue-50 text-blue-700" : "border-zinc-200 text-zinc-600"}`}><input type="checkbox" checked={labels} onChange={event => updateLevel(level.id, event.target.checked ? { labelsSelected: true, decorationMethod: undefined, labelEnabled: false } : { labelsSelected: false, decorationMethod: "none", labelEnabled: false })} className="accent-primary rounded-sm size-3.5 h-3.5 w-3.5 accent-blue-600" />Labels</label><label className={`flex h-8 flex-1 cursor-pointer items-center gap-1 rounded border px-2 text-[0.6rem] font-semibold ${level.tabsEnabled ? "border-blue-300 bg-blue-50 text-blue-700" : "border-zinc-200 text-zinc-600"}`}><input type="checkbox" checked={level.tabsEnabled} onChange={event => updateLevel(level.id, { tabsEnabled: event.target.checked })} className="accent-primary rounded-sm size-3.5 h-3.5 w-3.5 accent-blue-600" />Tabs</label></div>;
            })}
            {row("Label Type", level => {
              const labelType = level.decorationMethod === "custom_artwork" || level.decorationMethod === "applied_label" ? level.decorationMethod : level.labelEnabled ? "applied_label" : "";
              const labels = level.labelsSelected ?? (level.labelEnabled || labelType !== "");
              return labels ? <SelectInput value={labelType} onChange={event => { const decorationMethod = event.target.value as "" | "custom_artwork" | "applied_label"; updateLevel(level.id, { labelsSelected: true, decorationMethod: decorationMethod || undefined, labelEnabled: decorationMethod !== "" }); }} className={`worksheet-select h-[34px] ${(selectClass)}`}><option value="">Select label type...</option><option value="custom_artwork">Custom Artwork</option><option value="applied_label">Applied Label</option></SelectInput> : <span className="px-1 text-[0.62rem] text-zinc-400">Not selected</span>;
            }, levels.some(level => level.labelsSelected ?? (level.labelEnabled || level.decorationMethod === "custom_artwork" || level.decorationMethod === "applied_label")))}
            {row("Label Component", level => level.decorationMethod === "applied_label" ? <PackagingItemPicker items={items} itemKind="labels" value={level.labelTypeId || level.labelTypeName || ""} onSelect={item => updateLevel(level.id, { labelsSelected: true, labelTypeId: item.id, labelTypeName: item.itemName, labelCostSource: "database", labelPrintCost: item.landedCostEa, labelEnabled: true, decorationMethod: "applied_label" })} /> : <span className="px-1 text-[0.62rem] text-zinc-400">{level.decorationMethod === "custom_artwork" ? "Included in component" : "-"}</span>, levels.some(level => level.decorationMethod === "applied_label"))}
            {row("Label Cost / Unit", level => (level.labelsSelected || level.labelEnabled) ? <CurrencyInput type="dollar" min={0} value={level.labelPrintCost} onChange={value => updateLevel(level.id, { labelsSelected: true, labelEnabled: true, labelCostSource: "manual", labelPrintCost: value })} className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-right text-[0.65rem] font-semibold tabular-nums focus:border-[#e8473f] focus:outline-none" placeholder="$0.0000" /> : <span className="px-1 text-zinc-400">-</span>, levels.some(level => level.labelsSelected || level.labelEnabled))}
            {row("Tab Component", level => level.tabsEnabled ? <PackagingItemPicker items={items} itemKind="tabs" value={level.tabTypeId || level.tabTypeName || ""} onSelect={item => updateLevel(level.id, { tabsEnabled: true, tabTypeId: item.id, tabTypeName: item.itemName, tabCostSource: "database", tabCostPerUnit: item.landedCostEa })} /> : <span className="px-1 text-zinc-400">-</span>, levels.some(level => level.tabsEnabled))}
            {row("Tab Cost / Unit", level => level.tabsEnabled ? <CurrencyInput type="dollar" min={0} value={level.tabCostPerUnit} onChange={value => updateLevel(level.id, { tabsEnabled: true, tabCostSource: "manual", tabCostPerUnit: value })} className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-right text-[0.65rem] font-semibold tabular-nums focus:border-[#e8473f] focus:outline-none" placeholder="$0.0000" /> : <span className="px-1 text-zinc-400">-</span>, levels.some(level => level.tabsEnabled))}
          </tbody>
        </WorksheetTable>
      </div>
    </div>
  );
}

interface Props {
  formData: ProjectFormData;
  setFormField: (field: keyof ProjectFormData, value: string) => void;
  inboundRequiredUnits?: number;
  rawMaterialRequiredGrams?: number;
}

export default function ProjectDetails({
  formData,
  setFormField,
  inboundRequiredUnits,
  rawMaterialRequiredGrams: _rawMaterialRequiredGrams,
}: Props) {
  const [cpoOpen,         setCpoOpen]         = useState(true);
  const [mfgMoqOpen,      setMfgMoqOpen]      = useState(false);
  const [rawMatOpen,      setRawMatOpen]      = useState(true);
  const [invHandlingOpen, setInvHandlingOpen] = useState(true);
  const [palletCalcOpen,  setPalletCalcOpen]  = useState(false);
  const [manualPpuDenominator, setManualPpuDenominator] = useState(false);
  const [packagingDbOpen, setPackagingDbOpen] = useState(false);
  const [packagingCostItems, setPackagingCostItems] = useState<PackagingCostItem[]>([]);
  const [packagingCostAudit, setPackagingCostAudit] = useState<PackagingCostAuditEntry[]>([]);
  const [selectedPackagingLevelId, setSelectedPackagingLevelId] = useState("");
  const lastAutoIntakePallets = useRef<string | null>(null);
  const [testingOpen,     setTestingOpen]     = useState(true);
  const { setTestingRows, packagingLevels, setPackagingLevels } = useProject();
  const { notRequired } = useSectionRequired();

  useEffect(() => {
    let active = true;
    fetchPackagingCostItems()
      .then(items => {
        if (!active) return;
        setPackagingCostItems(items);
      })
      .catch(() => {});

    return () => { active = false; };
  }, []);

  useEffect(()=>{if(!packagingDbOpen)return;let active=true;fetchPackagingCostAudit().then(entries=>{if(active)setPackagingCostAudit(entries);}).catch(()=>{});return()=>{active=false;};},[packagingDbOpen]);

  const manufacturerQty = parseFloat(formData.manufacturingMoqQty ?? "") || 0;
  const manufacturerUom = formData.manufacturingMoqUom ?? "kg";
  const finishedNetFillG = parseFloat(formData.manufacturingMoqNetFillG ?? "") || 0;
  const reservePct = parseFloat(formData.manufacturingMoqReservePct ?? "") || 0;
  const reserveUnits = parseFloat(formData.manufacturingMoqReserveUnits ?? "") || 0;
  const roundingIncrement = Math.max(1, parseFloat(formData.manufacturingMoqRoundingIncrement ?? "") || 1);
  const roundingMode = formData.manufacturingMoqRoundingMode ?? "down";
  const totalManufacturerGrams = manufacturerQty * (GRAMS_PER[manufacturerUom] ?? 1);
  const theoreticalFinishedUnits = finishedNetFillG > 0 ? totalManufacturerGrams / finishedNetFillG : 0;
  const reserveAdjustedUnits = Math.max(0, theoreticalFinishedUnits * (1 - reservePct / 100) - reserveUnits);
  const recommendedCustomerMoq = reserveAdjustedUnits > 0
    ? roundingMode === "up"
      ? Math.ceil(reserveAdjustedUnits / roundingIncrement) * roundingIncrement
      : roundingMode === "nearest"
        ? Math.round(reserveAdjustedUnits / roundingIncrement) * roundingIncrement
        : Math.floor(reserveAdjustedUnits / roundingIncrement) * roundingIncrement
    : 0;
  const applyMfgMoqToPpu = formData.manufacturingMoqApplyToPpu === "true";
  
  
  const applyManufacturingMoq = () => {
    if (recommendedCustomerMoq > 0) {
      setManualPpuDenominator(true);
      setFormField("ppuDenominator", String(Math.round(recommendedCustomerMoq)));
    }
  };

  /* â”€â”€ Design tokens â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const card       = "max-w-6xl overflow-hidden rounded-lg border border-zinc-200 bg-white flex-1 min-w-0 w-full";
  const sectionRow = "mb-4 flex items-start gap-5 px-4 md:px-6 lg:px-0";
  
  
  
  
  
  
  
  
  
  
  

  /* â”€â”€ Packaging Level helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const addPackagingLevel = () => {
    const level = defaultPackagingLevel();
    setPackagingLevels(prev => [
      ...prev,
      { ...level, unitsRefId: prev.at(-1)?.id },
    ]);
    setSelectedPackagingLevelId(level.id);
  };
  const removePackagingLevel = (id: string) => {
    setPackagingLevels(prev => prev.filter(l => l.id !== id));
  };
  const updatePackagingLevel = (id: string, patch: Partial<PackagingLevel>) => {
    setPackagingLevels(prev => prev.map(l => l.id === id ? { ...l, ...patch } : l));
    if (!manualPpuDenominator && id === packagingLevels[0]?.id && patch.units !== undefined && patch.units > 0) {
      setFormField("ppuDenominator", String(patch.units));
    }
  };

  useEffect(() => {
    if (packagingLevels.length === 0) {
      if (selectedPackagingLevelId) setSelectedPackagingLevelId("");
      return;
    }
    if (!packagingLevels.some(level => level.id === selectedPackagingLevelId)) {
      setSelectedPackagingLevelId(packagingLevels[0].id);
    }
  }, [packagingLevels, selectedPackagingLevelId]);

  const movePackagingLevel = (id: string, direction: -1 | 1) => {
    setPackagingLevels(prev => {
      const from = prev.findIndex(level => level.id === id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const reordered = [...prev];
      [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
      if (packagingJourneyIssues(reordered).length > 0) return prev;
      return reordered.map((level, index) => ({
        ...level,
        unitsRefId: index === 0 ? undefined : reordered[index - 1].id,
      }));
    });
  };

  // Compute required qty for each level in order.
  // Level with no UOM ref: requiredQty = its own units (it is the base count).
  // Level with UOM ref: requiredQty = ceil(referencedLevel base qty / thisLevel.units).
  // Waste/discard belongs to post-production and must not inflate this base structure.
  const packagingRequiredQtys: number[] = (() => {
    const qtys: number[] = [];
    for (let i = 0; i < packagingLevels.length; i++) {
      const lvl = packagingLevels[i];
      if (!lvl.unitsRefId) {
        qtys.push(lvl.units);
      } else {
        const refIdx = packagingLevels.findIndex(l => l.id === lvl.unitsRefId);
        const refQty = refIdx >= 0 ? qtys[refIdx] ?? 0 : 0;
        qtys.push(lvl.units > 0 ? Math.ceil(refQty / lvl.units) : 0);
      }
    }
    return qtys;
  })();
  const selectedPackagingLevelIndex = packagingLevels.findIndex(level => level.id === selectedPackagingLevelId);
  const selectedPackagingLevel = (selectedPackagingLevelIndex >= 0
    ? packagingLevels[selectedPackagingLevelIndex]
    : undefined) as PackagingLevel;
  const selectedPackagingItem = selectedPackagingLevel
    ? packagingCostItems.find(item => item.id === selectedPackagingLevel.packagingCostItemId)
    : undefined;
  const selectedPackagingRequiredQty = selectedPackagingLevelIndex >= 0
    ? packagingRequiredQtys[selectedPackagingLevelIndex] ?? 0
    : 0;
  const packagingCategoryOptions = Array.from(new Set(packagingCostItems.map(item => item.category).filter(Boolean))).sort();
  const selectedPackagingCategory = selectedPackagingLevel?.packagingCategory || selectedPackagingItem?.category || "";
  const packagingSubcategoryOptions = Array.from(new Set(packagingCostItems
    .filter(item => !selectedPackagingCategory || item.category === selectedPackagingCategory)
    .map(item => item.subcategory)
    .filter(Boolean))).sort();
  const selectedPackagingSubcategory = selectedPackagingLevel?.packagingSubcategory || selectedPackagingItem?.subcategory || "";
  const selectedLabelType = selectedPackagingLevel?.decorationMethod === "custom_artwork"
    || selectedPackagingLevel?.decorationMethod === "applied_label"
    ? selectedPackagingLevel.decorationMethod
    : selectedPackagingLevel?.labelEnabled
      ? "applied_label"
      : "";
  const labelsSelected = !!selectedPackagingLevel
    && (selectedPackagingLevel.labelsSelected
      ?? (selectedPackagingLevel.labelEnabled || selectedLabelType !== ""));
  const journeyIssues = packagingJourneyIssues(packagingLevels);

  // Keep the PPU denominator synced while it is still using the auto-filled value.
  const firstLvlQtyForSeed = packagingRequiredQtys[0] ?? 0;
  useEffect(() => {
    if (manualPpuDenominator || firstLvlQtyForSeed <= 0) return;
    const next = String(firstLvlQtyForSeed);
    if (formData.ppuDenominator !== next) setFormField("ppuDenominator", next);
  }, [manualPpuDenominator, firstLvlQtyForSeed, formData.ppuDenominator, setFormField]);

  // Stable dep key: serialised CPO-relevant fields â€” triggers sync only when CPO data actually changes.
  const _cpoSyncKey = packagingLevels
    .map(l => `${l.id}:${l.customLevelName}:${l.units}:${l.unitsRefId ?? ""}`)
    .join("|");

  // ONE-WAY SYNC: CPO â†’ Packaging Config
  // Whenever CPO level names or Required Qtys change, mirror into the shared PackagingLevel objects.
  // Only touches `packagingType` (name) and `cpoRequiredQty` â€” never fills rate, wage rate, etc.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Re-compute required qtys inside the effect to get fresh values
    const qtys: number[] = [];
    for (let i = 0; i < packagingLevels.length; i++) {
      const lvl = packagingLevels[i];
      if (!lvl.unitsRefId) {
        qtys.push(lvl.units);
      } else {
        const refIdx = packagingLevels.findIndex(l => l.id === lvl.unitsRefId);
        const refQty = refIdx >= 0 ? qtys[refIdx] ?? 0 : 0;
        qtys.push(lvl.units > 0 ? Math.ceil(refQty / lvl.units) : 0);
      }
    }
    console.log("[_cpoSyncKey effect] firing, levels:", JSON.stringify(packagingLevels.map(l => ({ id: l.id, customLevelName: l.customLevelName, packagingType: l.packagingType }))));
    setPackagingLevels(prev =>
      prev.map((lvl, i) => {
        const cpoName = lvl.customLevelName.trim() || `Level ${i + 1}`;
        const reqQty  = qtys[i] ?? 0;
        if (lvl.packagingType === cpoName && lvl.cpoRequiredQty === reqQty) return lvl;
        return { ...lvl, packagingType: cpoName, cpoRequiredQty: reqQty };
      })
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_cpoSyncKey]);

  // â”€â”€ Shared output panel helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const unitWeightG = (parseFloat(formData.unitWeight) || 0) * (GRAMS_PER[formData.unitWeightUnit ?? "g"] ?? 1);
  const sampleGramsByField = sampleRequirementBreakdown(formData, packagingLevels);
  
  const indivIdx    = 0;
  const baseQty     = indivIdx >= 0 ? (packagingRequiredQtys[indivIdx] ?? 0) : (packagingRequiredQtys[0] ?? 0);
  const fmtN  = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  
  const fmtD  = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
  

  // â”€â”€ # Intake Pallets â€” auto-calculated from raw material weight Ã· pallet weight â”€â”€
  const intakeUnits        = inboundRequiredUnits && inboundRequiredUnits > 0 ? inboundRequiredUnits : baseQty;
  const intakeReqGrams     = intakeUnits * unitWeightG;
  const intakeReqLbs       = intakeReqGrams / 453.592;
  const WEIGHT_TO_LBS: Record<string, number> = { lbs: 1, kg: 2.20462, g: 0.00220462, oz: 0.0625, t: 2204.62 };
  const intakePalletWtRaw  = parseFloat((formData as any).intakePalletWeightValue) || 1200;
  const intakePalletWtUom  = (formData as any).intakePalletWeightUom ?? "lbs";
  const intakePalletWtLbs  = intakePalletWtRaw * (WEIGHT_TO_LBS[intakePalletWtUom] ?? 1);
  const autoIntakePallets  = intakePalletWtLbs > 0 ? Math.ceil(intakeReqLbs / intakePalletWtLbs) : 0;
  const autoIntakePalletsStr = autoIntakePallets > 0 ? String(autoIntakePallets) : "";

  // Keep # Intake Pallets synced to the live calculation unless the user has
  // typed a value that diverges from the last auto-computed one. On first run
  // (ref is null â€” fresh mount or legacy saved value), treat it as untouched too,
  // so stale/pre-existing values get reconciled with the live calc.
  useEffect(() => {
    const current = formData.numIntakePallets ?? "";
    const isUntouched = current === "" || lastAutoIntakePallets.current === null || current === lastAutoIntakePallets.current;
    if (isUntouched && current !== autoIntakePalletsStr) {
      setFormField("numIntakePallets", autoIntakePalletsStr);
    }
    lastAutoIntakePallets.current = autoIntakePalletsStr;
  }, [autoIntakePalletsStr]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
    <div className="pt-4">

      {/* â”€â”€ Customer Project Overview â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className={sectionRow}>
      <div id="section-cpo" role="region" aria-label="Purchasing and Materials" className="ml-1 max-w-6xl min-w-0 flex-1 bg-white sm:ml-5 lg:ml-0">
        <MainSectionHeader title="Purchasing and Materials" open={cpoOpen} onToggle={() => setCpoOpen(o => !o)} actions={<RequiredToggle sectionId="section-cpo" />} />
      {cpoOpen && !notRequired["section-cpo"] && (
        <div className="pb-5 pt-3">
          <div className="space-y-3">
            <RecipeNameField />

            {/* â”€â”€ shared row token: label col fixed 180px, input col fills rest â”€â”€ */}

            {/* Packaging Structure table */}
            <section aria-label="Packaging Materials" className="worksheet-subsection surface overflow-hidden bg-white">
              <CpoSubsectionHeader
                title="Packaging Materials"
                icon={PackageCheck}
                tone="blue"
                action={<ActionButton
                  type="button"
                  onClick={() => setPackagingDbOpen(true)}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Database size={12} /> Packaging Cost Database
                </ActionButton>}
              />
              <div className="flex flex-col p-4">
              <p className="text-[0.65rem] text-zinc-600 mb-3">
                Define the complete packaging chain from the finished unit through cartons, displays, shippers, and pallets. Base quantities and component costs are set here; waste, completion speed, and labor are configured later in <strong className="font-semibold text-zinc-800">Post-Production</strong>.
              </p>
              {/* Legend */}
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[0.55rem] font-semibold text-sky-700 ring-1 ring-inset ring-sky-100">Autofilled / calculated</span>
                  <span className="rounded bg-red-50 px-1.5 py-0.5 text-[0.55rem] font-semibold text-[#cf3f38] ring-1 ring-inset ring-red-100">Editable</span>
                </div>
                <button type="button" onClick={addPackagingLevel} className="flex items-center gap-1.5 rounded-md border border-[#e8473f]/40 px-3 py-1.5 text-[0.68rem] font-semibold text-[#e8473f] transition-colors hover:border-[#e8473f]/70 hover:bg-red-50"><Plus size={11} strokeWidth={2.5} />Add Packaging Component</button>
              </div>

              <PackagingMaterialsMatrix
                levels={packagingLevels}
                requiredQtys={packagingRequiredQtys}
                items={packagingCostItems}
                updateLevel={updatePackagingLevel}
                removeLevel={removePackagingLevel}
                moveLevel={movePackagingLevel}
              />

              {journeyIssues.length > 0 && (
                <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[0.62rem] font-medium text-amber-800">
                  Packaging journey needs attention: {journeyIssues.join(" ")}
                </div>
              )}

              {false && <div className="order-2 mt-3 overflow-x-auto rounded-lg border border-zinc-200">
                <WorksheetTable className="w-full min-w-[760px] table-fixed border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-50">
                      <th className="w-[14%] border-b-2 border-r border-gray-300 px-2 py-2.5 text-left text-[0.6rem] font-semibold uppercase tracking-wider text-zinc-600">Level</th>
                      <th className="w-[27%] border-b-2 border-r border-gray-300 px-3 py-2.5 text-left text-[0.6rem] font-semibold uppercase tracking-wider text-zinc-600">Packaging Component</th>
                      <th className="w-[31%] border-b-2 border-r border-gray-300 px-3 py-2.5 text-left text-[0.6rem] font-semibold uppercase tracking-wider text-zinc-600">Number of Units</th>
                      <th className="w-[14%] border-b-2 border-r border-gray-300 px-3 py-2.5 text-left text-[0.6rem] font-semibold uppercase tracking-wider text-zinc-600">Required Qty</th>
                      <th className="w-[14%] border-b-2 border-gray-300 px-3 py-2.5 text-left text-[0.6rem] font-semibold uppercase tracking-wider text-zinc-600">PKG Costing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {packagingLevels.map((lvl, idx) => {
                      const priorNamed = packagingLevels.slice(0, idx).filter(level => level.customLevelName.trim());
                      const referenced = packagingLevels.find(level => level.id === lvl.unitsRefId);
                      const currentItem = packagingCostItems.find(item => item.id === lvl.packagingCostItemId);
                      const requiredQty = packagingRequiredQtys[idx] ?? 0;
                      const selected = lvl.id === selectedPackagingLevelId;
                      return (
                        <tr key={lvl.id} onClick={() => setSelectedPackagingLevelId(lvl.id)} className={`cursor-pointer border-b border-gray-200 last:border-b-0 ${selected ? "bg-blue-50/70" : "bg-white hover:bg-zinc-50"}`}>
                          <td className="border-r border-gray-200 p-2 align-middle">
                            <div className="flex items-center gap-1.5">
                              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[0.65rem] font-bold ${selected ? "bg-blue-600 text-white" : "bg-zinc-100 text-zinc-700"}`}>{idx + 1}</span>
                              <div className="flex items-center gap-0.5">
                                <button type="button" disabled={idx === 0} onClick={event => { event.stopPropagation(); movePackagingLevel(lvl.id, -1); }} className="flex h-5 w-5 items-center justify-center rounded text-zinc-500 hover:bg-white disabled:opacity-25" title="Move level up"><ChevronUp size={12} /></button>
                                <button type="button" disabled={idx === packagingLevels.length - 1} onClick={event => { event.stopPropagation(); movePackagingLevel(lvl.id, 1); }} className="flex h-5 w-5 items-center justify-center rounded text-zinc-500 hover:bg-white disabled:opacity-25" title="Move level down"><ChevronDown size={12} /></button>
                                <button type="button" onClick={event => { event.stopPropagation(); removePackagingLevel(lvl.id); }} className="flex h-5 w-5 items-center justify-center rounded text-red-500 hover:bg-red-50" title="Remove packaging level"><Trash2 size={11} /></button>
                              </div>
                            </div>
                          </td>
                          <td className="border-r border-gray-200 p-2" onClick={event => event.stopPropagation()}>
                            <PackagingItemPicker
                              items={packagingCostItems}
                              value={lvl.packagingCostItemId || lvl.customLevelName}
                              initialCategory={lvl.packagingCategory || currentItem?.category}
                              initialSubcategory={lvl.packagingSubcategory || currentItem?.subcategory}
                              onSelect={item => {
                                const journeyRole = inferPackagingJourneyRole({
                                  customLevelName: item.itemName,
                                  packagingType: item.itemName,
                                  packagingCategory: item.category,
                                  packagingSubcategory: item.subcategory,
                                });
                                setSelectedPackagingLevelId(lvl.id);
                                updatePackagingLevel(lvl.id, {
                                  customLevelName: item.itemName,
                                  costPerUnit: item.landedCostEa,
                                  packagingCostItemId: item.id,
                                  packagingCategory: item.category,
                                  packagingSubcategory: item.subcategory,
                                  journeyRole,
                                  department: lvl.department && lvl.department !== "Custom" ? lvl.department : defaultDepartmentForRole(journeyRole),
                                });
                              }}
                            />
                          </td>
                          <td className="border-r border-gray-200 p-2" onClick={event => event.stopPropagation()}>
                            {idx === 0 ? (
                              <div className="field-control-group flex h-8 items-center overflow-hidden rounded-md border border-zinc-200 bg-white">
                                <CurrencyInput type="integer" value={lvl.units} onChange={value => updatePackagingLevel(lvl.id, { units: value, unitsRefId: undefined })} className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 text-xs tabular-nums focus:outline-none" />
                                <span className="border-l border-zinc-200 bg-zinc-50 px-2 text-[0.6rem] font-medium text-zinc-600">finished units</span>
                              </div>
                            ) : (
                              <div className="grid grid-cols-[4.5rem_1fr] gap-1.5">
                                <CurrencyInput type="integer" value={lvl.units} onChange={value => updatePackagingLevel(lvl.id, { units: value })} className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-xs tabular-nums focus:border-[#e8473f] focus:outline-none" />
                                <SelectInput value={lvl.unitsRefId ?? ""} onChange={event => updatePackagingLevel(lvl.id, { unitsRefId: event.target.value || undefined })} className="worksheet-select h-[34px] h-8 min-w-0 rounded-md border border-zinc-200 bg-white px-1.5 text-[0.62rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none">
                                  <option value="">items per package</option>
                                  {priorNamed.map(level => <option key={level.id} value={level.id}>{level.customLevelName} per {lvl.customLevelName || `Level ${idx + 1}`}</option>)}
                                </SelectInput>
                              </div>
                            )}
                            {idx > 0 && referenced && lvl.units > 0 && <p className="mt-1 truncate text-[0.56rem] text-zinc-500"><TextMorph>{lvl.units.toLocaleString()}</TextMorph> {referenced.customLevelName} per {lvl.customLevelName || `Level ${idx + 1}`}</p>}
                          </td>
                          <td className="border-r border-gray-200 p-2">
                            <div className={`flex h-8 items-center rounded-md border px-2 text-xs font-semibold tabular-nums ${cpoAutoReadout}`}>{requiredQty > 0 ? requiredQty.toLocaleString() : <span className="font-normal text-zinc-500">-</span>}</div>
                          </td>
                          <td className="p-2 text-center">
                            <div className="flex h-8 items-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50/70 text-left"><span className="flex h-full items-center border-r border-zinc-200 px-1.5 text-[0.6rem] text-zinc-500">$</span><span className="min-w-0 flex-1 truncate px-1.5 text-xs font-semibold tabular-nums text-zinc-900"><TextMorph>{lvl.costPerUnit > 0 ? lvl.costPerUnit.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : "-"}</TextMorph></span></div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </WorksheetTable>

                {journeyIssues.length > 0 && (
                  <div className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-[0.62rem] font-medium text-amber-800">
                    Packaging journey needs attention: {journeyIssues.join(" ")}
                  </div>
                )}

                {/* Add Packaging Level */}
                <div className="border-t border-dashed border-[#e8473f]/40 bg-red-50/20 px-3 py-2">
                  <button
                    type="button"
                    onClick={addPackagingLevel}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-[0.68rem] font-semibold text-[#e8473f] border border-[#e8473f]/40 rounded-md hover:bg-red-50 hover:border-[#e8473f]/70 transition-colors"
                  >
                    <Plus size={11} strokeWidth={2.5} />Add Packaging Level
                  </button>
                </div>
              </div>}

              {selectedPackagingLevel && false && (
                <div className="order-1 overflow-hidden rounded-lg border border-blue-200 bg-white">
                  <div className="flex items-center justify-between gap-3 border-b border-blue-200 bg-blue-50 px-3 py-2">
                    <div className="min-w-0"><p className="text-[0.58rem] font-bold uppercase tracking-widest text-blue-700">Selected Component Details</p><p className="truncate text-xs font-semibold text-zinc-900">{selectedPackagingLevel.customLevelName || `Level ${selectedPackagingLevelIndex + 1}`}</p></div>
                    <span className="shrink-0 text-[0.62rem] text-zinc-600">Level {selectedPackagingLevelIndex + 1} of {packagingLevels.length}</span>
                  </div>
                  <WorksheetTable className="w-full table-fixed border-collapse text-xs">
                    <tbody>
                      <tr className="border-b border-gray-100">
                        <th className="w-[16%] bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Category</th>
                        <td className="w-[18%] border-r border-gray-100 p-1.5">
                          <SelectInput
                            value={selectedPackagingCategory}
                            onChange={event => updatePackagingLevel(selectedPackagingLevel.id, { packagingCategory: event.target.value, packagingSubcategory: "" })}
                            className="worksheet-select h-[34px] h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none"
                          >
                            <option value="">All categories</option>
                            {packagingCategoryOptions.map(category => <option key={category} value={category}>{category}</option>)}
                          </SelectInput>
                        </td>
                        <th className="w-[16%] bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Subcategory</th>
                        <td className="w-[18%] border-r border-gray-100 p-1.5">
                          <SelectInput
                            value={selectedPackagingSubcategory}
                            onChange={event => updatePackagingLevel(selectedPackagingLevel.id, { packagingSubcategory: event.target.value })}
                            className="worksheet-select h-[34px] h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none"
                          >
                            <option value="">All subcategories</option>
                            {packagingSubcategoryOptions.map(subcategory => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
                          </SelectInput>
                        </td>
                        <th className="w-[12%] bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Vendor</th><td className="w-[20%] px-3 py-2 text-zinc-800">{selectedPackagingItem?.vendor || "-"}</td>
                      </tr>
                      <tr className="border-b border-gray-100">
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Component</th>
                        <td className="border-r border-gray-100 p-1.5" colSpan={3}>
                          <PackagingItemPicker
                            items={packagingCostItems}
                            value={selectedPackagingLevel.packagingCostItemId || selectedPackagingLevel.customLevelName}
                            initialCategory={selectedPackagingCategory}
                            initialSubcategory={selectedPackagingSubcategory}
                            onSelect={item => {
                              const journeyRole = inferPackagingJourneyRole({
                                customLevelName: item.itemName,
                                packagingType: item.itemName,
                                packagingCategory: item.category,
                                packagingSubcategory: item.subcategory,
                              });
                              updatePackagingLevel(selectedPackagingLevel.id, {
                                customLevelName: item.itemName,
                                costPerUnit: item.landedCostEa,
                                packagingCostItemId: item.id,
                                packagingCategory: item.category,
                                packagingSubcategory: item.subcategory,
                                journeyRole,
                                department: selectedPackagingLevel.department && selectedPackagingLevel.department !== "Custom"
                                  ? selectedPackagingLevel.department
                                  : defaultDepartmentForRole(journeyRole),
                              });
                            }}
                          />
                        </td>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">PKG Costing</th>
                        <td className="px-3 py-2 font-semibold tabular-nums text-zinc-900"><TextMorph>{selectedPackagingLevel.costPerUnit > 0 ? fmtD(selectedPackagingLevel.costPerUnit) : "-"}</TextMorph></td>
                      </tr>
                      <tr className="border-b border-gray-100">
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Journey Stage</th>
                        <td className="border-r border-gray-100 p-1.5">
                          <SelectInput
                            value={selectedPackagingLevel.journeyRole || inferPackagingJourneyRole(selectedPackagingLevel)}
                            onChange={event => {
                              const journeyRole = event.target.value as NonNullable<PackagingLevel["journeyRole"]>;
                              updatePackagingLevel(selectedPackagingLevel.id, { journeyRole, department: defaultDepartmentForRole(journeyRole) });
                            }}
                            className="worksheet-select h-[34px] h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none"
                          >
                            {PACKAGING_JOURNEY_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}
                          </SelectInput>
                        </td>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Department</th>
                        <td className="border-r border-gray-100 p-1.5">
                          <SelectInput
                            value={packagingDepartment(selectedPackagingLevel)}
                            onChange={event => updatePackagingLevel(selectedPackagingLevel.id, { department: event.target.value as PackagingLevel["department"] })}
                            className="worksheet-select h-[34px] h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none"
                          >
                            {PACKAGING_DEPARTMENTS.map(department => <option key={department} value={department}>{department}</option>)}
                          </SelectInput>
                        </td>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Sequence</th>
                        <td className="px-3 py-2 text-[0.65rem] text-zinc-700">Step {selectedPackagingLevelIndex + 1} of {packagingLevels.length}</td>
                      </tr>
                      <tr className="border-b border-gray-100">
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">MOQ</th><td className="border-r border-gray-100 px-3 py-2 tabular-nums text-zinc-800">{selectedPackagingItem?.moq || "-"}</td>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Components</th>
                        <td className="border-r border-gray-100 p-1.5">
                          <div className="flex h-8 items-center gap-1.5">
                            <label className={`flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2 text-[0.62rem] font-semibold transition-colors ${labelsSelected ? "border-blue-300 bg-blue-50 text-blue-700" : "border-gray-200 bg-white text-zinc-600"}`}>
                              <input
                                type="checkbox"
                                checked={labelsSelected}
                                onChange={event => updatePackagingLevel(selectedPackagingLevel.id, event.target.checked
                                  ? { labelsSelected: true, decorationMethod: undefined, labelEnabled: false }
                                  : { labelsSelected: false, decorationMethod: "none", labelEnabled: false })}
                                className="accent-primary rounded-sm size-3.5 h-3.5 w-3.5 accent-blue-600"
                              />
                              Labels
                            </label>
                            <label className={`flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2 text-[0.62rem] font-semibold transition-colors ${selectedPackagingLevel.tabsEnabled ? "border-blue-300 bg-blue-50 text-blue-700" : "border-gray-200 bg-white text-zinc-600"}`}>
                              <input type="checkbox" checked={selectedPackagingLevel.tabsEnabled} onChange={event => updatePackagingLevel(selectedPackagingLevel.id, { tabsEnabled: event.target.checked })} className="accent-primary rounded-sm size-3.5 h-3.5 w-3.5 accent-blue-600" />
                              Tabs
                            </label>
                          </div>
                        </td>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Extended Cost</th><td className="px-3 py-2 font-semibold tabular-nums text-zinc-900"><TextMorph>{fmtD(selectedPackagingRequiredQty * selectedPackagingLevel.costPerUnit)}</TextMorph></td>
                      </tr>
                      <tr>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Component Weight</th>
                        <td className="border-r border-gray-100 p-1.5"><div className="field-control-group flex h-8 overflow-hidden rounded-md border border-zinc-200 bg-white"><TextInput type="number" min="0" value={selectedPackagingLevel.packagingWeightG > 0 ? selectedPackagingLevel.packagingWeightG / (GRAMS_PER[selectedPackagingLevel.packagingWeightUnit ?? "g"] ?? 1) : ""} onChange={event => updatePackagingLevel(selectedPackagingLevel.id, { packagingWeightG: (parseFloat(event.target.value) || 0) * (GRAMS_PER[selectedPackagingLevel.packagingWeightUnit ?? "g"] ?? 1) })} className="h-full min-w-0 flex-1 bg-transparent px-2 text-xs tabular-nums focus:outline-none" placeholder="0" /><SelectInput value={selectedPackagingLevel.packagingWeightUnit ?? "g"} onChange={event => updatePackagingLevel(selectedPackagingLevel.id, { packagingWeightUnit: event.target.value })} className="worksheet-select h-[34px] h-full w-14 border-l border-zinc-200 bg-zinc-50 px-1 text-[0.62rem] text-zinc-700 focus:outline-none">{(["g", "kg", "oz", "lbs"] as const).map(unit => <option key={unit} value={unit}>{unit}</option>)}</SelectInput></div></td>
                        <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Label Type</th>
                        <td className="border-r border-gray-100 p-1.5" colSpan={3}>
                          {!labelsSelected ? (
                            <span className="px-2 text-[0.65rem] text-zinc-500">Select Labels above to configure a label.</span>
                          ) : (
                            <div className="grid grid-cols-[10rem_1fr_7rem] gap-2">
                              <SelectInput
                                value={selectedLabelType}
                                onChange={event => {
                                  const method = event.target.value as "" | "custom_artwork" | "applied_label";
                                  updatePackagingLevel(selectedPackagingLevel.id, {
                                    labelsSelected: true,
                                    decorationMethod: method || undefined,
                                    labelEnabled: method !== "",
                                  });
                                }}
                                className="worksheet-select h-[34px] h-8 rounded-md border border-zinc-200 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-[#e8473f] focus:outline-none"
                              >
                                <option value="">Select label type...</option>
                                <option value="custom_artwork">Custom Artwork Label</option>
                                <option value="applied_label">Applied Label</option>
                              </SelectInput>
                              {selectedLabelType === "applied_label" ? (
                                <PackagingItemPicker
                                  items={packagingCostItems}
                                  itemKind="labels"
                                  value={selectedPackagingLevel.labelTypeId || selectedPackagingLevel.labelTypeName || ""}
                                  onSelect={item => updatePackagingLevel(selectedPackagingLevel.id, { labelsSelected: true, labelTypeId: item.id, labelTypeName: item.itemName, labelCostSource: "database", labelPrintCost: item.landedCostEa, labelEnabled: true, decorationMethod: "applied_label" })}
                                />
                              ) : (
                                <span className="flex h-8 items-center px-2 text-[0.65rem] text-zinc-500">{selectedLabelType === "custom_artwork" ? "Artwork is included in the packaging component." : "Choose how the label is supplied."}</span>
                              )}
                              <CurrencyInput
                                type="dollar"
                                min={0}
                                value={selectedPackagingLevel.labelPrintCost}
                                onChange={value => updatePackagingLevel(selectedPackagingLevel.id, {
                                  labelsSelected: true,
                                  labelEnabled: true,
                                  labelCostSource: "manual", labelPrintCost: value,
                                })}
                                className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-right text-[0.65rem] font-semibold tabular-nums text-zinc-900 focus:border-[#e8473f] focus:outline-none"
                                placeholder="$0.0000"
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                      {selectedPackagingLevel.tabsEnabled && (
                        <tr className="border-t border-gray-100">
                          <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Tab Component</th>
                          <td className="border-r border-gray-100 p-1.5" colSpan={3}>
                            <PackagingItemPicker
                              items={packagingCostItems}
                              itemKind="tabs"
                              value={selectedPackagingLevel.tabTypeId || selectedPackagingLevel.tabTypeName || ""}
                              onSelect={item => updatePackagingLevel(selectedPackagingLevel.id, {
                                tabsEnabled: true,
                                tabTypeId: item.id,
                                tabTypeName: item.itemName,
                                tabCostSource: "database", tabCostPerUnit: item.landedCostEa,
                              })}
                            />
                          </td>
                          <th className="bg-zinc-50 px-3 py-2 text-left text-[0.58rem] font-semibold uppercase tracking-wide text-zinc-500">Tab PKG Costing</th>
                          <td className="p-1.5">
                            <CurrencyInput
                              type="dollar"
                              min={0}
                              value={selectedPackagingLevel.tabCostPerUnit}
                              onChange={value => updatePackagingLevel(selectedPackagingLevel.id, {
                                tabsEnabled: true,
                                tabCostSource: "manual", tabCostPerUnit: value,
                              })}
                              className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-right text-[0.65rem] font-semibold tabular-nums text-zinc-900 focus:border-[#e8473f] focus:outline-none"
                              placeholder="$0.0000"
                            />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </WorksheetTable>
                </div>
              )}
              </div>
            </section>

      {(() => {
        const TEST_TYPES = [
          "FSQ, Administration, and Testing Documents - Raw Material",
          "FSQ, Administration, and Testing Documents - Finished Goods",
          "Custom",
        ];
        const rows: TestingRow[] = formData.testingRows ?? [];

        const defaultSkus    = parseFloat(formData.numSkus || "1") || 1;



        const addRow = () => {
          const newRow: TestingRow = { id: String(uid()), testType: "", customTestName: "", cost: 0, numSkus: defaultSkus };
          setTestingRows([...rows, newRow]);
        };
        const removeRow = (id: string) => {
          setTestingRows(rows.filter(r => r.id !== id));
        };
        const updateRow = (id: string, patch: Partial<TestingRow>) => {
          setTestingRows(rows.map(r => r.id === id ? { ...r, ...patch } : r));
        };

        return (
          <section id="section-testing" aria-label="Testing" className="worksheet-subsection surface overflow-hidden bg-white">
            <CpoSubsectionHeader
              title="Testing"
              icon={ClipboardCheck}
              tone="violet"
              open={testingOpen}
              onToggle={() => setTestingOpen(o => !o)}
              action={<RequiredToggle sectionId="section-testing" />}
            />
            {testingOpen && !notRequired["section-testing"] && (true ? (
              <div className="overflow-x-auto p-4">
                <WorksheetTable className="mb-2 w-full min-w-[680px] table-fixed border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100">
                      <th className="text-left text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest pb-1.5 pr-3">Test Type</th>
                      <th className="text-right text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest pb-1.5 w-20"># Ingredients</th>
                      <th className="text-right text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest pb-1.5 w-[280px] pl-3">Cost / test</th>
                      <th className="w-6" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(row => {
                      const rowSkus = row.numSkus ?? defaultSkus;
                      return (
                        <tr key={row.id} className="border-b border-gray-50">
                          <td className="py-1.5 pr-3">
                            <div className="flex items-center gap-2">
                              <SelectInput
                                value={row.testType}
                                onChange={e => updateRow(row.id, { testType: e.target.value, customTestName: "" })}
                                className={`worksheet-select h-[34px] ${(`h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-950 transition focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10 ${row.testType === "Custom" ? "w-28 shrink-0" : "flex-1"}`)}`}
                              >
                                <option value="" disabled>â€” select test type â€”</option>
                                {TEST_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                              </SelectInput>
                              {row.testType === "Custom" && (
                                <TextInput
                                  type="text"
                                  value={row.customTestName}
                                  onChange={e => updateRow(row.id, { customTestName: e.target.value })}
                                  placeholder="Custom test name"
                                  className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-950 transition placeholder:text-zinc-400 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                                />
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 pl-3">
                            <CurrencyInput type="integer" value={rowSkus}
                              onChange={v => updateRow(row.id, { numSkus: v })}
                              className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-right text-xs transition focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10" />
                          </td>
                          <td className="w-[280px] py-1.5 pl-3">
<CostStatusField costId={`testing-${row.id}`} label={row.testType==='Custom'?row.customTestName||'Custom testing':row.testType}><div className="flex items-center justify-end">
                              <span className={prefixBadge}>$</span>
                              <CurrencyInput type="dollar" value={row.cost}
                                onChange={v => updateRow(row.id, { cost: v })}
                                className={inputWithPrefix + " w-24"} />
                            </div></CostStatusField>
                          </td>
                          <td className="py-1.5 pl-2">
                            <ActionButton type="button" tone="text" size="small" aria-label={`Remove test ${row.testType||'row'}`} onClick={()=>removeRow(row.id)} icon={<Trash2 size={13}/>} className="h-8 w-6 p-0"/>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </WorksheetTable>
                <ActionButton tone="dashed" type="button" onClick={addRow}
                  className="h-8 gap-1.5 text-xs">
                  <Plus size={11} strokeWidth={2.5} />Add Test
                </ActionButton>
                
              </div>
            ) : null)}
          </section>
        );
      })()}

      <section id="section-raw-materials" aria-label="Raw Material" className="worksheet-subsection surface overflow-hidden bg-white">
        <CpoSubsectionHeader title="Raw Material" icon={FlaskConical} tone="coral" open={rawMatOpen} onToggle={() => setRawMatOpen(o => !o)} action={<RequiredToggle sectionId="section-raw-materials" />} />

        {rawMatOpen && !notRequired["section-raw-materials"] && (
          <div className="p-4">
              {/* Raw Material Provider */}
              <div className="flex items-center gap-4 py-1.5 mb-3 border-b border-gray-200">
                {(["customer", "us"] as const).map(opt => (
                  <label key={opt} className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="rawMaterialProvider"
                      value={opt}
                      checked={(formData.rawMaterialProvider || "customer") === opt}
                      onChange={() => setFormField("rawMaterialProvider", opt)}
                      className="accent-primary size-3.5 accent-[#e8473f] w-3.5 h-3.5"
                    />
                    <span className="text-xs text-zinc-800">
                      {opt === "customer" ? "Customer provides raw material" : "We source raw material"}
                    </span>
                  </label>
                ))}
              </div>

              <ProjectAssortmentEditor />

              {/* Group 1 */}
              <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
                <span className="text-xs text-zinc-700">Overage Rate</span>
                <SymInput field="materialOverage" type="number" sym="%" formData={formData} setFormField={setFormField} />
              </div>

              <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
                <span className="text-xs text-zinc-700">Production Sample Rate</span>
                <SymInput field="productionSampleRate" type="number" sym="%" formData={formData} setFormField={setFormField} />
              </div>

              
              {/* Group 2 â€” disabled when customer provides material */}
              {(() => {
                const customerProvides = (formData.rawMaterialProvider || "customer") === "customer";
                const rawCostUnit = formData.rawMaterialCostUnit || "g";
                const isVolumeCost = RAW_MATERIAL_VOLUME_UNITS.has(rawCostUnit);
                const densityGPerMl = parseFloat(formData.rawMaterialDensityGPerMl || "1") || 1;
                const densityUnit = formData.rawMaterialDensityUnit || "g/mL";
                const densityUnitDefinition = DENSITY_UNITS.find(unit => unit.value === densityUnit) ?? DENSITY_UNITS[0];
                const displayDensity = densityGPerMl / densityUnitDefinition.toGPerMl;
                const rawCostFactor = (GRAMS_PER[rawCostUnit] || 1) * (isVolumeCost ? densityGPerMl : 1);
                const displayCost = (parseFloat(formData.costPerGram as string) || 0) * rawCostFactor;
                return (
                  <div className={customerProvides ? "opacity-40 pointer-events-none select-none" : ""}>
                    <div style={assortmentActive(formData.rawMaterialAssortment)?{display:"none"}:undefined} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5">
                      <span className="text-xs text-zinc-700">Cost / {rawCostUnit}</span>
<CostStatusField manual={(formData.rawMaterialProvider||"customer")==="us"} costId="raw-material" label="Raw product / ingredients">                      <div className="flex w-full  items-center">
                        <span className={prefixBadge}>$</span>
                        <CurrencyInput
                          type="dollar"
                          value={displayCost}
                          onChange={value => setFormField("costPerGram", String(value / rawCostFactor))}
                          placeholder="0.00"
                          className="h-9 min-w-0 flex-1 border border-x-0 border-zinc-200 bg-white px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                        />
                        <SelectInput
                          value={rawCostUnit}
                          onChange={event => setFormField("rawMaterialCostUnit", event.target.value)}
                          className="worksheet-select h-[34px] h-9 w-20 shrink-0 rounded-r-md border border-l-0 border-zinc-200 bg-zinc-50 px-1.5 text-[0.65rem] text-zinc-600 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                          aria-label="Raw material cost unit"
                        >
                          {RAW_MATERIAL_COST_UNITS.map(unit => <option key={unit} value={unit}>/{unit}</option>)}
                        </SelectInput>
                      </div></CostStatusField>
                    </div>
                    {!assortmentActive(formData.rawMaterialAssortment) && isVolumeCost && (
                      <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5">
                        <span className="text-xs text-zinc-700">Density</span>
                        <div className="flex w-full sm:w-52 items-center">
                          <CurrencyInput
                            type="rate"
                            value={displayDensity}
                            onChange={value => setFormField("rawMaterialDensityGPerMl", String(value * densityUnitDefinition.toGPerMl))}
                            placeholder="1.00"
                            className="h-9 min-w-0 flex-1 rounded-l-md border border-zinc-200 bg-white px-3 text-xs text-zinc-950 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                          />
                          <SelectInput
                            value={densityUnit}
                            onChange={event => setFormField("rawMaterialDensityUnit", event.target.value)}
                            className="worksheet-select h-[34px] h-9 w-24 shrink-0 rounded-r-md border border-l-0 border-zinc-200 bg-zinc-50 px-1.5 text-[0.62rem] text-zinc-600 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
                            aria-label="Raw material density unit"
                          >
                            {DENSITY_UNITS.map(unit => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
                          </SelectInput>
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5">
                      <span className="text-xs text-zinc-700">Leftover Inv. Cost</span>
                      <SymInput field="leftOverInventoryCost" type="number" sym="$" formData={formData} setFormField={setFormField} />
                    </div>
                    <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
                      <span className="text-xs text-zinc-700">Leftover Absorb</span>
                      <SymInput field="leftOverInventoryAbsorb" type="number" sym="%" formData={formData} setFormField={setFormField} />
                    </div>
                  </div>
                );
              })()}

              {/* Group 3 */}
              
          </div>
        )}
      </section>

      <section id="section-inventory-handling" aria-label="Inventory Handling" className="worksheet-subsection surface overflow-hidden bg-white">
        <CpoSubsectionHeader title="Inventory Handling" icon={Boxes} tone="blue" open={invHandlingOpen} onToggle={() => setInvHandlingOpen(o => !o)} action={<RequiredToggle sectionId="section-inventory-handling" />} />

        {invHandlingOpen && !notRequired["section-inventory-handling"] && (
          <div className="p-4">
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
              <span className="text-xs text-zinc-700">Total Required Qty</span>
              <div className="w-full sm:w-44 h-9 px-3 flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 text-xs font-semibold text-zinc-800 tabular-nums">
                <TextMorph>{fmtN(intakeUnits)}</TextMorph> units
              </div>
            </div>
            {/* Intake Pallet Weight */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
              <span className="text-xs text-zinc-700">Intake Pallet Weight</span>
              <div className="inline-flex flex min-w-0 items-center w-full sm:w-56">
                <TextInput
                  type="number"
                  aria-label="Intake pallet weight"
                  min="0"
                  step="any"
                  value={(formData as any).intakePalletWeightValue ?? ""}
                  onChange={e => setFormField("intakePalletWeightValue" as keyof typeof formData, e.target.value)}
                  placeholder="1200"
                  className="rounded-none h-9 w-0 min-w-0 flex-1 text-xs"
                />
                <SelectInput
                  aria-label="Intake pallet weight unit"
                  value={(formData as any).intakePalletWeightUom ?? "lbs"}
                  onChange={e => {
                    const nextUnit = e.target.value;
                    // Preserve the same physical capacity and existing pallet-count basis.
                    const converted = intakePalletWtRaw * (WEIGHT_TO_LBS[intakePalletWtUom] ?? 1) / (WEIGHT_TO_LBS[nextUnit] ?? 1);
                    setFormField("intakePalletWeightValue", String(converted));
                    setFormField("intakePalletWeightUom", nextUnit);
                  }}
                  className="worksheet-select h-[34px] rounded-none h-9 w-20 min-w-20 shrink-0 text-xs"
                >
                  {["lbs", "kg", "g", "oz", "t"].map(u => <option key={u} value={u}>{u}</option>)}
                </SelectInput>
              </div>
            </div>

            {/* # Intake Pallets â€” auto-calculated default, still editable, with collapsible calc table */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
              <span className="text-xs text-zinc-700"># Intake Pallets</span>
              <div className="flex items-center gap-2">
                <SymInput
                  field="numIntakePallets"
                  type="number"
                  sym=""
                  formData={formData}
                  setFormField={setFormField}
                />
                <button
                  type="button"
                  onClick={() => setPalletCalcOpen(o => !o)}
                  className="flex items-center gap-1 text-[0.65rem] font-medium text-zinc-600 hover:text-[#e8473f] transition-colors shrink-0"
                >
                  {palletCalcOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  How is this calculated?
                </button>
              </div>
            </div>
            {palletCalcOpen && (
              <div className="ml-50 mb-2 border border-gray-200 rounded-md overflow-hidden max-w-sm">
                {/* Formula header */}
                <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 text-[0.62rem] text-zinc-600 font-mono">
                  âŒˆ Raw Material (lbs) Ã· Pallet Weight (lbs) âŒ‰
                </div>
                <WorksheetTable className="w-full text-[0.7rem]">
                  <tbody>
                    <tr className="border-b border-gray-100">
                      <td className="px-2.5 py-1.5 text-zinc-600 font-mono text-[0.6rem]">Raw Material (lbs)</td>
                      <td className="px-2.5 py-1.5 text-right text-zinc-900 font-medium tabular-nums"><TextMorph>{fmtN(intakeReqLbs)}</TextMorph> lbs</td>
                    </tr>
                    <tr className="border-b border-gray-100 bg-gray-50/60">
                      <td className="px-2.5 py-1.5 text-zinc-600 font-mono text-[0.6rem]">Ã· Pallet Weight (lbs)</td>
                      <td className="px-2.5 py-1.5 text-right text-zinc-900 font-medium tabular-nums"><TextMorph>{fmtN(intakePalletWtLbs)}</TextMorph> lbs</td>
                    </tr>
                    <tr className="border-b border-gray-100 bg-amber-50/40">
                      <td className="px-2.5 py-1.5 text-zinc-600 font-mono text-[0.6rem]">= <TextMorph>{intakePalletWtLbs > 0 ? `${fmtN(intakeReqLbs)} Ã· ${fmtN(intakePalletWtLbs)}` : "â€”"}</TextMorph></td>
                      <td className="px-2.5 py-1.5 text-right text-zinc-700 tabular-nums"><TextMorph>{intakePalletWtLbs > 0 ? (intakeReqLbs / intakePalletWtLbs).toFixed(2) : "â€”"}</TextMorph></td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1.5 text-zinc-800 font-semibold">âŒˆ result âŒ‰ = # Pallets</td>
                      <td className="px-2.5 py-1.5 text-right text-zinc-950 font-bold tabular-nums"><TextMorph>{autoIntakePallets > 0 ? fmtN(autoIntakePallets) : "â€”"}</TextMorph></td>
                    </tr>
                  </tbody>
                </WorksheetTable>
              </div>
            )}

            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-5 py-1.5 mb-3 border-b border-gray-200">
              <span className="text-xs text-zinc-700">Inventory Handling Fee</span>
              <CostStatusField costId="inventory-handling" label="Inbound inventory handling"><SymInput field="inventoryHandlingFee" type="number" sym="$" formData={formData} setFormField={setFormField} /></CostStatusField>
            </div>
            
          </div>
        )}
      </section>

            {/* PPU Denominator */}
            <section aria-label="Pricing and Samples" className="worksheet-subsection surface overflow-hidden bg-white">
            <CpoSubsectionHeader title="Pricing and Samples" icon={FlaskConical} tone="violet" />
            <div className="divide-y divide-zinc-100 px-4 py-2">
            <div className="grid grid-cols-[180px_1fr] items-center gap-5 py-1.5">
              <span className="text-xs text-zinc-700">PPU Denominator</span>
              <div className="flex items-center gap-2">
                <div className="w-40">
                  {manualPpuDenominator ? (
                    <CurrencyInput
                      type="integer"
                      value={parseFloat(formData.ppuDenominator) || 0}
                      onChange={v => setFormField("ppuDenominator", String(v))}
                      className={cpoInput}
                    />
                  ) : (
                    <TextInput
                      type="text"
                      readOnly
                      value={firstLvlQtyForSeed > 0 ? Math.round(firstLvlQtyForSeed).toLocaleString("en-US") : ""}
                      className={`${cpoInput} ${cpoAutoReadout} cursor-default`}
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextManual = !manualPpuDenominator;
                    setManualPpuDenominator(nextManual);
                    if (!nextManual) setFormField("manufacturingMoqApplyToPpu" as keyof ProjectFormData, "false");
                  }}
                  className={`h-8 px-2.5 rounded-md border text-[0.65rem] font-semibold transition-colors ${
                    manualPpuDenominator
                      ? "border-red-200 bg-red-50 text-[#cf3f38] hover:bg-red-100/60"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {manualPpuDenominator ? "Use Auto" : "Use Manual"}
                </button>
              </div>
            </div>

            {SAMPLE_REQUIREMENTS.map(({ field, label }) => {
              const isFsq = field === "fsqRetainedSamples";
              const percentageMode = isFsq && formData.fsqRetainedSamplesMethod === "percentage";
              const qtyField = `${field}Qty` as keyof ProjectFormData;
              const uomField = `${field}Uom` as keyof ProjectFormData;
              return (
                <div key={field} className="grid grid-cols-[180px_1fr] items-center gap-5 py-1.5 border-t border-gray-100 first:border-t-0">
                  <span className="text-xs text-zinc-700">{label}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {isFsq && (
                      <div className="flex h-9 overflow-hidden rounded-md border border-gray-200 bg-white">
                        {(["fixed", "percentage"] as const).map(method => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setFormField("fsqRetainedSamplesMethod", method)}
                            className={`px-2.5 text-[0.62rem] font-semibold ${formData.fsqRetainedSamplesMethod === method || (method === "fixed" && !formData.fsqRetainedSamplesMethod) ? "bg-zinc-200 text-zinc-900" : "text-zinc-600 hover:bg-gray-50"}`}
                          >
                            {method === "fixed" ? "Fixed Qty" : "% Policy"}
                          </button>
                        ))}
                      </div>
                    )}
                    {percentageMode ? (
                      <>
                        <label className="field-control-group flex h-9 items-center overflow-hidden rounded-md border border-zinc-200 bg-white">
                          <TextInput type="number" min="0" value={formData.fsqRetainedSamplesPercentage ?? ""} onChange={e => setFormField("fsqRetainedSamplesPercentage", e.target.value)} className="h-full w-16 bg-transparent px-2 text-right text-xs focus:outline-none" />
                          <span className="px-2 text-[0.62rem] text-zinc-600">%</span>
                        </label>
                        <label className="flex items-center gap-1 text-[0.62rem] text-zinc-500">Min <TextInput type="number" min="0" value={formData.fsqRetainedSamplesMin ?? ""} onChange={e => setFormField("fsqRetainedSamplesMin", e.target.value)} className="h-9 w-20 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-900 focus:border-[#e8473f] focus:outline-none" /> units</label>
                        <label className="flex items-center gap-1 text-[0.62rem] text-zinc-500">Max <TextInput type="number" min="0" value={formData.fsqRetainedSamplesMax ?? ""} onChange={e => setFormField("fsqRetainedSamplesMax", e.target.value)} className="h-9 w-20 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-900 focus:border-[#e8473f] focus:outline-none" /> units</label>
                      </>
                    ) : (
                      <div className="field-control-group flex h-9 w-56 overflow-hidden rounded-md border border-zinc-200 bg-white">
                        <TextInput type="number" min="0" value={String(formData[qtyField] ?? "")} onChange={e => setFormField(qtyField, e.target.value)} className="h-full min-w-0 flex-1 bg-transparent px-3 text-xs text-zinc-950 focus:outline-none" placeholder="0" />
                        <SelectInput value={String(formData[uomField] || (field === "mockCases" ? "cases" : "units"))} onChange={e => setFormField(uomField, e.target.value)} className="worksheet-select h-[34px] h-full w-24 border-l border-zinc-200 bg-zinc-50 px-2 text-[0.62rem] font-medium text-zinc-700 focus:outline-none">
                          {SAMPLE_REQUIREMENT_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                        </SelectInput>
                      </div>
                    )}
                    <span className="text-[0.62rem] font-medium tabular-nums text-zinc-500">
                      <TextMorph>{sampleGramsByField[field] > 0 ? `${sampleGramsByField[field].toLocaleString("en-US", { maximumFractionDigits: 2 })} g` : "0 g"}</TextMorph>
                    </span>
                  </div>
                </div>
              );
            })}

            </div>
            </section>

          </div>{/* end inputs divide-y */}
        </div>
      )}
      </div>{/* end CPO card */}

      {/* CPO outputs panel */}
      
      </div>{/* end section-row CPO */}

      {/* â”€â”€ Manufacturing MOQ Conversion â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {false && (
      <div className={sectionRow}>
      <div id="section-manufacturing-moq" className={card}>
        <div className="px-5 pt-4 pb-1">
          <SectionHeader title="Manufacturing MOQ Conversion" open={mfgMoqOpen} onToggle={() => setMfgMoqOpen(o => !o)} sectionId="section-manufacturing-moq" />
        </div>
        {mfgMoqOpen && !notRequired["section-manufacturing-moq"] && (
          <div className="px-5 pb-5">
            <div className="divide-y divide-gray-100">
              <div className="grid grid-cols-[180px_1fr] items-center gap-5 py-1.5">
                <span className="text-xs text-zinc-700">Manufacturer MOQ</span>
                <div className="flex items-center w-full sm:w-64">
                  <CurrencyInput
                    type="rate"
                    value={manufacturerQty}
                    onChange={v => setFormField("manufacturingMoqQty" as keyof ProjectFormData, String(v))}
                    className="h-9 flex-1 min-w-0 px-3 border border-amber-200 border-r-0 text-xs text-zinc-950 bg-amber-50/50 focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20 focus:border-[#e8473f] transition rounded-l-md"
                  />
                  <SelectInput
                    value={manufacturerUom}
                    onChange={e => setFormField("manufacturingMoqUom" as keyof ProjectFormData, e.target.value)}
                    className="worksheet-select h-[34px] text-[0.6rem] font-medium text-zinc-600 border border-amber-200 h-9 px-1.5 bg-amber-50/50 shrink-0 rounded-r-md focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20 focus:border-[#e8473f] transition cursor-pointer"
                  >
                    {MANUFACTURING_MOQ_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </SelectInput>
                </div>
              </div>

              <div className="grid grid-cols-[180px_1fr] items-center gap-5 py-1.5">
                <span className="text-xs text-zinc-700">Net Fill Weight</span>
                <div className="flex items-center w-40">
                  <CurrencyInput
                    type="rate"
                    value={finishedNetFillG}
                    onChange={v => setFormField("manufacturingMoqNetFillG" as keyof ProjectFormData, String(v))}
                    className={inputWithSuffix}
                  />
                  <span className={suffixBadge}>g</span>
                </div>
              </div>

              <div className="grid grid-cols-[180px_1fr] items-center gap-5 py-1.5">
                <span className="text-xs text-zinc-700">Reserve / Yield</span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center w-32">
                    <CurrencyInput
                      type="percent"
                      value={reservePct}
                      onChange={v => setFormField("manufacturingMoqReservePct" as keyof ProjectFormData, String(v))}
                      className={inputWithSuffix}
                    />
                    <span className={suffixBadge}>%</span>
                  </div>
                  <div className="flex items-center w-36">
                    <CurrencyInput
                      type="integer"
                      value={reserveUnits}
                      onChange={v => setFormField("manufacturingMoqReserveUnits" as keyof ProjectFormData, String(v))}
                      className={inputWithSuffix}
                    />
                    <span className={suffixBadge}>units</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-[180px_1fr] items-center gap-5 py-1.5">
                <span className="text-xs text-zinc-700">Rounding</span>
                <div className="flex items-center gap-2">
                  <SelectInput
                    value={roundingMode}
                    onChange={e => setFormField("manufacturingMoqRoundingMode" as keyof ProjectFormData, e.target.value)}
                    className="worksheet-select h-[34px] h-9 px-2 border border-amber-200 text-xs text-zinc-800 bg-amber-50/50 focus:outline-none focus:ring-2 focus:ring-[#e8473f]/20 focus:border-[#e8473f] transition rounded-md cursor-pointer"
                  >
                    <option value="down">Down</option>
                    <option value="nearest">Nearest</option>
                    <option value="up">Up</option>
                  </SelectInput>
                  <div className="flex items-center w-36">
                    <CurrencyInput
                      type="integer"
                      value={roundingIncrement}
                      onChange={v => setFormField("manufacturingMoqRoundingIncrement" as keyof ProjectFormData, String(v))}
                      className={inputWithSuffix}
                    />
                    <span className={suffixBadge}>units</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 py-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyMfgMoqToPpu}
                    onChange={e => {
                      const checked = e.target.checked;
                      setFormField("manufacturingMoqApplyToPpu" as keyof ProjectFormData, checked ? "true" : "false");
                      if (checked) setManualPpuDenominator(true);
                    }}
                    className="accent-primary rounded-sm size-3.5 accent-[#e8473f] w-3.5 h-3.5"
                  />
                  <span className="text-xs text-zinc-800">Use for PPU Denominator</span>
                </label>
                <button
                  type="button"
                  onClick={applyManufacturingMoq}
                  disabled={recommendedCustomerMoq <= 0}
                  className="h-8 px-3 text-[0.65rem] font-semibold text-[#e8473f] border border-[#e8473f]/40 rounded-md hover:bg-red-50 hover:border-[#e8473f]/70 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                >
                  Apply MOQ
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      
      </div>
      )}

      {/* â”€â”€ Raw Material â”€â”€ */}


      {/* â”€â”€ Inventory Handling â”€â”€ */}


      {/* â”€â”€ Testing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}


      {null /* Blending section removed */}

    </div>

    {packagingDbOpen && (
      <PackagingCostDatabaseModal
        items={packagingCostItems}
        setItems={setPackagingCostItems}
        audit={packagingCostAudit}
        setAudit={setPackagingCostAudit}
        onClose={() => setPackagingDbOpen(false)}
      />
    )}
    </>
  );
}

// â”€â”€ MoqSection â€” standalone, rendered last in Home after Palletization â”€â”€â”€â”€â”€â”€â”€â”€
export function MoqSection({
  moqRows,
  setMoqRows,
  formData,
  packagingLevels,
  moqPpuInputs: _moqPpuInputs,
  setMoqPpuInputs: _setMoqPpuInputs,
  moqMargins: _moqMargins,
  setMoqMargins: _setMoqMargins,
  moqLastEdited: _moqLastEdited,
  setMoqLastEdited: _setMoqLastEdited,
}: {
  moqRows:        MoqRow[];
  setMoqRows:     React.Dispatch<React.SetStateAction<MoqRow[]>>;
  formData:       ProjectFormData;
  packagingLevels: PackagingLevel[];
  moqPpuInputs:   Record<number, string>;
  setMoqPpuInputs: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  moqMargins:     Record<number, string>;
  setMoqMargins:  React.Dispatch<React.SetStateAction<Record<number, string>>>;
  moqLastEdited:  Record<number, "margin" | "ppu">;
  setMoqLastEdited: React.Dispatch<React.SetStateAction<Record<number, "margin" | "ppu">>>;
}) {
  const [moqOpen,         setMoqOpen]         = useState(true);
  const [palletToolRowId, setPalletToolRowId] = useState<number | null>(null);
  const [fillRateRowId,   setFillRateRowId]   = useState<number | null>(null);
  const { moqErrors, effectiveColumns, allMoqResults, perMoqSummaryRows, whatIfPpus } = useProject();
  const { notRequired } = useSectionRequired();

  // Derive case pack suggestion from the first packaging level with a perOuter set
  const suggestedCasePack = (() => {
    const inner = packagingLevels.find(l => l.perOuter > 0 && l.packagingLevel !== "Individual Units" && l.packagingLevel !== "Final Kit Units");
    const master = packagingLevels.find(l => l.packagingLevel === "Shipper / Outer" || l.packagingLevel === "Master" || (l !== inner && l.perOuter > 0 && inner && packagingLevels.indexOf(l) > packagingLevels.indexOf(inner)));
    return { unitsPerInner: inner?.perOuter ?? 0, innersPerMaster: master?.perOuter ?? 0 };
  })();

  // Auto-seed first row from ppuDenominator when rows are empty and section is required
  useEffect(() => {
    if (notRequired["section-moq"]) return;
    if (moqRows.length === 0) {
      const denom = parseFloat(formData.ppuDenominator) || 0;
      const row = emptyMoqRow();
      if (denom > 0) {
        row.individualUnits = String(denom);
        row.moq = String(denom);
      }
      if (suggestedCasePack.unitsPerInner > 0) row.unitsPerInner = String(suggestedCasePack.unitsPerInner);
      if (suggestedCasePack.innersPerMaster > 0) row.innersPerMaster = String(suggestedCasePack.innersPerMaster);
      setMoqRows([row]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notRequired["section-moq"]]);

  const addRowBtn = "flex items-center gap-1 text-[0.6rem] font-semibold text-[#e8473f] hover:text-[#c73d36] uppercase tracking-wider transition-colors";
  const inp = "h-8 w-full px-2 border border-amber-200 text-xs text-zinc-950 placeholder:text-zinc-500 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 focus:border-[#e8473f] transition rounded-md";
  const inpRo = "h-8 w-full px-2 border border-amber-200 text-xs font-semibold text-zinc-800 bg-amber-50/70 rounded-md select-none tabular-nums";
  const colHead = "text-[0.6rem] font-semibold text-zinc-600 uppercase tracking-widest";

  const removeMoqRow = (id: number) => setMoqRows(prev => prev.filter(r => r.id !== id));
  const updateMoqRow = (id: number, field: keyof MoqRow, value: string) =>
    setMoqRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));

  const addMoqRow = () => {
    const row = emptyMoqRow();
    if (suggestedCasePack.unitsPerInner > 0) row.unitsPerInner = String(suggestedCasePack.unitsPerInner);
    if (suggestedCasePack.innersPerMaster > 0) row.innersPerMaster = String(suggestedCasePack.innersPerMaster);
    setMoqRows(prev => [...prev, row]);
  };


  const fmtCurrency = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });

  return (
    <div className="mx-4 md:mx-6 mb-4 max-w-4xl">
      <div id="section-moq" className="border border-gray-200 rounded-xl overflow-hidden">

        {/* Header */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-3 border-b border-gray-100">
          <button type="button" onClick={() => setMoqOpen(o => !o)}
            className="flex items-center gap-1.5 group">
            <span className="text-sm font-bold text-zinc-950 group-hover:text-[#e8473f] transition-colors">MOQ + Case Pack Configuration</span>
            {moqOpen && !notRequired["section-moq"]
              ? <ChevronUp size={13} className="text-zinc-500 group-hover:text-[#e8473f] transition-colors shrink-0" />
              : <ChevronDown size={13} className="text-zinc-500 group-hover:text-[#e8473f] transition-colors shrink-0" />}
          </button>
          <div className="ml-auto flex items-center gap-2 shrink-0">
            {moqOpen && !notRequired["section-moq"] && (
              <button type="button" onClick={addMoqRow} className={addRowBtn}>
                <Plus size={10} strokeWidth={2.5} />Add MOQ Option
              </button>
            )}
            <RequiredToggle sectionId="section-moq" />
          </div>
        </div>

        {moqOpen && !notRequired["section-moq"] && (
          <div className="px-4 py-4">
            {/* Column headers */}
            <div className="grid gap-2 pb-2 border-b border-gray-100 mb-3" style={{ gridTemplateColumns: "1fr 1.4fr 1fr 1fr 1.1fr auto" }}>
              {["MOQ Units", "Case Pack Config", "PPU", "Margin %", "Revenue", ""].map(h => (
                <span key={h} className={colHead}>{h}</span>
              ))}
            </div>

            <div className="space-y-3">
              {moqRows.map((row, rowIndex) => {
                const qty       = parseFloat(row.individualUnits) || 0;
                const innerPack = parseFloat(row.unitsPerInner)   || 0;
                const masterPack = parseFloat(row.innersPerMaster) || 0;
                const innerCount = innerPack > 0 && qty > 0 ? Math.ceil(qty / innerPack) : 0;
                const masterCount = masterPack > 0 && innerCount > 0 ? Math.ceil(innerCount / masterPack) : 0;
                const rowErr    = moqErrors.find(e => e.rowId === row.id);
                const hasRateOverrides = row.fillRateOverrides &&
                  Object.values(row.fillRateOverrides).some(v => v !== "");

                const moqResult = allMoqResults.find(r => r.moqRow.id === row.id);
                const naturalPpu = moqResult?.ppu ?? 0;
                const naturalPpuCost = moqResult?.ppuCost ?? 0;

                // Effective PPU: use user's input if set; else fall back to natural PPU
                const ppuInputStr = whatIfPpus[row.id] ?? whatIfPpus[0] ?? "";

                // Display values
                const displayPpu: string = ppuInputStr !== "" ? ppuInputStr : naturalPpu > 0 ? naturalPpu.toFixed(4) : "";
                const marginInputStr = displayPpu && moqResult && Number(displayPpu) > 0 ? String((1 - moqResult.ppuCost / Number(displayPpu)) * 100) : "";
                const displayMargin: string = marginInputStr !== "" ? marginInputStr : moqResult ? moqResult.marginPct.toFixed(2) : "";

                const effectivePpu = ppuInputStr !== "" ? parseFloat(ppuInputStr) : naturalPpu;
                const revenue = effectivePpu > 0 && qty > 0 ? effectivePpu * qty : null;

                const moqSRows   = perMoqSummaryRows.get(row.id) ?? [];
                const palletSRow = moqSRows.find(r => r.label === "Pallets & Fees");
                const outFee     = parseFloat(formData.outboundFee) || 0;
                const autoPallets = (palletSRow && outFee > 0) ? Math.round(palletSRow.ourCosts / outFee) : null;

                const GRAMS_PER_DISP = GRAMS_PER;
                const unitWeightG = (parseFloat(formData.unitWeight) || 0) * (GRAMS_PER_DISP[formData.unitWeightUnit ?? "g"] ?? 1);
                const derivedCostPerGram = assortmentActive(formData.rawMaterialAssortment) ? standardAssortment(formData,packagingLevels,undefined,qty).effectiveRate : (moqResult && qty > 0 && unitWeightG > 0)
                  ? moqResult.totalOurCost / (qty * unitWeightG) : null;

                const isFirst = rowIndex === 0;

                return (
                  <div key={row.id} className={`rounded-lg border ${isFirst ? "border-amber-300 bg-amber-50/30" : "border-gray-200 bg-white"}`}>
                    {/* Row label */}
                    <div className="px-3 pt-2 pb-1 flex items-center gap-2">
                      <span className={`text-[0.55rem] font-bold uppercase tracking-widest ${isFirst ? "text-amber-600" : "text-zinc-600"}`}>
                        {isFirst ? "Base MOQ" : `MOQ Option ${rowIndex + 1}`}
                      </span>
                      {moqResult && naturalPpuCost > 0 && (
                        <span className="text-[0.55rem] text-zinc-600">
                          Cost PPU: <span className="font-semibold text-zinc-700"><TextMorph>{fmtCurrency(naturalPpuCost)}</TextMorph></span>
                        </span>
                      )}
                    </div>

                    {/* Main 5-column input row */}
                    <div className="px-3 pb-2 grid gap-2 items-center" style={{ gridTemplateColumns: "1fr 1.4fr 1fr 1fr 1.1fr auto" }}>

                      {/* MOQ Units */}
                      <CurrencyInput type="integer"
                        value={qty}
                        onChange={v => {
                          const s = String(v);
                          setMoqRows(prev => prev.map(r => r.id === row.id ? { ...r, individualUnits: s, moq: s } : r));
                        }}
                        placeholder="0" className={inp} />

                      {/* Case Pack Config â€” unitsPerInner / innersPerMaster stacked */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          <div className="flex items-center flex-1 min-w-0">
                            <span className="h-8 px-1.5 flex items-center border border-r-0 border-amber-200 bg-amber-50/60 text-[0.58rem] text-zinc-600 rounded-l-md shrink-0 select-none whitespace-nowrap">/inn</span>
                            <CurrencyInput type="integer"
                              value={innerPack}
                              onChange={v => updateMoqRow(row.id, "unitsPerInner", String(v))}
                              placeholder={suggestedCasePack.unitsPerInner > 0 ? String(suggestedCasePack.unitsPerInner) : "0"}
                              className={`h-8 flex-1 min-w-0 px-2 border border-amber-200 border-l-0 text-xs text-zinc-950 placeholder:text-zinc-600 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 focus:border-[#e8473f] transition rounded-r-md ${rowErr?.unitsPerInner ? "border-red-400 bg-red-50" : ""}`} />
                          </div>
                          <span className="text-[0.6rem] text-zinc-600 shrink-0">Ã—</span>
                          <div className="flex items-center flex-1 min-w-0">
                            <span className="h-8 px-1.5 flex items-center border border-r-0 border-amber-200 bg-amber-50/60 text-[0.58rem] text-zinc-600 rounded-l-md shrink-0 select-none whitespace-nowrap">/mst</span>
                            <CurrencyInput type="integer"
                              value={masterPack}
                              onChange={v => updateMoqRow(row.id, "innersPerMaster", String(v))}
                              placeholder={suggestedCasePack.innersPerMaster > 0 ? String(suggestedCasePack.innersPerMaster) : "0"}
                              className={`h-8 flex-1 min-w-0 px-2 border border-amber-200 border-l-0 text-xs text-zinc-950 placeholder:text-zinc-600 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 focus:border-[#e8473f] transition rounded-r-md ${rowErr?.innersPerMaster ? "border-red-400 bg-red-50" : ""}`} />
                          </div>
                        </div>
                        {(innerCount > 0 || masterCount > 0) && (
                          <p className="text-[0.58rem] text-zinc-600 leading-tight">
                            {innerCount > 0 && <>{innerCount} inners{masterCount > 0 ? ` Â· ${masterCount} masters` : ""}</>}
                          </p>
                        )}
                        {rowErr?.unitsPerInner   && <p className="text-[0.58rem] text-red-500">{rowErr.unitsPerInner}</p>}
                        {rowErr?.innersPerMaster && <p className="text-[0.58rem] text-red-500">{rowErr.innersPerMaster}</p>}
                      </div>

                      {/* PPU â€” editable, 2-way with margin */}
                      <div className="flex items-center">
                        <span className="h-8 px-2 flex items-center border border-r-0 border-amber-200 bg-amber-50/60 text-[0.65rem] text-zinc-600 rounded-l-md shrink-0 select-none">$</span>
                        <TextInput
                          type="number" step="0.0001" min={0}
                          value={displayPpu}
                          readOnly aria-label="Sell PPU (set in Price Adjustment)"
                          placeholder={naturalPpu > 0 ? naturalPpu.toFixed(4) : "0.0000"}
                          className="h-8 flex-1 min-w-0 px-2 border border-amber-200 border-l-0 text-xs text-zinc-950 placeholder:text-zinc-500 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 focus:border-[#e8473f] transition rounded-r-md tabular-nums"
                        />
                      </div>

                      {/* Margin % â€” editable, 2-way with PPU */}
                      <div className="flex items-center">
                        <TextInput
                          type="number" step="0.01" min={0} max={99.99}
                          value={displayMargin}
                          readOnly aria-label="Margin from Price Adjustment"
                          placeholder={moqResult ? moqResult.marginPct.toFixed(2) : "0.00"}
                          className="h-8 flex-1 min-w-0 px-2 border border-amber-200 border-r-0 text-xs text-zinc-950 placeholder:text-zinc-500 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 focus:border-[#e8473f] transition rounded-l-md tabular-nums"
                        />
                        <span className="h-8 px-2 flex items-center border border-l-0 border-amber-200 bg-amber-50/60 text-[0.65rem] text-zinc-600 rounded-r-md shrink-0 select-none">%</span>
                      </div>

                      {/* Revenue â€” read-only */}
                      <div className={inpRo + " flex items-center justify-end"}>
                        {revenue != null ? (
                          <span className="text-[#e8473f]"><TextMorph>{fmtCurrency(revenue)}</TextMorph></span>
                        ) : (
                          <span className="text-zinc-500 font-normal text-[0.65rem]">â€”</span>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => setPalletToolRowId(row.id)}
                          title="Pallet calculator"
                          className="text-zinc-500 hover:text-amber-500 transition-colors p-0.5">
                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                            <rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5"/>
                            <text x="8" y="11" textAnchor="middle" fontSize="8" fontWeight="bold">ðŸ§®</text>
                          </svg>
                        </button>
                        <button type="button" onClick={() => setFillRateRowId(row.id)}
                          title={hasRateOverrides ? "Custom fill rates active" : "Fill rate overrides"}
                          className={`transition-colors p-0.5 ${hasRateOverrides ? "text-[#e8473f]" : "text-zinc-500 hover:text-[#e8473f]"}`}>
                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                            <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5"/>
                            <circle cx="8" cy="8" r="2" fill="currentColor"/>
                            <line x1="8" y1="1" x2="8" y2="4" stroke="currentColor" strokeWidth="1.5"/>
                            <line x1="8" y1="12" x2="8" y2="15" stroke="currentColor" strokeWidth="1.5"/>
                            <line x1="1" y1="8" x2="4" y2="8" stroke="currentColor" strokeWidth="1.5"/>
                            <line x1="12" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1.5"/>
                          </svg>
                        </button>
                        {moqRows.length > 1 && (
                          <button type="button" onClick={() => removeMoqRow(row.id)}
                            className="text-zinc-500 hover:text-red-400 transition-colors p-0.5"><Trash2 size={12} /></button>
                        )}
                      </div>
                    </div>

                    {/* Secondary row â€” cost/gram override + pallet override */}
                    <div className="px-3 pb-2.5 flex items-center gap-4 border-t border-gray-100/60 pt-1.5">
                      <span className="text-[0.55rem] text-zinc-600 uppercase tracking-widest shrink-0">Overrides</span>
                      {/* Pallets */}
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-[0.6rem] text-zinc-600 shrink-0">Pallets:</span>
                        <TextInput type="text" inputMode="numeric"
                          value={row.pallets ?? ""}
                          onChange={e => updateMoqRow(row.id, "pallets", e.target.value)}
                          placeholder={autoPallets !== null ? String(autoPallets) : "auto"}
                          className="h-6 w-16 px-1.5 border border-amber-200 text-[0.7rem] text-zinc-950 placeholder:text-zinc-600 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 transition rounded-md" />
                        {hasRateOverrides && <span className="text-[0.58rem] text-[#e8473f] font-medium shrink-0">âš™ custom rates</span>}
                      </div>
                      {/* Cost/gram */}
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-[0.6rem] text-zinc-600 shrink-0">Raw material override ($/g):</span>
                        <TextInput type="text" inputMode="decimal"
                          aria-label="MOQ raw material cost override per gram" value={row.costPerGram ?? ""}
                          onChange={e => updateMoqRow(row.id, "costPerGram", e.target.value)}
                          placeholder={derivedCostPerGram !== null ? derivedCostPerGram.toFixed(4) : "0.0000"}
                          className="h-6 w-24 px-1.5 border border-amber-200 text-[0.7rem] text-zinc-950 placeholder:text-zinc-600 bg-amber-50/70 focus:outline-none focus:ring-1 focus:ring-[#e8473f]/30 transition rounded-md font-mono" />
                        {row.costPerGram !== undefined && row.costPerGram !== "" && (
                          <button type="button" onClick={() => updateMoqRow(row.id, "costPerGram", "")}
                            title="Reset to derived" className="text-[0.6rem] text-zinc-500 hover:text-[#e8473f] transition-colors">â†º</button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {palletToolRowId !== null && (() => {
          const row = moqRows.find(r => r.id === palletToolRowId);
          return row ? (
            <PalletToolPopover row={row} formData={formData} columns={effectiveColumns}
              onUse={pallets => { updateMoqRow(row.id, "pallets", String(pallets)); setPalletToolRowId(null); }}
              onClose={() => setPalletToolRowId(null)} />
          ) : null;
        })()}

        {fillRateRowId !== null && (() => {
          const row = moqRows.find(r => r.id === fillRateRowId);
          return row ? (
            <FillRateOverridePopover row={row} columns={effectiveColumns}
              onSave={overrides => {
                setMoqRows(prev => prev.map(r => r.id === row.id ? { ...r, fillRateOverrides: overrides } : r));
                setFillRateRowId(null);
              }}
              onClose={() => setFillRateRowId(null)} />
          ) : null;
        })()}

      </div>
    </div>
  );
}
