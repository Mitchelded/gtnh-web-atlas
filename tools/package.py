"""Package the verified site and corresponding source with no workspace files."""
import argparse
from pathlib import Path
import shutil
import zipfile


ROOT = Path(__file__).resolve().parents[1]


def archive(destination, entries):
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as out:
        for path in sorted(entries):
            out.write(path, path.relative_to(ROOT).as_posix())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-only", action="store_true", help="refresh only the source download served by Pages")
    parser.add_argument("--output", type=Path, default=ROOT / "target/gtnh-web-atlas-github-pages.zip")
    options = parser.parse_args()
    docs = ROOT / "docs"
    shutil.copyfile(ROOT / "LICENSE", docs / "LICENSE")
    static = [path for path in docs.rglob("*")
              if path.is_file() and path.name not in {"biomes-engine.js", "engine-source.zip"}]
    source = [ROOT / file for file in ("LICENSE", "README.md", "pom.xml", ".gitignore", "web-biomes.tsv")]
    for path in ("src", "tests", "tools"):
        source.extend(file for file in (ROOT / path).rglob("*")
                      if file.is_file() and "__pycache__" not in file.parts)
    if not (docs / "biomes-engine.js").is_file():
        raise FileNotFoundError("Run mvn package first")
    archive(docs / "engine-source.zip", source + static)
    if not options.source_only:
        options.output.parent.mkdir(parents=True, exist_ok=True)
        archive(options.output, source + [file for file in docs.rglob("*") if file.is_file()])


if __name__ == "__main__":
    main()
