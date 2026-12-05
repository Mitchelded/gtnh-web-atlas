"""Package the verified site and corresponding source with no workspace files."""
from pathlib import Path
import shutil
import zipfile


ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT.parent / "build"


def archive(destination, entries):
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as out:
        for path in sorted(entries):
            out.write(path, path.relative_to(ROOT).as_posix())


def main():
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
    archive(BUILD / "gtnh-web-atlas-github-pages.zip",
            source + [file for file in docs.rglob("*") if file.is_file()])


if __name__ == "__main__":
    main()
