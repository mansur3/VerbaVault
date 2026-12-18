# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS build
ENV NODE_ENV=development
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs verbavault

COPY --from=build --chown=verbavault:nodejs /app/dist ./dist
COPY --from=build --chown=verbavault:nodejs /app/server.ts ./server.ts
COPY --from=build --chown=verbavault:nodejs /app/src/server ./src/server
COPY --from=build --chown=verbavault:nodejs /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=build --chown=verbavault:nodejs /app/package.json ./package.json
COPY --from=deps --chown=verbavault:nodejs /app/node_modules ./node_modules

USER verbavault
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["npx", "tsx", "server.ts"]
