import { defaultLayers, layers, structureLayers } from "./features.js";
import { readLevel } from "./save-meta.js";

const $ = id => document.getElementById(id);
const canvas = $("map");
const context = canvas.getContext("2d", { alpha: false });
const buffer = document.createElement("canvas");
const raster = buffer.getContext("2d");
const edge = 29_999_984;
const seedExample = "-558190010725359702";
const tags = new URLSearchParams(location.hash.slice(1));
const selectedLayers = new Set((tags.has("layers") ? tags.get("layers").split(",") : defaultLayers)
  .filter(layer => Object.hasOwn(layers, layer)));
const initialSeed = tags.get("seed");
const minScale = .2;
const maxScale = 16_384;
const format = new Intl.NumberFormat("ru");
let view = {
  seed: normalizeSeed(initialSeed) ?? seedExample,
  x: coordinate(tags.get("x")),
  z: coordinate(tags.get("z")),
  scale: clamp(Number(tags.get("scale")) || 5, minScale, maxScale),
};
let palette = {};
const colors = new Map();
let mapId = 0;
let featureId = 0;
let searchId = 0;
let lastFrame;
let signs = [];
let gridSigns = new Map();
let levelInfo;
let levelVersion = 0;
let marker;
let gesture;
let hoverPoint;
let askTimer;
let headers = new Map();
let hasRegionFolder = false;
let regionVersion = 0;
let searching = false;
let worker;

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function coordinate(value) {
  return /^-?\d+$/.test(value ?? "") ? clamp(Number(value), -edge, edge) : 0;
}
function normalizeSeed(value) {
  if (!/^[+-]?\d{1,20}$/.test(value ?? "")) return null;
  const parsed = BigInt(value);
  if (parsed < -9223372036854775808n || parsed > 9223372036854775807n) return null;
  return parsed.toString();
}

function cssColor(id) {
  if (id === 65535) return "#202b34";
  if (colors.has(id)) return colors.get(id);
  const record = palette[id];
  const biome = record?.name.toLowerCase() ?? "";
  const variation = id * 137.507764 % 1;
  const raw = record?.color;
  let color;
  if (/ocean|reef|kelp/.test(biome)) {
    color = `hsl(${191 + variation * 32} 40% ${31 + variation * 19}%)`;
  } else if (/desert|dune|beach/.test(biome)) {
    color = `hsl(${28 + variation * 24} 43% ${56 + variation * 18}%)`;
  } else if (/glacier|ice plains|snow desert/.test(biome)) {
    color = `hsl(${171 + variation * 40} 28% ${73 + variation * 21}%)`;
  } else if (raw && raw !== 0xffffff && raw !== 0x797979) {
    const channel = (shift, reference) => Math.round((raw >> shift & 255) * .75 + reference * .25);
    color = `rgb(${channel(16, 110)},${channel(8, 131)},${channel(0, 115)})`;
  } else {
    color = `hsl(${(id * 137.507764) % 360} 38% 46%)`;
  }
  colors.set(id, color);
  return color;
}

function name(id) { return palette[id]?.name ?? `Биом ${id}`; }

function centerFields() {
  $("seed").value = view.seed;
  $("x").value = String(Math.round(view.x));
  $("z").value = String(Math.round(view.z));
}

function world(px, py) {
  return {
    x: Math.floor(view.x + (px - canvas.clientWidth / 2) * view.scale),
    z: Math.floor(view.z + (py - canvas.clientHeight / 2) * view.scale),
  };
}

function screen(x, z) {
  return {
    x: canvas.clientWidth / 2 + (x - view.x) / view.scale,
    y: canvas.clientHeight / 2 + (z - view.z) / view.scale,
  };
}

function tileAt(x, z) {
  if (!lastFrame) return null;
  const tx = Math.floor((x - lastFrame.left) / lastFrame.step);
  const tz = Math.floor((z - lastFrame.top) / lastFrame.step);
  return tx >= 0 && tz >= 0 && tx < lastFrame.width && tz < lastFrame.height
    ? lastFrame.ids[tz * lastFrame.width + tx] : null;
}

function describe({ x, z }) {
  const id = tileAt(x, z);
  const type = id !== null && id !== 65535 ? ` · ${name(id)} [${id}]` : "";
  return `X ${format.format(x)}   Z ${format.format(z)}${type}`;
}

function structuresAllowed() {
  return !levelInfo || levelInfo.mapFeatures
    && (!levelInfo.generator || levelInfo.generator.toUpperCase() === "RWG2_CONTINENTS");
}

