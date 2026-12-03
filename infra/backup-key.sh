#!/bin/sh
# Run on your own computer, not on the server: makes the key that opens backup copies.
#   infra/backup-key.sh [FILE]
set -eu
umask 077
out=${1:-$HOME/wc-backup-key.txt}
[ ! -e "$out" ] || { echo "Файл $out уже есть. Он нужен для старых копий и не перезаписан." >&2; exit 1; }
key=$(docker run --rm --log-driver none alpine:3.24 sh -c 'apk add -q --no-cache age >&2 && age-keygen 2>/dev/null')
case $key in *AGE-SECRET-KEY-*) ;; *) echo 'Не удалось создать ключ' >&2; exit 1 ;; esac
printf '%s\n' "$key" >"$out"
echo "Ключ сохранён: $out"
echo 'Без него копии не открыть. Положите его ещё в одно надёжное место.'
echo
echo 'Для сервера нужна только эта строка:'
sed -n 's/^# public key: //p' "$out"
