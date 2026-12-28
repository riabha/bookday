#!/bin/sh
# Puts the BookDay page and helper in place and shows it. Nothing of Amazon's is replaced.
export PATH=/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin:/sbin:$PATH
B=/mnt/us/bookday
T=/var/local/mesquite/bookday
V=/var/local/bookday
ID=com.bookday.app
say() { echo "$(date +%T) start: $1" >> "$B/report.txt"; }
app() { lipc-get-prop com.lab126.appmgrd activeApp 2>/dev/null; }

[ -f "$B/app/index.html" ] || exit 1
rm -f /tmp/bookday-stuck-*
tail -n 40 "$B/report.txt" > /tmp/bookday-report 2>/dev/null && cat /tmp/bookday-report > "$B/report.txt"
say "BookDay $(cat "$B/version.txt" 2>/dev/null), firmware $(sed -n 's/.*\(5\.[0-9.]*\).*/\1/p' /etc/prettyversion.txt 2>/dev/null | head -n 1)"

# Extra pictures can arrive as one file.
if [ -f "$B/extras.tar.gz" ]; then
    tar xzf "$B/extras.tar.gz" -C "$B" && rm -f "$B/extras.tar.gz" || say "could not unpack the pictures"
fi

# The icon in the library.
[ -f "$B/BookDay.sh" ] && ! cmp -s "$B/BookDay.sh" /mnt/us/documents/BookDay.sh && cp "$B/BookDay.sh" /mnt/us/documents/BookDay.sh
# Left over from earlier versions.
rm -f "$B/remove-koreader.sh" /mnt/us/addons.tar.gz /mnt/us/addons-log.txt /mnt/us/bookday-test.txt

mkdir -p "$V" /var/local/mesquite
if ! cmp -s "$B/bookdayd" "$V/bookdayd"; then
    killall bookdayd 2>/dev/null; sleep 1
    cp "$B/bookdayd" "$V/bookdayd.new" && mv -f "$V/bookdayd.new" "$V/bookdayd"
fi
[ -f "$B/fbink" ] && ! cmp -s "$B/fbink" "$V/fbink" && cp "$B/fbink" "$V/fbink"
chmod 755 "$V/bookdayd" "$V/fbink" 2>/dev/null

rm -rf /var/local/mesquite/bookday
cp -r "$B/app" "$T" || { say "could not copy the page"; exit 1; }

echo "window.BOOKDAY = window.BOOKDAY || { offset: 0, zone: 0 }; window.BOOKDAY.version = \"$(cat "$B/version.txt")\"; window.BOOKDAY.root = window.BOOKDAY.root || \"file:///mnt/us\";" >> "$T/data.js"

sqlite3 /var/local/appreg.db <<SQL || say "could not register"
INSERT OR IGNORE INTO interfaces(interface) VALUES('application');
INSERT OR IGNORE INTO handlerIds(handlerId) VALUES('$ID');
INSERT OR REPLACE INTO properties(handlerId,name,value) VALUES('$ID','lipcId','$ID');
INSERT OR REPLACE INTO properties(handlerId,name,value) VALUES('$ID','command','/usr/bin/mesquite -l $ID -c file://$T/');
INSERT OR REPLACE INTO properties(handlerId,name,value) VALUES('$ID','supportedOrientation','U');
SQL

# The helper must not only be there, it must answer.
answers() { [ -n "$(curl -s --max-time 4 http://127.0.0.1:8127/naps?1 2>/dev/null)" ]; }
n=0
while ! answers && [ $n -lt 3 ]; do
    pidof bookdayd >/dev/null 2>&1 && { say "the helper did not answer, starting it again"; killall -9 bookdayd 2>/dev/null; sleep 1; }
    "$V/bookdayd"; sleep 1; n=$((n + 1))
done
if ! answers; then
    # The Kindle's own firewall may refuse the page's questions to the helper. Allow only that one, inside the Kindle.
    say "no answer, allowing the inside connection"
    iptables -I INPUT -i lo -p tcp --dport 8127 -j ACCEPT 2>/dev/null
    iptables -I INPUT -i lo -p tcp --sport 8127 -j ACCEPT 2>/dev/null
    answers && say "that helped" || say "the helper still does not answer"
fi

# The Kindle keeps an app's page in memory. After an update, close the old page so the new one loads.
# Leave it first: closing the page that is on the screen makes the Kindle show an error.
ours() { for p in $(pidof mesquite); do grep -q "$ID" "/proc/$p/cmdline" 2>/dev/null && echo "$p"; done; }
if [ "$(cat "$V/shown.txt" 2>/dev/null)" != "$(cat "$B/version.txt")" ]; then
    if [ -n "$(ours)" ]; then
        case "$(app)" in *bookday*)
            lipc-set-prop com.lab126.appmgrd start app://com.lab126.booklet.home
            n=0; while [ $n -lt 10 ]; do sleep 1; n=$((n + 1)); case "$(app)" in *bookday*) ;; *) break;; esac; done
            sleep 2;;
        esac
        # The proper way first, so the Kindle knows the page is closed. By force only if that fails.
        lipc-set-prop com.lab126.appmgrd stop "app://$ID"
        n=0; while [ -n "$(ours)" ] && [ $n -lt 8 ]; do sleep 1; n=$((n + 1)); done
        [ -n "$(ours)" ] && say "closing by force"
        for p in $(ours); do kill "$p"; done
        n=0; while [ -n "$(ours)" ] && [ $n -lt 6 ]; do sleep 1; n=$((n + 1)); done
        for p in $(ours); do kill -9 "$p"; done
        say "old page closed after $n s, Kindle was showing $(app)"
        sleep 2
    fi
    cp "$B/version.txt" "$V/shown.txt"
fi

for i in 1 2; do
    lipc-set-prop com.lab126.appmgrd start "app://$ID"
    n=0
    while [ $n -lt 10 ]; do
        sleep 1; n=$((n + 1))
        case "$(app)" in *bookday*) say "page showing after $n s"; exit 0;; esac
    done
    say "try $i, Kindle is showing $(app)"
    [ -n "$(ours)" ] && break # still loading: a second start would only give an error
done
