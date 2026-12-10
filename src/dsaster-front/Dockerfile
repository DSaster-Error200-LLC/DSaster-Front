ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# Workspace package manifests must be present for a frozen-lockfile install.
COPY packages/ui/package.json ./packages/ui/
RUN corepack enable && corepack install
RUN pnpm install --frozen-lockfile

COPY . .
ARG BOOKING_API_URL
ARG SEARCH_API_URL
ARG VENUE_API_URL
ARG PAYMENT_API_URL
RUN pnpm build


FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=5200

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 5200
CMD ["node", "server.js"]
