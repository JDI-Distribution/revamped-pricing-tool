import type {BulkWorksheet} from './bulkPricing';
import {bulkTierPounds} from './bulkPricing';
import {bulkUomView} from './bulkUom';
import {formatQuoteDatePart,quoteDateFromBaseName,parseTrailingQuoteVersion,nextQuoteRevisionVersion} from './quoteVersioning';
const clean=(value:string,fallback:string)=>value.replace(/[\\/:*?"<>|]+/g,'').replace(/\s+/g,' ').trim()||fallback;
/** Naming only: selected quantities never change pricing or sum alternative tiers. */
export function bulkQuoteBaseName(worksheet:BulkWorksheet,date=new Date()){
 const products=worksheet.lines.map(line=>clean([line.product.name,line.product.sku].filter(Boolean).join(' '),'Product'));
 const quantities=worksheet.lines.map(line=>{const tier=line.tiers.find(t=>t.id===line.selectedTierId)||line.tiers[0];if(!tier)return 'No quantity';const view=bulkUomView(line,tier.quantityEntry||'lb'),value=view.displayQuantity(bulkTierPounds(line,tier));return Number.isFinite(value)?`${value.toLocaleString('en-US',{maximumFractionDigits:4})} ${clean(view.label,'lb')}`:'No quantity';});
 const identity=clean(`${products.join(' + ')}_${quantities.join(' + ')}`,'Bulk');
 return `Bulk_${identity.slice(0,105)}_${clean(worksheet.customer,'Company').slice(0,40)}_${formatQuoteDatePart(date)}`;
}
export function bulkQuoteIdentity(worksheet:BulkWorksheet,currentName:string,previous:Record<string,unknown>,asNew=false,names:string[]=[],date=new Date()){
 const automatic=previous.quoteNameMode==='auto'&&previous.quoteNameManuallyRenamed!==true;
 const namingDate=!asNew&&automatic?quoteDateFromBaseName(String(previous.quoteBaseName||''))||date:date;
 const baseName=bulkQuoteBaseName(worksheet,namingDate);
 let version=asNew?nextQuoteRevisionVersion(baseName,names,currentName):Number(previous.quoteVersion)||parseTrailingQuoteVersion(currentName)||1;
 if(!asNew&&names.some(name=>name.toLowerCase()===`${baseName}_v${version}`.toLowerCase()))version=nextQuoteRevisionVersion(baseName,names,currentName);
 const generated=`${baseName}_v${version}`;
 return {name:generated,metadata:{quoteBaseName:baseName,quoteVersion:version,quoteNameMode:'auto',quoteNameManuallyRenamed:false}};
}
