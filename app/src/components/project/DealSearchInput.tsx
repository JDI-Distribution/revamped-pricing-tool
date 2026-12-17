import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Search } from "lucide-react";
import { useProject } from "@/lib/ProjectContext";
import { API_BASE } from "@/lib/api";
import {ActionButton,TextInput} from "@/components/design-system/controls";

export interface CrmDealResult {
  accountId?:string;
  dealId: string;
  dealName: string;
  stage: string;
  closingDate: string;
  accountName: string;
  contactId: string;
  contactName: string;
  ownerName: string;
}

function fmtDate(value: string) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleDateString();
  } catch {
    return value;
  }
}

function stageClasses(stage: string) {
  const normalized = stage.toLowerCase();
  if (normalized.includes("closed") && normalized.includes("won")) return "border-green-200 bg-green-50 text-green-700";
  if (normalized.includes("closed") && normalized.includes("lost")) return "border-red-200 bg-red-50 text-red-700";
  if (normalized.includes("qualif")) return "border-purple-200 bg-purple-50 text-purple-700";
  if (normalized.includes("sample")) return "border-amber-200 bg-amber-50 text-amber-700";
  if (normalized.includes("review")) return "border-blue-200 bg-blue-50 text-blue-700";
  if (normalized.includes("quote")) return "border-cyan-200 bg-cyan-50 text-cyan-700";
  if (normalized.includes("invoice")) return "border-indigo-200 bg-indigo-50 text-indigo-700";
  if (normalized.includes("final")) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  return "border-zinc-200 bg-zinc-50 text-zinc-700";
}

