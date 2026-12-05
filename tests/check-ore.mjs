import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { orePredictor } from "../docs/ore-veins.js";

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalog = read("../docs/ore-catalog.json");
const fixtures = read("./ore-reference.json");
const calculators = new Map();
for (const [seed, x, z, roll, mix, y] of fixtures) {
  if (!calculators.has(seed)) calculators.set(seed, orePredictor(seed, catalog));
  const predicted = calculators.get(seed)(x, z);
  assert.equal(predicted.roll, roll, [seed, x, z].join("/"));
  if (roll >= catalog.chance) {
    assert.equal(predicted.state, "empty");
  } else {
    assert.equal(predicted.state, "candidate");
    assert.equal(predicted.mix, mix, [seed, x, z].join("/"));
    assert.equal(predicted.minY, y - 1);
    assert.equal(predicted.maxY, y + 7);
  }
}
const rareCatalog = { ...catalog, chance: 1 };
const rare = orePredictor("42", rareCatalog);
assert(fixtures.some(([seed, x, z]) => seed === "42" && rare(x, z).state === "empty"));
console.log(`PASS: ${fixtures.length} actual GregTech draws, type, Y and empty-roll handling`);
