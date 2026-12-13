FROM node:24-bookworm AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM dependencies AS build
COPY prisma ./prisma
COPY prisma.config.ts tsconfig*.json ./
COPY src ./src
RUN DATABASE_URL=postgresql://localhost:5432/vhouse npm run build

FROM build AS migrate
USER node
CMD ["npm", "run", "db:migrate"]

FROM dependencies AS dev
ENV NODE_ENV=development HOST=0.0.0.0 PORT=4000
EXPOSE 4000
CMD ["npm", "run", "dev"]

FROM node:24-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
