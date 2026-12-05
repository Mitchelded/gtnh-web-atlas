// Read the Data compound of level.dat locally, including old (gzip) Minecraft saves.
const maximum = 16 * 1024 * 1024;
const sizes = [0, 1, 2, 4, 8, 4, 8];
const decoder = new TextDecoder();

export function parseLevel(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  function advance(length) {
    if (!Number.isSafeInteger(length) || length < 0 || at + length > data.byteLength) {
      throw new Error("Повреждённый или слишком большой level.dat");
    }
    const start = at;
    at += length;
    return start;
  }
  const u8 = () => data.getUint8(advance(1));
  const i32 = () => data.getInt32(advance(4));
  function text() {
    const n = data.getUint16(advance(2));
    const start = advance(n);
    return decoder.decode(bytes.subarray(start, start + n));
  }
  function skip(type, depth) {
    if (depth > 64) throw new Error("Слишком глубокий NBT");
    if (type >= 1 && type <= 6) advance(sizes[type]);
    else if (type === 7) advance(i32());
    else if (type === 8) advance(data.getUint16(advance(2)));
    else if (type === 9) {
      const element = u8(), count = i32();
      if (count < 0 || count > maximum || element === 0 && count) throw new Error("Неверный список NBT");
      if (element >= 1 && element <= 6) advance(count * sizes[element]);
      else for (let i = 0; i < count; i++) skip(element, depth + 1);
    } else if (type === 10) {
      for (let tag; (tag = u8()) !== 0;) {
        text();
        skip(tag, depth + 1);
      }
    } else if (type === 11 || type === 12) advance(i32() * (type === 11 ? 4 : 8));
    else throw new Error("Неизвестный тег NBT");
  }

  if (u8() !== 10) throw new Error("Это не level.dat Minecraft");
  text();
  let level;
  for (let tag; (tag = u8()) !== 0;) {
    const name = text();
    if (name !== "Data" || tag !== 10) {
      skip(tag, 1);
      continue;
    }
    level = { mapFeatures: true };
    for (let field; (field = u8()) !== 0;) {
      const key = text();
      if (field === 4 && key === "RandomSeed") level.seed = data.getBigInt64(advance(8)).toString();
      else if (field === 3 && key === "SpawnX") level.x = i32();
      else if (field === 3 && key === "SpawnZ") level.z = i32();
      else if (field === 1 && key === "MapFeatures") level.mapFeatures = u8() !== 0;
      else if (field === 8 && key === "generatorName") level.generator = text();
      else skip(field, 2);
    }
    break;
  }
  if (!level || level.seed === undefined || !Number.isInteger(level.x) || !Number.isInteger(level.z)) {
    throw new Error("В level.dat не найдены сид и координаты спавна");
  }
  return level;
}

export async function readLevel(file) {
  if (file.size > maximum) throw new Error("Файл level.dat слишком большой");
  const signature = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (signature[0] !== 31 || signature[1] !== 139) return parseLevel(new Uint8Array(await file.arrayBuffer()));
  const reader = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const parts = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((bytes += value.length) > maximum) throw new Error("Распакованный level.dat слишком большой");
      parts.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const merged = new Uint8Array(bytes);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  return parseLevel(merged);
}
