#!/bin/sh
# Every night after 3:00. If the server was off at that time, as soon as it is on again.
set -u
trap 'exit 0' TERM INT

while :; do
  today=$(date +%F)
  hour=$(date +%H)
  wait_for=300
  if [ -f /data/wc.db ] && [ "${hour#0}" -ge 3 ] && [ "$(cat /backups/last-day 2>/dev/null)" != "$today" ]; then
    if backup.sh; then
      echo "$today" >/backups/last-day
    else
      wait_for=7200
      echo 'Backup failed, next try in 2 hours' >&2
    fi
  fi
  sleep "$wait_for" &
  wait $!
done
