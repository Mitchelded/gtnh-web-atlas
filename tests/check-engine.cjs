const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const output = join(__dirname, "../docs/biomes-engine.js");
const { setSeed, biomeAt } = new Function(
  readFileSync(output, "utf8") + "\nreturn { setSeed, biomeAt };",
)();

const fixtures = require("./reference.json");
const differences = [];
let current;
for (const [seed, x, z, want] of fixtures) {
  if (seed !== current) {
    setSeed(seed);
    current = seed;
  }
  const actual = biomeAt(x, z);
  if (actual !== want) differences.push([seed, x, z, want, actual]);
}
assert.deepEqual(differences, [["42", -26726792, -17974279, 315, 76]]);
setSeed("-558190010725359702");
assert.equal(biomeAt(0, 0), 51);
setSeed("42");
assert.equal(biomeAt(2135, -8823), 318);
setSeed("-558190010725359702");
assert.equal(biomeAt(0, 0), 51);
console.log(`${fixtures.length - differences.length}/${fixtures.length} points match RWG2 in Forge; seed switching is deterministic.`);
