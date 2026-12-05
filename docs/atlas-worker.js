/* classic worker so the pinned TeaVM bundle can expose its compiled Java entry points */
importScripts("./biomes-engine.js");

const edge = 29_999_984;
const cache = new Map();
let activeSeed = null;
let viewJobs = [];
let search = null;
let oreSearch = null;
let oreSearchVersion = 0;
let featureJob = null;
let featureVersion = 0;
let featureSources;
let oreCatalog;
let timer = false;
let profilePromise;
const oreResultsLimit = 12;

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Справочник карты недоступен");
  return response.json();
}

function oreSources() {
  oreCatalog ??= Promise.all([import("./ore-veins.js"), load("./ore-catalog.json")]);
  return oreCatalog;
}

function selectSeed(seed) {
  if (activeSeed === seed) return;
  setSeed(seed);
  activeSeed = seed;
  cache.clear();
}

function predict(x, z) {
  if (Math.abs(x) > edge || Math.abs(z) > edge) return -1;
  const key = x * 67_108_864 + z;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const biome = biomeAt(x, z);
  if (cache.size >= 250_000) {
    for (let i = 0, keys = cache.keys(); i < 10_000; i++) cache.delete(keys.next().value);
  }
  cache.set(key, biome);
  return biome;
}

function rendering(request, step) {
  const left = Math.floor(request.left / step) * step;
  const top = Math.floor(request.top / step) * step;
  const width = Math.ceil((request.right - left) / step);
  const height = Math.ceil((request.bottom - top) / step);
  return { ...request, step, left, top, width, height, index: 0, ids: new Uint16Array(width * height) };
}

function schedule() {
  if (timer) return;
  timer = true;
  setTimeout(work, 0);
}

function work() {
  timer = false;
  const job = viewJobs[0] ?? featureJob ?? oreSearch ?? search;
  if (!job) return;
  try {
    const deadline = performance.now() + 16;
    if (viewJobs[0]) {
      selectSeed(job.seed);
      const { ids, step, width, left, top } = job;
      do {
        const x = left + (job.index % width) * step + Math.floor(step / 2);
        const z = top + Math.floor(job.index / width) * step + Math.floor(step / 2);
        ids[job.index++] = predict(x, z);
      } while (job.index < ids.length && performance.now() < deadline);
      if (job.index === ids.length) {
        viewJobs.shift();
        postMessage({ ...job, type: "map", complete: !viewJobs.length }, [ids.buffer]);
      }
    } else if (featureJob) {
      featuresSlice(job, deadline);
    } else if (oreSearch) {
      oreSearchSlice(job, deadline);
    } else {
      searchSlice(job, deadline);
    }
  } catch (error) {
    const section = viewJobs[0] ? "map" : featureJob ? "features" : oreSearch ? "ore-search" : "search";
    postMessage({ type: "error", id: job.id, section, message: String(error) });
    if (viewJobs[0]) viewJobs = [];
    else if (featureJob) featureJob = null;
    else if (oreSearch) oreSearch = null;
    else search = null;
  }
  if (viewJobs.length || featureJob || oreSearch || search) schedule();
}

function featuresSlice(job, deadline) {
  selectSeed(job.seed);
  do {
    const { done, value } = job.iterator.next();
    if (done) {
      postMessage({ type: "features", id: job.id, points: job.points, hidden: job.hidden });
      featureJob = null;
      return;
    }
    if (value) job.points.push(value);
  } while (performance.now() < deadline);
}

async function openFeatures(data) {
  const ticket = ++featureVersion;
  featureJob = null;
  try {
    featureSources ??= Promise.all([
      import("./features.js"), load("./feature-settings.json"), load("./biomes.json"),
    ]);
    const [module, settings, names] = await featureSources;
    if (ticket !== featureVersion) return;
    const clipped = { ...data, left: Math.max(-edge, data.left), right: Math.min(edge, data.right),
      top: Math.max(-edge, data.top), bottom: Math.min(edge, data.bottom) };
    const request = module.prepareFeatures(clipped);
    let oreAt;
    if (request.layers.includes("ore")) {
      const [ore, catalog] = await oreSources();
      if (ticket !== featureVersion) return;
      oreAt = ore.orePredictor(data.seed, catalog);
    }
    featureJob = { id: data.id, seed: data.seed, points: [], hidden: request.hidden,
      iterator: module.featurePoints(request, settings, predict, id => names[id]?.name, oreAt) };
    schedule();
  } catch (error) {
    if (ticket === featureVersion) postMessage({
      type: "error", section: "features", id: data.id, message: String(error),
    });
  }
}

