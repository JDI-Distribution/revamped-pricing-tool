import { test } from "node:test";
import assert from "node:assert/strict";
import { recipeIdFromUrl, rememberRecipeLink, pendingRecipeLink, clearPendingRecipeLink, recipeLinkPath } from "../src/recipeLinks.js";

const id = "a_1786992664513";
const memoryStorage = () => {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};

test("reads a direct recipe URL and creates the canonical link", () => {
  assert.equal(recipeIdFromUrl(`https://recipebook.catalystappsail.com/?id=${id}`), id);
  assert.equal(recipeIdFromUrl(`https://recipebook.catalystappsail.com/?from=pricing&id=${id}`), id);
  assert.equal(recipeLinkPath(id), `/?id=${id}`);
});

test("ignores missing, malformed, and path-like IDs", () => {
  for (const url of ["invalid", "https://recipebook.catalystappsail.com/", "https://recipebook.catalystappsail.com/?id=", "https://recipebook.catalystappsail.com/?id=a_../other", "https://recipebook.catalystappsail.com/?id=https://example.com"])
    assert.equal(recipeIdFromUrl(url), null);
});

test("preserves the recipe in the same tab through login and clears it after return", () => {
  const storage = memoryStorage();
  rememberRecipeLink(storage, id, 1000);
  assert.equal(pendingRecipeLink(storage, 2000), id);
  clearPendingRecipeLink(storage);
  assert.equal(pendingRecipeLink(storage, 2000), null);
});

test("expires abandoned login destinations after 30 minutes", () => {
  const storage = memoryStorage();
  rememberRecipeLink(storage, id, 1000);
  assert.equal(pendingRecipeLink(storage, 1000 + 30 * 60 * 1000), null);
  assert.equal(pendingRecipeLink(storage, 0), null);
});

test("unavailable browser storage does not block the app", () => {
  const storage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  rememberRecipeLink(storage, id);
  assert.equal(pendingRecipeLink(storage), null);
  clearPendingRecipeLink(storage);
});
