// Seed-only selection in GregTech 5.09.54.277. Terrain acceptance happens in Minecraft.
const bits64 = value => BigInt.asUintN(64, value);
const offset = 0xcbf29ce484222325n;
const prime = 0x100000001b3n;
const chunkMask = 0x0fffffffn;

function fnv(state, value, bytes) {
  for (let shift = (bytes - 1) * 8; shift >= 0; shift -= 8) {
    // GTNHLib feeds a signed Java byte for each big-endian byte.
    state = bits64((state ^ BigInt.asIntN(8, value >> BigInt(shift))) * prime);
  }
  return state;
}

class Xstr {
  reset(seed) { this.state = bits64(seed) || 42n; }
  int(bound) {
    let value = this.state;
    value = bits64(value ^ (value << 21n));
    value ^= value >> 35n;
    this.state = bits64(value ^ (value << 4n));
    return Math.abs(Number(BigInt.asIntN(32, this.state)) % bound);
  }
}

/** Dimension 0 and the Overworld stone-category table, in registry order. */
export function orePredictor(worldSeed, catalog) {
  const seed = bits64(BigInt(worldSeed) << 16n);
  const weighted = [];
  let total = 0;
  for (const layer of catalog.layers) {
    total += layer.weight;
    weighted.push({ layer, upper: total });
  }
  const random = new Xstr();
  return (cx, cz) => {
    const oreSeed = seed ^ ((BigInt(cx) & chunkMask) << 28n | (BigInt(cz) & chunkMask));
    random.reset(oreSeed);
    const roll = random.int(100);
    if (roll >= catalog.chance || !total) return { state: "empty", roll, chance: catalog.chance };
    const attempt = fnv(fnv(offset, oreSeed, 8), 0n, 4);
    random.reset(attempt);
    const ticket = random.int(total);
    const { layer } = weighted.find(entry => ticket < entry.upper);
    random.reset(fnv(attempt, BigInt(layer.primaryId), 4));
    const y = layer.minY + random.int(layer.maxY - layer.minY - 5);
    return { state: "candidate", roll, chance: catalog.chance, mix: layer.mix,
      name: layer.name, minerals: layer.minerals, minY: y - 1, maxY: y + 7 };
  };
}