async function startOreSearch(data) {
  const version = ++oreSearchVersion;
  oreSearch = null;
  try {
    const [[ore, catalog], lookup] = await Promise.all([oreSources(), import("./ore-search.js")]);
    if (version !== oreSearchVersion) return;
    const matches = lookup.matchingVeins(data.query, catalog.layers);
    oreSearch = { ...data, matches, checked: 0, results: [], reported: 0,
      points: lookup.oreCenters(data.x, data.z, data.radius), oreAt: ore.orePredictor(data.seed, catalog) };
    schedule();
  } catch (error) {
    if (version === oreSearchVersion) {
      postMessage({ type: "error", id: data.id, section: "ore-search", message: String(error) });
    }
  }
}

function reportOreSearch(job, done) {
  postMessage({ type: "ore-search", id: job.id, done, results: job.results,
    checked: job.checked, types: job.matches.size });
}

function oreSearchSlice(job, deadline) {
  do {
    const { value: point, done } = job.points.next();
    const limit = job.results.length === oreResultsLimit ? job.results.at(-1).distance : Infinity;
    if (!job.matches.size || done || point.bound > limit) {
      reportOreSearch(job, true);
      oreSearch = null;
      return;
    }
    if (point.bound !== undefined || point.distance > limit) continue;
    job.checked++;
    const vein = job.oreAt(point.x >> 4, point.z >> 4);
    if (vein.state !== "candidate" || !job.matches.has(vein.mix) || saved(job.headers, point.x, point.z)) continue;
    job.results.push({ ...point, kind: "ore", vein });
    job.results.sort((a, b) => a.distance - b.distance || a.x - b.x || a.z - b.z);
    if (job.results.length > oreResultsLimit) job.results.pop();
  } while (performance.now() < deadline);
  if (performance.now() - job.reported > 200) {
    reportOreSearch(job, false);
    job.reported = performance.now();
  }
}

function saved(headers, x, z) {
  const cx = x >> 4;
  const cz = z >> 4;
  const header = headers.get(`${cx >> 5},${cz >> 5}`);
  if (!header) return false;
  const offset = ((cz & 31) * 32 + (cx & 31)) * 4;
  return (header[offset] | header[offset + 1] | header[offset + 2] | header[offset + 3]) !== 0;
}

function nextBand(job) {
  if (job.outer === job.radius) return false;
  job.inner = job.outer;
  job.outer = Math.min(job.radius, job.outer < 0 ? 4096 : job.outer * 2);
  if (job.inner >= 0) job.step *= 2;
  const align = value => Math.ceil((value - job.step / 2) / job.step) * job.step + job.step / 2;
  job.x = align(Math.max(-edge, job.cx - job.outer));
  job.z = job.minZ = align(Math.max(-edge, job.cz - job.outer));
  job.maxX = Math.min(edge, job.cx + job.outer);
  job.maxZ = Math.min(edge, job.cz + job.outer);
  return true;
}

function reportSearch(job, done = false) {
  const results = [...job.matches.values()].sort((a, b) => a.distance - b.distance || a.biome - b.biome);
  postMessage({ type: "search", id: job.id, done, results, checked: job.checked, band: job.outer,
    radius: job.radius, step: job.step, candidates: job.candidates.size });
}

