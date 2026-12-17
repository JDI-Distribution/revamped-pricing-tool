import {apiUrl} from './api';
import {readCachedJson} from './readCache';
export interface SavedQuoteRecord {id:string;quote_name:string;created_at:string;modified_at:string;quote_data?:unknown;quote_data_error?:string}
/** One bounded SELECT/page, instead of a list SELECT followed by N detail SELECTs. */
async function readPages(force:boolean,includeData:boolean):Promise<SavedQuoteRecord[]>{
  const result:SavedQuoteRecord[]=[],seen=new Set<string>();let after='';
  do{
    const url=apiUrl(`/quotes?includeData=${includeData?1:0}&limit=50${after?`&after=${encodeURIComponent(after)}`:''}`);
    const page=await readCachedJson<{items:SavedQuoteRecord[];nextCursor:string|null}>(url,{force});
    if(!Array.isArray(page.items))throw new Error('The saved quote list response is invalid.');
    result.push(...page.items);
    after=page.nextCursor||'';
    if(after&&(!/^\d+$/.test(after)||seen.has(after)))throw new Error('The saved quote page cursor did not advance.');
    seen.add(after);
  }while(after);
  return result;
}

export const readSavedQuotes=(force=false)=>readPages(force,true);
export const readQuoteNames=(force=false)=>readPages(force,false);
