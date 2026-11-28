import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { extract } from "./app-source.mjs";

const node = (tag) => ({ tag, className: "", textContent: "", hidden: false, children: [], append(...kids) { this.children.push(...kids); }, replaceChildren(...kids) { this.children = kids; } });
const context = {
  document: { createElement: node },
  leadersList: node("ol"),
  leadersEmpty: node("p"),
  profile: { id: "me" },
};
runInNewContext(`${extract(/function renderLeaderboard\(rows\) \{[\s\S]*?\n      \}/)}
this.render = renderLeaderboard;`, context);

context.render([
  { user_id: "a", display_name: "Ada", beers: 9 },
  { user_id: "me", display_name: "<img src=x onerror=alert(1)>", beers: 4 },
]);
const items = context.leadersList.children;
assert.equal(context.leadersEmpty.hidden, true);
assert.deepEqual(items.map((item) => item.children.map((child) => String(child.textContent))), [["1", "Ada", "9"], ["2", "<img src=x onerror=alert(1)> (you)", "4"]], "names are set as text, never HTML");
assert.deepEqual(items.map((item) => item.className), ["leader", "leader is-you"], "your row is highlighted");

context.render([]);
assert.equal(context.leadersList.children.length, 0);
assert.equal(context.leadersEmpty.hidden, false);
assert.equal(context.leadersEmpty.textContent, "No named pours yet. Be the first.");

console.log("Leaderboard render checks passed");
