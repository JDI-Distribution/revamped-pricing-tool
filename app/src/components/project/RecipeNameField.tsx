import {ActionButton} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Loader2, Search, X } from "lucide-react";
import { apiUrl } from "@/lib/api";
import { useProject } from "@/lib/ProjectContext";
import InputHelp from "@/components/InputHelp";

type Recipe = { id: string; name: string };

export default function RecipeNameField({value,onChange}:{value?:Recipe;onChange?:(recipe:Recipe)=>void}={}) {
  const { formData, setFormField } = useProject();
  const selected=value??{id:formData.recipeId||"",name:formData.recipeName||""};
  const change=onChange??((recipe:Recipe)=>{setFormField("recipeId",recipe.id);setFormField("recipeName",recipe.name);});
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(selected.name);
  const [open, setOpen] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(-1);
  const [retry, setRetry] = useState(0);

  useEffect(() => { setQuery(selected.name); }, [selected.name]);
  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, id]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setRecipes([]);
    setActive(-1);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(apiUrl(`/recipe-book/recipes?q=${encodeURIComponent(query.trim())}`), { signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.recipes)) throw new Error("Could not search Recipe Book. Please try again.");
        if (controller.signal.aborted) return;
        setRecipes(data.recipes);
        setTotal(data.total);
      } catch {
        if (!controller.signal.aborted) setError("Could not search Recipe Book. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, open, retry]);

  const select = (recipe: Recipe) => {
    change(recipe);
    setQuery(recipe.name);
    setOpen(false);
  };
  const recipeUrl = new URL("https://recipebook.catalystappsail.com/");
  recipeUrl.searchParams.set("id", selected.id);

  return <section aria-label="Recipe Book" className="worksheet-subsection surface bg-white p-4">
    <div ref={container} className="relative max-w-xl" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setOpen(false);
        setQuery(selected.name);
      }
    }}>
      <div className="mb-1.5 flex items-center gap-1 text-[#e8473f]"><label htmlFor={id} className="text-[0.65rem] font-semibold">Recipe name <span className="font-normal text-zinc-500">(optional)</span></label><InputHelp label="Recipe name">Search Recipe Book by name and choose a recipe. The selected recipe is linked to this quote; its ingredients and costs are not imported.</InputHelp></div>
      <div className="relative">
        <Search size={14} aria-hidden="true" className="pointer-events-none absolute z-10 left-3 top-3 text-zinc-400" />
        <TextInput id={id} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-results`} aria-activedescendant={active >= 0 ? `${id}-option-${active}` : undefined} aria-describedby={`${id}-hint`} autoComplete="off" value={query}
          onFocus={() => { setQuery(""); setOpen(true); }}
          onClick={() => setOpen(true)}
          onChange={event => { setQuery(event.target.value); setOpen(true); }}
          onKeyDown={event => {
            if (event.key === "Escape") { setOpen(false); setQuery(selected.name); return; }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              setActive(value => recipes.length ? Math.max(0, Math.min(recipes.length - 1, value + (event.key === "ArrowDown" ? 1 : -1))) : -1);
            }
            if (event.key === "Enter" && open) { event.preventDefault(); if (active >= 0 && recipes[active]) select(recipes[active]); }
          }}
          placeholder="Search Recipe Book..." className="h-10 w-full rounded-md border border-zinc-200 bg-white pl-9 pr-3 text-xs text-zinc-950 outline-none focus:border-[#e8473f] focus:ring-1 focus:ring-[#e8473f]/30" />
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-[0.65rem] text-zinc-500">Search by recipe name and select a recipe to link to this quote.</p>
      {open && <div className="relative z-40 mt-2 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-lg">
        {loading ? <p role="status" className="flex items-center gap-2 p-3 text-xs text-zinc-500"><Loader2 size={13} className="animate-spin" />Searching Recipe Book...</p>
          : error ? <div role="alert" className="p-3 text-xs text-red-700">{error}<ActionButton type="button" onClick={() => setRetry(value => value + 1)} className="ml-2 underline">Retry</ActionButton></div>
          : recipes.length === 0 ? <p role="status" className="p-3 text-xs text-zinc-500">No recipes found.</p> : null}
        <ul id={`${id}-results`} role="listbox" aria-label="Recipe search results" className="max-h-64 overflow-y-auto">
          {recipes.map((recipe, index) => <li key={recipe.id} id={`${id}-option-${index}`} role="option" aria-selected={active === index} onMouseDown={event => event.preventDefault()} onClick={() => select(recipe)} className={`cursor-pointer px-3 py-2.5 text-xs text-zinc-800 hover:bg-red-50 ${active === index ? "bg-red-50" : ""}`}>{recipe.name}</li>)}
        </ul>
        {!loading && !error && total > recipes.length && <p className="border-t border-zinc-100 p-2 text-[0.65rem] text-zinc-500">Showing {recipes.length} of {total} recipes. Type to narrow your search.</p>}
      </div>}
      {selected.id && selected.name && <div className="mt-3 flex items-center gap-3">
        <a href={recipeUrl.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"><span className="truncate">{selected.name}</span><ExternalLink size={12} className="shrink-0" /></a>
        <ActionButton type="button" aria-label="Remove linked recipe" onClick={() => { change({id:"",name:""}); setQuery(""); setOpen(false); }} className="rounded p-1 text-zinc-500 hover:bg-red-50 hover:text-red-600"><X size={13} /></ActionButton>
      </div>}
    </div>
  </section>;
}
