// Seed rules from the installed 1.7.10 generators. This module never opens or generates chunks.
export const layers = Object.freeze({
  spawn: { name: "Спавн мира", glyph: "✦", color: "#f7e598", note: "Координаты из level.dat" },
  village: { name: "Деревни", glyph: "⌂", color: "#ffd397", note: "Кандидат Village Names · зависит от биома и рельефа" },
  stronghold: { name: "Крепости", glyph: "◈", color: "#cfb9ff", note: "Крепость с порталом в Край · глубина и вход не рассчитаны" },
  mineshaft: { name: "Заброшенные шахты", glyph: "╫", color: "#f2ad98", note: "Стартовый чанк обычной шахты 1.7.10" },
  portal: { name: "Разрушенные порталы", glyph: "▣", color: "#f2a9fa", note: "Точка попытки Et Futurum · итог зависит от поверхности" },
  slime: { name: "Слайм-чанки", glyph: "▦", color: "#a6f170", note: "Чанк для подземного спавна слизней" },
  ore: { name: "Сетка жил GregTech", glyph: "◆", color: "#7ee4ea", note: "Центр сетки 3×3 · тип руды и наличие жилы не рассчитаны" },
});

export const defaultLayers = ["village", "stronghold", "portal"];
export const structureLayers = new Set(["village", "stronghold", "mineshaft"]);
const multiplier = 0x5deece66dn;
const mask = (1n << 48n) - 1n;
const regionX = 341873128712n;
const regionZ = 132897987541n;

export class JavaRandom {
  constructor(seed) { this.reset(seed); }
  reset(seed) { this.state = (seed ^ multiplier) & mask; }
  resetRaw(seed) { this.state = seed & mask; }
  bits(n) {
    this.state = (this.state * multiplier + 11n) & mask;
    return Number(this.state >> BigInt(48 - n));
  }
  int(bound) {
    if ((bound & -bound) === bound) return Math.floor(bound * this.bits(31) / 2147483648);
    for (;;) {
      const bits = this.bits(31);
      const value = bits % bound;
      if ((bits - value + bound - 1 | 0) >= 0) return value;
    }
  }
  long() { return BigInt.asIntN(64, (BigInt(this.bits(32) | 0) << 32n) + BigInt(this.bits(32) | 0)); }
  double() { return (this.bits(26) * 134217728 + this.bits(27)) / 9007199254740992; }
}

const start = (kind, cx, cz) => ({ kind, x: cx * 16 + 8, z: cz * 16 + 8 });

export function villageStart(seed, ix, iz, cell, bound, random = new JavaRandom(0n)) {
  random.reset(seed + BigInt(ix) * regionX + BigInt(iz) * regionZ + 10387312n);
  return start("village", ix * cell + random.int(bound), iz * cell + random.int(bound));
}

export function strongholdStarts(seed, distance, count) {
  const random = new JavaRandom(seed);
  let angle = random.double() * 2 * Math.PI;
  const points = [];
  for (let i = 0; i < count; i++) {
    const radius = (1.25 + random.double()) * distance;
    points.push(start("stronghold", Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)));
    angle += 2 * Math.PI / count;
  }
  return points;
}

export function isSlimeChunk(seed, cx, cz, random = new JavaRandom(0n)) {
  const value = seed + BigInt(Math.imul(Math.imul(cx, cx), 4987142)) + BigInt(Math.imul(cx, 5947611))
    + BigInt(Math.imul(cz, cz)) * 4392871n + BigInt(Math.imul(cz, 389711));
  random.reset(value ^ 987234911n);
  return random.int(10) === 0;
}

export function isOreChunk(cx, cz) {
  return (cx % 3 + 3) % 3 === 1 && (cz % 3 + 3) % 3 === 1;
}

export function portalAttempt(seed, cx, cz, rarity, random = new JavaRandom(0n)) {
  random.reset(seed + BigInt(cx) * regionX + BigInt(cz) * regionZ + 34222645n);
  if (random.int(rarity) !== 0) return null;
  return { kind: "portal", x: cx * 16 + 8 + random.int(16), z: cz * 16 + 8 + random.int(16) };
}

export function mineshaftStart(seed, cx, cz, mx, mz, chance, random = new JavaRandom(0n)) {
  // Hodgepodge fastRandom's StdLCG.setSeed writes the state without Java's seed xor.
  random.resetRaw(seed ^ (BigInt(cx) * mx) ^ (BigInt(cz) * mz));
  random.bits(32); // MapGenStructure advances once before canSpawnStructureAtCoords.
  return random.double() < chance && random.int(80) < Math.max(Math.abs(cx), Math.abs(cz));
}

export function mapGenMultipliers(seed) {
  const random = new JavaRandom(0n);
  random.resetRaw(seed);
  return [random.long(), random.long()];
}

// Yield between chunks so the worker can interrupt a sweep when the viewport changes.
export function* featurePoints(request, settings, biomeAt, biomeName) {
  const selected = new Set(request.layers);
  const seed = BigInt(request.seed);
  const rng = new JavaRandom(0n);
  const inside = point => point.x >= request.left && point.x <= request.right
    && point.z >= request.top && point.z <= request.bottom;
  if (selected.has("stronghold")) {
    for (const point of strongholdStarts(seed, settings.strongholdDistance, settings.strongholdCount)) {
      if (inside(point)) yield point;
    }
  }
  if (selected.has("village")) {
    const cell = settings.villageCell;
    const allowed = new Set(settings.villages);
    for (let ix = Math.floor(request.left / 16 / cell); ix <= Math.floor(request.right / 16 / cell); ix++) {
      for (let iz = Math.floor(request.top / 16 / cell); iz <= Math.floor(request.bottom / 16 / cell); iz++) {
        const point = villageStart(seed, ix, iz, cell, settings.villageBound, rng);
        yield inside(point) && allowed.has(biomeName(biomeAt(point.x, point.z))) ? point : null;
      }
    }
  }
  if (!["slime", "ore", "portal", "mineshaft"].some(layer => selected.has(layer))) return;
  const [mx, mz] = mapGenMultipliers(seed);
  for (let cx = Math.floor(request.left / 16) - 1; cx <= Math.floor(request.right / 16); cx++) {
    for (let cz = Math.floor(request.top / 16) - 1; cz <= Math.floor(request.bottom / 16); cz++) {
      if (selected.has("slime") && isSlimeChunk(seed, cx, cz, rng)) yield start("slime", cx, cz);
      if (selected.has("ore") && isOreChunk(cx, cz)) yield start("ore", cx, cz);
      if (selected.has("mineshaft") && mineshaftStart(seed, cx, cz, mx, mz, settings.mineshaftChance, rng)) {
        yield start("mineshaft", cx, cz);
      }
      if (selected.has("portal")) {
        const point = portalAttempt(seed, cx, cz, settings.portalRarity, rng);
        if (point && inside(point)) yield point;
      }
      yield null;
    }
  }
}

export function prepareFeatures(request) {
  const chunks = (request.right - request.left + 32) * (request.bottom - request.top + 32) / 256;
  const hidden = request.layers.filter(layer =>
    layer === "village" ? chunks > 1_500_000
      : layer === "slime" || layer === "ore" ? chunks > 65_000
        : (layer === "portal" || layer === "mineshaft") && chunks > 250_000);
  return { ...request, layers: request.layers.filter(layer => !hidden.includes(layer)), hidden };
}
