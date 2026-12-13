FROM oven/bun:1.3.14 AS bun

FROM node:24-bookworm AS dependencies
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM dependencies AS migrate
COPY --chown=node:node package.json ./
COPY --chown=node:node prisma prisma
COPY --chown=node:node prisma.config.ts ./
COPY --chown=node:node src/database-url.ts src/database-url.ts
USER node
CMD ["bun", "run", "db:migrate"]

FROM dependencies AS build
COPY prisma prisma
COPY prisma.config.ts tsconfig*.json ./
COPY src src
RUN DATABASE_URL=postgresql://localhost:5432/vhouse bun run build

FROM node:24-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production
COPY --from=dependencies /app/node_modules node_modules
COPY --from=build /app/dist dist
USER node
CMD ["node", "dist/main.js"]
