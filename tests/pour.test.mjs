import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
function extract(pattern) {
  const match = source.match(pattern);
  assert.ok(match, `Missing app function: ${pattern}`);
  return match[0];
}

const appCode = [
  extract(/function pourFromTilt\(tilt\) \{[^\n]+\}/),
  extract(/function tiltFromGravity\(x, y\) \{[^\n]+\}/),
  extract(/function receiveMotion\([^\n]+/),
  extract(/function updatePour\(value\) \{[\s\S]*?\n      \}/),
  extract(/function resetPour\([^\n]+/),
].join("\n");

const element = () => ({
  hidden: false,
  textContent: "",
  style: { setProperty() {} },
  classList: { toggle() {} },
});
const fallback = element();
fallback.hidden = true;
const context = {
  personalBeers: 0,
  countedThisPour: false,
  motionEnabled: true,
  awaitingUpright: true,
  gravityX: null,
  gravityY: null,
  gravityTilt: null,
  sensorEvents: 0,
  status: element(),
  pourStage: element(),
  newBeer: element(),
  enableMotion: element(),
  fallback,
  tiltControl: { value: 0 },
  meter: Array.from({ length: 5 }, element),
  localStorage: { setItem() {} },
  storageKey: "test",
  navigator: {},
  updatePersonalTotals() {},
  renderDebug() {},
};

runInNewContext(`${appCode}
this.drive = (x, y) => receiveMotion({ accelerationIncludingGravity: { x, y } });
this.count = () => personalBeers;
this.angle = tiltFromGravity;
this.reset = resetPour;`, context);

assert.equal(context.angle(0, -9.8), 0, "upright should work with either Y sign");
assert.equal(Math.round(context.angle(6.9, -6.9)), 45, "side tilt should work with either Y sign");

function holdAt(degrees) {
  const radians = degrees * Math.PI / 180;
  const x = 9.8 * Math.sin(radians);
  const y = 9.8 * Math.cos(radians);
  for (let event = 0; event < 20; event += 1) context.drive(x, y);
}

holdAt(0);
holdAt(55);
assert.equal(context.count(), 0, "halfway tilt should not count");
holdAt(80);
assert.equal(context.count(), 1, "holding at 80° should finish the pour");
context.reset();
holdAt(80);
assert.equal(context.count(), 1, "next beer must wait until upright");
holdAt(0);
holdAt(80);
assert.equal(context.count(), 2, "next upright-to-tilt gesture should count once");
context.reset();
for (let event = 0; event < 20; event += 1) context.drive(0, -9.8);
const tilt80 = 80 * Math.PI / 180;
for (let event = 0; event < 20; event += 1) {
  context.drive(9.8 * Math.sin(tilt80), -9.8 * Math.cos(tilt80));
}
assert.equal(context.count(), 3, "opposite Y sign should still complete a pour");

console.log("Pour motion checks passed");
