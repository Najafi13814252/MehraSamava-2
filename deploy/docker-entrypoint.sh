#!/bin/sh
set -eu

if [ -n "${MIGRATION_DATABASE_URL:-}" ]; then
    echo "[entrypoint] Applying database migrations using MIGRATION_DATABASE_URL..."
elif [ -n "${DATABASE_URL:-}" ]; then
    echo "[entrypoint] Applying database migrations using DATABASE_URL..."
else
    echo "[entrypoint] MIGRATION_DATABASE_URL or DATABASE_URL is required; server startup aborted." >&2
    exit 1
fi

(
    cd /migrator
    ./node_modules/.bin/prisma migrate deploy --config ./prisma7.config.ts
)

unset MIGRATION_DATABASE_URL ADMIN_DATABASE_URL
exec "$@"
