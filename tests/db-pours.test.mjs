import assert from "node:assert/strict";
import { test } from "node:test";
import { anon, newUser, total, uniqueName } from "./local-supabase.mjs";

const pour = (client, id = crypto.randomUUID()) => client.rpc("record_pour", { p_client_pour_id: id }).single();

test("a pour adds one to the total and returns your own count", async () => {
  const { client } = await newUser(uniqueName());
  const before = await total();
  const { data, error } = await pour(client);
  assert.equal(error, null);
  assert.equal(Number(data.total), before + 1);
  assert.equal(data.mine, 1);
  assert.equal(await total(), before + 1);
});

test("two people pouring at the same moment add 2", async () => {
  const [a, b] = await Promise.all([newUser(uniqueName()), newUser(uniqueName())]);
  const before = await total();
  const results = await Promise.all([pour(a.client), pour(b.client)]);
  results.forEach(({ error }) => assert.equal(error, null));
  assert.equal(await total(), before + 2);
});

test("a repeated client_pour_id counts once, even when sent concurrently", async () => {
  const { client } = await newUser(uniqueName());
  const id = crypto.randomUUID();
  const before = await total();
  const results = await Promise.all([pour(client, id), pour(client, id), pour(client, id)]);
  results.forEach(({ error }) => assert.equal(error, null, "a replay is not throttled"));
  const retry = await pour(client, id);
  assert.equal(retry.error, null);
  assert.equal(retry.data.mine, 1);
  assert.equal(await total(), before + 1);
});

test("pouring needs a session and a name", async () => {
  const before = await total();
  const signedOut = await pour(anon());
  assert.equal(signedOut.error?.code, "42501");
  const { client } = await newUser();
  const nameless = await pour(client);
  assert.equal(nameless.error?.hint, "no_profile");
  assert.equal(await total(), before);
});

test("bursts from one person are throttled", async () => {
  const { client } = await newUser(uniqueName());
  const before = await total();
  const results = await Promise.all(Array.from({ length: 5 }, () => pour(client)));
  assert.equal(results.filter(({ error }) => !error).length, 1);
  results.filter(({ error }) => error).forEach(({ error }) => assert.equal(error.hint, "throttled"));
  assert.equal(await total(), before + 1);
});

test("pours can only be written through record_pour, and only your own are readable", async () => {
  const me = await newUser(uniqueName());
  const them = await newUser(uniqueName());
  await pour(me.client);
  await pour(them.client);
  const insert = await me.client.from("pours").insert({ client_pour_id: crypto.randomUUID() });
  assert.equal(insert.error?.code, "42501");
  const { data } = await me.client.from("pours").select("user_id");
  assert.deepEqual(data.map((row) => row.user_id), [me.id]);
  const signedOut = await anon().from("pours").select("id");
  assert.equal(signedOut.error?.code, "42501");
});

test("anon still can't call add_beers, and authenticated users can't either", async () => {
  const { client } = await newUser(uniqueName());
  const { error } = await client.rpc("add_beers", { p_amount: 1000000000 });
  assert.equal(error?.code, "42501");
});
