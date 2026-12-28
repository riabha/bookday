#!/bin/sh
# Builds the update package and the zip for a new Kindle. The version is in kindle/version.txt.
set -e
cd "$(dirname "$0")"
V=$(cat kindle/version.txt); W=$(mktemp -d)
mkdir -p release "$W/z/documents" "$W/z/bookday"
tar czf release/native.tar.gz --owner=0 --group=0 -C kindle .
echo "$V $(sha256sum release/native.tar.gz | cut -c1-64)" > release/native.txt
cp -r kindle/. "$W/z/bookday/"; cp kindle/BookDay.sh "$W/z/documents/"
rm -f release/BookDay-Kindle.zip; (cd "$W/z" && zip -qrX "$OLDPWD/release/BookDay-Kindle.zip" .)
cat release/native.txt; ls -la release
