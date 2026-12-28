#!/bin/sh
# Looks for a newer BookDay on GitHub and installs it. Your books list, covers and city stay.
export PATH=/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin:/sbin:$PATH
B=/mnt/us/bookday
U=https://raw.githubusercontent.com/riabha/bookday/main/release
W=/tmp/bookday-new
tell() { echo "$1" > /tmp/bookday-status; echo "update: $1" >> "$B/report.txt"; }
get() { curl -fsSL --connect-timeout 15 --max-time 120 -o "$2" "$1"; }

rm -rf "$W"; mkdir -p "$W/files"
get "$U/native.txt" "$W/native.txt" || { tell "Could not reach the internet"; exit 1; }
read -r NEW SHA < "$W/native.txt"
OLD=$(cat "$B/version.txt")
case "$NEW" in ''|*[!0-9.]*) tell "Could not read the answer"; exit 1;; esac
[ "$(printf '%s\n%s\n' "$OLD" "$NEW" | sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1)" = "$OLD" ] && { tell "You have the latest version, $OLD"; exit 0; }
get "$U/native.tar.gz" "$W/n.tar.gz" || { tell "The download stopped"; exit 1; }
[ "$(sha256sum "$W/n.tar.gz" | cut -c1-64)" = "$SHA" ] || { tell "The download is damaged"; exit 1; }
tar tzf "$W/n.tar.gz" | grep -qE '^/|\.\.' && { tell "Unexpected file"; exit 1; }
tar xzf "$W/n.tar.gz" -C "$W/files" && [ -s "$W/files/app/index.html" ] && [ -s "$W/files/bookdayd" ] || { tell "Could not unpack"; exit 1; }
cp -r "$W/files/." "$B/" || { tell "No space left"; exit 1; }
rm -rf "$W"
sh "$B/start.sh"
tell "Installed $NEW"
