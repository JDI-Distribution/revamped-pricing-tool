import {requirementInputCatalog} from './requirementInputCatalog';

/** Only equivalent historical inputs are mapped. Never merge values or reinterpret
 * a partial input as a complete composite input from the new checklist. */
const aliases:Record<string,string>={
 'input:sku':'PRD-01','input:fill':'PRD-03','input:raw-material':'ING-01',
 'catalog:Product and landed costs:Product / material identifier':'PRD-01',
 'catalog:Volume and inventory:Net weight per finished unit':'PRD-03',
 'catalog:Yield and losses:Declared net fill':'PRD-03',
 'catalog:Product and landed costs:Product cost':'ING-01',
 'catalog:Ingredient / material purchasing:Ingredient / material unit cost':'ING-04',
 'catalog:Yield and losses:Batching / processing loss percentage':'YLD-02',
 'catalog:Yield and losses:Packaging waste percentage':'YLD-04',
 'catalog:Packaging materials:Closure cost':'PKG-02',
 'catalog:Packaging materials:Seal / liner cost':'PKG-03',
 'catalog:Packaging materials:Product label cost':'PKG-04',
 'catalog:Packaging materials:Pallet cost':'SHP-02',
 'catalog:Volume and inventory:Finished units per case':'SHP-04',
 'catalog:Volume and inventory:Cases per pallet':'SHP-05',
 'catalog:Production and handling:Operator count':'LBR-04',
};
const definitions=new Map<string,typeof requirementInputCatalog[number]>(requirementInputCatalog.map(input=>[input.id,input]));
export function requirementDefinition(id:string){return definitions.get(aliases[id]?`catalog:${aliases[id]}`:id);}
