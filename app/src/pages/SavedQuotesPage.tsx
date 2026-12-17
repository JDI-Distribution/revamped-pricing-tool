import SearchCombobox from '@/components/design-system/SearchCombobox';
import Dialog from '@/components/design-system/Dialog';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuCheckboxItem,DropdownMenuGroup} from '@/components/ui/dropdown-menu';
import {Button} from '@/components/ui/button';
import {Columns3} from 'lucide-react';
import {useUnsavedChanges} from "@/lib/UnsavedChanges";
import SavedQuoteCompanySidebar from "@/components/quote/SavedQuoteCompanySidebar";
import SavedQuoteSearchBox from "@/components/quote/SavedQuoteSearchBox";
import {matchesSavedQuoteSearch,savedQuoteSearchText} from "@/lib/savedQuoteSearch";
import {SelectInput} from "@/components/design-system/controls";
import {ActionButton} from "@/components/design-system/controls";
import {WorksheetTable,TextInput} from "@/components/design-system/controls";
import {readSavedQuotes} from "@/lib/quoteReads";
import {fetchApi} from "@/lib/readCache";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Check, ChevronDown, ChevronRight, Copy, History, Link2, MoreVertical, Pencil, RefreshCw, Trash2, X } from "lucide-react";
import Navbar from "@/components/navbar/Navbar";
import { useProject } from "@/lib/ProjectContext";
import { AdditionalFeeRow, CoPackingProcess, CoPackingState, Column, MoqRow, PackagingLevel, ProjectFormData, ProjectType } from "@/lib/types";
import { BrandId, CustomerInfo } from "@/lib/generateQuotePDF";
import { computeDetailSections } from "@/lib/calculations";
import { buildSavedQuoteUrl } from "@/lib/quoteShareLinks";
import { apiUrl } from "@/lib/api";
import { bulkSummary, type BulkWorksheet } from "@/lib/bulkPricing";

const BASE = apiUrl("/quotes");
const CRM_STATUS_BASE = apiUrl("/crm/quote-status");

interface QuoteListItem {
  id: string;
  quote_name: string;
  created_at: string;
  modified_at: string;
  quote_data_error?:string;
}

interface QuoteDetail {
  kind?: "bulk";
  bulkWorksheet?: BulkWorksheet;
  moqRows: MoqRow[];
  columns: Column[];
  formData: ProjectFormData;
  customer?: CustomerInfo;
  selectedBrand?: BrandId;
  crmAccountId?: string;
  crmDealId?: string;
  crmDealName?: string;
  crmContactId?: string;
  crmQuoteId?: string;
  crmQuoteNumber?: string;
  archivedFromCrm?: boolean;
  archivedCrmQuoteId?: string;
  archivedCrmQuoteNumber?: string;
  archivedAt?: string;
  archivedReason?: string;
  customerApprovalStatus?: string;
  packagingLevels?: PackagingLevel[];
  projectType?: ProjectType;
  coPackingState?: CoPackingState;
  coPackingProcesses?: CoPackingProcess[];
  additionalFees?: AdditionalFeeRow[];
  quoteApproval?: {
    status?: string;
    decidedBy?: string;
    decidedByEmail?: string;
  };
  moqPpuInputs?: Record<number, string>;
  whatIfPpus?: Record<number, string>;
  createdBy?: string | { name?: string; email?: string };
  modifiedBy?: string | { name?: string; email?: string };
  savedBy?: string | { name?: string; email?: string };
  quoteAuditLog?: Array<{
    id?: string;
    action?: string;
    timestamp?: string;
    user?: string;
    crmQuoteNumber?: string;
    changes?: string[];
  }>;
}

type ToastState = { type: "success" | "error"; message: string } | null;
type SortMode = "" | "date-desc" | "date-asc" | "name-asc" | "name-desc" | "price-asc" | "price-desc";
type DateFilterMode = "" | "custom";
type ActionMenu = { id: string; name: string; x: number; y: number } | null;

type DisplayRow = {
  q: QuoteListItem;
  detail: QuoteDetail | undefined;
  company: string;
  searchText:string;
  contactName: string;
  companyName: string;
  salesRep: string;
  revenue: number | null;
  ppu: number | null;
  modifiedBy: string;
  status: string;
};

