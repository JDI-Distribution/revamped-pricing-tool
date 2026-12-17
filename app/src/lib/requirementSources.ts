import {assortmentActive, standardAssortment} from "./rawMaterialAssortment";
import {requirementInputCatalog} from './requirementInputCatalog';
import type {RequirementsTrackerBinding} from './projectRequirements';
import type {ProjectFormData,PackagingLevel,CoPackingProcess} from './types';
import type {CustomerInfo} from './generateQuotePDF';
import type {BulkWorksheet} from './bulkPricing';
import {readCostReview} from './internalCostReview';
type Sources=NonNullable<RequirementsTrackerBinding['sources']>;
function sources(values:Record<string,{value:unknown;uom?:string;pending?:boolean}>):Sources{
 return Object.fromEntries(requirementInputCatalog.filter(item=>Object.prototype.hasOwnProperty.call(values,item.title)).map(item=>{const source=values[item.title];return [item.id,{...source,value:source.value===null||source.value===undefined||String(source.value).trim()===''?null:String(source.value)}];}));
}
/** Only map unambiguous existing fields. Unmodelled requirements collect a separate value in the tracker. */
export function customerRequirementSources(form:ProjectFormData,customer:CustomerInfo,_levels:PackagingLevel[],_processes:CoPackingProcess[]):Sources{
 const review=readCostReview(form.internalCostReview);
 return sources({
  'Internal item identifier':{value:customer.productSku},
  'Confirmed net fill weight':{value:form.unitWeight,uom:form.unitWeightUnit||'g',pending:!(Number(form.unitWeight)>0)},
  'Current material or finished-product cost rate':assortmentActive(form.rawMaterialAssortment)?{value:standardAssortment(form,_levels).effectiveRate,uom:'$/g',pending:!standardAssortment(form,_levels).complete}:{value:form.costPerGram,uom:'$/g',pending:review.costs['raw-material']?.status==='Pending'},
 });
}
export function bulkRequirementSources(worksheet:BulkWorksheet):Sources{
 // Keep multi-SKU inputs separate: do not merge rates or configurations into a misleading single value.
 if(worksheet.lines.length!==1)return {};
 const {product}=worksheet.lines[0];
 return sources({'Internal item identifier':{value:product.sku},'Current material or finished-product cost rate':{value:product.landedCost,uom:'$/lb'}});
}
