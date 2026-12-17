"use strict";

const RECIPE_BOOK_ORIGIN = "https://recipebook.catalystappsail.com";

async function searchRecipeBook(query = "", fetchImpl = fetch) {
  const response = await fetchImpl(`${RECIPE_BOOK_ORIGIN}/api/analyses`, {
    signal: AbortSignal.timeout(10000),
    redirect: "error",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Recipe Book is unavailable. Please try again.");
  const records = await response.json();
  if (!Array.isArray(records)) throw new Error("Recipe Book returned an unexpected response.");
  const search = String(query).trim().toLowerCase();
  const recipes = records
    .filter(record => record && typeof record.id === "string" && record.id.length > 0 && record.id.length <= 200 && typeof record.name === "string" && record.name.trim())
    .map(record => ({ id: record.id, name: record.name.trim() }))
    .filter(record => record.name.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { recipes: recipes.slice(0, 50), total: recipes.length };
}

module.exports = { searchRecipeBook };
