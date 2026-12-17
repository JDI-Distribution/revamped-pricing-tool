import {TriangleAlert} from 'lucide-react';
export default function UnsavedChangesFlag({visible}:{visible:boolean}){
 return visible?<span role="status" aria-label="Unsaved changes" title="You have unsaved changes" className="inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs text-warning bg-muted h-9 max-w-full gap-1.5 rounded px-2 text-[11px] font-medium"><TriangleAlert size={14} className="shrink-0" aria-hidden="true"/><span className="navbar-unsaved-label whitespace-nowrap">You have unsaved changes</span><span className="navbar-unsaved-short whitespace-nowrap" aria-hidden="true">Unsaved changes</span></span>:null;
}
