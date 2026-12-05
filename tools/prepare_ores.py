"""Convert the menu-only GregTech export to the browser table and reference checks."""
import json
from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[1]


def main(export, ore_mixes_source):
    source = Path(ore_mixes_source).read_text(encoding="utf-8")
    names = {
        mix: re.sub(r"(?<=[a-z])(?=[A-Z])", " ", label)
        for label, mix in re.findall(r'(?m)^\s+(\w+)\(new OreMixBuilder\(\)\.name\("(ore\.mix\.[^"]+)"\)', source)
    }
    layers, fixtures = [], []
    chance = None
    for line in Path(export).read_text(encoding="utf-8").splitlines():
        kind, *fields = line.split("\t")
        if kind == "chance":
            chance = int(fields[0])
        elif kind == "layer":
            mix, weight, lo, hi, primary, *minerals = fields
            layers.append(dict(mix=mix, name=names.get(mix, ""), weight=int(weight), minY=int(lo),
                               maxY=int(hi), primaryId=int(primary), minerals=minerals))
        elif kind == "fixture":
            seed, x, z, roll, mix, y = fields
            fixtures.append([seed, int(x), int(z), int(roll), mix, int(y)])
    if chance is None or len(layers) < 10 or len(fixtures) < 100:
        raise ValueError("Incomplete GregTech snapshot")
    with (ROOT / "docs/ore-catalog.json").open("w", encoding="utf-8") as file:
        json.dump({"chance": chance, "layers": layers}, file, ensure_ascii=False, indent=2)
        file.write("\n")
    with (ROOT / "tests/ore-reference.json").open("w", encoding="utf-8") as file:
        json.dump(fixtures, file, ensure_ascii=False, separators=(",", ":"))
        file.write("\n")
    print(f"{len(layers)} Overworld vein types, chance {chance}%, {len(fixtures)} reference draws")


if __name__ == "__main__":
    main(*sys.argv[1:])
