#!/usr/bin/env python3
"""Bundle ES modules under src/ into classic script dist/geodesic.js for file:// execution."""
from __future__ import annotations

import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
OUT = ROOT / "dist" / "geodesic.js"

MODULE_ORDER = [
    "physics.js",
    "shaders.js",
    "timeline.js",
    "audio.js",
    "foreground.js",
    "rays3d.js",
    "renderer.js",
    "ui.js",
    "main.js",
]

IMPORT_RE = re.compile(
    r"""^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]\s*;?\s*$""",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"""^(\s*)export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)""",
    re.MULTILINE,
)
EXPORT_LIST_RE = re.compile(r"""^\s*export\s*\{[^}]*\}\s*;?\s*$""", re.MULTILINE)


def strip_module_syntax(source: str) -> str:
    text = IMPORT_RE.sub("", source)
    text = EXPORT_DECL_RE.sub(r"\1", text)
    text = EXPORT_LIST_RE.sub("", text)
    return text.strip()


def build_bundle() -> str:
    parts = [
        "(function (globalScope) {",
        "'use strict';",
        "const THREE = globalScope.THREE;",
    ]
    for name in MODULE_ORDER:
        path = SRC / name
        if not path.is_file():
            continue
        body = strip_module_syntax(path.read_text(encoding="utf-8"))
        parts.append(body)
    parts.append("})(typeof window !== 'undefined' ? window : globalThis);")
    return "\n\n".join(parts) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    bundle = build_bundle()
    if args.check:
        if not OUT.is_file() or OUT.read_text(encoding="utf-8") != bundle:
            raise SystemExit("dist/geodesic.js is out of date; run python3 tools/build.py")
        print(f"dist/geodesic.js up to date ({len(bundle):,} bytes)")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(bundle, encoding="utf-8")
    print(f"wrote dist/geodesic.js ({len(bundle):,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
