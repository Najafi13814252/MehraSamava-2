FROM docker.arvancloud.ir/node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS base
RUN apk add --no-cache libc6-compat openssl ffmpeg
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --registry=https://registry.npmjs.org --no-audit --no-fund

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# npm prebuild generates Prisma and runs lint, type checks and tests.
RUN npm run build

FROM base AS migrator-deps
COPY deploy/migrator/package.json deploy/migrator/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund --registry=https://registry.npmjs.org

FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    UPLOAD_DIR=/app/uploads

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/generated ./generated
COPY --from=builder --chown=nextjs:nodejs /app/scripts/manage-admin.mjs /app/scripts/security-cleanup.mjs ./scripts/

# Prisma CLI + schema + migrations so the entrypoint can run
# `prisma migrate deploy` before the server starts.
COPY --from=migrator-deps --chown=nextjs:nodejs /app/node_modules /migrator/node_modules
COPY --from=migrator-deps --chown=nextjs:nodejs /app/package.json /migrator/package.json

COPY --from=builder --chown=nextjs:nodejs /app/prisma /migrator/prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma7.config.ts /migrator/prisma7.config.ts

# Runs migrations (idempotent) on every container start, then execs CMD.
RUN printf '%s\n' \
    '#!/bin/sh' \
    'set -e' \
    'if [ -n "$MIGRATION_DATABASE_URL" ]; then' \
    '  echo "[entrypoint] Applying database migrations..."' \
    '  (cd /migrator && ./node_modules/.bin/prisma migrate deploy)' \
    'else' \
    '  echo "[entrypoint] Migration credential not supplied; apply migrations separately."' \
    'fi' \
    'unset MIGRATION_DATABASE_URL ADMIN_DATABASE_URL' \
    'exec "$@"' \
    > /app/docker-entrypoint.sh \
    && chmod +x /app/docker-entrypoint.sh \
    && chown -R nextjs:nodejs /migrator /app/docker-entrypoint.sh

RUN mkdir -p /app/uploads && chown -R nextjs:nodejs /app/uploads

# npm is only needed while building; it ships vulnerable dev dependencies.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

USER nextjs
EXPOSE 3000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]


