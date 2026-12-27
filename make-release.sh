#!/bin/sh
# Builds release/bookday.zip and release/version.json. Usage: ./make-release.sh "What is new"
set -e
cd "$(dirname "$0")"
V=$(sed -n 's/.*version = "\(.*\)".*/\1/p' bookday.koplugin/_meta.lua)
mkdir -p release; rm -f release/bookday.zip
zip -qrX release/bookday.zip bookday.koplugin
S=$(sha256sum release/bookday.zip | cut -c1-64)
printf '{"version":"%s","sha256":"%s","notes":"%s"}\n' "$V" "$S" "$1" > release/version.json
cat release/version.json
