export const API_BASE = "/server/quotes-api";

export function apiUrl(path = "") {
  if (!path) return API_BASE;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export function isCatalystDevelopmentEnvironment() {
  if (typeof window === "undefined") return import.meta.env.DEV;
  const hostname = window.location.hostname.toLowerCase();
  return import.meta.env.DEV || hostname === "localhost" || hostname === "127.0.0.1" || hostname.includes(".development.");
}
