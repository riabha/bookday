#!/bin/sh
# Removes KOReader after the person asked for it on the BookDay page. Books are not touched.
export PATH=/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin:/sbin:$PATH
B=/mnt/us/bookday
[ -f "$B/version.txt" ] || exit 1
/var/local/kmc/bin/kpm uninstall koreader </dev/null >/dev/null 2>&1
rm -rf /mnt/us/koreader /mnt/us/extensions/koreader /mnt/us/kmc/kpm/packages/koreader
rm -f /mnt/us/documents/KOReader.sh /mnt/us/documents/BookDayTest.sh /mnt/us/documents/InstallAddons.sh
rm -f /mnt/us/addons.tar.gz /mnt/us/addons-log.txt /mnt/us/bookday-test.txt
if [ -e /mnt/us/koreader ]; then R="KOReader could not be removed"; else R="KOReader is removed"; fi
echo "$R" > /tmp/bookday-status; echo "remove: $R" >> "$B/report.txt"
