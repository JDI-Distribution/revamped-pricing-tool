import type {PackagingLevel} from './types';
/** Legacy selected components are database-sourced unless an explicit manual override is recorded. */
export function manualPackagingRate(level:PackagingLevel,kind:'label'|'tab'){
  const source=kind==='label'?level.labelCostSource:level.tabCostSource;
  if(source)return source==='manual';
  return kind==='label'?!level.labelTypeId&&!level.labelTypeName:!level.tabTypeId&&!level.tabTypeName;
}
