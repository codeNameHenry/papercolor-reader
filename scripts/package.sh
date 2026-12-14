#!/usr/bin/env sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VERSION=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1], encoding="utf-8"))["version"])' "$ROOT_DIR/manifest.json")
ARCHIVE="$ROOT_DIR/dist/papercolor-reader-$VERSION.zip"

mkdir -p "$ROOT_DIR/dist"
rm -f "$ARCHIVE"
cd "$ROOT_DIR"
zip -r "$ARCHIVE" manifest.json src assets/icons
printf 'Created %s\n' "$ARCHIVE"
