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

# The version without KOReader: a small package for updates over Wi-Fi, and a zip to copy to a new Kindle.
W=$(mktemp -d)
mkdir -p "$W/n/app" "$W/z/documents"
cp bookday.koplugin/native/start.sh bookday.koplugin/native/remove.sh bookday.koplugin/native/update.sh bookday.koplugin/native/remove-koreader.sh bookday.koplugin/native/bookdayd "$W/n/"
cp bookday.koplugin/native/app/* bookday.koplugin/fonts/*.ttf "$W/n/app/"
echo "$V" > "$W/n/version.txt"
tar czf release/native.tar.gz --owner=0 --group=0 -C "$W/n" .
echo "$V $(sha256sum release/native.tar.gz | cut -c1-64)" > release/native.txt
cp bookday.koplugin/native/launcher.sh "$W/z/documents/BookDay.sh"
cp -r "$W/n" "$W/z/bookday"; cp bookday.koplugin/native/lock.png "$W/z/bookday/" 
rm -f release/BookDay-Kindle.zip; (cd "$W/z" && zip -qrX "$OLDPWD/release/BookDay-Kindle.zip" .)
cat release/native.txt