function activeLayer(kind) {
  return selectedLayers.has(kind) && (!structureLayers.has(kind) || structuresAllowed());
}

function mapSigns() {
  if (!levelInfo || !activeLayer("spawn")) return signs;
  return [...signs, { kind: "spawn", x: levelInfo.x, z: levelInfo.z }];
}

function describeSign(item) {
  const { name, note } = layers[item.kind];
  return `${name} · X ${format.format(item.x)}  Z ${format.format(item.z)} · ${note}`;
}

function signAt(px, py) {
  let closest, best = 12 * 12;
  for (const sign of mapSigns()) {
    if (!activeLayer(sign.kind)) continue;
    const position = screen(sign.x, sign.z);
    const distance = (position.x - px) ** 2 + (position.y - py) ** 2;
    if (distance < best) {
      closest = sign;
      best = distance;
    }
  }
  if (closest) return closest;
  const { x, z } = world(px, py);
  return gridSigns.get(`${x >> 4},${z >> 4}`)?.find(sign => activeLayer(sign.kind));
}

function hoverLabel(point) {
  if (!point) return marker?.kind ? describeSign(marker)
    : marker ? describe(marker) : "Наведите курсор на карту, чтобы увидеть биом.";
  const sign = signAt(point.x, point.y);
  return sign ? describeSign(sign) : describe(world(point.x, point.y));
}

function drawFeatures(width, height) {
  const block = 16 / view.scale;
  for (const entries of gridSigns.values()) {
    for (const { kind, x, z } of entries) {
      if (!activeLayer(kind)) continue;
      const position = screen(x, z);
      if (position.x < -block || position.y < -block || position.x > width + block || position.y > height + block) continue;
      if (kind === "slime") {
        context.fillStyle = "#b4f87b48";
        context.strokeStyle = "#b4f88dc4";
        context.lineWidth = 1;
        const side = Math.max(2, block - 1);
        context.fillRect(position.x - side / 2, position.y - side / 2, side, side);
        if (block >= 6) context.strokeRect(position.x - side / 2, position.y - side / 2, side, side);
      } else {
        const size = clamp(block * .17, 1.4, 4);
        context.fillStyle = "#7ee4ea";
        context.fillRect(position.x - size / 2, position.y - size / 2, size, size);
      }
    }
  }
  for (const sign of mapSigns()) {
    if (!activeLayer(sign.kind)) continue;
    const { x, y } = screen(sign.x, sign.z);
    if (x < -14 || y < -14 || x > width + 14 || y > height + 14) continue;
    const { color, glyph } = layers[sign.kind];
    context.beginPath();
    context.arc(x, y, 10, 0, Math.PI * 2);
    context.fillStyle = "#16262b";
    context.fill();
    context.strokeStyle = color;
    context.lineWidth = 1.6;
    context.stroke();
    context.fillStyle = color;
    context.font = "700 14px ui-monospace, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(glyph, x, y + .5);
  }
}

function draw() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const newWidth = Math.round(width * ratio), newHeight = Math.round(height * ratio);
  if (canvas.width !== newWidth || canvas.height !== newHeight) {
    canvas.width = newWidth;
    canvas.height = newHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.imageSmoothingEnabled = false;
  context.fillStyle = "#202b34";
  context.fillRect(0, 0, width, height);
  if (lastFrame?.seed === view.seed) {
    const position = screen(lastFrame.left, lastFrame.top);
    const size = lastFrame.step / view.scale;
    context.drawImage(buffer, position.x, position.y, size * lastFrame.width, size * lastFrame.height);
  }
  drawFeatures(width, height);
  if (marker) {
    const position = screen(marker.x, marker.z);
    context.beginPath();
    context.moveTo(position.x - 7, position.y);
    context.lineTo(position.x + 7, position.y);
    context.moveTo(position.x, position.y - 7);
    context.lineTo(position.x, position.y + 7);
    context.lineWidth = 5;
    context.strokeStyle = "#182626";
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = "#fff9e0";
    context.stroke();
  }
  const ruler = $("scale");
  const base = 10 ** Math.floor(Math.log10(95 * view.scale));
  const length = [5, 2, 1].map(n => n * base).find(n => n <= 115 * view.scale) ?? base;
  const line = document.createElement("span");
  line.style.width = `${length / view.scale}px`;
  ruler.replaceChildren(line, document.createTextNode(`${format.format(length)} бл.`));
  $("hover").textContent = hoverLabel(hoverPoint);
}

