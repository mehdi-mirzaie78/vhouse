# Docker workflows

The frontend and API run from this checkout in one Compose project so their routes stay in sync. The frontend calls the bundled API over the `vhouse-development` network, while browsers use the frontend's same-origin `/api` proxy. Development PostgreSQL uses its own persistent Docker volume.

## Local development

Start the services in dependency order and verify the frontend API proxy:

```sh
./scripts/docker-dev.sh up
./scripts/docker-dev.sh status
# Stop only this project, preserving volumes:
./scripts/docker-dev.sh down
```

The script waits for PostgreSQL, API migrations/readiness and Next.js before testing `/api/health` through the frontend. `WEB_PORT` and `API_PORT` can be overridden. A failed startup leaves containers and volumes available for inspection; it does not delete data. Requires Docker Compose v2 with `up --wait` support.

Manual equivalent:

```sh
./scripts/docker-dev.sh up
```

Open **http://localhost:3100**. API health is **http://localhost:4200/health**. Ports bind only to loopback. `WEB_PORT` and `API_PORT` can be overridden. Use `localhost`, not `127.0.0.1`, for the frontend origin unless `APP_ORIGIN` is adjusted too.

Development bind-mounts source for the frontend and API. The frontend uses Next.js hot reload; restart the API container after API code changes. Named volumes isolate container dependencies, generated Prisma code, the Next build cache, and PostgreSQL data from the host. This database is separate from the existing host SQLite database; startup applies PostgreSQL migrations without resetting or seeding data.

Optional fictional local demo data:

```sh
docker compose -f docker-compose.dev.yml exec api npm run seed --workspace=@vhouse/api
docker compose -f docker-compose.dev.yml exec api npm run seed:community --workspace=@vhouse/api
```

Run the seed only when you want demo fixtures. For ordinary code changes no rebuild is needed. After changing a lockfile, refresh that project's dependency volume and restart its service:

```sh
# In vhouse:
docker compose -f docker-compose.dev.yml run --rm --no-deps web npm ci
docker compose -f docker-compose.dev.yml restart web
```

After a schema/migration change, restart the API so it regenerates the PostgreSQL client and runs checked-in migrations. Add migrations for schema changes; do not use destructive schema resets against an existing volume.

```sh
docker compose -f docker-compose.dev.yml ps
docker compose -f docker-compose.dev.yml logs --tail=80
# Stop this project and preserve data:
docker compose -f docker-compose.dev.yml down
```

`down -v` deletes database/dependency volumes and is not part of the normal workflow. The existing native services on ports 3000/4000 and other Docker projects are independent.

## Production-style images

Use the single full-stack Compose project for the API, migrations, frontend, admin panel, PostgreSQL and Caddy:

```sh
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
# Fill deployment values, including the database password and public origin.
docker compose --env-file deploy/.env up --build -d
```

`compose.yaml` includes `compose.fullstack.yaml`; `docker-compose.yml` remains a compatibility entry point. Production and development use different project names and database volumes. PostgreSQL and the API remain on the internal network; Caddy exposes HTTPS. See [production configuration and backups](DEPLOYMENT.md).

## Runtime checks

After startup, `curl -f http://localhost:3100/api/health` must return `{"status":"ok"}`. This passes through Next.js to the API's database-backed health check. The API waits for PostgreSQL's TCP readiness (including initialization completing), applies existing migrations, and gets a 30-second shutdown grace period to finish work. The web service also gets a 30-second grace period.

The local setup follows the JamJoys pattern of source mounts, isolated dependency volumes, health checks and a dedicated shared API network. JamJoys containers, networks, database volumes and secrets are independent and are not changed by these commands.
