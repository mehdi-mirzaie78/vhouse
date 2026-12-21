# Deployment acceptance — 2026-12-20

V-House implementation changes remain local and uncommitted. The owner clarified that V-Hell may be published; its deployment fixes were pushed as commit `4792d87` on `vhouse/deployment-readiness` in `mohamadmahdifarokhi/V-Hell`. Neither main nor V-House was published by this session.

## Verified online on Railway

- Web: https://vhouse-cmxvnpngm0000okrxf1spw16s-production.up.railway.app/ — HTTP 200.
- Login page: the web origin plus `/auth` — HTTP 200.
- API: https://vhouse-cmxvnjy8o0000awrxoc2y3pcc-production.up.railway.app/api/health — HTTP 200, `{"status":"ok"}`, including a connected MongoDB check.
- Preflight from the exact Railway web origin returned HTTP 204 and the matching Access-Control-Allow-Origin.
- `/api/fake-data/health` returned HTTP 200.
- Telegram authentication without a configured bot token returned HTTP 503 rather than accepting fictional browser identities. Real Telegram login still requires the owner's bot token and Mini App configuration; this is not verified end to end.

The GitHub connection, repository/branch listing, Railway OAuth, destination selection, target creation, queue submission, actual builds, logs and final status were exercised. Web target `cmxvnpngm0000okrxf1spw16s` deployed build `5dc42ac7-aee9-4fca-bb44-fef00a5794a0`. API target `cmxvnjy8o0000awrxoc2y3pcc` deployed through V-House; final healthy build is `19fb7dc2-020c-4192-bbfd-bdc414693d46`.

Railway project: `c4b8c082-acf0-43ed-85a7-306dd1163206`, environment: `452fa43a-a11a-425a-a4ca-39354972338f`. Its trial had $5 and 30 days when checked. No paid upgrade was performed.

MongoDB service `f7810059-3e7d-40f9-a7a7-87e4d44a4277` uses `mongo:8` with private networking and volume `65d500cc-bd86-495d-9173-9298b83da3e5`. Railway's custom start initially bypassed image initialization. Its corrected start explicitly runs the official entrypoint with dbpath `/data/db/vhell`; initialization succeeded. The existing volume data was preserved. A random MongoDB password and JWT secret are stored only in Railway runtime configuration, encrypted V-House target configuration and the ignored, mode-600 local `.env.vhell-deployment.local`. Do not print or commit it.

Earlier failed main-branch runs remain in history. They are evidence of TypeScript and provider-access failures, not the current corrected branch deployment. The UI only offers Open application for successful runs.

## Cloudflare — verified online

- Web: https://v-hell-vhouse.mtifarokhirv.workers.dev/ — HTTP 200; browser rendered the application.
- Login: `/auth` — HTTP 200; the home-page button navigated to the login page.
- API preflight from the exact Cloudflare web origin — HTTP 204 with matching Access-Control-Allow-Origin.
- The frontend uses the healthy Railway API; NestJS and MongoDB remain on Railway.

Real OAuth/account listing and build-token listing worked. The official Cloudflare Workers and Pages GitHub App was installed with the owner's explicit consent and 2FA, only for V-Hell. GitHub repository and branch selection were exercised again in V-House.

After browser access was restored, the owner approved creation of `V-House V-Hell Builds`, restricted to the personal Cloudflare account with Workers Scripts:Edit and Account Settings:Read. It was registered with Workers Builds. The temporary plaintext local copy was removed; no token value was printed or committed.

V-House target `cmxvom9gs00063zrxmnitgws4`, Worker `v-hell-vhouse`, branch `vhouse/deployment-readiness`. Build `64ced858-6457-4107-95ca-9c34d7f59ef2` succeeded, publishing version `ec2091c9-5014-4421-9948-469ca5e5f20f`. Submission and build logs were exercised through V-House. Build command: `VHELL_STATIC_EXPORT=true npm run build:frontend`; assets: `frontend/out`.

Live acceptance exposed two adapter gaps: Builds requires `previews_base_config` even with previews disabled, and successful production builds may omit `preview_url`. The adapter now sends the required configuration and resolves the account's workers.dev subdomain for a missing URL. Repeat deployment through V-House also succeeded: run `87325b28-d533-404c-9743-7778562a49ab`, build `149d638e-fcb2-470a-9e13-46e03aed239b`, version `00e707cb-25f9-4e65-b0b5-dd8090a1a195`. The UI displayed Published and Open application with the correct workers.dev URL. All 15 API tests passed after both Cloudflare fixes.

