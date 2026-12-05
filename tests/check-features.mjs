import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  featurePoints, isOreChunk, isSlimeChunk, mapGenMultipliers, mineshaftStart, portalAttempt, prepareFeatures,
  strongholdStarts, villageStart,
} from "../docs/features.js";

const source = new URL("./FeatureReference.java", import.meta.url);
const lines = execFileSync("java", [fileURLToPath(source)],
  { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }).trim().split(/\r?\n/);
let portals = 0, shafts = 0;
const point = item => item ? `${item.x},${item.z}` : "-";
for (const line of lines) {
  const [type, s, qx, qz, slime, shaft, portal, village] = line.split("\t");
  const seed = BigInt(s);
  const x = Number(qx), z = Number(qz);
  if (type === "stronghold") {
    assert.equal(point(strongholdStarts(seed, 32, 3)[x]), qz);
  } else if (type === "slime") {
    assert.equal(isSlimeChunk(seed, x, z), slime === "true");
  } else {
    const [mx, mz] = mapGenMultipliers(seed);
    assert.equal(isSlimeChunk(seed, x, z), slime === "true");
    const found = mineshaftStart(seed, x, z, mx, mz, 0.004);
    assert.equal(found, shaft === "true");
    const attempt = portalAttempt(seed, x, z, 1600);
    assert.equal(point(attempt), portal);
    assert.equal(point(villageStart(seed, x, z, 50, 20)), village);
    if (attempt) portals++;
    if (found) shafts++;
  }
}
assert(portals > 0 && shafts > 0);
assert(isOreChunk(-23, 19));
assert(isOreChunk(4, 7));
assert(!isOreChunk(-1, 1));
const bounds = { seed: "42", left: -1500, top: -1500, right: 1500, bottom: 1500, layers: ["village"] };
const settings = { villageCell: 50, villageBound: 20, villages: ["Plains"] };
const collect = name => [...featurePoints(bounds, settings, () => 1, () => name)].filter(Boolean);
assert(collect("Plains").length > 0);
assert.deepEqual(collect("Not in the pack allowlist"), []);
const zoomedOut = prepareFeatures({ ...bounds, right: 100000, bottom: 100000, layers: ["ore", "stronghold"] });
assert.deepEqual(zoomedOut.hidden, ["ore"]);
assert.deepEqual(zoomedOut.layers, ["stronghold"]);
console.log(`PASS: ${lines.length} JVM vectors, ${portals} portal hits, ${shafts} mineshaft hits, signed ore grid and biome filtering`);
