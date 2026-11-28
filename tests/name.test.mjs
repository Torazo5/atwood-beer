import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { extract } from "./app-source.mjs";

const calls = [];
let insertError = null;
let session = null;
const context = {
  profile: null,
  nameInput: { value: "  Sam  " },
  nameError: { textContent: "" },
  nameSubmit: { disabled: false },
  nameDialog: { open: true, close() { this.open = false; } },
  showView(view) { calls.push(["view", view]); },
  supabase: {
    auth: {
      async getSession() { return { data: { session } }; },
      async signInAnonymously() { calls.push(["signIn"]); session = { user: { id: "u1" } }; return { data: session, error: null }; },
    },
    from(table) {
      return { insert(row) { calls.push(["insert", table, row]); return { select: () => ({ single: async () => ({ data: insertError ? null : { id: "u1", display_name: row.display_name }, error: insertError }) }) }; } };
    },
  },
};
runInNewContext(`${extract(/async function saveName\(event\) \{[\s\S]*?\n      \}/)}
this.saveName = saveName; `, context);
const submit = () => context.saveName({ preventDefault() {} });

insertError = { code: "23505" };
await submit();
assert.equal(context.nameError.textContent, "That name's taken. Try another.");
assert.equal(context.nameDialog.open, true, "a taken name keeps the dialog open");
assert.equal(context.profile, null);
assert.equal(context.nameSubmit.disabled, false);

insertError = null;
calls.length = 0;
await submit();
assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["insert", "profiles", { display_name: "Sam" }], ["view", "pour"]], "an existing session is reused and the name is trimmed");
assert.equal(context.profile.display_name, "Sam");
assert.equal(context.nameDialog.open, false);

session = null;
calls.length = 0;
await submit();
assert.equal(calls[0][0], "signIn", "the first name signs in anonymously first");

context.nameInput.value = "   ";
calls.length = 0;
await submit();
assert.deepEqual(calls, [], "blank names are rejected locally");
assert.equal(context.nameError.textContent, "Type a name first.");

console.log("Name prompt checks passed");
