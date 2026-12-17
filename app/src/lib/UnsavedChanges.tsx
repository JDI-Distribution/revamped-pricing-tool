import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useBlocker,useLocation} from 'react-router-dom';
import {TriangleAlert} from 'lucide-react';
import Dialog from '@/components/design-system/Dialog';
import {ActionButton,TextInput} from '@/components/design-system/controls';
import {leavesWorksheet} from './unsavedNavigation';

let resolving=false;
export const isResolvingUnsavedChanges=()=>resolving;
type Source={projectId?:string;dirty:boolean;name:string;isNew:boolean;busy?:boolean;save:(name:string)=>Promise<boolean>;discard:()=>void};
type Guard={register:(key:symbol,source:Source)=>void;remove:(key:symbol)=>void;confirmLoss:()=>Promise<boolean>};
const Context=createContext<Guard|null>(null);
export function useUnsavedChanges(){const value=useContext(Context);if(!value)throw new Error('UnsavedChangesProvider is required');return value;}
export function useUnsavedSource(source:Source){
  const guard=useUnsavedChanges(),key=useRef(Symbol());
  useEffect(()=>{guard.register(key.current,source);});
  useEffect(()=>()=>guard.remove(key.current),[guard]);
}
export function UnsavedChangesProvider({children}:{children:ReactNode}){
  const sources=useRef(new Map<symbol,Source>()),pending=useRef<((result:boolean)=>void)|null>(null),bypass=useRef(false);
  const [dirty,setDirty]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[name,setName]=useState('');
  const active=()=>[...sources.current.values()].findLast(source=>source.dirty);
  const sync=()=>setDirty([...sources.current.values()].some(source=>source.dirty));
  const [guard]=useState<Guard>(()=>({
    register:(key,source)=>{sources.current.set(key,source);sync();},remove:key=>{sources.current.delete(key);sync();},
    confirmLoss:()=>{const source=active();if(!source)return Promise.resolve(true);if(pending.current)return Promise.resolve(false);setName(source.name);setError('');setOpen(true);return new Promise(resolve=>{pending.current=resolve;});}
  }));
  const location=useLocation();
  const blocker=useBlocker(({currentLocation,nextLocation})=>!bypass.current&&!!active()&&leavesWorksheet(currentLocation,nextLocation,active()?.projectId));
  useEffect(()=>{if(blocker.state!=='blocked')return;let live=true;void guard.confirmLoss().then(proceed=>{if(!live)return;if(proceed)blocker.proceed();else blocker.reset();});return()=>{live=false;};},[blocker,guard]);
  useEffect(()=>{
    if(!dirty)return;
    const warn=(event:BeforeUnloadEvent)=>{if(!active())return;event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
  // Full-page same-tab links also get the custom choice. External/new-tab downloads stay safe.
  useEffect(()=>{const click=(event:MouseEvent)=>{const anchor=(event.target as Element)?.closest?.('a');if(!anchor||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||anchor.target||anchor.hasAttribute('download'))return;const url=new URL(anchor.href,window.location.href);if(url.origin===locationOrigin()&&url.pathname===window.location.pathname&&url.search===window.location.search&&url.hash)return;if(!active())return;event.preventDefault();void guard.confirmLoss().then(ok=>{if(ok)window.location.assign(url.href);});};document.addEventListener('click',click);return()=>document.removeEventListener('click',click);},[guard,location]);
  const finish=(result:boolean)=>{setOpen(false);setError('');const resolve=pending.current;pending.current=null;resolve?.(result);};
  const decide=async(save:boolean)=>{
    const source=active();if(!source){finish(true);return;}if(source.busy){setError('Wait for the current save to finish.');return;}
    setBusy(true);setError('');bypass.current=true;resolving=true;
    try{if(save){if(!name.trim()){setError('Enter a quote name.');return;}if(!await source.save(name.trim())){setError('Changes could not be saved. Please try again.');return;}}else source.discard();
      // React commits the saved/restored baseline before the requested action resumes.
      await new Promise<void>(resolve=>setTimeout(resolve,0));finish(true);
    }catch(failure){setError(failure instanceof Error?failure.message:'Changes could not be saved.');}
    finally{bypass.current=false;resolving=false;setBusy(false);}
  };
  return <Context.Provider value={guard}>{children}<Dialog open={open} title="You have unsaved changes" onCancel={()=>{if(!busy)finish(false);}} closable={!busy}>
    <div className="flex items-start gap-3"><TriangleAlert size={24} className="shrink-0 text-amber-600"/><p className="text-sm">Save your changes before continuing, or discard them and return to the last saved version.</p></div>
    {active()?.isNew&&<label className="mt-4 block text-sm">Quote name<TextInput autoFocus className="mt-1 w-full" value={name} onChange={event=>setName(event.target.value)} disabled={busy}/></label>}
    {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-2"><ActionButton disabled={busy} onClick={()=>finish(false)}>Keep Editing</ActionButton><ActionButton disabled={busy} onClick={()=>void decide(false)}>Discard Changes</ActionButton><ActionButton tone="primary" loading={busy} disabled={busy} onClick={()=>void decide(true)}>Save Changes</ActionButton></div>
  </Dialog></Context.Provider>;
}
function locationOrigin(){return window.location.origin;}
