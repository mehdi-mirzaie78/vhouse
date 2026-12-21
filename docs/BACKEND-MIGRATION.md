# Backend repository consolidation

The project now lives in `vhouse-community/vhouse`. The API is in `apps/api`, the frontend in `apps/web`, and the admin panel in `apps/admin`. The root workspace, Docker builds, CI and production release scripts use this structure. The admin panel retains its existing npm lockfile.

## History and branch audit

The original backend history is joined to monorepo main through a merge commit without rewriting existing commit IDs. Every backend local and remote branch tip is reachable from that merge. Destination branches retain the old names under `backend/` (GitHub branches) and `backend-local/` (local branches).

The unmerged `1053cd4` member deployment feature is integrated into `apps/api` alongside the newer blog review/image features. The `1ddf883` integration key fallback patch was already applied on backend main as `ffb6fa1`; its original commit is also preserved. Backend main's social sign-in error-screen handling and image-edit fixture are retained. The other backend branch tips were already ancestors of backend main.

| Preserved branch in vhouse | Original commit |
| --- | --- |
| `backend/chore/rename-shipir-to-vhouse` | `8a7937a44a6391b89a8dd273eb63756ea02261b2` |
| `backend/codex/community-ui-refresh-20261204` | `063d4d5a89613f3f14d6c2c4e9edbce67c63e23f` |
| `backend/codex/deployments-local-20261221` | `1053cd47fcbf652a9004b57cb141f6fe1b0171b1` |
| `backend/codex/derived-integration-encryption-key-20261216` | `1ddf8836a30f9615cd29f8c909d4cdaa221fa430` |
| `backend/codex/fix-mcp-offline-consent` | `bd5f2a8e169ecd347c3ca4cd25170ab1679a27dc` |
| `backend/codex/mcp-agent-image-upload` | `d8612666aef3c0bf39e89afc6504aa4a6d326662` |
| `backend/codex/mcp-project-profile-only` | `08ab0f7682b51a828497577865247932b3ae3906` |
| `backend/codex/telegram-integrations-production-fix-20261216` | `e59adce8550243834fa0b5c2dd97e38024f184a2` |
| `backend/feature/admin-panel-rbac-mcp` | `4bbf996126dd4f2a28f6e31d0a7d1af10560551b` |
| `backend/feature/ai-stack-catalog` | `1b45d498a576940ac5631f6cd25dd1cb3790066b` |
| `backend/feature/email-otp-social-sso` | `9b61323ce8d5b7232ccd1d868f110eafca3a0ab4` |
| `backend/feature/project-co-owners` | `656ebe9cb37333ef569c8cb413eb7b2163f8e61d` |
| `backend/feature/tools-directory` | `974034ef71d7bfa7239cb769497376126f0245a9` |
| `backend/main` | `a39692141090152fe1d5ca9dc38081f99fe3034d` |
| `backend-local/chore/rename-shipir-to-vhouse` | `8a7937a44a6391b89a8dd273eb63756ea02261b2` |
| `backend-local/codex/blog-editor-review` | `1053cd47fcbf652a9004b57cb141f6fe1b0171b1` |
| `backend-local/codex/deployments-local-20261221` | `1053cd47fcbf652a9004b57cb141f6fe1b0171b1` |
| `backend-local/codex/member-deployments` | `ffb6fa1bb6eae4a6e0d616150295dc22dbe1fa87` |
| `backend-local/feature/admin-panel-rbac-mcp` | `4bbf996126dd4f2a28f6e31d0a7d1af10560551b` |
| `backend-local/main` | `ffb6fa1bb6eae4a6e0d616150295dc22dbe1fa87` |

## Deployment transition

The production checkout remains `/opt/vhouse/web` to preserve host paths. Every image now builds from this checkout, using `deploy/Dockerfile`. The release gateway receives a single monorepo SHA. The Compose project, environment file, database volumes and Caddy certificates keep their existing identities. The old backend checkout is removable after a successful full-stack release and live checks.

Full pre-migration Git bundles and exported backend issue/pull-request metadata are retained outside the source checkout in the operator's `vhouse-migration-backups` directory. There were no backend tags or releases. The open backend issue was transferred to [vhouse issue #13](https://github.com/vhouse-community/vhouse/issues/13) before deletion. Public issue and pull-request exports are also checked in under `docs/archive/backend/`.

## Validation

Before production cutover, 100 API tests, 19 frontend unit tests, 14 admin tests and all 3 browser review journeys passed. `npm run build` built the API, frontend and admin panel. Docker Compose validation confirmed all four application/migration images use the monorepo context, and all four production images built successfully on the host. The browser review fixture places the caret in a text paragraph and verifies images survive revision editing.
