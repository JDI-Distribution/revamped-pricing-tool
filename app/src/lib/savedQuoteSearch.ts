/** Normalize visible quote metadata once; searching never fetches or changes snapshots. */
export function savedQuoteSearchText(values:unknown[]):string {
 return values.filter(value=>value!==null&&value!==undefined).map(String).join(' ').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().replace(/\s+/g,' ').trim();
}
export function matchesSavedQuoteSearch(text:string,query:string):boolean {
 return savedQuoteSearchText([query]).split(' ').filter(Boolean).every(term=>text.includes(term));
}
