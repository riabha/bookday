#!/bin/sh
# Puts the BookDay page and helper in place and shows it. Nothing of Amazon's is replaced.
B=/mnt/us/bookday
T=/var/local/mesquite/bookday
V=/var/local/bookday
ID=com.bookday.app
say() { echo "start: $1" >> "$B/report.txt"; }
app() { lipc-get-prop com.lab126.appmgrd activeApp 2>/dev/null; }

[ -f "$B/app/index.html" ] || exit 1
tail -n 40 "$B/report.txt" > /tmp/bookday-report 2>/dev/null && cat /tmp/bookday-report > "$B/report.txt"
say "BookDay $(cat "$B/version.txt" 2>/dev/null), firmware $(sed -n 's/.*\(5\.[0-9.]*\).*/\1/p' /etc/prettyversion.txt 2>/dev/null | head -n 1)"

mkdir -p "$V" /var/local/mesquite
if ! cmp -s "$B/bookdayd" "$V/bookdayd"; then
    killall bookdayd 2>/dev/null; sleep 1
    cp "$B/bookdayd" "$V/bookdayd"
fi
[ -f "$B/fbink" ] && ! cmp -s "$B/fbink" "$V/fbink" && cp "$B/fbink" "$V/fbink"
chmod 755 "$V/bookdayd" "$V/fbink" 2>/dev/null

rm -rf /var/local/mesquite/bookday
cp -r "$B/app" "$T" || { say "could not copy the page"; exit 1; }

sqlite3 /var/local/appreg.db <<SQL || say "could not register"
INSERT OR IGNORE INTO interfaces(interface) VALUES('application');
INSERT OR IGNORE INTO handlerIds(handlerId) VALUES('$ID');
INSERT OR REPLACE INTO properties(handlerId,name,value) VALUES('$ID','lipcId','$ID');
INSERT OR REPLACE INTO properties(handlerId,name,value) VALUES('$ID','command','/usr/bin/mesquite -l $ID -c file://$T/');
INSERT OR REPLACE INTO properties(handlerId,name,value) VALUES('$ID','supportedOrientation','U');
SQL

pidof bookdayd >/dev/null 2>&1 || "$V/bookdayd"
sleep 1
pidof bookdayd >/dev/null 2>&1 || say "the helper did not start"

for i in 1 2; do
    lipc-set-prop com.lab126.appmgrd start "app://$ID"
    n=0
    while [ $n -lt 10 ]; do
        sleep 1; n=$((n + 1))
        case "$(app)" in *bookday*) say "page showing after $n s"; exit 0;; esac
    done
    say "try $i, Kindle is showing $(app)"
done
