import {describe,it,expect} from 'vitest';
import {blankBulkWorksheet} from './bulkPricing';
import {bulkQuoteBaseName,bulkQuoteIdentity} from './bulkQuoteNaming';
const date=new Date('2026-12-03T12:00:00');
function fixture(){const w=blankBulkWorksheet();w.customer='Buyer';w.lines[0].product.name='Sprinkles';w.lines[0].product.sku='BKS';w.lines[0].tiers[0].quantity='100.5';return w;}
describe('Bulk automatic naming',()=>{
 it('uses product, SKU, selected quantity/UOM, company and local date without changing inputs',()=>{const w=fixture(),before=JSON.stringify(w);expect(bulkQuoteBaseName(w,date)).toBe('Bulk_Sprinkles BKS_100.5 lb_Buyer_2026-12-03');expect(JSON.stringify(w)).toBe(before);});
 it('supports multiple SKUs, no missing input crashes, safe length and characters',()=>{const w=fixture();w.lines.push(structuredClone(w.lines[0]));w.lines[1].product.name='Other';expect(bulkQuoteBaseName(w,date)).toContain(' + Other');w.lines[0].product.name='X/'.repeat(200);w.customer='A/B:*?'.repeat(100);const name=bulkQuoteIdentity(w,'',{},true,[],date).name;expect(name.length).toBeLessThanOrEqual(180);expect(name).not.toMatch(/[\\/:*?"<>|]/);expect(bulkQuoteBaseName(blankBulkWorksheet(),date)).toContain('No quantity');});
 it('preserves an automatic version/date on Save and advances Save New past existing names',()=>{const w=fixture(),first=bulkQuoteIdentity(w,'',{},true,[],date);w.customer='Updated';const updated=bulkQuoteIdentity(w,first.name,first.metadata,false,[],new Date('2026-12-05T12:00:00'));expect(updated.name).toContain('_Updated_2026-12-03_v1');const copy=bulkQuoteIdentity(w,updated.name,{},true,[],date);expect(copy.name).toMatch(/_v2$/);const conflict=bulkQuoteIdentity(w,'',{},true,[copy.name],date);expect(conflict.name).toMatch(/_v3$/);});
});
