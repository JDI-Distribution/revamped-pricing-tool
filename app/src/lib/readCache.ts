type Entry={data?:unknown;expires:number;pending?:Promise<unknown>};
const entries=new Map<string,Entry>();
let quotaUntil=0;
/** Memory only, private to this tab. No saved quote or pricing values are changed. */
export function invalidateReads(prefix=''){
  for(const key of entries.keys())if(!prefix||key.startsWith(prefix))entries.delete(key);
}
export function clearReadCache(){invalidateReads();quotaUntil=0;}
export async function fetchApi(input:RequestInfo|URL,init?:RequestInit){
  const response=await fetch(input,init),url=String(input),method=(init?.method||'GET').toUpperCase();
  if(response.ok&&!['GET','HEAD','OPTIONS'].includes(method)){
    for(const path of ['/server/quotes-api/quotes','/server/quotes-api/packaging-costs'])if(url.startsWith(path))invalidateReads(path);
  }
  return response;
}
export async function readCachedJson<T>(url:string,{force=false,ttlMs=60000}:{force?:boolean;ttlMs?:number}={}):Promise<T>{
  const now=Date.now(),existing=entries.get(url);
  if(quotaUntil>now&&!force)throw new Error('Catalyst database read allowance is exhausted. An account administrator must restore database access.');
  if(existing?.pending)return structuredClone(await existing.pending) as T;
  if(!force&&existing&&existing.expires>now)return structuredClone(existing.data) as T;
  const entry:Entry={expires:0};
  entry.pending=(async()=>{
    const response=await fetch(url,{cache:'no-store'}),body=await response.json().catch(()=>({}));
    if(!response.ok){if(body.code==='DATASTORE_QUOTA_EXCEEDED')quotaUntil=Date.now()+300000;throw new Error(body.error||`Server error ${response.status}`);}
    quotaUntil=0;
    if(entries.get(url)===entry){entry.data=body;entry.expires=Date.now()+ttlMs;}
    return body;
  })();
  entries.set(url,entry);
  try{return structuredClone(await entry.pending) as T;}catch(error){if(entries.get(url)===entry)entries.delete(url);throw error;}finally{entry.pending=undefined;}
}