export default function DealSearchInput({ fieldClassName,binding }: { fieldClassName?: string;binding?:{customerName:string;accountId:string;contactId:string;dealName:string;dealId?:string;onSelect:(deal:CrmDealResult)=>void} }) {
  const context=useProject();
  const {setCrmAccountId,setCrmDealId,setCrmDealName,setCrmContactId}=context;
  const customer=binding?{customer:binding.customerName}:context.customer,crmAccountId=binding?.accountId??context.crmAccountId,crmContactId=binding?.contactId??context.crmContactId,crmDealName=binding?.dealName??context.crmDealName;
  const [deals, setDeals] = useState<CrmDealResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query,setQuery]=useState("");
  const [more,setMore]=useState(false);
  const [dropdownRect, setDropdownRect] = useState<{ top: number; left: number; width: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popupRef=useRef<HTMLDivElement>(null);
  const requestRef=useRef<AbortController|null>(null);
  const dealId=binding?binding.dealId:context.crmDealId;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node) && !popupRef.current?.contains(e.target as Node)) {
        requestRef.current?.abort();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {document.removeEventListener("mousedown", handleClickOutside);requestRef.current?.abort();};
  }, []);

  useEffect(() => {
    if (!open) return;
    const updateRect = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setDropdownRect({
        top: Math.min(rect.bottom+4,Math.max(8,window.innerHeight-440)),
        left: rect.left,
        width: rect.width,
      });
    };
    updateRect();
    window.addEventListener("scroll", updateRect, true);
    window.addEventListener("resize", updateRect);
    return () => {
      window.removeEventListener("scroll", updateRect, true);
      window.removeEventListener("resize", updateRect);
    };
  }, [open]);

  useEffect(() => {
    setDeals([]);
    setError("");
  }, [customer.customer]);

  const fetchDeals = async (term="") => {
    requestRef.current?.abort();
    const controller=new AbortController();requestRef.current=controller;
    setOpen(true);setMore(false);setDeals([]);setError("");setLoading(false);
    if (term && term.trim().length<2) {setError("Enter at least 2 characters to search CRM deals.");return;}
    if (!term && !crmAccountId && customer.customer.trim().length < 2) {
      setError("Search by deal name to choose where this quote will be saved in CRM.");
      setDeals([]);
      setOpen(true);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if(term.trim())params.set("q",term.trim());
      else {
        if (crmAccountId) params.set("accountId", crmAccountId);
        if (crmContactId) params.set("contactId", crmContactId);
        if (customer.customer) params.set("accountName", customer.customer);
      }
      const res = await fetch(`${API_BASE}/crm/search-deals?${params.toString()}`,{signal:controller.signal});
      const json = await res.json();
      if (!res.ok || json?.error) throw new Error(json?.error || `CRM deal search failed with ${res.status}`);
      const data: CrmDealResult[] = Array.isArray(json?.data) ? json.data : [];
      if(controller.signal.aborted)return;
      setDeals(data);
      setMore(!!json.more);
      setOpen(true);
      if (data.length === 0) setError(term?"No matching CRM deals. Try a different search.":"No recent deals for this account. Search by deal name instead.");
    } catch (error) {
      if(controller.signal.aborted)return;
      setDeals([]);
      setError(error instanceof Error?error.message:"Could not load CRM deals.");
      setOpen(true);
    } finally {
      if(!controller.signal.aborted)setLoading(false);
    }
  };

  const selectDeal = (deal: CrmDealResult) => {
    requestRef.current?.abort();
    if(binding){binding.onSelect(deal);setOpen(false);return;}
    setCrmAccountId(deal.accountId || "");
    setCrmDealId(deal.dealId);
    setCrmContactId(deal.contactId || "");
    setCrmDealName(deal.dealName);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={binding ? undefined : "Link CRM deal"}
        aria-expanded={open}
        onClick={()=>{setQuery("");void fetchDeals();}}
        className={fieldClassName || "flex h-8 w-full items-center justify-between gap-2 rounded border border-zinc-200 bg-white px-2.5 text-left text-xs text-zinc-950 transition hover:border-[#e8473f] focus:border-[#e8473f] focus:outline-none focus:ring-1 focus:ring-[#e8473f]"}
      >
        <span className={`truncate ${crmDealName ? "font-semibold" : "text-zinc-600"}`}>
          {crmDealName || "Search recent CRM deals"}
        </span>
        {loading ? <Loader2 size={12} className="shrink-0 animate-spin text-zinc-600" /> : <Search size={12} className="shrink-0 text-zinc-600" />}
      </button>

      {open && dropdownRect && createPortal(
        <div ref={popupRef} role="dialog" aria-label="Choose CRM deal" onKeyDown={event=>{if(event.key==="Escape"){requestRef.current?.abort();setOpen(false);containerRef.current?.querySelector('button')?.focus();}}}
          className="fixed z-9999 overflow-hidden rounded border border-gray-200 bg-white shadow-lg"
          style={{
            top: dropdownRect.top,
            left: Math.min(dropdownRect.left, Math.max(8, window.innerWidth - Math.max(560, dropdownRect.width) - 16)),
            width: Math.min(Math.max(560, dropdownRect.width), window.innerWidth - 16),
          }}
        >
          <form className="flex gap-2 p-3" onSubmit={event=>{event.preventDefault();void fetchDeals(query);}}>
            <TextInput autoFocus aria-label="Search CRM deals" placeholder="Search deals across CRM" value={query} onChange={event=>setQuery(event.target.value)} className="h-9 min-w-0 flex-1 text-xs" />
            <ActionButton type="submit" size="small">Search</ActionButton>
            <ActionButton type="button" size="small" onClick={()=>{requestRef.current?.abort();setOpen(false);}}>Close</ActionButton>
          </form>
          <p className="px-3 pb-2 text-[11px] text-zinc-500">Select a deal to use it on the next Save. An existing CRM Quote will be updated and linked to that deal.</p>
          <div className="grid grid-cols-[minmax(14rem,1fr)_9.5rem_7.5rem] gap-3 border-b border-gray-100 bg-gray-50 px-3 py-2 text-[0.58rem] font-bold uppercase tracking-wider text-zinc-500">
            <span>Deal Name</span>
            <span>Stage</span>
            <span className="text-right">Close Date</span>
          </div>
          {loading ? <div role="status" className="px-3 py-3 text-xs">Searching CRM deals...</div> : error ? (
            <div className="px-3 py-3 text-xs text-zinc-600">{error}</div>
          ) : deals.length === 0 ? (
            <div className="px-3 py-3 text-xs text-zinc-600">{loading ? "Loading deals..." : "Click to search recent deals."}</div>
          ) : (
            <div className="max-h-72 overflow-auto">
              {deals.map((deal) => (
                <button
                  type="button"
                  key={deal.dealId}
                  onClick={() => selectDeal(deal)}
                  className="grid w-full grid-cols-[minmax(14rem,1fr)_9.5rem_7.5rem] gap-3 border-b border-gray-50 px-3 py-2 text-left transition last:border-b-0 hover:bg-amber-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-zinc-950">{deal.dealName}</span>
                    <span className="block truncate text-[0.6rem] text-zinc-500">{[deal.accountName,deal.ownerName,deal.dealId].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="self-center">
                    <span className={`inline-flex max-w-full rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${stageClasses(deal.stage)}`}>
                      <span className="truncate">{deal.stage || "-"}</span>
                    </span>
                  </span>
                  <span className="flex min-w-0 items-center justify-end gap-2 self-center whitespace-nowrap text-right text-[0.65rem] text-zinc-600">
                    <span>{fmtDate(deal.closingDate) || "-"}</span>
                    {dealId === deal.dealId && <Check size={12} className="shrink-0 text-green-600" />}
                  </span>
                </button>
              ))}
            </div>
          )}
          {more&&<p className="px-3 py-2 text-[11px] text-zinc-500">Showing the first 100 matches. Narrow your search to find another deal.</p>}
        </div>,
        document.body
      )}
    </div>
  );
}
