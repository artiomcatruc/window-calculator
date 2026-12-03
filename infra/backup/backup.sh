#!/bin/sh
# One encrypted copy of the database: on this disk and, if it is set up, in R2.
set -eu
umask 077

KEEP_LOCAL=14
KEEP_REMOTE=60
PATTERN='^wc-[0-9T-]*Z\.db\.gz\.age$'

# Copies older than the newest N days that have a copy. Counted by copies, not by the calendar:
# if the schedule breaks, the last good copies stay. Several tries in one day count as one.
too_old() { grep -E "$PATTERN" | sort -r | awk -v n="$1" '{ d = substr($0, 4, 10); if (d != p) { c++; p = d } if (c > n) print }'; }

mkdir -p /backups/daily
work=$(mktemp -d /backups/.work.XXXXXX)
trap 'rm -rf "${work:?}"' EXIT

sqlite3 /data/wc.db '.timeout 20000' ".backup '$work/wc.db'"
check=$(sqlite3 "$work/wc.db" 'PRAGMA integrity_check')
[ "$check" = ok ] || { echo "The copy is damaged: $check" >&2; exit 1; }

name="wc-$(date -u +%Y-%m-%dT%H%M%S)Z.db.gz.age"
gzip "$work/wc.db"
age -r "$AGE_RECIPIENT" -o "$work/$name" "$work/wc.db.gz"
mv "$work/$name" "/backups/daily/$name"
echo "Copy made: $name"

if [ -n "${R2_BUCKET:-}" ]; then
  export RCLONE_CONFIG=/notfound RCLONE_CONFIG_R2_TYPE=s3 \
    RCLONE_CONFIG_R2_PROVIDER=Cloudflare RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
    RCLONE_CONFIG_R2_ENDPOINT="$R2_ENDPOINT" \
    RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
    RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  r2="r2:$R2_BUCKET"
  rclone copyto "/backups/daily/$name" "$r2/daily/$name"
  # The first copy of each month is kept for good.
  month=$(date +%Y-%m)
  kept=$(rclone lsf "$r2" --recursive --files-only --include "/monthly/$month.*")
  [ -n "$kept" ] || rclone copyto "/backups/daily/$name" "$r2/monthly/$month.db.gz.age"
  listing=$(rclone lsf "$r2/daily/")
  echo "$listing" | too_old "$KEEP_REMOTE" | while read -r old; do
    rclone deletefile "$r2/daily/${old:?}"
  done
  echo 'Copy sent to R2'
fi

ls /backups/daily | too_old "$KEEP_LOCAL" | while read -r old; do
  rm -f "/backups/daily/${old:?}"
done
# The app warns when this time gets old.
date -u +%Y-%m-%dT%H:%M:%SZ >/data/last-backup
