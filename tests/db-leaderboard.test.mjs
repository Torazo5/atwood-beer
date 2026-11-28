import assert from "node:assert/strict";
import { after, test } from "node:test";
import { admin, anon, newUser, uniqueName } from "./local-supabase.mjs";

const seeded = [];
after(() => Promise.all(seeded.map((id) => admin.auth.admin.deleteUser(id))));

async function seed(beers, lastPourMinutesAgo) {
  const name = uniqueName("Lb");
  const { id } = await newUser(name);
  seeded.push(id);
  const rows = Array.from({ length: beers }, (_, index) => ({
    user_id: id,
    client_pour_id: crypto.randomUUID(),
    created_at: new Date(Date.now() - (lastPourMinutesAgo + index) * 60_000).toISOString(),
  }));
  const { error } = await admin.from("pours").insert(rows);
  if (error) throw error;
  return name;
}

test("the leaderboard orders by beers, then by who got there first, and anyone can read it", async () => {
  const third = await seed(4, 1);
  const first = await seed(5, 1);
  const second = await seed(4, 10);
  const { data, error } = await anon().rpc("leaderboard");
  assert.equal(error, null);
  assert.ok(data.length <= 50);
  const mine = data.filter((row) => [first, second, third].includes(row.display_name));
  assert.deepEqual(mine.map((row) => [row.display_name, row.beers]), [[first, 5], [second, 4], [third, 4]]);
  assert.deepEqual(data.slice(0, 3).map((row) => row.display_name), [first, second, third], "they lead everyone with 1 beer");
});

test("people with a name but no pours aren't listed", async () => {
  const name = uniqueName("Lb");
  const { id } = await newUser(name);
  seeded.push(id);
  const { data } = await anon().rpc("leaderboard");
  assert.equal(data.some((row) => row.display_name === name), false);
});
