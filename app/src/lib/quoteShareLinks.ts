const normalizeBasePath = (pathname: string) =>
  pathname.endsWith("/index.html") ? pathname.slice(0, -"/index.html".length) + "/" : pathname;

export const savedQuoteHash = (id: string, route = "/") => {
  const path = route.startsWith("/") ? route : `/${route}`;
  return `#${path}?quoteId=${encodeURIComponent(id)}`;
};

export const buildSavedQuoteUrl = (id: string, route = "/") => {
  if (typeof window === "undefined") return savedQuoteHash(id, route);
  const basePath = normalizeBasePath(window.location.pathname);
  return `${window.location.origin}${basePath}${savedQuoteHash(id, route)}`;
};

export const currentHashRoute = () => {
  if (typeof window === "undefined") return "/";
  const hash = window.location.hash || "#/";
  const route = hash.slice(1).split("?")[0] || "/";
  return route.startsWith("/") ? route : `/${route}`;
};

export const savedQuoteIdFromLocation = (search: string, hash: string) => {
  const hashQuery = hash.includes("?") ? hash.split("?")[1] : "";
  const hashParams = new URLSearchParams(hashQuery);
  const pageParams = new URLSearchParams(search);
  return hashParams.get("quoteId")
    || hashParams.get("savedQuoteId")
    || hashParams.get("quoteShareId")
    || pageParams.get("quoteId")
    || pageParams.get("savedQuoteId")
    || pageParams.get("quoteShareId");
};

export const replaceCurrentUrlWithSavedQuote = (id: string, route = currentHashRoute()) => {
  if (typeof window === "undefined") return;
  const basePath = normalizeBasePath(window.location.pathname);
  window.history.replaceState(window.history.state, "", `${basePath}${savedQuoteHash(id, route)}`);
};

export const clearSavedQuoteUrl = (route = "/") => {
  if (typeof window === "undefined") return;
  const basePath = normalizeBasePath(window.location.pathname);
  const path = route.startsWith("/") ? route : `/${route}`;
  window.history.replaceState(window.history.state, "", `${basePath}#${path}`);
};
