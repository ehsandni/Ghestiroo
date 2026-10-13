# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
ARG ADMIN_API_ORIGIN=http://admin-api:8040
ARG NEXT_PUBLIC_APP_URL=http://localhost:3030
ARG NEXT_PUBLIC_DASHBOARD_URL=
ENV ADMIN_API_ORIGIN=$ADMIN_API_ORIGIN
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_DASHBOARD_URL=$NEXT_PUBLIC_DASHBOARD_URL
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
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
    && mkdir -p data \
    && chown -R nextjs:nodejs /app

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/services ./services

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
