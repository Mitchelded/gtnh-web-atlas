import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchingVeins, oreCenters, oreStyle } from "../docs/ore-search.js";
import { orePredictor } from "../docs/ore-veins.js";

const catalog = JSON.parse(readFileSync(new URL("../docs/ore-catalog.json", import.meta.url), "utf8"));
const matches = matchingVeins("медь", catalog.layers);
assert(matches.has("ore.mix.copper"));
assert(matches.has("ore.mix.coppertin"));
assert(!matches.has("ore.mix.apatite"));
assert.deepEqual([...matchingVeins("Гранат и олово", catalog.layers)], ["ore.mix.garnettin"]);
assert.deepEqual([...matchingVeins("ore.mix.gold", catalog.layers)], ["ore.mix.gold"]);
assert.deepEqual([...matchingVeins("гранит", catalog.layers)], []);
assert.deepEqual([...matchingVeins("constructor", catalog.layers)], []);
assert.equal(new Set(catalog.layers.map(layer => oreStyle(layer).color)).size, catalog.layers.length);

function compare(x, z, radius) {
  const points = [...oreCenters(x, z, radius)];
  const centers = points.filter(point => point.bound === undefined);
  const brute = [];
  for (let i = Math.floor((x - radius - 24) / 48); i <= Math.ceil((x + radius - 24) / 48); i++) {
    for (let j = Math.floor((z - radius - 24) / 48); j <= Math.ceil((z + radius - 24) / 48); j++) {
      const wx = 24 + i * 48, wz = 24 + j * 48;
      const distance = (wx - x) ** 2 + (wz - z) ** 2;
      if (distance <= radius ** 2 && Math.abs(wx) <= 29_999_984 && Math.abs(wz) <= 29_999_984) {
        brute.push({ x: wx, z: wz, distance });
      }
    }
  }
  const byCoords = (a, b) => a.x - b.x || a.z - b.z;
  assert.deepEqual(centers.sort(byCoords), brute.sort(byCoords));
  const oracle = orePredictor("-558190010725359702", catalog);
  const predicate = point => matches.has(oracle(point.x >> 4, point.z >> 4).mix);
  const closest = (a, b) => a.distance - b.distance || byCoords(a, b);
  const expected = brute.filter(predicate).sort(closest).slice(0, 12);
  const results = [];
  for (const point of points) {
    if (point.bound !== undefined) {
      if (results.length === 12 && point.bound > results.at(-1).distance) break;
    } else if (predicate(point)) {
      results.push(point);
      results.sort(closest);
      if (results.length > 12) results.pop();
    }
  }
  assert.deepEqual(results, expected);
}

for (const center of [[0, 0, 4096], [48, -48, 600], [-920, 199, 1440], [-711, -2, 16],
  [29_999_980, -29_999_982, 880]]) compare(...center);
console.log("PASS: exact nearest veins against exhaustive grid, aliases, distinct colors, negative and world-edge coordinates");
