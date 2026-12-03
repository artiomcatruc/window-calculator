#!/bin/sh
# Puts a copy back. The age key comes from standard input and is not stored.
# The api container must be stopped: start this through infra/restore.sh.
set -eu
umask 077

file=/backups/daily/$(basename "${1:?Which copy?}")
[ -f "$file" ] || { echo "No such copy: $file" >&2; exit 1; }

work=$(mktemp -d /backups/.work.XXXXXX)
trap 'rm -rf "${work:?}"' EXIT

age -d -i - -o "$work/wc.db.gz" "$file" || { echo 'This key does not open the copy. Nothing was changed.' >&2; exit 1; }
gunzip "$work/wc.db.gz"
check=$(sqlite3 "$work/wc.db" 'PRAGMA integrity_check')
[ "$check" = ok ] || { echo "The copy is damaged: $check" >&2; exit 1; }
clients=$(sqlite3 "$work/wc.db" 'SELECT count(*) FROM Client')
offers=$(sqlite3 "$work/wc.db" 'SELECT count(*) FROM Offer')

# What is there now is put aside as it is, even if it is damaged.
aside=/backups/before-restore/$(date -u +%Y-%m-%dT%H%M%SZ)
mkdir -p "$aside"
for part in wc.db wc.db-wal wc.db-shm; do
  if [ -f "/data/$part" ]; then cp "/data/$part" "$aside/$part"; fi
done

cp "$work/wc.db" /data/wc.db.new
rm -f /data/wc.db-wal /data/wc.db-shm
mv /data/wc.db.new /data/wc.db
echo "Restored: clients $clients, offers $offers. The previous database is in $aside"
