"""Use the pinned GPL RWG2 sources and a snapshot of its biome selection tables."""
from collections import defaultdict
from pathlib import Path
import json
import shutil
import sys

root = Path(__file__).resolve().parents[1]
src = root / "src/main/java"


def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline="\n")


def main(upstream, snapshot):
    upstream = Path(upstream)
    reference = upstream / "src/main/java/rwg2"
    keep = (
        "ClimateBands", "ContinentalNoise", "ContinentLandmarkNoise", "IslandPointNoise",
        "NoiseGenerator", "NoiseGeneratorWrapper", "NoiseImplementation", "NoiseSelector",
        "OpenSimplexNoise", "PerlinNoise", "PoissonPointNoise", "CellNoise", "TerrainMath",
    )
    for file in ("world/ChunkManagerRealistic.java", *(f"util/{name}.java" for name in keep)):
        target = src / "rwg2" / file
        if file in ("util/PerlinNoise.java", "util/CellNoise.java"):
            source = (reference / file).read_text(encoding="utf-8")
            source = source.replace("import java.util.Random;", "import atlas.SeededRandom;")
            source = source.replace("Random ", "SeededRandom ").replace("new Random(", "new SeededRandom(")
            write(target, source)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(reference / file, target)
    shutil.copyfile(upstream / "LICENSE.txt", root / "LICENSE")

    configs = defaultdict(dict)
    fields = defaultdict(dict)
    lists = defaultdict(dict)
    biome_data = {}
    expectations = []
    for line in Path(snapshot).read_text(encoding="utf-8").splitlines():
        kind, *data = line.split("\t")
        if kind == "config":
            group, name, primitive, value = data
            configs[group][name] = f"    public static final {primitive} {name} = {value}" + (
                "f" if primitive == "float" else "L" if primitive == "long" else "") + ";"
        elif kind == "biomeField":
            group, name, id = data
            fields[group][name] = int(id)
        elif kind == "list":
            group, name, ids = data
            lists[group][name] = [int(id) for id in ids.split(",") if id]
        elif kind == "biome":
            id, game_id, color, temperature, name = data
            biome_data[int(id)] = (int(game_id), int(color), temperature, name)
        elif kind == "fixture":
            seed, x, z, id = data
            expectations.append([seed, int(x), int(z), int(id)])

    for group, values in configs.items():
        write(src / f"rwg2/config/{group}.java", "\n".join([
            "package rwg2.config;", f"public final class {group} {{", *values.values(), "}", "",
        ]))
    kinds = ["CORE", "BORDER", "COLD_BORDER", "HOT_BORDER", "VERY_COLD_BORDER", "VERY_HOT_BORDER", "LITTORAL",
             "SMALL", "ISLAND", "SMALL_ISLAND", "LARGE_ISLAND"]
    groups = ("snow", "cold", "hot", "wet")
    support = ["package rwg2.support;", "import java.util.ArrayList;",
               "import rwg2.biomes.realistic.RealisticBiomeBase;", "import net.minecraft.world.biome.BiomeGenBase;",
               "public final class Support {", f"    public enum BiomePlacement {{ {', '.join(kinds)} }}",
               "    public static final BiomeGenBase lavaCaveMarkerBiome = null;",
               "    public static final RealisticBiomeBase volcanoIsland = null;"]
    for name in sorted(set(fields["support"]) | {"taintedLand"}):
        if name != "volcanoIsland":
            expression = f"RealisticBiomeBase.byId({fields['support'][name]})" if name in fields["support"] else "null"
            support.append(f"    public static final RealisticBiomeBase {name} = {expression};")
    for key in ("biomes_snow", "biomes_cold", "biomes_hot", "biomes_wet", "biomes_small", "biomes_test"):
        ids = ", ".join(map(str, lists["support"].get(key, [])))
        support.append(f"    public static final ArrayList<RealisticBiomeBase> {key} = list({ids});")
    support += [f"    public static final BiomeLists {group} = new BiomeLists();" for group in groups]
    support += ["    public static final class BiomeLists {"]
    for key in lists["snow"]:
        support.append(f"        public final ArrayList<RealisticBiomeBase> {key} = list();")
    support += ["    }", "    static {"]
    for group in groups:
        for key, ids in lists[group].items():
            if ids:
                support.append(f"        {group}.{key}.addAll(list({', '.join(map(str, ids))}));")
    support += ["    }", "    private static ArrayList<RealisticBiomeBase> list(int... ids) {",
                "        ArrayList<RealisticBiomeBase> values = new ArrayList<>();",
                "        for (int id : ids) values.add(RealisticBiomeBase.byId(id));",
                "        return values;", "    }", "}", ""]
    write(src / "rwg2/support/Support.java", "\n".join(support))

    base = ["package rwg2.biomes.realistic;", "import net.minecraft.world.biome.BiomeGenBase;",
            "import rwg2.util.CellNoise;", "import rwg2.util.NoiseGenerator;",
            "public class RealisticBiomeBase {",
            "    private static final RealisticBiomeBase[] REGISTRY = new RealisticBiomeBase[65_536];",
            "    public final int biomeID;", "    public final BiomeGenBase baseBiome;",
            "    protected RealisticBiomeBase(int id, int biome, float temperature) {",
            "        biomeID = id;", "        baseBiome = new BiomeGenBase(biome, temperature);",
            "        REGISTRY[id] = this;", "    }",
            "    public static RealisticBiomeBase byId(int id) { return REGISTRY[id]; }",
            "    public float rNoise(NoiseGenerator noise, CellNoise cell, int x, int z, float ocean,",
            "                        float border, float river, float continent) {",
            '        throw new UnsupportedOperationException("Terrain height is outside the biome-only browser engine");',
            "    }",
            "    public float rNoise(NoiseGenerator noise, CellNoise cell, int x, int z, float ocean,",
            "                        float border, float river) {",
            "        return rNoise(noise, cell, x, z, ocean, border, river, 0f);",
            "    }", "    static {"]
    for id, (game_id, color, temperature, name) in sorted(biome_data.items()):
        base.append(f"        new RealisticBiomeBase({id}, {game_id}, {temperature}f);")
    base.append("    }")
    for name, id in fields["base"].items():
        base.append(f"    public static final RealisticBiomeBase {name} = byId({id});")
    write(src / "rwg2/biomes/realistic/RealisticBiomeBase.java", "\n".join([*base, "}", ""]))
    palette = {str(game): {"name": name, "color": color & 0xffffff} for game, color, _, name in biome_data.values()}
    write(root / "docs/biomes.json", json.dumps(palette, ensure_ascii=False, separators=(",", ":"), sort_keys=True))
    write(root / "tests/reference.json", json.dumps(expectations, separators=(",", ":")))


if __name__ == "__main__":
    main(*sys.argv[1:])
