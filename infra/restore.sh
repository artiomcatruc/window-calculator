#!/bin/sh
#   infra/restore.sh list               copies on the server
#   infra/restore.sh FILE <KEY_FILE     puts a copy back; FILE is a name from the list
#                                       or a path to a copy downloaded from R2
set -eu

copy=${1:-list}
downloaded=
if [ -f "$copy" ]; then downloaded=$(realpath "$copy"); fi
cd "$(dirname "$0")"

if [ "$copy" = list ]; then
  docker compose run --rm -T --no-deps backup ls -l /backups/daily </dev/null
  exit 0
fi

[ ! -t 0 ] || { echo 'Нужен ключ: infra/restore.sh ФАЙЛ < wc-backup-key.txt' >&2; exit 1; }
name=$(basename "$copy")
case $name in *[!A-Za-z0-9.-]*) echo "Непонятное имя копии: $name" >&2; exit 1 ;; esac
if [ -n "$downloaded" ]; then
  docker compose run --rm -T --no-deps backup \
    sh -c "umask 077; mkdir -p /backups/daily; cat >/backups/daily/$name" <"$downloaded"
fi
docker compose stop api backup </dev/null
# Whatever happens, the app must come back.
trap 'docker compose up -d </dev/null' EXIT
docker compose run --rm -T --no-deps backup restore.sh "$name"
