"""Check the JavaScript-only package before exercising its extracted runtime."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile

root = "ninja.vdo.streamdeck.sdPlugin"
output = Path(sys.argv[1])
output.mkdir(exist_ok=False)
with ZipFile("ninja.vdo.streamdeck.streamDeckPlugin") as bundle:
    files = set()
    for entry in bundle.infolist():
        path = Path(entry.filename)
        if not path.parts or path.parts[0] != root or ".." in path.parts or "\\" in entry.filename:
            raise ValueError(f"Unexpected package path {path}")
        if entry.is_dir():
            continue
        if entry.filename.casefold() in files:
            raise ValueError(f"Duplicate file {path}")
        files.add(entry.filename.casefold())
        with bundle.open(entry) as stream:
            if path.suffix.lower() in {".dll", ".exe", ".node", ".dylib", ".so"} or stream.read(2) == b"MZ":
                raise ValueError(f"Review native code and signing requirements for {path}")
    bundle.extractall(output)

manifest = json.loads((output / root / "manifest.json").read_text(encoding="utf-8-sig"))
expected = json.loads(Path("manifest.json").read_text(encoding="utf-8-sig"))
if manifest["Version"] != expected["Version"] or manifest["CodePath"] != "bin/plugin.js":
    raise ValueError("Unexpected plugin version or entry point")
print("Verified", len(files), "packaged files for", manifest["Version"])
