import {describe,it,expect} from 'vitest';
import {filterProjectRequirements,newProjectRequirement,readProjectRequirements,requirementIsOverdue,safeRequirementUrl} from './projectRequirements';
import {blankBulkWorksheet,calculateBulkTier,simplifyBulkWorksheet} from './bulkPricing';
import {buildBulkQuoteSave} from './bulkQuoteSaving';

describe('quote-linked customer and project requirements',()=>{
 it('reads legacy and invalid metadata without adding data to the source',()=>{
  for(const value of [undefined,null,'','broken','{}',{version:2,items:[]},{version:1,items:null}])expect(readProjectRequirements(value)).toEqual({version:1,items:[]});
  const old=blankBulkWorksheet();expect(simplifyBulkWorksheet(old).requirements).toBeUndefined();expect(old).not.toHaveProperty('requirements');
 });
 it('round-trips customer form metadata with all editable details and no mutation',()=>{
  const item={...newProjectRequirement('1'),title:'Food safety certificate',category:'Quality',owner:'Julia',dueDate:'2027-01-02',status:'Blocked' as const,notes:'Waiting for customer',referenceUrl:'https://example.com/spec'};
  const form={projectRequirements:JSON.stringify({version:1,items:[item]})},before=JSON.stringify(form);
  expect(readProjectRequirements(JSON.parse(JSON.stringify(form)).projectRequirements).items).toEqual([item]);expect(JSON.stringify(form)).toBe(before);
 });
 it('normalizes malformed rows and duplicate IDs deterministically; retains custom categories',()=>{
  const raw={version:1,items:[null,{id:'a',title:'First',status:'unknown',owner:3},{id:'a',category:'Custom category'}]};
  const result=readProjectRequirements(raw);expect(result.items).toHaveLength(2);expect(result.items[0].status).toBe('Open');expect(result.items[0].owner).toBe('');expect(result.items[1].category).toBe('Custom category');expect(result.items[0].id).not.toBe(result.items[1].id);expect(readProjectRequirements(raw)).toEqual(result);
 });
 it('filters locally across title, owner and notes while respecting status',()=>{
  const items=[{...newProjectRequirement('a'),title:'Café labels',owner:'Deborah',notes:'Awaiting artwork',status:'Blocked' as const},newProjectRequirement('b')];
  expect(filterProjectRequirements(items,'cafe Deborah','Blocked')).toEqual([items[0]]);expect(filterProjectRequirements(items,'artwork','Complete')).toEqual([]);expect(filterProjectRequirements(items,'','')).toHaveLength(2);
 });
 it('opens only explicit web URLs; never executes saved scripts or local URLs',()=>{
  expect(safeRequirementUrl('https://example.com/spec')).toBe('https://example.com/spec');for(const value of ['javascript:alert(1)','data:text/html,test','file:///C:/secret','/relative','mailto:person@example.com',''])expect(safeRequirementUrl(value)).toBeNull();
 });
 it('flags past calendar deadlines only for unresolved requirements',()=>{
  const item={...newProjectRequirement('a'),dueDate:'2026-12-01'};expect(requirementIsOverdue(item,'2026-12-02')).toBe(true);expect(requirementIsOverdue({...item,status:'Complete'},'2026-12-02')).toBe(false);expect(requirementIsOverdue({...item,dueDate:'2026-12-02'},'2026-12-02')).toBe(false);expect(requirementIsOverdue({...item,dueDate:''},'2026-12-02')).toBe(false);
 });
 it('preserves Bulk requirements on update and copy without changing price or approval',()=>{
  const worksheet=blankBulkWorksheet();const line=worksheet.lines[0];line.product.landedCost='2';line.tiers[0].quantity='10';line.tiers[0].margin='20';const before=calculateBulkTier(line,line.tiers[0]);
  worksheet.requirements={version:1,items:[{...newProjectRequirement('a'),title:'Confirm case artwork',status:'Complete'}]};
  for(const update of [true,false]){const saved=buildBulkQuoteSave(simplifyBulkWorksheet(worksheet),'Saved requirements',{},'QA',update).bulkWorksheet;expect(saved.requirements).toEqual(worksheet.requirements);expect(calculateBulkTier(saved.lines[0],saved.lines[0].tiers[0])).toEqual(before);expect(saved.quoteApproval).toEqual(worksheet.quoteApproval);}
 });
});
