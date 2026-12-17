type Location={pathname:string;search:string};
/** Customer preview shares its live project; a different saved ID replaces it. */
export function leavesWorksheet(current:Location,next:Location,currentProjectId?:string){
  const customer=(path:string)=>['/','/customer-project','/quote'].includes(path);
  if(current.pathname===next.pathname&&current.search===next.search)return false;
  const id=(location:Location)=>{const params=new URLSearchParams(location.search);return params.get('quoteId')||params.get('savedQuoteId')||params.get('quoteShareId')||'';};
  return !(customer(current.pathname)&&customer(next.pathname)&&(currentProjectId||id(current))===id(next));
}
