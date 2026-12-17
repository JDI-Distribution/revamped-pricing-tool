import {requirementInputCatalog,requirementInputGroups} from './requirementInputCatalog';
import {requirementDefinition} from './requirementInputCompatibility';
import {newProjectRequirement,type ProjectRequirement,type RequirementsTrackerBinding} from './projectRequirements';
import type {MissingQuoteInput} from './missingQuoteInputs';

const categories=new Set<string>(requirementInputGroups.map(group=>group.category));
/** Keep historical metadata intact, but exclude retired categories from all tracker actions. */
export const requirementCategoryEnabled=(category:string)=>categories.has(category.trim());

export function checklistChoices(_missing:MissingQuoteInput[],saved:ProjectRequirement[]){
 // Current quote validation still drives completion, but never adds a second,
 // project-specific taxonomy beside the supplied workbook's generic definitions.
 return requirementInputCatalog.flatMap(definition=>{
  const matches=saved.filter(item=>requirementDefinition(item.id)?.id===definition.id);
  return matches.length?matches.map(item=>({...definition,id:item.id})):[definition];
 });
}
export function selectChecklistInput(choice:{id:string;title:string;category:string;uom?:string}):ProjectRequirement{
 return {...newProjectRequirement(choice.id),id:choice.id,title:choice.title,category:choice.category,...(choice.uom?{uom:choice.uom}:{})};
}
export function requirementProvided(item:ProjectRequirement,missing:MissingQuoteInput[],sources:RequirementsTrackerBinding['sources']={}){
 const definition=requirementDefinition(item.id),source=sources[item.id]||(definition?sources[definition.id]:undefined);
 if(source)return !source.pending&&source.value!==null&&source.value.trim()!=='';
 if(item.id.startsWith('input:'))return !missing.some(input=>input.id===item.id);
 return typeof item.inputValue==='string'&&item.inputValue.trim()!=='';
}
export const validRequirementOwner=(value:string)=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@jdidistribution\.com$/i.test(value.trim());
export interface RequirementResponse {owner:string;value:string;source?:string;receivedAt?:string}
export type RequirementResponses=Record<string,RequirementResponse>;
export function receivedResponse(item:ProjectRequirement,responses:RequirementResponses={}){
 const response=responses[item.id];return response&&response.owner.trim().toLowerCase()===item.owner.trim().toLowerCase()&&response.value.trim()!==''?response:undefined;
}
export function requirementReceived(item:ProjectRequirement,missing:MissingQuoteInput[],sources:RequirementsTrackerBinding['sources']={},responses:RequirementResponses={}){
 return !!receivedResponse(item,responses)||typeof item.inputValue==='string'&&item.inputValue.trim()!==''||requirementProvided(item,missing,sources);
}
export function requirementProgress(items:ProjectRequirement[],missing:MissingQuoteInput[]=[],sources:RequirementsTrackerBinding['sources']={},responses:RequirementResponses={}){
 const active=items.filter(item=>!!requirementDefinition(item.id)),total=active.length,received=active.filter(item=>requirementReceived(item,missing,sources,responses)).length;
 const receivedPercent=total?Math.round(received/total*1000)/10:0;
 return {total,received,missing:total-received,receivedPercent,missingPercent:total?Math.round((100-receivedPercent)*10)/10:0};
}
export function requirementNotificationGroups(items:ProjectRequirement[],missing:MissingQuoteInput[],sources:RequirementsTrackerBinding['sources']={},responses:RequirementResponses={}){
 const groups=new Map<string,ProjectRequirement[]>();
 for(const item of items){if(!requirementDefinition(item.id)||!requirementCategoryEnabled(item.category)||requirementReceived(item,missing,sources,responses)||!validRequirementOwner(item.owner))continue;const owner=item.owner.trim().toLowerCase();groups.set(owner,[...(groups.get(owner)||[]),item]);}
 return [...groups].map(([owner,items])=>({owner,items}));
}
