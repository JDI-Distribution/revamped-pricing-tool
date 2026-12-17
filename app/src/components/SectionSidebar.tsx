import {SidebarContent,SidebarHeader} from '@/components/ui/sidebar';
import {Button} from '@/components/ui/button';
import {PanelLeftClose,PanelLeftOpen} from 'lucide-react';
import {useProject} from '@/lib/ProjectContext';
import {useSectionRequired} from '@/lib/SectionRequiredContext';
import {customerMissingInputs,type MissingQuoteInput} from '@/lib/missingQuoteInputs';
import {inputSection} from '@/components/design-system/OutstandingInputs';
import {ActionButton} from '@/components/design-system/controls';
import Dialog from '@/components/design-system/Dialog';
import {SECTION_ICONS} from '@/components/design-system/sectionNavigation';
import {useEffect,useState,type KeyboardEvent} from 'react';
import {ChevronDown,ChevronRight,FileText,Menu} from 'lucide-react';
export interface SidebarSection {id:string;label:string;visible:boolean}
type Subsection={id:string;label:string};

export default function SectionSidebar({sections,missingInputs}:{sections:SidebarSection[];missingInputs?:MissingQuoteInput[]}){
 const project=useProject(),{notRequired}=useSectionRequired();
 const missing=missingInputs??customerMissingInputs({form:project.formData,customer:project.customer,levels:project.packagingLevels,processes:project.coPackingProcesses,fees:project.additionalFees,notRequired});
 const [railCollapsed,setRailCollapsed]=useState(()=>window.innerWidth<1280);
 const visible=sections.filter(s=>s.visible),signature=visible.map(s=>s.id).join('|');
 const [navbarHeight,setNavbarHeight]=useState(56);
 const [activeId,setActiveId]=useState(''),[mobileOpen,setMobileOpen]=useState(false);
 const [collapsed,setCollapsed]=useState<Record<string,boolean>>({});
 const [children,setChildren]=useState<Record<string,Subsection[]>>({});
 useEffect(()=>{const navbar=document.getElementById('navbar');if(!navbar)return;const sync=()=>{const height=navbar.getBoundingClientRect().height;setNavbarHeight(height);};sync();const observer=new ResizeObserver(sync);observer.observe(navbar);return()=>observer.disconnect();},[]);
 useEffect(()=>{
  const root=document.getElementById('main-sections');if(!root)return;
  let frame=0;
  const collect=()=>{const next:Record<string,Subsection[]>={};
   for(const id of signature.split('|')){const owner=document.getElementById(id);if(!owner)continue;
    const main=owner.querySelector('[data-main-section-header]');
    next[id]=Array.from(owner.querySelectorAll<HTMLElement>('[data-sidebar-label]')).filter(h=>h!==main).map(h=>({id:h.id,label:h.dataset.sidebarLabel||''}));
   }
   setChildren(previous=>{
    // Retain navigation while a main section temporarily unmounts its contents.
    for(const id of Object.keys(next)){const toggle=document.getElementById(id)?.querySelector('[data-main-section-header] button[aria-expanded]');if(toggle?.getAttribute('aria-expanded')==='false'&&!next[id].length)next[id]=previous[id]||[];}
    return JSON.stringify(previous)===JSON.stringify(next)?previous:next;
   });
  };
  collect();const observer=new MutationObserver(records=>{if(records.every(r=>(r.target as Element).closest?.('.value-morph')))return;cancelAnimationFrame(frame);frame=requestAnimationFrame(collect);});
  observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-expanded']});
  return()=>{observer.disconnect();cancelAnimationFrame(frame)};
 },[signature]);
 useEffect(()=>{
  const update=()=>{let current=signature.split('|')[0]||'';for(const id of signature.split('|')){const owner=document.getElementById(id);if(!owner)continue;const candidates=[owner,...Array.from(owner.querySelectorAll<HTMLElement>('[data-sidebar-label]')).filter(h=>h!==owner.querySelector('[data-main-section-header]'))];for(const el of candidates){if(el.getClientRects().length&&el.getBoundingClientRect().top<=navbarHeight+35)current=el.id;}}setActiveId(current);};
  update();window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);return()=>{window.removeEventListener('scroll',update);window.removeEventListener('resize',update)};
 },[signature,children,navbarHeight]);
 const scrollTo=(section:SidebarSection,child?:Subsection)=>{
  const owner=document.getElementById(section.id);if(!owner)return;
  const toggle=owner.querySelector<HTMLButtonElement>('[data-main-section-header] button[aria-expanded="false"]');toggle?.click();
  const targetLabel=child?.label;
  // React may recreate subsection IDs when reopening a collapsed main section.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{const target=child?(document.getElementById(child.id)||Array.from(owner.querySelectorAll<HTMLElement>('[data-sidebar-label]')).find(h=>h.dataset.sidebarLabel===targetLabel)):owner;if(!target)return;
   let ancestor:HTMLElement|null=target.parentElement;
   while(ancestor&&ancestor!==owner){if(ancestor.hidden){const button=ancestor.previousElementSibling?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]');button?.click();}ancestor=ancestor.parentElement;}
   target.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click();
   requestAnimationFrame(()=>{const right=document.getElementById('right-panel-scroll');const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';if(right?.contains(target)){right.scrollTo({top:target.getBoundingClientRect().top-right.getBoundingClientRect().top+right.scrollTop-8,behavior});}else window.scrollTo({top:target.getBoundingClientRect().top+scrollY-navbarHeight-12,behavior});target.querySelector<HTMLElement>('input:not([disabled]),select:not([disabled]),textarea:not([disabled])')?.focus({preventScroll:true});setActiveId(target.id);});
  }));setMobileOpen(false);
 };
 const navigateMenu=(event:KeyboardEvent<HTMLUListElement>)=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));const index=buttons.indexOf(event.target as HTMLButtonElement);if(index<0)return;event.preventDefault();buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();};
 const navItems=<ul role="menu" onKeyDown={navigateMenu} aria-label="Pricing sections" className="list-none section-tree w-full gap-1 p-2">{visible.map(s=>{const Icon=SECTION_ICONS[s.id]||FileText,items=children[s.id]||[],isParent=activeId===s.id||items.some(c=>c.id===activeId);return <li key={s.id} role="none"><div className="section-tree-row"><button role="menuitem" type="button" onClick={()=>scrollTo(s)} aria-current={activeId===s.id?'location':undefined} className={`section-tree-main ${isParent?'section-tree-parent-active':''}`}><Icon size={15} aria-hidden="true" className="shrink-0"/><span className="section-menu-label">{s.label}<small className="block text-[10px] font-normal text-muted-foreground">{notRequired[s.id]?'Not required':missing.some(item=>inputSection(item.category,!!missingInputs)===s.id)?'Needs input':'Complete'}</small></span></button>{items.length>0&&<button role="menuitem" type="button" className="section-tree-toggle" aria-label={`${collapsed[s.id]?'Expand':'Collapse'} ${s.label} subsections`} aria-expanded={!collapsed[s.id]} onClick={()=>setCollapsed(v=>({...v,[s.id]:!v[s.id]}))}>{collapsed[s.id]?<ChevronRight size={13}/>:<ChevronDown size={13}/>}</button>}</div>{items.length>0&&!collapsed[s.id]&&<ul role="group" aria-label={`${s.label} subsections`} className="section-tree-children">{items.map(c=><li key={c.id} role="none"><button role="menuitem" type="button" className="section-tree-child" aria-current={activeId===c.id?'location':undefined} onClick={()=>scrollTo(s,c)}>{c.label}</button></li>)}</ul>}</li>})}</ul>;
 return <><div data-rail-collapsed={railCollapsed} className="hidden lg:block">{railCollapsed?<Button variant="outline" size="icon-sm" className="rail-restore left-3" aria-label="Show sections" onClick={()=>setRailCollapsed(false)}><PanelLeftOpen/></Button>:<aside id="sidebar" aria-label="Quote sections" className="layout-sidebar fixed z-20 flex flex-col bg-background" style={{top:navbarHeight+16}}><SidebarHeader className="flex-row items-center justify-between px-3"><span className="font-semibold text-xs">Sections</span><Button variant="ghost" size="icon-sm" aria-label="Collapse sections" onClick={()=>setRailCollapsed(true)}><PanelLeftClose/></Button></SidebarHeader><SidebarContent>{navItems}</SidebarContent></aside>}</div><div className="lg:hidden fixed bottom-4 left-3 z-20"><ActionButton aria-label="Open sections" icon={<Menu size={16}/>} onClick={()=>setMobileOpen(true)}>Sections</ActionButton></div><Dialog title="Sections" placement="left" width={280} open={mobileOpen} onCancel={()=>setMobileOpen(false)}>{navItems}</Dialog></>;
}
