import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { extract } from "./app-source.mjs";

const appCode = [
  extract(/function pourRate\(tilt\) \{[^\n]+\}/),
  extract(/function minimumDrained\(tilt\) \{[^\n]+\}/),
  extract(/function tiltFromGravity\([^\n]+/),
  extract(/function clipLiquid\([^\n]+/),
  extract(/function polygonArea\([^\n]+/),
  extract(/function renderSurface\([^\n]+/),
  extract(/function receiveMotion\([^\n]+/),
  extract(/function animatePour\([^\n]+/),
  extract(/function updatePour\(value\) \{[\s\S]*?\n      \}/),
  extract(/function resetPour\([^\n]+/),
].join("\n");

const element = () => {
  const properties = new Map();
  return {
    hidden: false,
    textContent: "",
    style: {
      setProperty(name, value) { properties.set(name, value); },
      getPropertyValue(name) { return properties.get(name); },
    },
    classList: { toggle() {} },
  };
};
const fallback = element();
fallback.hidden = true;
const sharedAdds = [];
const personalBeersNow = () => context.count();
const context = {
  personalBeers: 0,
  countedThisPour: false,
  motionEnabled: true,
  awaitingUpright: true,
  gravityX: null,
  gravityY: null,
  gravityTilt: null,
  uprightX: null,
  uprightY: null,
  pourAmount: 0,
  activeTilt: 0,
  lastFrameTime: null,
  sensorEvents: 0,
  status: element(),
  pourStage: element(),
  beerSurface: element(),
  finishGlass: element(),
  newBeer: element(),
  enableMotion: element(),
  fallback,
  tiltControl: { value: 0 },
  meter: Array.from({ length: 5 }, element),
  navigator: {},
  requestAnimationFrame() {},
  updatePersonalTotals() {},
  renderDebug() {},
  addSharedBeer() { sharedAdds.push(personalBeersNow()); },
};

runInNewContext(`${appCode}
this.drive = (x, y) => receiveMotion({ accelerationIncludingGravity: { x, y } });
this.count = () => personalBeers;
this.poured = () => pourAmount;
this.frame = animatePour;
this.angle = tiltFromGravity;
this.recalibrate = (x, y) => { uprightX = x; uprightY = y; gravityX = null; gravityY = null; };
this.reset = resetPour;`, context);

assert.equal(context.angle(0, -9.8, 0, -9.8), 0, "upright should work with either Y sign");
assert.equal(Math.round(Math.abs(context.angle(6.9, -6.9, 0, -9.8))), 45, "side tilt should work with either Y sign");

function holdAt(degrees) {
  const radians = degrees * Math.PI / 180;
  const x = 9.8 * Math.sin(radians);
  const y = 9.8 * Math.cos(radians);
  for (let event = 0; event < 20; event += 1) context.drive(x, y);
}

let clock = 0;
function advance(milliseconds) {
  for (let elapsed = 0; elapsed < milliseconds; elapsed += 100) {
    context.frame(clock);
    clock += 100;
  }
}

function visibleArea() {
  const path = context.beerSurface.style.clipPath;
  if (path === "inset(0)") return 1;
  if (path === "inset(100% 0 0 0)") return 0;
  const coordinates = [...path.matchAll(/(-?\d+(?:\.\d+)?)% (-?\d+(?:\.\d+)?)%/g)]
    .map(([, x, y]) => [Number(x) / 100, Number(y) / 100]);
  let twiceArea = 0;
  for (let i = 0; i < coordinates.length; i += 1) {
    const [x1, y1] = coordinates[i];
    const [x2, y2] = coordinates[(i + 1) % coordinates.length];
    twiceArea += x1 * y2 - x2 * y1;
  }
  return Math.abs(twiceArea) / 2;
}

function beerAt(x, y) {
  const coordinates = [...context.beerSurface.style.clipPath.matchAll(/(-?\d+(?:\.\d+)?)% (-?\d+(?:\.\d+)?)%/g)]
    .map(([, px, py]) => [Number(px) / 100, Number(py) / 100]);
  let inside = false;
  for (let i = 0, j = coordinates.length - 1; i < coordinates.length; j = i, i += 1) {
    const [xi, yi] = coordinates[i];
    const [xj, yj] = coordinates[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

holdAt(0);
advance(500);
assert.equal(context.poured(), 0, "upright should not drain beer");
holdAt(55);
advance(1000);
assert.ok(context.poured() > 20 && context.poured() < 70, "halfway tilt should drain gradually");
assert.ok(Math.abs(visibleArea() - (1 - context.poured() / 100)) < .02, "visible beer should match the amount left while tilted");
assert.equal(context.count(), 0, "halfway tilt should not count");
holdAt(0);
const partlyPoured = context.poured();
advance(1000);
assert.equal(context.poured(), partlyPoured, "upright should pause without refilling");
holdAt(80);
advance(500);
assert.ok(Math.abs(visibleArea() - (1 - context.poured() / 100)) < .02, "beer should visibly drain even at a steep tilt");
advance(2000);
assert.equal(context.count(), 1, "holding at 80° should finish the pour");
assert.equal(visibleArea(), 0, "finished beer should disappear from the screen");
context.reset();
holdAt(80);
advance(2000);
assert.equal(context.count(), 1, "next beer must wait until upright");
holdAt(0);
holdAt(80);
advance(2000);
assert.equal(context.count(), 2, "next upright-to-tilt gesture should count once");
context.reset();
context.recalibrate(0, -9.8);
for (let event = 0; event < 20; event += 1) context.drive(0, -9.8);
const tilt80 = 80 * Math.PI / 180;
for (let event = 0; event < 20; event += 1) {
  context.drive(9.8 * Math.sin(tilt80), -9.8 * Math.cos(tilt80));
}
advance(2000);
assert.equal(context.count(), 3, "opposite Y sign should still complete a pour");
context.reset();
for (let event = 0; event < 20; event += 1) context.drive(0, -9.8);
const tilt150 = 150 * Math.PI / 180;
for (let event = 0; event < 20; event += 1) {
  context.drive(-9.8 * Math.sin(tilt150), -9.8 * Math.cos(tilt150));
}
assert.ok(context.poured() > 50 && context.poured() < 100, `the beer should drain gradually before fully upside down (${context.poured()}%)`);
assert.ok(Math.abs(visibleArea() - (1 - context.poured() / 100)) < .02, "visible beer should match volume past 90°");
assert.equal(context.count(), 3, "150° should not trigger an instant completion");
for (let event = 0; event < 20; event += 1) context.drive(0, 9.8);
assert.equal(context.count(), 4, "flipping the phone upside down should empty the glass");
context.reset();
for (let event = 0; event < 20; event += 1) context.drive(0, -9.8);
context.drive(0, 9.8);
assert.equal(context.count(), 5, "even one fully inverted reading should finish a fast flip");
assert.deepEqual(sharedAdds, [1, 2, 3, 4, 5], "each completed pour should add exactly one shared beer");
context.reset();
for (let event = 0; event < 20; event += 1) context.drive(0, -9.8);
const tiltLeft = 55 * Math.PI / 180;
for (let event = 0; event < 20; event += 1) {
  context.drive(9.8 * Math.sin(tiltLeft), -9.8 * Math.cos(tiltLeft));
}
advance(500);
assert.ok(Math.abs(visibleArea() - (1 - context.poured() / 100)) < .02, "opposite tilt should preserve visible beer volume");
context.recalibrate(0, 9.8);
context.reset();
holdAt(0);
holdAt(-55);
advance(500);
let leftBeer = 0;
let rightBeer = 0;
for (let y = .025; y < 1; y += .05) {
  for (let x = .025; x < 1; x += .05) {
    if (beerAt(x, y)) {
      if (x < .5) leftBeer += 1;
      else rightBeer += 1;
    }
  }
}
assert.ok(rightBeer > leftBeer, `top-right tilt should gather beer on the right (${leftBeer} left, ${rightBeer} right)`);

// addSharedBeer/flushPours: each pour gets one id that is retried until the server answers.
const rpcCalls = [];
let respond;
const retries = [];
const stored = new Map();
const sharedContext = {
  supabase: { rpc(name, args) { rpcCalls.push([name, args.p_client_pour_id]); return { single: () => respond() }; } },
  showDormTotal(total) { sharedContext.displayedTotal = total; return true; },
  updatePersonalTotals() {},
  localStorage: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
  pendingKey: "pending",
  crypto: { randomUUID: (() => { let n = 0; return () => `pour-${n += 1}`; })() },
  setTimeout(callback) { retries.push(callback); },
  countedThisPour: true,
  personalBeers: 1,
  flushing: false,
  status: element(),
};
runInNewContext(`${extract(/function readPending\(\) \{[^\n]+/)}
${extract(/function savePending\(\) \{[^\n]+/)}
${extract(/async function addSharedBeer\(\) \{[^\n]+/)}
${extract(/async function flushPours\(\) \{[\s\S]*?\n      \}/)}
var pendingPours = readPending();
this.sendSharedBeer = addSharedBeer;
this.pending = () => pendingPours;
this.personal = () => personalBeers;`, sharedContext);

respond = async () => ({ data: { total: 2031, mine: 7 }, error: null });
await sharedContext.sendSharedBeer();
assert.deepEqual(rpcCalls, [["record_pour", "pour-1"]]);
assert.equal(sharedContext.displayedTotal, 2031, "the server's total should replace the displayed total");
assert.equal(sharedContext.personal(), 7, "Yours comes from the server");
assert.equal(sharedContext.pending().length, 0);

respond = async () => ({ data: null, error: { message: "Failed to fetch", code: "" } });
await sharedContext.sendSharedBeer();
assert.equal(sharedContext.status.textContent, "Saved on this phone; retrying");
assert.deepEqual([...sharedContext.pending()], ["pour-2"], "a failed pour stays queued");
assert.equal(stored.get("pending"), JSON.stringify(["pour-2"]), "the queue survives a reload");
assert.equal(retries.length, 1, "a retry is scheduled");
respond = async () => ({ data: { total: 2032, mine: 8 }, error: null });
await retries[0]();
assert.equal(rpcCalls.at(-1)[1], "pour-2", "the retry reuses the same id, so it can't double count");
assert.equal(sharedContext.displayedTotal, 2032);
assert.equal(sharedContext.pending().length, 0);

sharedContext.personalBeers = 9;
respond = async () => ({ data: null, error: { code: "P0001", hint: "throttled" } });
await sharedContext.sendSharedBeer();
assert.equal(sharedContext.status.textContent, "Too fast, that one didn't count");
assert.equal(sharedContext.personal(), 8, "a rejected pour is taken back off Yours");
assert.equal(sharedContext.pending().length, 0, "a rejected pour isn't retried");
assert.equal(retries.length, 1);

console.log("Pour motion checks passed");
