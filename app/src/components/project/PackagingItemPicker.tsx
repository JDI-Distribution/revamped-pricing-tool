import {SelectInput} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import {useState,useEffect,useRef} from "react";
import {createPortal} from "react-dom";
import {ChevronDown,Search} from "lucide-react";
import type {PackagingCostItem} from "@/lib/packagingCostDatabase";

export default function PackagingItemPicker({
  items,
  value,
  ariaLabel,
  onSelect,
  initialCategory = "",
  initialSubcategory = "",
  itemKind = "all",
}: {
  ariaLabel?: string;
  items: PackagingCostItem[];
  value: string;
  onSelect: (item: PackagingCostItem) => void;
  initialCategory?: string;
  initialSubcategory?: string;
  itemKind?: "all" | "labels" | "tabs";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(initialCategory || "All");
  const [subcategoryFilter, setSubcategoryFilter] = useState(initialSubcategory || "All");
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 720, maxHeight:560, above:false, bottom:0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) return;
    setCategoryFilter(initialCategory || "All");
    setSubcategoryFilter(initialSubcategory || "All");
  }, [initialCategory, initialSubcategory, open]);
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => { if(event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(760, window.innerWidth - 32);
      const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
      const viewport=window.visualViewport;
      const below=(viewport?.offsetTop??0)+(viewport?.height??window.innerHeight)-rect.bottom-12;
      const above=rect.top-(viewport?.offsetTop??0)-12;
      const useAbove=below<240&&above>below;
      setMenuPos({ top: rect.bottom + 4, left, width, maxHeight:Math.max(100,Math.min(560,useAbove?above:below)), above:useAbove, bottom:window.innerHeight-rect.top+4 });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("resize",updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("resize",updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);
  const q = query.trim().toLowerCase();
  const itemKindTerm = itemKind === "labels" ? "label" : itemKind === "tabs" ? "tab" : "";
  const packagingItems = itemKindTerm
    ? items.filter(item => [item.category, item.subcategory, item.itemName]
        .some(value => String(value || "").toLowerCase().includes(itemKindTerm)))
    : items;
  const categories = Array.from(new Set(packagingItems.map(item => item.category).filter(Boolean))).sort();
  const subcategories = Array.from(new Set(packagingItems
    .filter(item => categoryFilter === "All" || item.category === categoryFilter)
    .map(item => item.subcategory)
    .filter(Boolean))).sort();
  const filtered = packagingItems
    .filter(item => (
      (categoryFilter === "All" || item.category === categoryFilter) &&
      (subcategoryFilter === "All" || item.subcategory === subcategoryFilter) &&
      (!q || [item.itemName, item.vendor, item.description, item.category, item.subcategory].some(value => String(value || "").toLowerCase().includes(q)))
    ))
    .slice(0, 60);
  const selected = packagingItems.find(item => item.itemName === value || item.id === value);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(open => !open)}
        className="flex h-8 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-2 text-left text-[0.65rem] text-zinc-900 transition hover:border-zinc-300 focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
      >
        <span className="truncate">{selected?.itemName || value || "Select item..."}</span>
        <ChevronDown size={12} className="shrink-0 text-zinc-600" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label="Choose packaging component"
          className="fixed z-50 flex flex-col rounded-lg border border-gray-200 bg-white shadow-xl overflow-hidden"
          style={{ ...(menuPos.above?{bottom:menuPos.bottom}:{top:menuPos.top}), left: menuPos.left, width: menuPos.width, maxHeight:menuPos.maxHeight }}
        >
          <div className="shrink-0 p-2 border-b border-gray-100 grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_10rem_11rem]">
            <div className="flex items-center gap-1.5">
              <Search size={12} className="text-zinc-500" />
              <TextInput
                aria-label="Search packaging items"
                value={query}
                onChange={e => setQuery(e.target.value)}
                autoFocus
                placeholder="Search packaging items..."
                className="h-7 min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2 text-xs focus:border-[#e8473f] focus:outline-none focus:ring-2 focus:ring-[#e8473f]/10"
              />
            </div>
            <SelectInput
              aria-label="Packaging category filter"
              value={categoryFilter}
              onChange={event => {
                setCategoryFilter(event.target.value);
                setSubcategoryFilter("All");
              }}
              className="worksheet-select h-[34px] h-7 rounded border border-gray-300 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-blue-400 focus:outline-none"
            >
              <option value="All">All categories</option>
              {categories.map(category => <option key={category} value={category}>{category}</option>)}
            </SelectInput>
            <SelectInput
              aria-label="Packaging subcategory filter"
              value={subcategoryFilter}
              onChange={event => setSubcategoryFilter(event.target.value)}
              className="worksheet-select h-[34px] h-7 rounded border border-gray-300 bg-white px-2 text-[0.65rem] text-zinc-800 focus:border-blue-400 focus:outline-none"
            >
              <option value="All">All subcategories</option>
              {subcategories.map(subcategory => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
            </SelectInput>
          </div>
          <div className="shrink-0 grid grid-cols-[1.15fr_0.7fr_0.8fr_0.7fr_1.15fr] gap-2 px-2 py-1.5 bg-gray-50 text-[0.55rem] font-bold uppercase tracking-wider text-zinc-600 border-b border-gray-100">
            <span>Item</span>
            <span>Category</span>
            <span>Subcategory</span>
            <span className="text-right">Landed cost/ea</span>
            <span>Description</span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {filtered.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => { onSelect(item); setOpen(false); setQuery(""); setCategoryFilter("All"); setSubcategoryFilter("All"); }}
                className="w-full grid grid-cols-[1.15fr_0.7fr_0.8fr_0.7fr_1.15fr] gap-2 px-2 py-2 text-left text-[0.65rem] hover:bg-amber-50 border-b border-gray-50"
              >
                <span className="font-semibold text-zinc-900 truncate">{item.itemName}</span>
                <span className="text-zinc-600 truncate">{item.category || "-"}</span>
                <span className="text-zinc-600 truncate">{item.subcategory || "-"}</span>
                <span className="text-right tabular-nums text-zinc-800">${item.landedCostEa.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}</span>
                <span className="text-zinc-600 truncate">{item.description || "-"}</span>
              </button>
            ))}
            {filtered.length === 0 && <div className="px-3 py-4 text-xs text-zinc-500 italic">No matching items.</div>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
