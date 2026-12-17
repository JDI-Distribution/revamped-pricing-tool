import {describe,it,expect} from 'vitest';
import {manualPackagingRate} from './manualCostStatus';
import type {PackagingLevel} from './types';
const level=(data:Partial<PackagingLevel>)=>data as PackagingLevel;
describe('manual cost status visibility',()=>{
 it('keeps flags on manually entered rates without a database selection',()=>{expect(manualPackagingRate(level({}),'label')).toBe(true);expect(manualPackagingRate(level({}),'tab')).toBe(true);});
 it('hides flags for saved database selections',()=>{expect(manualPackagingRate(level({labelTypeId:'db-label'}),'label')).toBe(false);expect(manualPackagingRate(level({tabTypeName:'Database tab'}),'tab')).toBe(false);});
 it('shows a flag for a manual override of a database price, including zero',()=>{const input=level({labelTypeId:'db-label',labelPrintCost:0,labelCostSource:'manual'}),before=JSON.stringify(input);expect(manualPackagingRate(input,'label')).toBe(true);expect(JSON.stringify(input)).toBe(before);});
 it('hides the flag after reselecting the database source',()=>expect(manualPackagingRate(level({tabTypeId:'db-tab',tabCostSource:'database'}),'tab')).toBe(false));
});