function hashUrl() {
  return new URL("#" + new URLSearchParams({
    seed: view.seed, x: Math.round(view.x), z: Math.round(view.z), scale: Number(view.scale.toFixed(5)),
    layers: [...selectedLayers].join(","),
  }), location.href);
}

function scheduleMap() {
  draw();
  const id = ++mapId;
  clearTimeout(askTimer);
  if (!worker) return;
  askTimer = setTimeout(() => {
    const step = Math.max(1, 2 ** Math.ceil(Math.log2(view.scale * 8)));
    const first = world(0, 0);
    const last = world(canvas.clientWidth, canvas.clientHeight);
    $("map-status").textContent = "Расчёт биомов…";
    worker.postMessage({ type: "map", id, seed: view.seed, step,
      left: first.x, top: first.z, right: last.x + 1, bottom: last.z + 1 });
    askFeatures(first, last);
    history.replaceState(null, "", hashUrl());
  }, 65);
}

function askFeatures(first = world(0, 0), last = world(canvas.clientWidth, canvas.clientHeight)) {
  if (!worker) return;
  worker.postMessage({ type: "features", id: ++featureId, seed: view.seed,
    layers: [...selectedLayers].filter(layer => layer !== "spawn" && activeLayer(layer)),
    left: first.x, top: first.z, right: last.x, bottom: last.z });
  history.replaceState(null, "", hashUrl());
}

function featuresData(data) {
  if (data.id !== featureId) return;
  signs = [];
  gridSigns = new Map();
  for (const item of data.points) {
    if (item.kind === "slime" || item.kind === "ore") {
      const key = `${item.x >> 4},${item.z >> 4}`;
      if (!gridSigns.has(key)) gridSigns.set(key, []);
      gridSigns.get(key).push(item);
    } else {
      signs.push(item);
    }
  }
  $("layer-status").textContent = data.hidden.length
    ? `Увеличьте масштаб: ${data.hidden.map(id => layers[id].name.toLowerCase()).join(", ")}.`
    : "";
  draw();
}

function mapData(data) {
  if (data.id !== mapId) return;
  lastFrame = data;
  if (buffer.width !== data.width || buffer.height !== data.height) {
    buffer.width = data.width;
    buffer.height = data.height;
  }
  const counts = new Map();
  for (let i = 0; i < data.ids.length; i++) {
    const id = data.ids[i];
    counts.set(id, (counts.get(id) ?? 0) + 1);
    raster.fillStyle = cssColor(id);
    raster.fillRect(i % data.width, Math.floor(i / data.width), 1, 1);
  }
  $("legend").replaceChildren(...[...counts]
    .filter(([id]) => id !== 65535)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => {
      const item = document.createElement("li");
      const color = document.createElement("span");
      color.className = "swatch";
      color.style.background = cssColor(id);
      item.append(color, document.createTextNode(name(id)));
      return item;
    }));
  $("map-status").textContent = data.complete ? "" : "Уточнение карты…";
  draw();
}

function move(dx, dz) {
  view.x = clamp(view.x + dx, -edge, edge);
  view.z = clamp(view.z + dz, -edge, edge);
  centerFields();
  scheduleMap();
}

function zoom(multiplier, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  const before = world(x, y);
  view.scale = clamp(view.scale * multiplier, minScale, maxScale);
  const after = world(x, y);
  move(before.x - after.x, before.z - after.z);
}

