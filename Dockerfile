# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS production-dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

FROM base AS builder
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_APP_URL=http://localhost:3003
ARG NEXT_PUBLIC_DASHBOARD_URL=
RUN pnpm build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PYTHON_BIN=python \
    GHESTIROO_PYTHON_PACKAGES=.python-packages

# The Next.js API routes use a local Python worker for Excel, PDF and image processing.
RUN apt-get update \
    && apt-get install --no-install-recommends -y python3 python3-pip python-is-python3 fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY services/requirements.txt ./services/requirements.txt
RUN python -m pip install --no-cache-dir --target /app/.python-packages -r services/requirements.txt

RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs \
    && chown -R nextjs:nodejs /app

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# SQL commands run outside Next's traced server and need their own runtime dependencies.
COPY --from=production-dependencies --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/services ./services
COPY --from=builder --chown=nextjs:nodejs /app/db ./db
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts

USER nextjs
EXPOSE 3000
# Read-only check: operators apply reviewed migrations explicitly before starting app.
CMD ["sh", "-c", "node scripts/db.mjs ready && exec node server.js"]
