export function crmLaunchParams(search: string, hash = ""): URLSearchParams {
  const params = new URLSearchParams(search);
  const hashQuery = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";

  new URLSearchParams(hashQuery).forEach((value, key) => params.set(key, value));
  return params;
}

/** Changing workflow must keep CRM launch intent and contact/deal identifiers intact. */
export function pricingWorkflowTarget(mode:'customer'|'bulk',search:string,hash=''):string {
  const query=crmLaunchParams(search,hash).toString();
  return `${mode==='customer'?'/customer-project':'/bulk'}${query?`?${query}`:''}`;
}

export function shouldShowPricingChoice(chooser:boolean,rememberedCustomer:boolean,search:string,hash=''):boolean {
  if(chooser||isFreshCrmCreateLaunch(search,hash))return true;
  const params=crmLaunchParams(search,hash);
  return !rememberedCustomer&&params.size===0;
}

export function isFreshCrmCreateLaunch(search: string, hash = ""): boolean {
  const params = crmLaunchParams(search, hash);
  const mode = params.get("mode");

  return params.get("source") === "crm"
    && mode !== "edit"
    && mode !== "revise"
    && !params.get("crmQuoteId")
    && !params.get("quoteId");
}
