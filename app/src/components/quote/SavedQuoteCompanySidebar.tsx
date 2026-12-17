import {useMemo,useState} from 'react';
import {ActionButton} from '@/components/design-system/controls';
import {matchesSavedQuoteSearch,savedQuoteSearchText} from '@/lib/savedQuoteSearch';
import SavedQuoteSearchBox from './SavedQuoteSearchBox';
export default function SavedQuoteCompanySidebar({companies,selected,onSelect,loading}:{companies:string[];selected:string;onSelect:(company:string)=>void;loading:boolean}){
 const [search,setSearch]=useState('');
 const shown=useMemo(()=>companies.filter(company=>matchesSavedQuoteSearch(savedQuoteSearchText([company]),search)),[companies,search]);
 return <aside aria-label="Company navigation" className="saved-company-sidebar surface border border-border bg-background p-4"><h2 className="mb-4 text-sm font-semibold">Companies</h2><SavedQuoteSearchBox label="Search companies" placeholder="Find a company..." value={search} onChange={setSearch}/><nav aria-label="Filter quotes by company" className="mt-3 min-w-0"><ActionButton tone="text" aria-pressed={!selected} onClick={()=>onSelect('')} className="saved-company-button mb-1 h-auto min-h-9 w-full justify-start whitespace-normal px-3 py-2 text-left text-xs">All companies</ActionButton><ul className="list-none saved-company-list w-full gap-0.5 p-0">{shown.map(company=><li key={company}><ActionButton tone="text" aria-label={`Show quotes for ${company}`} aria-pressed={selected===company} onClick={()=>onSelect(company)} className="saved-company-button h-auto min-h-9 w-full justify-start whitespace-normal px-3 py-2 text-left text-xs leading-snug">{company}</ActionButton></li>)}</ul>{!shown.length&&<p role="status" className="px-3 py-3 text-xs text-zinc-500">{loading?'Loading companies...':search?'No companies match this search.':'No companies yet.'}</p>}</nav></aside>;
}
