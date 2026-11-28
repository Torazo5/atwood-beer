import assert from "node:assert/strict";
import { test } from "node:test";
import { admin, anon, total } from "./local-supabase.mjs";

test("anyone can read the shared total", async () => {
  const { data, error } = await anon().from("beer_counter").select("total").eq("id", 1).single();
  assert.equal(error, null);
  assert.ok(Number.isSafeInteger(Number(data.total)));
});

test("anon can't call add_beers or edit the counter", async () => {
  const before = await total();
  const { error } = await anon().rpc("add_beers", { p_amount: 1 });
  assert.equal(error?.code, "42501");
  // Prod relies on RLS here (no update policy), so the update silently matches no rows.
  const update = await anon().from("beer_counter").update({ total: 0 }).eq("id", 1).select();
  assert.ok(update.error || update.data.length === 0);
  assert.equal(await total(), before);
});

test("add_beers is atomic under concurrency", async () => {
  const before = await total();
  const results = await Promise.all(Array.from({ length: 25 }, () => admin.rpc("add_beers", { p_amount: 1 })));
  results.forEach(({ error }) => assert.equal(error, null));
  assert.equal(await total(), before + 25);
});
