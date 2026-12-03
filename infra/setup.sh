#!/bin/sh
# Run once on the server: makes infra/.env with a new password.
#   infra/setup.sh [DOMAIN LOGIN AGE_RECIPIENT]
#   infra/setup.sh password      a new password for the same login
set -eu
umask 077
cd "$(dirname "$0")"

ask() { printf '%s: ' "$1" >&2; read -r answer; echo "$answer"; }
new_password() { LC_ALL=C tr -dc 'A-HJ-NP-Za-km-z2-9' </dev/urandom | head -c 24; }
# Through standard input, so the password is not in the list of processes. Cost 10 is enough
# for a random password of 24 characters and keeps wrong guesses cheap for the server.
make_hash() {
  hash=$(printf '%s\n' "$1" | docker run --rm -i --log-driver none caddy:2.11.9-alpine caddy hash-password --bcrypt-cost 10)
  case $hash in '$2'*) ;; *) echo 'Не удалось получить хеш пароля' >&2; exit 1 ;; esac
}
show() {
  echo
  echo "Логин:  $1"
  echo "Пароль: $2"
  echo
  echo 'Запишите пароль сейчас: сохранён только его хеш, второй раз он не появится.'
}

if [ "${1:-}" = password ]; then
  [ -f .env ] || { echo 'Сначала запустите infra/setup.sh' >&2; exit 1; }
  password=$(new_password)
  make_hash "$password"
  grep -v '^APP_PASSWORD_HASH=' .env >.env.new
  printf "APP_PASSWORD_HASH='%s'\n" "$hash" >>.env.new
  mv .env.new .env
  show "$(sed -n 's/^APP_USER=//p' .env)" "$password"
  echo 'Чтобы он заработал: cd infra && docker compose up -d'
  exit 0
fi

[ ! -e .env ] || { echo 'infra/.env уже есть. Новый пароль: infra/setup.sh password' >&2; exit 1; }
domain=${1:-$(ask 'Домен')}
user=${2:-$(ask 'Логин')}
recipient=${3:-$(ask 'Публичный ключ бэкапа (age1…)')}
case $domain in *[!a-z0-9.-]* | '') echo 'Домен: только маленькие латинские буквы, цифры, точка и дефис' >&2; exit 1 ;; esac
case $user in *[!A-Za-z0-9._-]* | '') echo 'Логин: только латинские буквы, цифры, точка и дефис' >&2; exit 1 ;; esac
[ ${#user} -ge 5 ] || { echo 'Логин: не короче 5 символов' >&2; exit 1; }
case $recipient in age1*) ;; *) echo 'Публичный ключ начинается с age1' >&2; exit 1 ;; esac

password=$(new_password)
make_hash "$password"
# The part of "Basic base64(login:password)" that depends on the login alone.
prefix=$(printf '%s:' "$user" | head -c $(((${#user} + 1) / 3 * 3)) | base64)
cat >.env <<ENV
APP_DOMAIN=$domain
APP_USER=$user
APP_AUTH_PREFIX='Basic $prefix'
APP_PASSWORD_HASH='$hash'
AGE_RECIPIENT=$recipient

# Cloudflare R2: заполните, чтобы копии уходили с сервера
R2_BUCKET=
R2_ENDPOINT=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
ENV
show "$user" "$password"
echo 'Запуск: cd infra && docker compose up -d --build'
