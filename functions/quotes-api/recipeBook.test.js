const { test } = require("node:test");
const assert = require("node:assert/strict");
const { searchRecipeBook } = require("./recipeBook");

test("searches all recipe names, including drafts, and exposes only link metadata", async () => {
  const fetchImpl = async (url, options) => {
    assert.equal(url, "https://recipebook.catalystappsail.com/api/analyses");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Accept, "application/json");
    return { ok: true, json: async () => [
      { id: "gold", name: " Gold Brew ", data: { secret: "ingredients" } },
      { id: "draft", name: "Brew Draft", isDraft: true },
      { id: "pink", name: "Pink Luster" },
      { id: "broken" }, null,
    ] };
  };
  assert.deepEqual(await searchRecipeBook(" BREW ", fetchImpl), {
    recipes: [{ id: "draft", name: "Brew Draft" }, { id: "gold", name: "Gold Brew" }], total: 2,
  });
  assert.deepEqual(await searchRecipeBook("missing", fetchImpl), { recipes: [], total: 0 });
});

test("limits browsing results but searches recipes beyond the first page", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => Array.from({ length: 75 }, (_, i) => ({ id: String(i), name: `Recipe ${i}` })) });
  const all = await searchRecipeBook("", fetchImpl);
  assert.equal(all.total, 75);
  assert.equal(all.recipes.length, 50);
  assert.deepEqual(await searchRecipeBook("Recipe 74", fetchImpl), { recipes: [{ id: "74", name: "Recipe 74" }], total: 1 });
});

test("rejects failed or malformed upstream responses", async () => {
  await assert.rejects(searchRecipeBook("", async () => ({ ok: false })), /unavailable/);
  await assert.rejects(searchRecipeBook("", async () => ({ ok: true, json: async () => ({ error: "sign in" }) })), /unexpected/);
  await assert.rejects(searchRecipeBook("", async () => { throw new Error("network"); }), /network/);
});
