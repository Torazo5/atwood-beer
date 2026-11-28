import assert from "node:assert/strict";
import { test } from "node:test";
import { anon, newUser, uniqueName } from "./local-supabase.mjs";

test("an anonymous user can create their own profile and anyone can read it", async () => {
  const name = uniqueName();
  const { id } = await newUser(name);
  const { data, error } = await anon().from("profiles").select("id, display_name").eq("id", id).single();
  assert.equal(error, null);
  assert.equal(data.display_name, name);
});

test("signed-out visitors can't create profiles", async () => {
  const { error } = await anon().from("profiles").insert({ display_name: uniqueName() });
  assert.equal(error?.code, "42501");
});

test("you can't create a profile for someone else", async () => {
  const other = await newUser();
  const me = await newUser();
  const { error } = await me.client.from("profiles").insert({ id: other.id, display_name: uniqueName() });
  assert.equal(error?.code, "42501");
});

test("you can rename yourself but not someone else", async () => {
  const theirName = uniqueName();
  const them = await newUser(theirName);
  const me = await newUser(uniqueName());
  const newName = uniqueName();
  const mine = await me.client.from("profiles").update({ display_name: newName }).eq("id", me.id).select();
  assert.equal(mine.error, null);
  assert.equal(mine.data[0].display_name, newName);
  const theirs = await me.client.from("profiles").update({ display_name: uniqueName() }).eq("id", them.id).select();
  assert.deepEqual(theirs.data, [], "RLS should hide their row from the update");
  const { data } = await anon().from("profiles").select("display_name").eq("id", them.id).single();
  assert.equal(data.display_name, theirName);
});

test("display names are unique, ignoring case", async () => {
  const name = uniqueName("Dup");
  await newUser(name);
  const second = await newUser();
  const { error } = await second.client.from("profiles").insert({ display_name: name.toLowerCase() });
  assert.equal(error?.code, "23505");
});

test("display names are 1-24 characters with no outer spaces", async () => {
  const { client } = await newUser();
  for (const display_name of ["", "x".repeat(25), " padded "]) {
    const { error } = await client.from("profiles").insert({ display_name });
    assert.equal(error?.code, "23514", JSON.stringify(display_name));
  }
  const { error } = await client.from("profiles").insert({ display_name: "y".repeat(18) + uniqueName("").slice(0, 6) });
  assert.equal(error, null, "24 characters is allowed");
});

test("signed-in users can still read the shared total", async () => {
  const { client } = await newUser(uniqueName());
  const { data, error } = await client.from("beer_counter").select("total").eq("id", 1).single();
  assert.equal(error, null);
  assert.ok(Number.isSafeInteger(Number(data.total)));
});
