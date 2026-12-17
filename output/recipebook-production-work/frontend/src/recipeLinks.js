const PENDING_RECIPE_KEY = "rb_pending_recipe_link";
const MAX_AGE_MS = 30 * 60 * 1000;

export function validRecipeId(value) {
  return typeof value === "string" && /^a_[A-Za-z0-9_-]{1,198}$/.test(value);
}

export function recipeIdFromUrl(href) {
  try {
    const id = new URL(href).searchParams.get("id");
    return validRecipeId(id) ? id : null;
  } catch { return null; }
}

export function rememberRecipeLink(storage, id, now = Date.now()) {
  if (!validRecipeId(id)) return;
  try { storage.setItem(PENDING_RECIPE_KEY, JSON.stringify({ id, savedAt: now })); } catch {}
}

export function pendingRecipeLink(storage, now = Date.now()) {
  try {
    const saved = JSON.parse(storage.getItem(PENDING_RECIPE_KEY));
    return validRecipeId(saved?.id) && Number.isFinite(saved.savedAt) && now >= saved.savedAt && now - saved.savedAt < MAX_AGE_MS
      ? saved.id : null;
  } catch { return null; }
}

export function clearPendingRecipeLink(storage) {
  try { storage.removeItem(PENDING_RECIPE_KEY); } catch {}
}

export function recipeLinkPath(id) {
  return `/?id=${encodeURIComponent(id)}`;
}