function point(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function mark(position) {
  marker = position;
  $("copy").disabled = false;
  draw();
}

function cancel() {
  worker?.postMessage({ type: "cancel" });
  searchId++;
  searching = false;
  $("cancel").disabled = true;
  $("search-start").disabled = false;
  $("search-status").textContent = "Поиск отменён.";
}

function navigate(seed, x, z) {
  if (seed !== view.seed) {
    if (searching) cancel();
    marker = lastFrame = undefined;
    signs = [];
    gridSigns = new Map();
    featureId++;
    levelInfo = undefined;
    $("level").value = "";
    $("level-status").textContent = "Откройте level.dat для точного спавна.";
    $("copy").disabled = true;
    $("results").replaceChildren();
    regionVersion++;
    headers = new Map();
    if (hasRegionFolder) $("region-status").textContent = "Сид сменился. Выберите папку region этого мира.";
    hasRegionFolder = false;
    $("regions").value = "";
  }
  view = { ...view, seed, x, z };
  centerFields();
  scheduleMap();
}

$("navigation").addEventListener("submit", event => {
  event.preventDefault();
  const seed = normalizeSeed($("seed").value.trim());
  if (seed === null || !/^-?\d+$/.test($("x").value) || !/^-?\d+$/.test($("z").value)) {
    $("map-status").textContent = "Введите 64-битный целый сид и целые X/Z.";
    return;
  }
  levelVersion++;
  navigate(seed, coordinate($("x").value), coordinate($("z").value));
});

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  gesture = { ...point(event), worldX: view.x, worldZ: view.z, dragged: false };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", event => {
  hoverPoint = point(event);
  if (!gesture) {
    $("hover").textContent = hoverLabel(hoverPoint);
    return;
  }
  const dx = hoverPoint.x - gesture.x, dy = hoverPoint.y - gesture.y;
  if (!gesture.dragged && Math.abs(dx) + Math.abs(dy) < 4) return;
  gesture.dragged = true;
  view.x = clamp(gesture.worldX - dx * view.scale, -edge, edge);
  view.z = clamp(gesture.worldZ - dy * view.scale, -edge, edge);
  centerFields();
  scheduleMap();
});
canvas.addEventListener("pointerup", event => {
  if (gesture && !gesture.dragged) {
    const { x, y } = point(event);
    mark(signAt(x, y) ?? world(x, y));
  }
  gesture = null;
});
canvas.addEventListener("pointercancel", () => { gesture = null; });
canvas.addEventListener("pointerleave", () => { hoverPoint = null; draw(); });
canvas.addEventListener("wheel", event => {
  event.preventDefault();
  const { x, y } = point(event);
  zoom(Math.exp(clamp(event.deltaY, -160, 160) * .0035), x, y);
}, { passive: false });
canvas.addEventListener("keydown", event => {
  const distance = 80 * view.scale;
  switch (event.key) {
    case "ArrowLeft": move(-distance, 0); break;
    case "ArrowRight": move(distance, 0); break;
    case "ArrowUp": move(0, -distance); break;
    case "ArrowDown": move(0, distance); break;
    case "+": case "=": zoom(.65); break;
    case "-": zoom(1.55); break;
    default: return;
  }
  event.preventDefault();
});

$("zoom-in").addEventListener("click", () => zoom(.65));
$("zoom-out").addEventListener("click", () => zoom(1.55));
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    $("hover").textContent = "Скопировано.";
  } catch {
    window.prompt("Скопируйте значение", text);
  }
}
$("share").addEventListener("click", () => copy(hashUrl().href));
$("copy").addEventListener("click", () => { if (marker) copy(`${marker.x}, ${marker.z}`); });

function drawLayerControls() {
  $("layers").replaceChildren(...Object.entries(layers).map(([id, layer]) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    const text = document.createElement("span");
    const glyph = document.createElement("i");
    label.className = "layer-toggle";
    label.title = layer.note;
    label.style.setProperty("--swatch", layer.color);
    checkbox.type = "checkbox";
    checkbox.checked = selectedLayers.has(id);
    checkbox.dataset.layer = id;
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedLayers.add(id);
      else selectedLayers.delete(id);
      draw();
      askFeatures();
    });
    glyph.textContent = layer.glyph;
    glyph.setAttribute("aria-hidden", "true");
    text.append(glyph, document.createTextNode(layer.name));
    label.append(checkbox, text);
    return label;
  }));
}

$("layers-all").addEventListener("click", () => {
  for (const id of Object.keys(layers)) selectedLayers.add(id);
  drawLayerControls();
  draw();
  askFeatures();
});
$("layers-none").addEventListener("click", () => {
  selectedLayers.clear();
  drawLayerControls();
  draw();
  askFeatures();
});
$("choose-level").addEventListener("click", () => $("level").click());
$("level").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  const version = ++levelVersion;
  try {
    const level = await readLevel(file);
    if (version !== levelVersion) return;
    navigate(level.seed, clamp(level.x, -edge, edge), clamp(level.z, -edge, edge));
    levelInfo = level;
    selectedLayers.add("spawn");
    drawLayerControls();
    mark({ kind: "spawn", x: level.x, z: level.z });
    $("level-status").textContent = structuresAllowed()
      ? "Сид и точный спавн прочитаны локально."
      : "Спавн прочитан. Прогноз части строений отключён.";
  } catch (error) {
    if (version === levelVersion) $("level-status").textContent = error.message || "Не удалось прочитать level.dat.";
  } finally {
    if (version === levelVersion) $("level").value = "";
  }
});

