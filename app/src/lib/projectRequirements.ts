import {matchesSavedQuoteSearch,savedQuoteSearchText} from './savedQuoteSearch';
import {requirementDefinition} from './requirementInputCompatibility';

export const requirementStatuses=['Open','In Progress','Blocked','Complete'] as const;
export type RequirementStatus=typeof requirementStatuses[number];
export const requirementCategories=['General','Customer','Product','Packaging','Production','Quality','Distribution','Other'] as const;
export interface ProjectRequirement {
 id:string; title:string; category:string; owner:string; dueDate:string;
 status:RequirementStatus; notes:string; referenceUrl:string;
 /** Completion is derived from the input value, never a manually selected status. */
 inputValue?:string; uom?:string; sourceNote?:string; product?:string; configuration?:string;
}
export interface ProjectRequirements {version:1;items:ProjectRequirement[]}
export interface RequirementsTrackerBinding {
 canViewValues?:boolean;
 quoteId?:string|null;
 sources?:Record<string,{value:string|null;uom?:string;pending?:boolean}>;
 missingInputs?:import('./missingQuoteInputs').MissingQuoteInput[];
 value:unknown; onChange:(value:ProjectRequirements)=>void;
 projectName:string; customerName:string; disabled?:boolean;
}
/** Missing metadata is read as empty without changing an older saved quote. */
export function readProjectRequirements(value:unknown):ProjectRequirements {
 let raw=value;
 if(typeof raw==='string'){try{raw=JSON.parse(raw);}catch{return {version:1,items:[]};}}
 if(!raw||typeof raw!=='object'||(raw as ProjectRequirements).version!==1||!Array.isArray((raw as ProjectRequirements).items))return {version:1,items:[]};
 const seen=new Set<string>();
 const items=(raw as ProjectRequirements).items.flatMap((item,index)=>{
  if(!item||typeof item!=='object')return [];
  const string=(key:keyof ProjectRequirement)=>typeof item[key]==='string'?item[key] as string:'';
  let id=string('id')||`legacy-${index}`;
  while(seen.has(id))id+=`-${index}`;
  seen.add(id);
  const extra:Partial<ProjectRequirement>={};
  for(const key of ['inputValue','uom','sourceNote','product','configuration'] as const)if(typeof item[key]==='string')extra[key]=item[key];
  const definition=requirementDefinition(id);
  return [{id,title:definition?.title||string('title'),category:definition?.category||string('category')||'General',owner:string('owner'),dueDate:string('dueDate'),status:requirementStatuses.includes(item.status)?item.status:'Open',notes:string('notes'),referenceUrl:string('referenceUrl'),...extra} satisfies ProjectRequirement];
 });
 return {version:1,items};
}
export function newProjectRequirement(id:string):ProjectRequirement {
 return {id,title:'',category:'General',owner:'',dueDate:'',status:'Open',notes:'',referenceUrl:''};
}
export function filterProjectRequirements(items:ProjectRequirement[],query:string,status:string):ProjectRequirement[]{
 return items.filter(item=>(!status||item.status===status)&&matchesSavedQuoteSearch(savedQuoteSearchText([item.title,item.category,item.owner,item.notes,item.referenceUrl]),query));
}
export function safeRequirementUrl(value:string):string|null {
 try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
/** Date-only deadlines use the user's calendar, not a UTC-midnight conversion. */
export function requirementIsOverdue(item:ProjectRequirement,today:string):boolean {
 return item.status!=='Complete'&&/^\d{4}-\d{2}-\d{2}$/.test(item.dueDate)&&item.dueDate<today;
}