function searchSlice(job, deadline) {
  selectSeed(job.seed);
  do {
    if (!job.candidates.size || job.x > job.maxX && !nextBand(job)) {
      reportSearch(job, true);
      search = null;
      return;
    }
    const { x, z } = job;
    if ((job.z += job.step) > job.maxZ) {
      job.z = job.minZ;
      job.x += job.step;
    }
    const dx = x - job.cx;
    const dz = z - job.cz;
    if (Math.max(Math.abs(dx), Math.abs(dz)) <= job.inner || x > job.maxX || z > job.maxZ) continue;
    const biome = predict(x, z);
    job.checked++;
    const reference = job.candidates.get(biome);
    if (!reference) continue;
    const distance = dx * dx + dz * dz;
    const previous = job.matches.get(biome);
    if (previous && previous.distance <= distance || saved(job.headers, x, z)) continue;
    job.matches.set(biome, { biome, x, z, distance, ...reference });
  } while (performance.now() < deadline);
  if (performance.now() - job.reported > 250) {
    reportSearch(job);
    job.reported = performance.now();
  }
}

const aliases = new Map([
  ["песок", "minecraft:sand#0"], ["sand", "minecraft:sand#0"], ["minecraft:sand", "minecraft:sand#0"],
  ["красный песок", "minecraft:sand#1"], ["red sand", "minecraft:sand#1"],
  ["песчаник", "minecraft:sandstone#0"], ["sandstone", "minecraft:sandstone#0"],
  ["гравий", "minecraft:gravel#0"], ["gravel", "minecraft:gravel#0"],
  ["глина", "minecraft:clay#0"], ["clay", "minecraft:clay#0"],
  ["земля", "minecraft:dirt"], ["камень", "minecraft:stone"], ["трава", "minecraft:grass"],
]);

async function getCandidates(query, threshold) {
  const normalized = query.trim().toLowerCase().replaceAll("ё", "е");
  const key = aliases.get(normalized) ?? (normalized.includes(":") ? normalized : `minecraft:${normalized}`);
  profilePromise ??= fetch("./surface-profile.tsv")
    .then(response => {
      if (!response.ok) throw new Error("Справочник поверхности недоступен");
      return response.text();
    })
    .then(text => text.trim().split("\n").map(line => line.toLowerCase().split("\t")));
  const rows = await profilePromise;
  const counts = new Map();
  const exact = key.includes("#");
  for (const [id, columns, occurrences, ...blocks] of rows) {
    let hits = 0;
    for (const field of blocks) {
      const split = field.lastIndexOf("=");
      const block = field.slice(0, split);
      if (exact ? block === key : block.startsWith(key + "#")) hits += Number(field.slice(split + 1));
    }
    let countsForBiome = counts.get(Number(id));
    if (!countsForBiome) {
      countsForBiome = { matching: 0, total: 0 };
      counts.set(Number(id), countsForBiome);
    }
    countsForBiome.total += Number(occurrences);
    if (hits * 100 >= threshold * Number(columns)) countsForBiome.matching += Number(occurrences);
  }
  for (const [biome, reference] of counts) {
    if (reference.total < 4 || reference.matching < 2 || reference.matching * 4 < reference.total) counts.delete(biome);
  }
  return counts;
}

let searchVersion = 0;
onmessage = async ({ data }) => {
  if (data.type === "map") {
    if (featureJob && featureJob.seed !== data.seed) {
      featureJob = null;
      featureVersion++;
    }
    if (search && search.seed !== data.seed) {
      search = null;
      searchVersion++;
    }
    viewJobs = [rendering(data, data.step * 2), rendering(data, data.step)];
    schedule();
  } else if (data.type === "features") {
    openFeatures(data);
  } else if (data.type === "ore-search") {
    startOreSearch(data);
  } else if (data.type === "cancel-ore") {
    oreSearchVersion++;
    oreSearch = null;
  } else if (data.type === "cancel") {
    searchVersion++;
    search = null;
  } else if (data.type === "search") {
    search = null;
    const version = ++searchVersion;
    try {
      const candidates = await getCandidates(data.query, data.threshold);
      if (version !== searchVersion) return;
      search = { ...data, candidates, step: data.radius < 64 ? 16 : 64,
        outer: -1, matches: new Map(), checked: 0, reported: 0 };
      nextBand(search);
      schedule();
    } catch (error) {
      if (version === searchVersion) postMessage({ type: "error", id: data.id, section: "search", message: String(error) });
    }
  }
};
