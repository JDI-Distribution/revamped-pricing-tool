import {describe,it,expect} from 'vitest';
import {requirementInputCatalog,requirementInputGroups} from './requirementInputCatalog';
import {requirementProgress,requirementReceived,checklistChoices,selectChecklistInput,requirementProvided,requirementNotificationGroups,validRequirementOwner} from './requirementChecklist';
import {readProjectRequirements} from './projectRequirements';
import {bulkRequirementSources} from './requirementSources';
import {blankBulkWorksheet,calculateBulkTier} from './bulkPricing';

describe('selected requirements checklist',()=>{
 it('covers each workbook input exactly once in its 14 operational categories',()=>{
  const counts={PRD:4,ING:7,YLD:4,PKG:7,SHP:5,DIM:5,LBR:8,QA:4,OVH:4,STO:3,CDU:6,ONE:6,VOL:1,PGM:7};
  const expected=Object.entries(counts).flatMap(([prefix,count])=>Array.from({length:count},(_,i)=>`${prefix}-${String(i+1).padStart(2,'0')}`));
  expect(requirementInputCatalog.map(item=>item.code)).toEqual(expected);
  expect(requirementInputGroups).toHaveLength(14);expect(requirementInputCatalog).toHaveLength(71);
  expect(new Set(requirementInputCatalog.map(item=>item.id)).size).toBe(71);
  const wording=JSON.stringify(requirementInputCatalog);
  expect(wording).not.toMatch(/Albertsons|KeHE|Halloween|12.count|15 configurations|11 blends|75053|12\/10|shaker|sachet|candy|BSS106/i);
  expect(requirementInputCatalog.every(item=>item.scope&&item.uom)).toBe(true);
 });
 it('retains equivalent saved assignments with stable IDs and neutral labels without mutating saved data',()=>{
  const item={...selectChecklistInput(requirementInputCatalog[0]),id:'catalog:Volume and inventory:Net weight per finished unit',title:'Net weight per finished unit',category:'Volume and inventory',owner:'julia.wolfe@jdidistribution.com',inputValue:'95',uom:'g',notes:'Keep this note'};
  const raw={version:1,items:[item]},before=JSON.stringify(raw),read=readProjectRequirements(raw),choices=checklistChoices([],read.items);
  expect(read.items[0]).toMatchObject({id:item.id,title:'Confirmed net fill weight',category:'Product definition',owner:item.owner,inputValue:'95',uom:'g',notes:item.notes});
  expect(choices).toHaveLength(71);expect(choices.filter(choice=>choice.code==='PRD-03')).toHaveLength(1);expect(choices.find(choice=>choice.code==='PRD-03')!.id).toBe(item.id);
  expect(JSON.stringify(raw)).toBe(before);
  expect(requirementProvided(read.items[0],[],{'catalog:PRD-03':{value:null}})).toBe(false);
 });
 it('does not merge separate saved assignments that map to the same generic input',()=>{
  const old=[
   {...selectChecklistInput(requirementInputCatalog[0]),id:'catalog:Volume and inventory:Net weight per finished unit',inputValue:'95',owner:'first@jdidistribution.com'},
   {...selectChecklistInput(requirementInputCatalog[0]),id:'catalog:Yield and losses:Declared net fill',inputValue:'100',owner:'second@jdidistribution.com'},
  ];
  const saved=readProjectRequirements({version:1,items:old}),matched=checklistChoices([],saved.items).filter(item=>item.code==='PRD-03');
  expect(matched.map(item=>item.id)).toEqual(old.map(item=>item.id));
  expect(saved.items.map(item=>[item.owner,item.inputValue])).toEqual(old.map(item=>[item.owner,item.inputValue]));
 });
 it('excludes retired categories from catalog, live issues, saved selections and notifications without deleting history',()=>{
  const categories=['Compliance and recurring costs','Project Inputs and Schedule / Project Setup','Additional Costs / Costs','Labor and account support'];
  const saved=categories.map((category,index)=>({...selectChecklistInput({id:`old-${index}`,title:'Old input',category}),owner:'julia.wolfe@jdidistribution.com'}));
  const missing=saved.map(item=>({...item,explanation:'Missing'})),before=JSON.stringify(saved);
  const choices=checklistChoices(missing,saved);
  expect(choices.some(item=>categories.includes(item.category))).toBe(false);
  expect(choices.filter(item=>item.id.startsWith('catalog:'))).toHaveLength(71);
  expect(requirementNotificationGroups(saved,[])).toEqual([]);
  expect(JSON.stringify(saved)).toBe(before);
  expect(readProjectRequirements({version:1,items:saved}).items).toEqual(saved);
 });
 it('does not preselect inputs and preserves saved legacy requirements and value metadata',()=>{
  const source={version:1,items:[]};expect(readProjectRequirements(source)).toEqual(source);
  const item={...selectChecklistInput(requirementInputCatalog[0]),inputValue:'0',owner:'julia.wolfe@jdidistribution.com',sourceNote:'Workbook',uom:'lb',product:'SKU',configuration:'Case',status:'Blocked' as const};
  expect(readProjectRequirements(JSON.stringify({version:1,items:[item]})).items).toEqual([item]);
  expect(requirementProvided(item,[])).toBe(true);expect(item.status).toBe('Blocked');
  expect(checklistChoices([],[{...item,id:'legacy',category:'Old'}])).toHaveLength(71);
 });
 it('keeps blank and pending inputs unresolved, and derives completion from source changes without manual flags',()=>{
  const item=selectChecklistInput(requirementInputCatalog[0]);expect(requirementProvided(item,[])).toBe(false);
  expect(requirementProvided({...item,inputValue:'0'},[])).toBe(true);
  expect(requirementProvided(item,[],{[item.id]:{value:'0',pending:true}})).toBe(false);
  expect(requirementProvided(item,[],{[item.id]:{value:'0'}})).toBe(true);
  const linked={...item,id:'input:raw-material'},missing={id:linked.id,title:'Raw',category:'Raw',explanation:'Enter cost'};
  expect(requirementProvided(linked,[missing])).toBe(false);expect(requirementProvided(linked,[])).toBe(true);
 });
 it('groups only needed assigned inputs by owner and rejects invalid or external addresses',()=>{
  const item={...selectChecklistInput(requirementInputCatalog[0]),owner:'Julia.Wolfe@jdidistribution.com'};
  const next={...item,id:requirementInputCatalog[1].id},complete={...item,id:requirementInputCatalog[2].id,inputValue:'0'};
  expect(requirementNotificationGroups([item,next,complete,{...item,id:'unassigned',owner:''}],[])).toEqual([{owner:'julia.wolfe@jdidistribution.com',items:[item,next]}]);
  for(const value of ['Name','bad@example.com','x@jdidistribution.com.evil','x@jdidistribution.com\nBcc:x'])expect(validRequirementOwner(value)).toBe(false);
 });
 it('uses explicit per-lb source rates without mutating pricing or conflating multi-SKU rates',()=>{
  const worksheet=blankBulkWorksheet(),line=worksheet.lines[0];
  line.product.landedCost='0';const before=calculateBulkTier(line,line.tiers[0]),sources=bulkRequirementSources(worksheet),id=requirementInputCatalog.find(item=>item.code==='ING-01')!.id;
  expect(sources[id]).toEqual({value:'0',uom:'$/lb'});
  expect(calculateBulkTier(line,line.tiers[0])).toEqual(before);
  worksheet.lines.push({...line,id:'other'});expect(bulkRequirementSources(worksheet)).toEqual({});
 });
});

describe('received-input progress',()=>{
 it('counts selected inputs once, handles fractional percentages, zero, missing costs and reassigned responses',()=>{
  const items=requirementInputCatalog.slice(0,3).map(input=>({...selectChecklistInput(input),owner:'owner@jdidistribution.com'}));items[0].inputValue='0';
  const responses={[items[1].id]:{owner:'owner@jdidistribution.com',value:'0'}},sources={[items[2].id]:{value:'0',pending:true}};
  expect(requirementProgress(items,[],sources,responses)).toEqual({total:3,received:2,missing:1,receivedPercent:66.7,missingPercent:33.3});
  expect(requirementReceived({...items[1],owner:'new@jdidistribution.com'},[],{},responses)).toBe(false);
  expect(requirementProgress([],[],{},{})).toEqual({total:0,received:0,missing:0,receivedPercent:0,missingPercent:0});
 });
});
