// Pulls functions out of the inline app script so tests can run them in node:vm.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const source = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
export function extract(pattern) {
  const match = source.match(pattern);
  assert.ok(match, `Missing app function: ${pattern}`);
  return match[0];
}
