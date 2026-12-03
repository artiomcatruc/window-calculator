#!/bin/sh
# New version on the server. A copy of the database is made before anything changes.
set -eu
cd "$(dirname "$0")"
docker compose run --rm -T --no-deps backup backup.sh </dev/null
git pull --ff-only
docker compose up -d --build --wait
