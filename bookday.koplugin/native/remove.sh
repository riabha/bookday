#!/bin/sh
# Takes BookDay's own copy off the Kindle again.
killall bookdayd 2>/dev/null
sqlite3 /var/local/appreg.db "DELETE FROM properties WHERE handlerId='com.bookday.app'; DELETE FROM handlerIds WHERE handlerId='com.bookday.app';"
rm -rf /var/local/mesquite/bookday /var/local/bookday