$("choose-regions").addEventListener("click", () => $("regions").click());
$("regions").addEventListener("change", async event => {
  if (searching) cancel();
  const version = ++regionVersion;
  const files = [...event.target.files].filter(file => /^r\.-?\d+\.-?\d+\.mca$/i.test(file.name));
  const next = new Map();
  let errors = 0;
  $("region-status").textContent = "Читаю заголовки регионов…";
  for (let index = 0; index < files.length; index += 16) {
    await Promise.all(files.slice(index, index + 16).map(async file => {
      try {
        const parts = file.name.split(".");
        const values = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
        if (values.length !== 4096) throw new Error("Unusable header");
        next.set(`${parts[1]},${parts[2]}`, values);
      } catch {
        errors++;
      }
    }));
    if (version !== regionVersion) return;
  }
  headers = next;
  hasRegionFolder = headers.size > 0;
  $("region-status").textContent = hasRegionFolder
    ? `Регионов: ${format.format(headers.size)}. Прочитаны локально.${errors ? ` Пропущено: ${errors}.` : ""}`
    : "Подходящих файлов .mca нет. Поиск по сиду доступен без фильтра сохранённых чанков.";
});

$("search").addEventListener("submit", event => {
  event.preventDefault();
  if (!worker || searching) return;
  const query = $("block").value.trim();
  const wantedRadius = $("radius").value.trim();
  const threshold = Number($("threshold").value);
  if (!query || !/^\d+$/.test(wantedRadius) || Number(wantedRadius) < 16
      || !Number.isInteger(threshold) || threshold < 1 || threshold > 100) {
    $("search-status").textContent = "Укажите блок, радиус от 16 блоков и порог 1–100%.";
    return;
  }
  const radius = Math.min(edge, Number(wantedRadius));
  $("radius").value = String(radius);
  searching = true;
  $("search-start").disabled = true;
  $("cancel").disabled = false;
  $("results").replaceChildren();
  $("search-status").textContent = "Подбираю биомы по справочнику…";
  worker.postMessage({ type: "search", id: ++searchId, seed: view.seed, query, radius, threshold,
    cx: Math.round(view.x), cz: Math.round(view.z), headers });
});
$("cancel").addEventListener("click", cancel);

function searchData(data) {
  if (data.id !== searchId) return;
  if (data.done) {
    searching = false;
    $("search-start").disabled = false;
    $("cancel").disabled = true;
  }
  const items = data.results.map(result => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const details = document.createElement("small");
    button.type = "button";
    button.textContent = name(result.biome);
    details.textContent = `X ${result.x} · Z ${result.z} · ${format.format(Math.round(Math.sqrt(result.distance)))} бл. · ${result.matching}/${result.total} участков`;
    button.append(details);
    button.addEventListener("click", () => {
      mark(result);
      move(result.x - view.x, result.z - view.z);
    });
    row.append(button);
    return row;
  });
  $("results").replaceChildren(...items);
  let status = `Точек: ${format.format(data.checked)} · шаг ${format.format(data.step)} бл.`;
  if (data.done && data.candidates === 0) status = "В справочнике недостаточно участков, достигших порога.";
  else if (data.done && !items.length) status = "В проверенных точках подходящих биомов нет.";
  else if (data.done && !hasRegionFolder) status += " Фильтр сохранённых чанков выключен.";
  $("search-status").textContent = status;
}

async function boot() {
  centerFields();
  drawLayerControls();
  try {
    const response = await fetch("./biomes.json");
    if (!response.ok) throw new Error("Таблица биомов недоступна");
    palette = await response.json();
    worker = new Worker("./atlas-worker.js");
    worker.addEventListener("message", ({ data }) => {
      if (data.type === "map") mapData(data);
      else if (data.type === "features") featuresData(data);
      else if (data.type === "search") searchData(data);
      else if (data.type === "error" && data.section === "map" && data.id === mapId) {
        $("map-status").textContent = "Ошибка расчёта карты.";
        console.error(data.message);
      } else if (data.type === "error" && data.section === "features" && data.id === featureId) {
        $("layer-status").textContent = "Не удалось рассчитать объекты.";
        console.error(data.message);
      } else if (data.type === "error" && data.section === "search" && data.id === searchId) {
        cancel();
        $("search-status").textContent = data.message;
      }
    });
    worker.addEventListener("error", event => {
      $("map-status").textContent = "Не удалось запустить расчёт RWG2.";
      console.error(event.message);
    });
    new ResizeObserver(scheduleMap).observe(canvas);
    scheduleMap();
  } catch (error) {
    $("map-status").textContent = "Не удалось загрузить атлас. Откройте его по HTTP или HTTPS.";
    console.error(error);
  }
}
boot();