## Code and validation

V-Hell fixes: TypeScript 6 configuration, missing icon, Telegram browser types, prerender-time router redirect, obsolete Next config, static export, Wrangler assets, comma-separated CORS origin allowlist, Mongo readiness endpoint, validated Telegram init data and removal of demo login. Backend/frontend/static builds passed. Two readiness/authentication tests passed, including altered and expired fictional init data and rejection before database access.

V-House fixes: required Railway email scope, workspace-aware project queries and unambiguous ownership on creation, provider network diagnostics and explicit private TLS-preserving CONNECT proxy, safe GitHub installation-return handling, provider-specific repo authorization error, empty Cloudflare token state and refresh action, successful-run links only, optional Railway healthcheckPath validation/configuration/form.

15 API tests passed again against disposable PostgreSQL after the healthcheck change. These use mocked provider HTTP; real acceptance evidence is recorded separately above. API and web TypeScript checks were run. The already-declared react-markdown dependency was synchronized in Docker, installed versions matched the unchanged lockfile, and services were restarted earlier.

Keep the transient local proxy service `vhouse-provider-proxy-relay` active while these local providers need the host proxy. It binds only the private Docker gateway, restricts CONNECT to provider hosts on port 443, and preserves TLS. Stop it with the local development session; it is not enabled at boot.

## Full-stack application UX and MCP acceptance

The deployment page now leads with a four-step application path and a translated assistant request. Railway is the initial destination. A manifest inspector reads a bounded allowlist without executing repository code and detected V-Hell's Next.js frontend and NestJS API on the published branch. Applying the backend preset populated its role, directory, build and start commands in the browser. The page groups required services for review, keeps older runs collapsed, and preserves their real failure history.

MCP deployment access requires `vhouse:deploy`; old `vhouse:manage` API keys are denied hosting access. OAuth consent names the new permission. Temporary acceptance keys were created only for this test and revoked in `finally`; their values were not printed. Provider tokens and stored environment values are not in tool responses.

Actual Streamable HTTP MCP exercised tool discovery, private status, repository inspection, draft preparation, monitoring and redacted logs. The initial reviewed attempt found an expired Railway connection after a local proxy outage; Cloudflare succeeded while Railway stopped. This prompted a preflight fix: validate/refresh hosting credentials before creating or confirming a deployment review. Railway was reconnected with the same previously approved permissions.

The second MCP draft `cmxvqf0t4000741rxtro8vdo8` was opened and confirmed through the actual V-House browser UI. All three builds completed successfully:

- Cloudflare web: run `b67ff731-9a1e-4e87-8510-25516628aa62`, build `c2d3bb03-9a55-4d09-80ce-87fb78ca51f2`.
- Railway web: run `fc48f8d2-8029-43d8-a3a4-fb6a78b2e508`, build `b3f401b8-e1bc-45d0-bc50-531cae3834d3`.
- Railway API: run `23eb178b-bea6-4ee5-ab95-6397b698859c`, build `37a72219-03f2-4d7d-a8bf-c9e05d84b7d2`.

Both web URLs and the API's MongoDB-backed health endpoint returned HTTP 200 after these builds. MCP returned the corresponding succeeded statuses and links; read_deployment_logs returned 95, 150 and 145 redacted lines respectively. Cloudflare hosts the frontend and uses the Railway backend: this is not a claim that arbitrary NestJS/MongoDB code runs inside Workers.

Seventeen deployment tests passed against fresh disposable PostgreSQL, including real MCP protocol calls with mocked hosting, legacy-scope denial, encrypted service configuration, ownership, frontend-only rejection, unavailable-connection preflight, busy-service rollback, single confirmation/replay, and bounded manifest inspection. Browser checks covered Persian UI, repository/branch selection, applying a detected preset, copy-request feedback, application review, real confirmation and final successful statuses. Mobile viewport testing showed no horizontal overflow (measured viewport and content widths both 341 CSS px under the 390px override). The override was reset afterwards.

Remaining product limits: automatic database provisioning and arbitrary-framework detection are not implemented. Service roles are explicit configuration, not static proof of program behavior. Real Telegram login still requires the owner's bot/Mini App configuration; it is not part of the verified success claims. V-House changes remain local.
