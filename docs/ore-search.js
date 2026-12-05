// Presentation and seed-grid search for the Overworld GregTech catalog.
const styles = {
  lignite: ["Бурый уголь", "#b99374", "БУ"],
  coal: ["Каменный уголь", "#abb5c8", "УГ"],
  magnetite: ["Магнетит", "#829fc2", "МГ"],
  gold: ["Золото", "#ffcb4e", "ЗЛ"],
  iron: ["Железо", "#e7ae94", "ЖЛ"],
  cassiterite: ["Касситерит", "#bbd7e8", "КС"],
  copper: ["Медь", "#f39866", "МД"],
  salts: ["Соли", "#f9e9dc", "СЛ"],
  redstone: ["Редстоун", "#ff656d", "РС"],
  soapstone: ["Мыльный камень", "#8ce3c1", "МК"],
  manganese: ["Марганец", "#dfa4f3", "МН"],
  diamond: ["Алмаз", "#56e9ff", "АЛ"],
  apatite: ["Апатит", "#65bfff", "АП"],
  lapis: ["Лазурит", "#8097ff", "ЛЗ"],
  oilsand: ["Нефтяной песок", "#bba880", "НП"],
  coppertin: ["Медь и олово", "#ffc194", "МО"],
  mineralsand: ["Минеральный песок", "#f0d182", "МП"],
  garnettin: ["Гранат и олово", "#ff9db7", "ГО"],
  kaolinitezeolite: ["Каолинит и цеолит", "#b6dcac", "КЦ"],
  mica: ["Слюда", "#bdb0ff", "СД"],
  dolomite: ["Доломит", "#e0bf98", "ДЛ"],
};

const aliases = {
  медь: "copper chalcopyrite malachite", медная: "copper chalcopyrite malachite",
  олово: "tin cassiterite", оловянная: "tin cassiterite",
  железо: "iron magnetite limonite", железная: "iron magnetite limonite",
  уголь: "coal lignite", золото: "gold", алмаз: "diamond", алмазы: "diamond",
  гранат: "garnet", редстоун: "redstone", киноварь: "cinnabar", пирит: "pyrite",
  халькопирит: "chalcopyrite", малахит: "malachite", соль: "salt", литий: "lepidolite spodumene",
  асбест: "asbestos", диатомит: "diatomite", графит: "graphite", лазурит: "lapis lazurite",
};

const normalize = text => text.trim().toLowerCase().replaceAll("ё", "е");

export function oreStyle(vein) {
  const key = vein.mix?.replace(/^ore\.mix\./, "");
  const [label, color, code] = styles[key] ?? [vein.name || key || "Пустой центр", "#a3b6bc", ""];
  return { label, color, code };
}

export function matchingVeins(query, layers) {
  const text = normalize(query);
  if (!text) return new Set();
  const exact = layers.find(layer => normalize(layer.mix) === text);
  if (exact) return new Set([exact.mix]);
  const synonyms = Object.hasOwn(aliases, text) ? aliases[text].split(" ") : [];
  // An exact Russian type label (such as a legend selection) selects one mix.
  const exactLabel = layers.find(layer => normalize(oreStyle(layer).label) === text);
  if (exactLabel && !synonyms.length) return new Set([exactLabel.mix]);
  const words = [text, ...synonyms];
  return new Set(layers.filter(layer => {
    const names = [oreStyle(layer).label, layer.name, layer.mix, ...layer.minerals].map(normalize);
    return words.some(word => names.some(name => name.includes(word)));
  }).map(layer => layer.mix));
}

const spacing = 48;
const inset = 24;
const edge = 29_999_984;

/** Rings enumerate every ore center once. The lower bound lets a search stop with the exact nearest matches. */
export function* oreCenters(x, z, radius) {
  const ix = Math.round((x - inset) / spacing);
  const iz = Math.round((z - inset) / spacing);
  const ox = ix * spacing + inset;
  const oz = iz * spacing + inset;
  const radiusSquared = radius * radius;
  for (let ring = 0; ring <= Math.ceil(radius / spacing + .5); ring++) {
    const bound = Math.max(0, ring * spacing - Math.max(Math.abs(x - ox), Math.abs(z - oz))) ** 2;
    if (bound > radiusSquared) break;
    yield { bound };
    for (const [dx, dz] of perimeter(ring)) {
      const wx = ox + dx * spacing;
      const wz = oz + dz * spacing;
      const distance = (wx - x) ** 2 + (wz - z) ** 2;
      if (distance <= radiusSquared && Math.abs(wx) <= edge && Math.abs(wz) <= edge) {
        yield { x: wx, z: wz, distance };
      }
    }
  }
}

function* perimeter(ring) {
  if (!ring) {
    yield [0, 0];
    return;
  }
  for (let i = -ring; i < ring; i++) {
    yield [i, -ring];
    yield [ring, i];
    yield [-i, ring];
    yield [-ring, -i];
  }
}
