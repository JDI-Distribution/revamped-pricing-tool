const fs=require('fs'),crypto=require('crypto');
const original=JSON.parse(fs.readFileSync('output/quote-audit/original-quotes.json','utf8'));
const records=structuredClone(original),time=new Date().toISOString();
for(const r of records){const s=r.quote_data;if(s.bulkWorksheet){const l=s.bulkWorksheet.lines[0];l.charges=[{id:'bulk-bag-'+crypto.randomUUID(),description:'1 lb bag',basis:'per_unit',amount:'0.13',unitWeightLb:'1',unitsPerItem:'1',enabled:true},{id:'bulk-label-'+crypto.randomUUID(),description:'Label (one per 1 lb bag)',basis:'per_unit',amount:'0.05',unitWeightLb:'1',unitsPerItem:'1',enabled:true}];}else{
 const old=s.packagingLevels[0].cpoRequiredQty,qty=old===2000?2500:old,first=s.packagingLevels[0],carton=s.packagingLevels[1];
 s.customer.productSku='BKS812';first.units=qty;first.cpoRequiredQty=qty;
 Object.assign(carton,{customLevelName:'11x8x6',packagingType:'11x8x6',customTypeName:'',units:24,cpoRequiredQty:Math.ceil(qty/24),costPerUnit:0.79,packagingWeightG:227,packagingWeightUnit:'g',packagingCostItemId:'56569000000460060',packagingCategory:'Shippers',packagingSubcategory:'Cases/Cartons'});
 for(const p of s.coPackingProcesses)p.units=p.units*qty/old;
 if(+s.formData.ppuDenominator===old)s.formData.ppuDenominator=String(qty);
 for(const m of s.moqRows){if(+m.individualUnits===old)m.individualUnits=String(qty);if(+m.moq===old)m.moq=String(qty);if(+m.unitsPerInner===12)m.unitsPerInner='24';}
 s.customer.projectOverview=`Project Overview: ${qty.toLocaleString('en-US')} 4oz White Snowflake Shakers, 60 g per unit, SKU BKS812. Packed 24 shakers per 11x8x6 carton; ${Math.ceil(qty/24).toLocaleString('en-US')} cartons for delivery. Carrier shipping is entered as a separate manual charge.`;
 const rename=v=>String(v||'').replaceAll('BKS612','BKS812').replaceAll('bks612','bks812').replaceAll('_2,000_','_2,500_');
 r.quote_name=rename(r.quote_name);s.quoteBaseName=rename(s.quoteBaseName);s.quoteFamilyKey=rename(s.quoteFamilyKey);
 }
 s.quoteAuditLog=[...(s.quoteAuditLog||[]),{id:crypto.randomUUID(),action:'updated',timestamp:time,user:'Codex',changes:s.bulkWorksheet?['Replace labelling charge with $0.13 bag and $0.05 label per 1-lb unit; total cost basis $3.88/lb']:['SKU BKS812','Case pack 24; 11x8x6 carton at $0.79 and 227 g','Replace 2,000-unit tier with 2,500 where applicable; rescale production and packaging quantities'],details:'User-requested Development quote correction. Original snapshots backed up. Selling PPU, labor rates, efficiency allowances, schedule buffer and CRM archive references preserved.'}];
}
fs.writeFileSync('output/quote-audit/corrected-quotes.json',JSON.stringify(records,null,2));
console.log('Prepared four corrected quotes; pending engine validation.');
