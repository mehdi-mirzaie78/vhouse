# Verification

vhouse exercises the local SQLite setup and the PostgreSQL deployment separately.

| Check | Coverage |
| --- | --- |
| `npm ci` and `npm audit` | Reproducible dependency install and registry advisory scan |
| `npm test` | Tehran launch weeks, authentication and sessions, ownership, votes, posts and replies, and browser-day analytics |
| `npm run build` | Production NestJS and Next.js builds, TypeScript and route generation |
| `npm run test:e2e` | 11 Chromium tests covering LTR navigation and Persian content, keyboard and command search, reduced motion, failed-request recovery, launch and gallery filters, screenshot cards, vote rankings and tiers, registration, publishing and editing, analytics, profile editing, help requests, feedback, and build logs |

The Chromium suite starts its own services on ports 4300 and 4400 and uses a temporary SQLite database. The mobile checks include keyboard navigation and long project text at 320px. On Ubuntu 26.04, install Chromium using the Ubuntu 24.04 Playwright build if the native platform is unrecognized.

```sh
PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64 npx playwright install chromium
```

The local seed contains fictional makers, products, project links, vote counts and analytics. The [deployment guide](DEPLOYMENT.md) covers the PostgreSQL and Caddy stack, HTTPS configuration, and backup and restore. Public DNS, hosting, and operating procedures are specific to the production environment.

All three PostgreSQL migrations applied on a fresh PostgreSQL 16 database. An upgrade fixture retained its existing project with a null kind. In the earlier two-migration deployment check, a custom-format dump restored a maker fixture and both migration records, and the additive reply migration preserved existing data in the upgrade fixture.

The catalog revision built and started in an isolated Docker Compose deployment. The Caddy local CA verified HTTPS. The smoke test covered secure session cookies, authenticated game creation and type readback, server-rendered project pages, all seven WebP assets, community replies, and dashboard reads through the proxy.

`npm audit` reported zero advisories. Prisma 7.10.1 declares Effect 3.20.0, which npm 11's dependency listing reports as a mismatch. The workspace override resolves 3.22.5 from Prisma's module resolution path, and Prisma generation and migration passed with that version.

## Design audit

The rendered homepage and navigation scored 92/100 in the Chromium review. The review covered the dark RTL layout at 320, 390, 768 and 1440px, keyboard focus and Escape behavior, reduced motion, Persian search, and recovery from failed search and feed requests. The 320px homepage was also checked at 200% root text size. The signed-in dashboard and the public project page have separate 320px long-text regression checks.

The catalog checks exercise the project type and category dropdowns, game and mobile screenshots, maker links, and technology labels. Ranking tests cover changes after voting and reduced motion. Screen-reader and cross-browser testing remain outstanding.

The ten seeded projects include seven original mock screenshot previews across web, mobile, and games. Their outbound product links are placeholders. Production project listings need real makers, descriptions, media, and destinations.

## Starter collaboration checks

`apps/api/test/starter.test.ts` exercises authenticated profile edits, safe public contact URLs, invalid collaboration statuses and oversized skills, public profile readback and contact removal, idea/building projects without links, and link requirements for later stages. API test fixtures create their empty SQLite file before `prisma db push` to support the installed Prisma engine. The standalone backend has the equivalent test.

## Select and UI regression checks

The browser suite uses the visible custom comboboxes and options, including keyboard selection, Escape focus return, required selection feedback, empty optional values in FormData, and popover bounds at 320px. Publishing, help requests and build updates exercise the same selects through real API saves. The local visual audit covered 19 routes at 1440px and 320px, including create/edit product, community and thread, makers and public profiles, dashboard, account editing, login, registration, resources, launches and 404.

To use an existing local Chrome when the bundled Playwright browser is unavailable:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome npm run test:e2e
```

If a system proxy intercepts localhost, run local checks with proxy variables unset and `NO_PROXY=*`.

Theme browser checks cover system preference changes, manual override persistence, returning to System, failed color detection, blocked storage, cross-tab synchronization, mobile layout, and keyboard focus return. The dark-only visual regression explicitly emulates a dark system preference.

Light card regression checks also retain the active vote border and tinted background. The light palette uses darker hot indicators and a pale gold monthly-winner badge to keep status text readable.

## Member deployments

The deployment revision passed 28 bundled API tests, including OAuth state/session binding, all three connection code exchanges, ownership, encrypted token/config serialization, competing queue workers, both hosting adapters, refresh-token rotation, monitoring backoff and uncertain submissions. The standalone backend passed its build and 11 deployment checks. Provider HTTP responses were mocked; no real user hosting resources were created.

Two Chromium deployment tests passed for Railway/Cloudflare setup, source and destination selection, deployment status, Persian guest state and English/Persian layout at 320px. Desktop and mobile screenshots were inspected. The additive PostgreSQL migration applied successfully to the existing local development database. OAuth credentials are not configured in the local environment, so live provider acceptance still requires operator-created OAuth applications as described in [Member deployments](MEMBER-DEPLOYMENTS.md).

The 11 deployment checks also passed against a disposable PostgreSQL database using the production `SKIP LOCKED` claim path; the temporary database was removed afterwards. The API, Next.js web app and admin production builds passed.

## Local navigation performance — 2026-12-20

The existing Webpack dev server was compiling routes during navigation: `/mcp` took 33.4s in a sampled log, with 30.6s attributed to compilation. Other first navigation requests took 19–33s. The web container used approximately 7.0GiB RAM. Forced file polling was also enabled.

Added a local production-preview mode with an isolated `.next-preview` volume and build-failure fallback to development. The active local frontend now serves the optimized build on port 3100. Development defaults to Turbopack without forced polling. Package import optimization covers the Phosphor and Radix barrels. The web health check now requests a static icon instead of repeatedly rendering the homepage.

The complete Next.js production build and TypeScript validation passed. Immediately after startup, a complete unauthenticated HTML response for `/mcp` took 588ms; repeated responses took 37, 43 and 30ms. `/deployments`, `/projects`, `/community` and `/tools` took 60, 71, 52 and 39ms respectively, all HTTP 200. These are local HTTP response timings, not browser paint metrics. The web container used 116MiB after those requests. Actual browser navigation from MCP to the projects list and back rendered the expected content without route compilation. OAuth/private API responses were not cached to obtain these gains.

## Compact navigation — 2026-12-20

Deployment is a direct desktop and mobile primary destination. Desktop secondary routes and mobile overflow share a searchable native-dialog directory, with localized groups and keyboard focus restoration. Mobile uses five slots and includes More on detail back bars. Added browser regression cases for 320, 390, 900 and 1440px, and updated the previous Profile/Explore dock assumptions to use More.

The optimized web build and TypeScript validation passed. After browser access was restored, real Chrome checks covered Persian mobile layouts at 320 and 390 CSS pixels, desktop navigation at 900 and 1440 CSS pixels, direct deployment navigation, searchable Persian/English section labels, empty results, current-page markers, Escape dismissal and focus restoration, and the More control on the mobile draft-list back bar. At narrow widths the directory uses one column. Escape closes the directory even when the native search input has text. Missing Persian Ideas/Dashboard labels were filled in.

An authenticated English MCP check also exposed the optional admin-permissions notice expanding the automatic first grid column and squeezing the two other permissions. The admin notice now spans the entire permissions grid. After rebuilding, the 1440px authenticated page had equal document client/scroll widths of 1426px and balanced permissions columns (approximately 124/566/566px); Escape with a populated empty-results query closed the dialog and restored focus. The source Playwright regression files were not run as a suite in this pass; the checks above used the connected Chrome browser.