function fmtDate(iso: string) {
  try {
    const d = new Date(iso);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${m}/${day}/${d.getFullYear()}`;
  } catch {
    return iso;
  }
}

function fmtCurrency(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function parseAmount(value: unknown) {
  const n = Number(String(value ?? "").replace(/[$,%\s,]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function personName(value: unknown) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object") {
    const record = value as { name?: string; email?: string };
    return (record.name || record.email || "").trim();
  }
  return "";
}

function parseQuoteData(raw: unknown): QuoteDetail | null {
  try {
    const d = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!d?.moqRows || !d?.columns || !d?.formData) return null;
    return d as QuoteDetail;
  } catch {
    return null;
  }
}

function estimateRevenue(detail: QuoteDetail | null | undefined): number | null {
  if (!detail?.columns || !detail?.moqRows || !detail?.formData) return null;
  try {
    const { summaryRows } = computeDetailSections(detail.columns, detail.moqRows, detail.formData, detail.packagingLevels ?? []);
    const total = summaryRows.reduce((s, row) => s + row.customerPrice, 0);
    return total > 0 ? total : null;
  } catch {
    return null;
  }
}

function ppuDenominator(detail: QuoteDetail | null | undefined) {
  if (!detail) return 0;
  const firstMoq = detail.moqRows?.[0];
  return parseAmount(detail.formData?.ppuDenominator)
    || parseAmount(firstMoq?.individualUnits)
    || parseAmount(firstMoq?.moq);
}

function estimateAdjustedMetrics(detail: QuoteDetail | null | undefined, syncedRevenue: number | null | undefined) {
  if (detail?.kind === "bulk" && detail.bulkWorksheet) {
    const summary = bulkSummary(detail.bulkWorksheet);
    return { revenue: summary.valid ? summary.revenue : null, ppu: summary.valid && summary.quantity > 0 ? summary.revenue / summary.quantity : null };
  }
  const denominator = ppuDenominator(detail);
  const firstMoqId = detail?.moqRows?.[0]?.id ?? 0;
  const explicitPpu = parseAmount(detail?.whatIfPpus?.[firstMoqId] ?? detail?.whatIfPpus?.[0] ?? detail?.moqPpuInputs?.[firstMoqId] ?? detail?.moqPpuInputs?.[0]);
  const baseRevenue = syncedRevenue ?? estimateRevenue(detail);
  const revenue = explicitPpu > 0 && denominator > 0 ? explicitPpu * denominator : baseRevenue;
  const ppu = denominator > 0 && revenue !== null && revenue !== undefined ? revenue / denominator : explicitPpu > 0 ? explicitPpu : null;
  return { revenue: revenue ?? null, ppu };
}

function uniqueValues(values: string[]) {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function localDateBoundary(value: string, endOfDay = false) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return endOfDay
    ? new Date(year, month - 1, day + 1).getTime()
    : new Date(year, month - 1, day).getTime();
}

export default function SavedQuotesPage() {
  const navigate = useNavigate();
  const { loadQuoteState } = useProject();
  const {confirmLoss}=useUnsavedChanges();

  const [quotes, setQuotes] = useState<QuoteListItem[]>([]);
  const [details, setDetails] = useState<Record<string, QuoteDetail>>({});
  const [crmRevenue, setCrmRevenue] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(false);
  const fetching:Record<string,boolean>={};
  const [loadingQuote, setLoadingQuote] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cloning, setCloning] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<ToastState>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);
  const [collapsedCompanies, setCollapsedCompanies] = useState<Record<string, boolean>>({});
  const [actionMenu, setActionMenu] = useState<ActionMenu>(null);
  const [auditQuoteId, setAuditQuoteId] = useState<string | null>(null);

  const [ui]=useState(()=>{try{return JSON.parse(sessionStorage.getItem('jdi.saved-quotes.ui.v1')||'{}') as Record<string,unknown>;}catch{return {} as Record<string,unknown>;}});
  const [groupMode,setGroupMode]=useState<'flat'|'deal'|'company'>(ui.groupMode==='deal'||ui.groupMode==='company'?ui.groupMode:'flat');
  const [compareOpen,setCompareOpen]=useState(false);
  const [hiddenColumns,setHiddenColumns]=useState<string[]>(Array.isArray(ui.hiddenColumns)?ui.hiddenColumns.filter((v):v is string=>typeof v==='string'):['Contact Name','Date Created']);
  const columns=['Company Name','Contact Name','Date Created','Sales Rep','Last Modified By','Type / version','Linked deal','Internal approval','Customer approval','Quantity / basis','Sell PPU','Total price','Last modified'];
  const [companyFilter, setCompanyFilter] = useState(typeof ui.companyFilter==='string'?ui.companyFilter:'');
  const [quoteSearch,setQuoteSearch]=useState(typeof ui.quoteSearch==='string'?ui.quoteSearch:'');
  const [salesRepFilter, setSalesRepFilter] = useState(typeof ui.salesRepFilter==='string'?ui.salesRepFilter:'');
  const [stageFilter, setStageFilter] = useState(typeof ui.stageFilter==='string'?ui.stageFilter:'');
  const [sortMode, setSortMode] = useState<SortMode>(['date-desc','date-asc','name-asc','name-desc','price-asc','price-desc'].includes(String(ui.sortMode))?ui.sortMode as SortMode:'date-desc');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>(ui.dateFilterMode==='custom'?'custom':'');
  const [dateStart, setDateStart] = useState(typeof ui.dateStart==='string'?ui.dateStart:'');
  const [dateEnd, setDateEnd] = useState(typeof ui.dateEnd==='string'?ui.dateEnd:'');

  const deferredSearch=useDeferredValue(quoteSearch),scrollRestored=useRef(false);
  useEffect(()=>{try{sessionStorage.setItem('jdi.saved-quotes.ui.v1',JSON.stringify({groupMode,hiddenColumns,companyFilter,quoteSearch,salesRepFilter,stageFilter,sortMode,dateFilterMode,dateStart,dateEnd}));}catch{/* Browser storage may be unavailable. */}},[groupMode,hiddenColumns,companyFilter,quoteSearch,salesRepFilter,stageFilter,sortMode,dateFilterMode,dateStart,dateEnd]);
  useEffect(()=>{const remember=()=>{try{sessionStorage.setItem('jdi.saved-quotes.scroll',String(window.scrollY));}catch{/* UI-only preference. */}};window.addEventListener('scroll',remember,{passive:true});return()=>window.removeEventListener('scroll',remember);},[]);
  useEffect(()=>{if(loading||!quotes.length||scrollRestored.current)return;scrollRestored.current=true;const position=Number(sessionStorage.getItem('jdi.saved-quotes.scroll')||0);requestAnimationFrame(()=>window.scrollTo({top:position,behavior:'instant'}));},[loading,quotes.length]);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 3500);
  };

  const copyShareLink = async (id: string) => {
    const shareUrl = buildSavedQuoteUrl(id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("success", "Saved quote link copied");
    } catch {
      showToast("error", shareUrl);
    }
  };

  const syncCrmStatus = async (quote: QuoteListItem, detail: QuoteDetail) => {
    if (!detail.crmQuoteId || detail.archivedFromCrm) return;
    try {
      const res = await fetchApi(`${CRM_STATUS_BASE}?quoteId=${encodeURIComponent(detail.crmQuoteId)}`);
      if (res.status === 404) {
        const archived = {
          ...detail,
          archivedFromCrm: true,
          archivedCrmQuoteId: detail.crmQuoteId,
          archivedCrmQuoteNumber: detail.crmQuoteNumber,
          archivedAt: new Date().toISOString(),
          archivedReason: "CRM quote no longer exists",
          customerApprovalStatus: "Archived",
          crmQuoteId: "",
          crmQuoteNumber: detail.crmQuoteNumber ? `${detail.crmQuoteNumber} (archived)` : "",
        };
        setDetails((prev) => ({ ...prev, [quote.id]: archived }));
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      const nextStatus = String(data.customerApprovalStatus || "").trim();
      const nextRevenue = typeof data.revenue === "number" ? data.revenue : null;
      if (nextRevenue !== null) setCrmRevenue((prev) => ({ ...prev, [quote.id]: nextRevenue }));
      if (!nextStatus || nextStatus === detail.customerApprovalStatus) return;

      const synced = { ...detail, customerApprovalStatus: nextStatus };
      setDetails((prev) => ({ ...prev, [quote.id]: synced }));

    } catch {
      // CRM status is helpful metadata; don't block the saved quotes page if CRM is unavailable.
    }
  };

  const fetchList = async (force=false,refreshCrm=false) => {
    setLoading(true);
    try {
      const records=await readSavedQuotes(force);
      const sorted=records.sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
      const next:Record<string,QuoteDetail>={};
      for(const record of sorted){const detail=parseQuoteData(record.quote_data);if(detail)next[record.id]=detail;}
      setQuotes(sorted);setDetails(next);setSelected(new Set());
      if(refreshCrm){
        // Bound CRM concurrency; a normal list entry performs no live CRM calls or database writes.
        let cursor=0;
        await Promise.all(Array.from({length:Math.min(4,sorted.length)},async()=>{
          while(cursor<sorted.length){const quote=sorted[cursor++];if(next[quote.id])await syncCrmStatus(quote,next[quote.id]);}
        }));
      }
    }catch(err){showToast("error",err instanceof Error?err.message:"Failed to load quotes");}
    finally{setLoading(false);}
  };

  useEffect(() => { void fetchList(); }, []);

  const rows = useMemo<DisplayRow[]>(() => quotes.map((q) => {
    const detail = details[q.id];
    const metrics = estimateAdjustedMetrics(detail, crmRevenue[q.id]);
    const createdBy = personName(detail?.createdBy) || personName(detail?.savedBy);
    const modifiedBy = personName(detail?.modifiedBy) || personName(detail?.savedBy) || createdBy;
    const bulk=detail?.kind==='bulk'?detail.bulkWorksheet:undefined;
    const company=(bulk?.customer||detail?.customer?.customer||'').trim();
    const contact=(bulk?.contact||detail?.customer?.name||'').trim();
    const searchText=savedQuoteSearchText([q.quote_name,q.id,company||"Unassigned",contact,detail?.customer?.salesRep,detail?.customer?.productName,detail?.customer?.productSku,detail?.crmDealName,detail?.crmQuoteNumber,createdBy,modifiedBy,...(bulk?.lines||[]).flatMap(line=>[line.product.sku,line.product.name])]);
    return {
      q,
      detail,
      company: company || "Unassigned",
      searchText,
      contactName: contact,
      companyName: company,
      salesRep: bulk?.customerDetails?.salesRep || detail?.customer?.salesRep || "",
      revenue: metrics.revenue,
      ppu: metrics.ppu,
      modifiedBy,
      status: q.quote_data_error?"Snapshot unavailable":detail?.archivedFromCrm ? "Archived" : detail?.customerApprovalStatus || bulk?.customerApproval?.status || "Not recorded",
    };
  }), [quotes, details, crmRevenue]);

  const companyOptions = useMemo(() => uniqueValues(rows.map((row) => row.company)), [rows]);
  const salesRepOptions = useMemo(() => uniqueValues(rows.map((row) => row.salesRep)), [rows]);
  const stageOptions = useMemo(() => uniqueValues(rows.map((row) => row.status)), [rows]);

  const filtered = useMemo(() => rows.filter((row) => {
    if (companyFilter && row.company !== companyFilter) return false;
    if (!matchesSavedQuoteSearch(row.searchText,deferredSearch)) return false;
    if (salesRepFilter && row.salesRep !== salesRepFilter) return false;
    if (stageFilter && row.status !== stageFilter) return false;
    if (dateFilterMode === "custom" && (dateStart || dateEnd)) {
      const quoteTime = new Date(row.q.created_at).getTime();
      if (!Number.isFinite(quoteTime)) return false;
      const rangeStart = localDateBoundary(dateStart);
      const rangeEndExclusive = localDateBoundary(dateEnd, true);
      if (rangeStart !== null && quoteTime < rangeStart) return false;
      if (rangeEndExclusive !== null && quoteTime >= rangeEndExclusive) return false;
    }
    return true;
  }), [rows, companyFilter, deferredSearch, salesRepFilter, stageFilter, dateFilterMode, dateStart, dateEnd]);

  const hasFilters = !!quoteSearch.trim() || !!companyFilter || !!salesRepFilter || !!stageFilter || dateFilterMode === "custom";


  const sortedFiltered = useMemo(() => {
    const sorted = [...filtered];
    if (!sortMode) return sorted;
    sorted.sort((a, b) => {
      if(sortMode.startsWith("price-")){if(a.revenue===null)return b.revenue===null?0:1;if(b.revenue===null)return -1;return sortMode==='price-asc'?a.revenue-b.revenue:b.revenue-a.revenue;}
      if (sortMode === "name-asc") return a.q.quote_name.localeCompare(b.q.quote_name);
      if (sortMode === "name-desc") return b.q.quote_name.localeCompare(a.q.quote_name);
      const aTime = new Date(a.q.modified_at || a.q.created_at || 0).getTime();
      const bTime = new Date(b.q.modified_at || b.q.created_at || 0).getTime();
      return sortMode === "date-asc" ? aTime - bTime : bTime - aTime;
    });
    return sorted;
  }, [filtered, sortMode]);

  const grouped = useMemo(() => {
    if (groupMode==='flat') return [["__sorted__", sortedFiltered] as [string, DisplayRow[]]];
    const map = new Map<string, DisplayRow[]>();
    sortedFiltered.forEach((row) => {
      const key=groupMode==='deal'?(row.detail?.crmDealId?`${row.detail.crmDealName||'CRM deal'} (${row.detail.crmDealId})`:'Unlinked quotes'):row.company;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(row);
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [sortedFiltered, groupMode]);

  const clearFilters = () => {
    setQuoteSearch("");
    setCompanyFilter("");
    setSalesRepFilter("");
    setStageFilter("");
    setDateFilterMode("");
    setDateStart("");
    setDateEnd("");
  };

  const handleLoad = async (id: string, name: string) => {
    if(!await confirmLoss())return;
    setLoadingQuote(id);
    try {
      const res = await fetchApi(`${BASE}/${id}`);
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const data = await res.json();
      const state = parseQuoteData(data.quote_data);
      if (!state) throw new Error("Quote data is missing required fields");
      if (state.kind === "bulk") { navigate(`/bulk?quoteId=${encodeURIComponent(id)}`); return; }
      const restoreState = {
        moqRows: state.moqRows,
        columns: state.columns,
        formData: state.formData,
        customer: state.customer,
        selectedBrand: state.selectedBrand,
        packagingLevels: state.packagingLevels,
        projectType: state.projectType,
        coPackingState: state.coPackingState,
        coPackingProcesses: state.coPackingProcesses,
        additionalFees: state.additionalFees,
        crmAccountId: state.crmAccountId,
        crmDealId: state.crmDealId,
        crmDealName: state.crmDealName,
        crmContactId: state.crmContactId,
        crmQuoteId: state.crmQuoteId,
        crmQuoteNumber: state.crmQuoteNumber,
        quoteApproval: (state as any).quoteApproval,
        moqMargins: (state as any).moqMargins,
        moqPpuInputs: (state as any).moqPpuInputs,
        moqLastEdited: (state as any).moqLastEdited,
        whatIfPpus: (state as any).whatIfPpus,
        costPpuOverrides: (state as any).costPpuOverrides,
      };
      loadQuoteState(restoreState as any, id, name);
      showToast("success", `Loaded "${name}"`);
      navigate(`/?quoteId=${encodeURIComponent(id)}`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load quote");
    } finally {
      setLoadingQuote(null);
    }
  };

  const deleteQuotes = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} quote${ids.length !== 1 ? "s" : ""}? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      await Promise.all(ids.map(async (id) => {
        const res = await fetchApi(`${BASE}/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error(`Server error ${res.status}`);
      }));
      setQuotes((prev) => prev.filter((q) => !ids.includes(q.id)));
      setDetails((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });
      setSelected(new Set());
      showToast("success", `Deleted ${ids.length} quote${ids.length !== 1 ? "s" : ""}`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to delete quotes");
    } finally {
      setDeleting(false);
    }
  };

  const handleClone = async (id: string, name: string) => {
    setCloning(id);
    try {
      const res = await fetchApi(`${BASE}/${id}`);
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const data = await res.json();
      const quoteData = typeof data.quote_data === "string" ? data.quote_data : JSON.stringify(data.quote_data);
      const existingNames = new Set(quotes.map((q) => q.quote_name.toLowerCase()));
      let cloneName = `${name} (Copy)`;
      let n = 2;
      while (existingNames.has(cloneName.toLowerCase())) {
        cloneName = `${name} (Copy ${n})`;
        n += 1;
      }
      const createRes = await fetchApi(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quote_name: cloneName, quote_data: quoteData }),
      });
      if (!createRes.ok) throw new Error(`Server error ${createRes.status}`);
      await fetchList(true);
      showToast("success", "Quote cloned");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to clone quote");
    } finally {
      setCloning(null);
    }
  };

  const startRename = (id: string, currentName: string) => {
    setRenamingId(id);
    setRenameValue(currentName);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue("");
  };

  const handleRename = async (id: string) => {
    const name = renameValue.trim();
    if (!name) return;
    const duplicate = quotes.find((q) => q.id !== id && q.quote_name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
      showToast("error", `A quote named "${name}" already exists`);
      return;
    }
    setRenameSaving(true);
    try {
      const res = await fetchApi(`${BASE}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quote_name: name }),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setQuotes((prev) => prev.map((q) => q.id === id ? { ...q, quote_name: name } : q));
      cancelRename();
      showToast("success", "Quote renamed");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Rename failed");
    } finally {
      setRenameSaving(false);
    }
  };

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const visibleIds = filtered.map((row) => row.q.id);
  const selectedVisibleCount = visibleIds.filter((id) => selected.has(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const toggleCompanySelected = (companyRows: DisplayRow[]) => {
    const ids = companyRows.map((row) => row.q.id);
    const allCompanySelected = ids.length > 0 && ids.every((id) => selected.has(id));
    setSelected((prev) => {
      const next = new Set(prev);
      if (allCompanySelected) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const toggleCompanyCollapsed = (company: string) => {
    setCollapsedCompanies((prev) => ({ ...prev, [company]: !prev[company] }));
  };

  const visibleCompanies = grouped.map(([company]) => company);
  const collapseVisibleCompanies = () => {
    setCollapsedCompanies((prev) => ({
      ...prev,
      ...Object.fromEntries(visibleCompanies.map((company) => [company, true])),
    }));
  };
  const expandVisibleCompanies = () => {
    setCollapsedCompanies((prev) => ({
      ...prev,
      ...Object.fromEntries(visibleCompanies.map((company) => [company, false])),
    }));
  };

  const selectCls = "h-9 min-w-48 rounded border border-gray-200 bg-white px-2 text-xs text-zinc-800 focus:border-[#e8473f] focus:outline-none focus:ring-1 focus:ring-[#e8473f]";

  return (
    <main className="saved-quotes-page min-h-screen flex flex-col bg-[#edf0f4]">
      <Navbar />
      <Dialog open={compareOpen} onCancel={()=>setCompareOpen(false)} title="Executive Review ? Scenario comparison" fullscreen><p className="text-xs text-muted-foreground mb-4">Saved snapshot outputs. Alternatives are compared independently; quantities and prices are never added together. Previously approved pricing is not available.</p><div className="overflow-auto"><WorksheetTable aria-label="Scenario comparison" className="min-w-max"><thead><tr><th className="sticky left-0 bg-background p-3 text-left">Comparison basis</th>{rows.filter(row=>selected.has(row.q.id)).map(row=><th className="max-w-64 p-3 text-left" key={row.q.id}>{row.q.quote_name}</th>)}</tr></thead><tbody>{['Company','Type','Quantity basis','Total price','Sell PPU','Internal approval','Customer approval','Linked deal'].map(label=><tr key={label}><th className="sticky left-0 bg-background p-3 text-left border-b">{label}</th>{rows.filter(row=>selected.has(row.q.id)).map(row=><td className="p-3 border-b" key={row.q.id}>{label==='Company'?row.company:label==='Type'?row.detail?.kind==='bulk'?'Bulk':'Customer project':label==='Quantity basis'?row.detail?.kind==='bulk'?'Multiple SKU tiers':`${ppuDenominator(row.detail).toLocaleString()} finished units`:label==='Total price'?row.revenue===null?'Unavailable':fmtCurrency(row.revenue):label==='Sell PPU'?row.ppu===null?'Unavailable':row.ppu.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:4,maximumFractionDigits:8}):label==='Internal approval'?row.detail?.quoteApproval?.status||'Not recorded':label==='Customer approval'?row.status:row.detail?.crmDealId?(row.detail.crmDealName||row.detail.crmDealId):'Unlinked'}</td>)}</tr>)}</tbody></WorksheetTable></div></Dialog>

      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded px-4 py-3 text-xs font-semibold text-white shadow-lg ${toast.type === "success" ? "bg-green-600" : "bg-red-500"}`}>
          {toast.type === "success" ? <Check size={13} /> : <AlertCircle size={13} />}
          {toast.message}
        </div>
      )}

      <div className="saved-quotes-workspace flex-1 px-4 py-5 md:px-6">
        <div className="saved-quotes-layout">
          <SavedQuoteCompanySidebar companies={companyOptions} selected={companyFilter} onSelect={setCompanyFilter} loading={loading}/>
          <section aria-label="Saved quote results" className="min-w-0">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950">Saved Quotes</h1>
              <p className="mt-0.5 text-[0.65rem] text-zinc-600">
                {loading ? "Loading..." : `${quotes.length} quote${quotes.length !== 1 ? "s" : ""} saved`}
              </p>
              <p className="mt-1 text-[0.65rem] text-zinc-500">Saved snapshot values. Refresh checks current data and CRM status.</p>
            </div>
          </div>
          <ActionButton
            type="button"
            onClick={()=>void fetchList(true,true)}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-zinc-700 transition hover:bg-gray-50 disabled:opacity-40"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Refresh
          </ActionButton>
        </div>

        <div className="saved-quotes-filters mb-4 flex flex-col gap-3 rounded border border-border bg-white p-4">
          <SavedQuoteSearchBox label="Search saved quotes" placeholder="Quote, SKU, company or linked deal?" value={quoteSearch} onChange={setQuoteSearch}/>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-600">Company Name</span>
              <SearchCombobox label="Company filter" value={companyFilter} onChange={setCompanyFilter} options={companyOptions}/>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-600">Sales Rep</span>
              <SelectInput className={`worksheet-select h-[34px] ${(selectCls)}`} value={salesRepFilter} onChange={(e) => setSalesRepFilter(e.target.value)}>
                <option value="">All reps</option>
                {salesRepOptions.map((value) => <option key={value} value={value}>{value}</option>)}
              </SelectInput>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-600">Customer Stage</span>
              <SelectInput className={`worksheet-select h-[34px] ${(selectCls)}`} value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
                <option value="">All stages</option>
                {stageOptions.map((value) => <option key={value} value={value}>{value}</option>)}
              </SelectInput>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-600">Sort</span>
              <SelectInput className={`worksheet-select h-[34px] ${(selectCls)}`} value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
                
                <option value="date-desc">Modified: newest first</option>
                <option value="date-asc">Modified: oldest first</option>
                <option value="name-asc">Name: A to Z</option>
                <option value="name-desc">Name: Z to A</option><option value="price-asc">Total price: low to high</option><option value="price-desc">Total price: high to low</option>
              </SelectInput>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-600">Date Range</span>
              <SelectInput
                className={`worksheet-select h-[34px] ${(selectCls)}`}
                value={dateFilterMode}
                onChange={(e) => {
                  const mode = e.target.value as DateFilterMode;
                  setDateFilterMode(mode);
                  if (!mode) {
                    setDateStart("");
                    setDateEnd("");
                  }
                }}
              >
                <option value="">All dates</option>
                <option value="custom">Custom date range</option>
              </SelectInput>
            </label>
            {dateFilterMode === "custom" && (
              <div className="flex flex-wrap items-center gap-2 rounded border border-gray-200 bg-white px-2 py-1">
                <label className="flex items-center gap-1.5">
                  <span className="text-[0.58rem] font-semibold uppercase tracking-wider text-zinc-500">From</span>
                  <TextInput
                    type="date"
                    value={dateStart}
                    max={dateEnd || undefined}
                    onChange={(e) => setDateStart(e.target.value)}
                    className="h-7 w-36 rounded border border-gray-200 bg-white px-2 text-xs text-zinc-800 focus:border-[#e8473f] focus:outline-none focus:ring-1 focus:ring-[#e8473f]"
                    aria-label="Quote date range start"
                  />
                </label>
                <span className="text-zinc-300">-</span>
                <label className="flex items-center gap-1.5">
                  <span className="text-[0.58rem] font-semibold uppercase tracking-wider text-zinc-500">To</span>
                  <TextInput
                    type="date"
                    value={dateEnd}
                    min={dateStart || undefined}
                    onChange={(e) => setDateEnd(e.target.value)}
                    className="h-7 w-36 rounded border border-gray-200 bg-white px-2 text-xs text-zinc-800 focus:border-[#e8473f] focus:outline-none focus:ring-1 focus:ring-[#e8473f]"
                    aria-label="Quote date range end"
                  />
                </label>
              </div>
            )}
            {hasFilters && (
              <ActionButton
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center gap-1 rounded border border-gray-200 bg-white px-3 text-[0.65rem] font-semibold text-zinc-600 transition hover:bg-gray-50"
              >
                <X size={11} /> Clear
              </ActionButton>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"><span role="status">{filtered.length} matching of {quotes.length} loaded quotes | Alternative scenarios are not additive.</span><div className="flex items-center gap-2"><label>View<SelectInput aria-label="Group quotes" value={groupMode} onChange={e=>setGroupMode(e.target.value as typeof groupMode)}><option value="flat">Flat list</option><option value="deal">Group by deal</option><option value="company">Group by company</option></SelectInput></label><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Columns3/>Columns</Button></DropdownMenuTrigger><DropdownMenuContent className="max-h-80 overflow-auto"><DropdownMenuGroup>{columns.map(column=><DropdownMenuCheckboxItem key={column} checked={!hiddenColumns.includes(column)} onSelect={e=>e.preventDefault()} onCheckedChange={checked=>setHiddenColumns(old=>checked?old.filter(c=>c!==column):[...old,column])}>{column}</DropdownMenuCheckboxItem>)}</DropdownMenuGroup></DropdownMenuContent></DropdownMenu>{selected.size>1&&<Button size="sm" onClick={()=>setCompareOpen(true)}>Compare {selected.size} scenarios</Button>}</div></div>

        </div>

        {filtered.length > 0 && (
          <div className="mb-3 flex flex-col gap-2 border-b border-gray-100 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[0.65rem] text-zinc-500">
                {groupMode==='flat'?'Select alternatives to compare.':'Expand a group to review its scenarios.'}
              </span>
              {groupMode!=='flat' && <div className="inline-flex gap-1">
                <ActionButton
                  type="button"
                  onClick={expandVisibleCompanies}
                  tone="text"
                  className="h-8 px-3 text-[0.65rem] font-semibold text-zinc-600 hover:bg-gray-50"
                >
                  Expand All
                </ActionButton>
                <ActionButton
                  type="button"
                  onClick={collapseVisibleCompanies}
                  tone="text"
                  className="h-8 px-3 text-[0.65rem] font-semibold text-zinc-600 hover:bg-gray-50"
                >
                  Collapse All
                </ActionButton>
              </div>}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <label className="inline-flex h-8 items-center gap-2 text-xs text-zinc-600">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  ref={(el) => { if (el) el.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected; }}
                  onChange={toggleAllVisible}
                  className="accent-primary rounded-sm size-3.5 h-3.5 w-3.5 accent-[#e8473f]"
                />
                Select all visible
              </label>
              <span className={`text-xs font-semibold ${selected.size > 0 ? "text-red-700" : "text-zinc-500"}`}>
                {selected.size} selected
              </span>
              {selected.size > 0 && (
                <ActionButton
                  type="button"
                  onClick={() => deleteQuotes([...selected])}
                  disabled={deleting}
                  className="inline-flex h-8 items-center gap-1 rounded bg-red-500 px-3 text-xs font-semibold text-white transition hover:bg-red-600 disabled:opacity-40"
                >
                  {deleting ? <RefreshCw size={12} className="animate-spin" /> : <Trash2 size={12} />}
                  Delete Selected
                </ActionButton>
              )}
            </div>
          </div>
        )}

        {loading ? (
          <p className="py-16 text-center text-xs text-zinc-600">Loading quotes...</p>
        ) : filtered.length === 0 ? (
          <p className="py-16 text-center text-xs italic text-zinc-600">{hasFilters ? "No quotes match your search and filters." : "No saved quotes yet."}</p>
        ) : (
          <div className="space-y-4">
            {grouped.map(([company, groupRows]) => {
              const sortedView = groupMode==='flat';
              const collapsed = sortedView ? false : !!collapsedCompanies[company];
              const companyIds = groupRows.map((row) => row.q.id);
              const selectedCompanyCount = companyIds.filter((id) => selected.has(id)).length;
              const allCompanySelected = companyIds.length > 0 && selectedCompanyCount === companyIds.length;
              return (
              <section key={company} className="surface saved-quotes-group overflow-hidden">
                {!sortedView && <div className="border-y border-gray-200 bg-gray-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <ActionButton
                      type="button"
                      tone="text"
                      onClick={() => toggleCompanyCollapsed(company)}
                      className="flex h-auto min-w-0 items-center gap-2 px-0 py-1 text-left"
                      aria-expanded={!collapsed}
                    >
                      {collapsed ? <ChevronRight size={14} className="shrink-0 text-zinc-500" /> : <ChevronDown size={14} className="shrink-0 text-zinc-500" />}
                      <span className="truncate text-xs font-bold text-zinc-950">{company}</span>
                      <span className="shrink-0 text-[0.65rem] font-semibold text-zinc-500">
                        {groupRows.length} quote{groupRows.length !== 1 ? "s" : ""}
                      </span>
                    </ActionButton>
                    <label className="inline-flex shrink-0 items-center gap-2 py-1.5 text-xs text-zinc-600">
                      <input
                        type="checkbox"
                        checked={allCompanySelected}
                        ref={(el) => { if (el) el.indeterminate = selectedCompanyCount > 0 && !allCompanySelected; }}
                        onChange={() => toggleCompanySelected(groupRows)}
                        className="accent-primary rounded-sm size-3.5 h-3.5 w-3.5 accent-[#e8473f]"
                      />
                      Select company
                    </label>
                  </div>
                </div>}
                {!collapsed && (
                <div className="overflow-x-auto">
                  <WorksheetTable className="w-full min-w-[1120px] table-fixed border-collapse">

                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50/60">
                        <th className="px-4 py-2 text-left text-xs font-medium text-zinc-500">
                          <div className="flex items-center gap-2">
                            Quote Name
                          </div>
                        </th>
                        <th hidden={hiddenColumns.includes('Company Name')} className="px-4 py-2 text-left text-xs font-medium text-zinc-500">Company Name</th>
                        <th hidden={hiddenColumns.includes('Contact Name')} className="px-4 py-2 text-left text-xs font-medium text-zinc-500">Contact Name</th>
                        <th hidden={hiddenColumns.includes('Date Created')} className="px-4 py-2 text-left text-xs font-medium text-zinc-500">Date Created</th>
                        <th hidden={hiddenColumns.includes('Sales Rep')} className="px-4 py-2 text-left text-xs font-medium text-zinc-500">Sales Rep</th>
                        <th hidden={hiddenColumns.includes('Last Modified By')} className="px-4 py-2 text-left text-xs font-medium text-zinc-500">Last Modified By</th>{columns.slice(5).map(column=><th key={column} hidden={hiddenColumns.includes(column)} className="text-left whitespace-nowrap">{column}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {groupRows.map((row) => {
                        const isFetching = !!fetching[row.q.id];
                        const isSelected = selected.has(row.q.id);
                        return (
                          <tr key={row.q.id} className={`border-b border-gray-100 hover:bg-gray-50 ${isSelected ? "bg-red-50/50" : "bg-white"}`}>
                            <td className="px-4 py-3 text-xs text-zinc-950">
                              <div className="flex items-start gap-3">
                                <input type="checkbox" aria-label={`Select ${row.q.quote_name}`} checked={isSelected} onChange={() => toggleSelected(row.q.id)} className="accent-primary rounded-sm size-3.5 mt-1 h-3.5 w-3.5 shrink-0 accent-[#e8473f]" />
                                {renamingId === row.q.id ? (
                                  <TextInput
                                    autoFocus
                                    value={renameValue}
                                    onChange={(e) => setRenameValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") void handleRename(row.q.id);
                                      if (e.key === "Escape") cancelRename();
                                    }}
                                    className="h-8 min-w-0 flex-1 rounded border border-[#e8473f] bg-white px-2 text-xs outline-none"
                                  />
                                ) : (
                                  <ActionButton
                                    type="button"
                                    tone="text"
                                    onClick={() => handleLoad(row.q.id, row.q.quote_name)}
                                    disabled={loadingQuote === row.q.id}
                                    className="saved-quote-name min-w-0 flex-1 whitespace-normal break-words text-left font-medium leading-5 hover:text-[#e8473f] disabled:opacity-60"
                                  >
                                    {loadingQuote === row.q.id ? "Loading?" : row.q.quote_name}<small className="block text-[10px] text-muted-foreground font-normal">{row.q.id}</small>
                                  </ActionButton>
                                )}
                                <div className="flex shrink-0 items-center gap-1">
                                  {renamingId === row.q.id ? (
                                    <>
                                      <ActionButton type="button" onClick={() => handleRename(row.q.id)} disabled={renameSaving} className="h-7 w-7 text-green-600 disabled:opacity-40">{renameSaving ? <RefreshCw size={12} className="animate-spin" /> : <Check size={13} />}</ActionButton>
                                      <ActionButton type="button" onClick={cancelRename} className="h-7 w-7 text-zinc-500"><X size={13} /></ActionButton>
                                    </>
                                  ) : (
                                    <ActionButton
                                      type="button"
                                      tone="text"
                                      onClick={(event) => {
                                        const rect = event.currentTarget.getBoundingClientRect();
                                        const menuHeight = 204;
                                        setActionMenu({
                                          id: row.q.id,
                                          name: row.q.quote_name,
                                          x: Math.max(12, Math.min(rect.right - 176, window.innerWidth - 188)),
                                          y: rect.bottom + menuHeight > window.innerHeight ? rect.top - menuHeight : rect.bottom + 4,
                                        });
                                      }}
                                      className="inline-flex h-7 w-7 items-center justify-center text-zinc-400 hover:text-zinc-900"
                                      aria-label={`Actions for ${row.q.quote_name}`}
                                      aria-haspopup="menu"
                                      title="Quote actions"
                                    >
                                      <MoreVertical size={15} />
                                    </ActionButton>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td hidden={hiddenColumns.includes('Company Name')} className="px-4 py-3 text-xs text-zinc-700">{isFetching ? "..." : row.companyName || "-"}</td>
                            <td hidden={hiddenColumns.includes('Contact Name')} className="px-4 py-3 text-xs text-zinc-700">{isFetching ? "..." : row.contactName || "-"}</td>
                            <td hidden={hiddenColumns.includes('Date Created')} className="px-4 py-3 text-xs text-zinc-600">{fmtDate(row.q.created_at)}</td>
                            <td hidden={hiddenColumns.includes('Sales Rep')} className="px-4 py-3 text-xs text-zinc-700">{isFetching ? "..." : row.salesRep || "-"}</td>
                            <td hidden={hiddenColumns.includes('Last Modified By')} className="px-4 py-3 text-xs text-zinc-700">{isFetching ? "..." : row.modifiedBy || "-"}</td>{[
 ['Type / version',`${row.detail?.kind==='bulk'?'Bulk':'Customer project'} | ${row.q.quote_name.match(/_v(\d+)$/)?.[0]?.slice(1)||'Version not recorded'}`],
 ['Linked deal',row.detail?.crmDealId?(row.detail.crmDealName||row.detail.crmDealId):'Unlinked'],['Internal approval',row.detail?.quoteApproval?.status||'Not recorded'],['Customer approval',row.status],
 ['Quantity / basis',row.detail?.kind==='bulk'?'See SKU tiers':ppuDenominator(row.detail)>0?`${ppuDenominator(row.detail).toLocaleString()} units`:'Not recorded'],
 ['Sell PPU',row.ppu===null?'Unavailable':row.ppu.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:4,maximumFractionDigits:8})],['Total price',row.revenue===null?'Unavailable':fmtCurrency(row.revenue)],['Last modified',fmtDate(row.q.modified_at||row.q.created_at)]
 ].map(([column,value])=><td key={column} hidden={hiddenColumns.includes(column)} title={value} className="text-xs whitespace-nowrap tabular-nums">{value}</td>)}
                          </tr>
                        );
                      })}
                    </tbody>
                  </WorksheetTable>
                </div>
                )}
              </section>
            );})}
          </div>
        )}

        {!loading && quotes.length > 0 && (
          <p role="status" className="mt-3 text-[0.6rem] text-zinc-600">
            Showing {filtered.length} of {quotes.length} quote{quotes.length !== 1 ? "s" : ""}
          </p>
        )}
          </section>
        </div>
      </div>
      {actionMenu && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default border-0 bg-transparent"
            onClick={() => setActionMenu(null)}
            aria-label="Close quote actions"
          />
          <div
            role="menu"
            aria-label={`Actions for ${actionMenu.name}`}
            className="fixed z-50 w-44 overflow-hidden rounded-md border border-gray-200 bg-white py-1 shadow-xl"
            style={{ left: actionMenu.x, top: actionMenu.y }}
          >
            <ActionButton
              type="button"
              tone="text"
              role="menuitem"
              onClick={() => {
                startRename(actionMenu.id, actionMenu.name);
                setActionMenu(null);
              }}
              className="flex h-9 w-full items-center gap-2 px-3 text-left text-xs font-medium text-zinc-700 hover:bg-gray-50"
            >
              <Pencil size={13} /> Edit quote name
            </ActionButton>
            <ActionButton
              type="button"
              tone="text"
              role="menuitem"
              onClick={() => {
                void copyShareLink(actionMenu.id);
                setActionMenu(null);
              }}
              className="flex h-9 w-full items-center gap-2 px-3 text-left text-xs font-medium text-zinc-700 hover:bg-gray-50"
            >
              <Link2 size={13} /> Copy share link
            </ActionButton>
            <ActionButton
              type="button"
              tone="text"
              role="menuitem"
              onClick={() => {
                setAuditQuoteId(actionMenu.id);
                setActionMenu(null);
              }}
              className="flex h-9 w-full items-center gap-2 px-3 text-left text-xs font-medium text-zinc-700 hover:bg-gray-50"
            >
              <History size={13} /> View change log
            </ActionButton>
            <ActionButton
              type="button"
              tone="text"
              role="menuitem"
              disabled={cloning === actionMenu.id}
              onClick={() => {
                void handleClone(actionMenu.id, actionMenu.name);
                setActionMenu(null);
              }}
              className="flex h-9 w-full items-center gap-2 px-3 text-left text-xs font-medium text-zinc-700 hover:bg-gray-50 disabled:opacity-40"
            >
              {cloning === actionMenu.id ? <RefreshCw size={13} className="animate-spin" /> : <Copy size={13} />} Clone quote
            </ActionButton>
            <ActionButton
              type="button"
              tone="text"
              role="menuitem"
              disabled={deleting}
              onClick={() => {
                void deleteQuotes([actionMenu.id]);
                setActionMenu(null);
              }}
              className="flex h-9 w-full items-center gap-2 border-t border-gray-100 px-3 text-left text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
            >
              <Trash2 size={13} /> Delete quote
            </ActionButton>
          </div>
        </>
      )}
      {auditQuoteId && (() => {
        const quote = quotes.find((item) => item.id === auditQuoteId);
        const entries = [...(details[auditQuoteId]?.quoteAuditLog ?? [])].reverse();
        return (
          <Dialog open title="Quote Change Log" onCancel={()=>setAuditQuoteId(null)} width={640}>
            <div className="w-full max-w-xl overflow-hidden rounded-lg bg-white shadow-2xl">
              <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-zinc-950">Quote Change Log</h2>
                  <p className="mt-1 break-words text-xs text-zinc-600">{quote?.quote_name}</p>
                </div>
                <ActionButton type="button" onClick={() => setAuditQuoteId(null)} className="flex h-8 w-8 items-center justify-center rounded text-zinc-500 hover:bg-gray-100" aria-label="Close change log"><X size={16} /></ActionButton>
              </div>
              <div className="max-h-[60vh] overflow-y-auto px-5 py-4">
                {entries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">No change history was recorded for this legacy quote.</p>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {entries.map((entry, index) => (
                      <div key={entry.id || `${entry.timestamp}-${index}`} className="grid grid-cols-[9rem_1fr] gap-4 py-3 text-xs">
                        <div className="text-zinc-500">{entry.timestamp ? new Date(entry.timestamp).toLocaleString() : "Unknown time"}</div>
                        <div>
                          <div className="font-semibold capitalize text-zinc-900">{String(entry.action || "updated").replace(/_/g, " ")}</div>
                          <div className="mt-0.5 text-zinc-600">{entry.user || "Unknown user"}{entry.crmQuoteNumber ? ` - CRM #${entry.crmQuoteNumber}` : ""}</div>
                          {entry.changes && entry.changes.length > 0 && <div className="mt-1 text-zinc-500">Changed: {entry.changes.join(", ")}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Dialog>
        );
      })()}
    </main>
  );
}
