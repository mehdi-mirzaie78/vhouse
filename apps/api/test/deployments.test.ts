import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../src/app";
import { Database } from "../src/database";
import { newToken, tokenHash } from "../src/identity";
import { decryptSecret, encryptSecret } from "../src/secrets";
import { DeploymentConnections } from "../src/deployments/connections";
import { HostingHttp, HostingError } from "../src/deployments/http";
import { DeploymentsService } from "../src/deployments/service";

test("user-owned deployments: OAuth binding, ownership, encrypted secrets, durable jobs and both providers", async t => {
  const directory = await mkdtemp(join(tmpdir(), "vhouse-deployments-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  process.env.DATABASE_URL = process.env.VHOUSE_DEPLOYMENT_TEST_DATABASE_URL || `file:${join(directory, "test.db")}`;
  process.env.APP_ORIGIN = "http://localhost:3000";
  process.env.COOKIE_SECURE = "false";
  process.env.DEPLOYMENT_WORKER_ENABLED = "false";
  process.env.INTEGRATION_ENCRYPTION_KEY = "ab".repeat(32);
  for (const provider of ["GITHUB", "RAILWAY", "CLOUDFLARE"]) {
    process.env[`DEPLOY_${provider}_CLIENT_ID`] = `test-${provider}`;
    process.env[`DEPLOY_${provider}_CLIENT_SECRET`] = `test-secret-${provider}`;
  }
  process.env.DEPLOY_CLOUDFLARE_SCOPES = "openid offline_access workers-platform.write account.read";
  await writeFile(join(directory, "test.db"), "");
  execFileSync("prisma", ["db", "push"], { stdio: "pipe" });
  const app = await createApp(false);
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();
  const db = app.get(Database), connections = app.get(DeploymentConnections), worker = app.get(DeploymentsService), http = app.get(HostingHttp);
  const owner = await db.user.create({ data: { email: "deploy-owner@example.test", handle: "deploy-owner", name: "Deployment owner" } });
  const stranger = await db.user.create({ data: { email: "deploy-stranger@example.test", handle: "deploy-stranger", name: "Another maker" } });
  async function cookie(userId: string) {
    const token = newToken();
    await db.session.create({ data: { userId, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 3600_000) } });
    return `vhouse_session=${token}`;
  }
  const ownerCookie = await cookie(owner.id), strangerCookie = await cookie(stranger.id), otherSession = await cookie(owner.id);
  const project = await db.project.create({ data: { makerId: owner.id, slug: "deployment-example", name: "Deployment example", tagline: "A test project", description: "A fictional project for deployment tests.", category: "dev", stage: "live", website: "https://example.test", tags: [], art: "orbit" } });
  const calls: Array<{ url: string; method: string; body: Record<string, any> }> = [];
  let projectCreated = false, serviceCreated = false, cfWorkerCreated = false, refreshes = 0;
  let simulateTimeout = false;
  let rateLimitPoll = false;
  const accountId = "a".repeat(32);
  http.request = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : {};
    calls.push({ url, method, body });
    let response: unknown;
    if (url.endsWith("/login/oauth/access_token")) response = { access_token: "github-secret" };
    else if (url.endsWith("/oauth/token") || url.endsWith("/oauth2/token")) {
      const grant = new URLSearchParams(String(init.body));
      if (grant.get("grant_type") === "refresh_token") {
        refreshes++;
        await new Promise(resolve => setTimeout(resolve, 10));
        response = { access_token: "railway-refreshed", refresh_token: "railway-refresh-rotated", expires_in: 3600 };
      } else {
        assert.ok(grant.get("code_verifier"));
        const provider = url.includes("cloudflare") ? "cloudflare" : "railway";
        response = { access_token: `${provider}-secret`, refresh_token: `${provider}-refresh`, expires_in: 3600 };
      }
    }
    else if (url.endsWith("/oauth/me")) response = { sub: "railway-account", name: "Maker" };
    else if (url.endsWith("/oauth2/userinfo")) response = { sub: "cloudflare-account", name: "Maker" };
    else if (url.endsWith("/user")) response = { id: 100, login: "fictional-maker" };
    else if (url.includes("/user/installations?")) response = { installations: [{ id: 7, account: { login: "fictional-maker" } }], total_count: 31 };
    else if (url.includes("/user/installations/7/repositories")) response = { repositories: [{ id: 42, full_name: "maker/demo", name: "demo", owner: { id: 100, login: "maker" }, default_branch: "main", private: true }], total_count: 1 };
    else if (url.includes("/repos/maker/demo/branches/main")) response = { name: "main" };
    else if (url.includes("/repos/maker/demo/branches?")) response = [{ name: "main" }];
    else if (url.endsWith("/repos/maker/demo")) response = { id: 42, full_name: "maker/demo", name: "demo", owner: { id: 100, login: "maker" }, default_branch: "main", private: true };
    else if (url.endsWith("/graphql/v2")) {
      const { query } = body;
      const remoteProject = { id: "rp", name: `vhouse-${(await db.deploymentTarget.findFirst())?.id}`, environments: { edges: [{ node: { id: "env", name: "production" } }] }, services: { edges: serviceCreated ? [{ node: { id: "service", name: `vhouse-${(await db.deploymentTarget.findFirst())?.id}` } }] : [] } };
      if (query.startsWith("query { projects")) response = { data: { projects: { edges: projectCreated ? [{ node: remoteProject }] : [] } } };
      else if (query.includes("projectCreate(")) { projectCreated = true; response = { data: { projectCreate: { id: "rp" } } }; }
      else if (query.includes("serviceCreate(")) { serviceCreated = true; response = { data: { serviceCreate: { id: "service" } } }; }
      else if (query.includes("project(id:")) response = { data: { project: remoteProject } };
      else if (query.includes("serviceInstanceUpdate(")) response = { data: { serviceInstanceUpdate: true } };
      else if (query.includes("variableCollectionUpsert(")) response = { data: { variableCollectionUpsert: true } };
      else if (query.includes("serviceConnect(")) response = { data: { serviceConnect: { id: "service" } } };
      else if (query.includes("serviceInstanceDeployV2(")) {
        if (simulateTimeout) throw new HostingError("provider_unreachable");
        response = { data: { serviceInstanceDeployV2: "railway-build" } };
      }
      else if (query.includes("domains(projectId:")) response = { data: { domains: { serviceDomains: [{ domain: "demo.up.railway.app" }] } } };
      else if (query.includes("deployment(id:")) { if (rateLimitPoll) throw new HostingError("provider_rate_limited", 45); response = { data: { deployment: { status: "SUCCESS", staticUrl: "demo.up.railway.app" } } }; }
      else if (query.includes("buildLogs(")) response = { data: { buildLogs: [{ message: "building token=private-runtime-value" }] } };
      else throw new Error(`Unexpected GraphQL operation: ${query}`);
    } else if (url.includes("api.cloudflare.com")) {
      if (url.includes("/accounts?")) response = { success: true, result: [{ id: accountId, name: "Maker account" }] };
      else if (url.endsWith("/builds/tokens")) response = { success: true, result: [{ build_token_uuid: "build-token", build_token_name: "Existing build token" }] };
      else if (url.endsWith("/workers/scripts")) response = { success: true, result: cfWorkerCreated ? [{ id: "demo-worker", tag: "worker-tag" }] : [] };
      else if (url.endsWith("/workers/scripts/demo-worker") && method === "PUT") { cfWorkerCreated = true; response = { success: true, result: { id: "demo-worker" } }; }
      else if (url.endsWith("/builds/workers")) response = { success: true, result: { script_tag: "worker-tag" } };
      else if (url.endsWith("/builds/workers/worker-tag/builds")) response = { success: true, result: { build_uuid: "cloudflare-build" } };
      else if (url.endsWith("/builds/builds/cloudflare-build")) response = { success: true, result: { status: "stopped", build_outcome: "success", preview_url: "https://demo.workers.dev" } };
      else if (url.endsWith("/builds/builds/cloudflare-build/logs")) response = { success: true, result: { lines: [[12345678, "Build complete"]], truncated: false } };
      else throw new Error(`Unexpected Cloudflare operation: ${url}`);
    } else throw new Error(`Unexpected external request: ${url}`);
    return response as T;
  };
  function request(path: string, method = "GET", body?: unknown, session = ownerCookie, extra: Record<string, string> = {}) {
    return fetch(`${base}${path}`, { method, redirect: "manual", headers: { ...(session ? { Cookie: session } : {}), ...(body ? { "Content-Type": "application/json" } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  }


  await t.test("authentication, CSRF, single-use OAuth state bound to the original browser session", async () => {
    assert.equal((await request("/deployments", "GET", undefined, "")).status, 401);
    assert.equal((await request("/deployments/connections/github/authorize", "POST", {}, ownerCookie, { Origin: "https://evil.test" })).status, 403);
    const authorize = await request("/deployments/connections/github/authorize", "POST", { project: project.slug, locale: "en" });
    assert.equal(authorize.status, 201);
    const { url } = await authorize.json();
    assert.equal(new URL(url).searchParams.get("code_challenge_method"), "S256");
    const state = new URL(url).searchParams.get("state");
    const path = `/deployments/oauth/github/callback?state=${state}&code=example`;
    assert.equal((await request(path, "GET", undefined, strangerCookie)).status, 400);
    assert.equal((await request(path, "GET", undefined, otherSession)).status, 400);
    const callback = await request(path);
    assert.equal(callback.status, 303);
    assert.ok(callback.headers.get("location")?.includes("/en/deployments?project=deployment-example&connection=connected"));
    assert.equal((await request(path)).status, 400);
    const stored = await db.deploymentConnection.findFirstOrThrow();
    assert.ok(!stored.encryptedTokens.includes("github-secret"));
    assert.equal(JSON.parse(decryptSecret(stored.encryptedTokens)).access_token, "github-secret");
    const installed = await (await request("/deployments/github/installations")).json();
    assert.equal(installed.items[0].id, 7); assert.equal(installed.hasMore, true);
  });
  await t.test("Railway and Cloudflare OAuth code exchanges bind the hosting identity", async () => {
    for (const provider of ["railway", "cloudflare"] as const) {
      const start = await (await request(`/deployments/connections/${provider}/authorize`, "POST", {})).json();
      const state = new URL(start.url).searchParams.get("state");
      const result = await request(`/deployments/oauth/${provider}/callback?state=${state}&code=provider-code`);
      assert.equal(result.status, 303);
      assert.ok(result.headers.get("location")?.includes("connection=connected"));
      const saved = await db.deploymentConnection.findUniqueOrThrow({ where: { userId_provider: { userId: owner.id, provider } } });
      assert.equal(saved.externalId, `${provider}-account`);
      assert.ok(!saved.encryptedTokens.includes(`${provider}-secret`));
    }
  });
  const targetInput = { projectId: project.id, provider: "railway", name: "API", repository: "maker/demo", installationId: 7, branch: "main", config: { healthcheckPath: "/api/health", variables: { TOKEN: "private-runtime-value" } } };
  let targetId = "", runId = "";
  await t.test("project ownership, configuration validation and private serialization", async () => {
    assert.equal((await request("/deployments/targets", "POST", targetInput, strangerCookie)).status, 404);
    assert.equal((await request("/deployments/targets", "POST", { ...targetInput, config: { rootDirectory: "../../etc" } })).status, 400);
    assert.equal((await request("/deployments/targets", "POST", { ...targetInput, provider: "cloudflare" })).status, 400);
    const added = await request("/deployments/targets", "POST", targetInput);
    assert.equal(added.status, 201);
    targetId = (await added.json()).id;
    const overview = await (await request("/deployments")).text();
    assert.ok(!overview.includes("private-runtime-value"));
    assert.ok(!overview.includes("railway-secret"));
    assert.equal((await (await request("/deployments", "GET", undefined, strangerCookie)).json()).targets.length, 0);
  });
  await t.test("idempotent queue and one submission across competing workers", async () => {
    const requestKey = randomUUID();
    const created = await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey });
    assert.equal(created.status, 201); runId = (await created.json()).id;
    assert.equal((await (await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey })).json()).id, runId);
    assert.equal((await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey: randomUUID() })).status, 409);
    assert.equal((await request("/deployments/connections/railway", "DELETE")).status, 409);
    await Promise.all([worker.tick(), worker.tick()]);
    assert.equal(calls.filter(call => String(call.body.query).includes("serviceInstanceDeployV2(")).length, 1);
    assert.equal(calls.find(call => String(call.body.query).includes("serviceInstanceUpdate("))?.body.variables.input.healthcheckPath, "/api/health");
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: runId } })).status, "building");
    await db.deploymentRun.update({ where: { id: runId }, data: { nextPollAt: new Date(0) } });
    await worker.tick();
    const run = await db.deploymentRun.findUniqueOrThrow({ where: { id: runId } });
    assert.equal(run.status, "succeeded"); assert.equal(run.url, "https://demo.up.railway.app/");
    assert.equal((await db.deploymentTarget.findUniqueOrThrow({ where: { id: targetId } })).activeRunId, null);
    const logs = await (await request(`/deployments/runs/${runId}/logs`)).json();
    assert.deepEqual(logs.lines, ["building token=[redacted]"]);
    assert.equal((await request(`/deployments/runs/${runId}/logs`, "GET", undefined, strangerCookie)).status, 404);
  });
  await t.test("Cloudflare provisions a new Worker, connects Git and tracks the exact build", async () => {
    const response = await request("/deployments/targets", "POST", { ...targetInput, provider: "cloudflare", name: "Web", config: { cloudflareAccountId: accountId, cloudflareWorkerName: "demo-worker", cloudflareBuildTokenId: "build-token" } });
    assert.equal(response.status, 201); const id = (await response.json()).id;
    const run = await (await request(`/deployments/targets/${id}/deploy`, "POST", { requestKey: randomUUID() })).json();
    await worker.tick();
    const submitted = await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } });
    assert.equal(submitted.externalId, "cloudflare-build");
    const configCall = calls.find(call => call.url.endsWith("/builds/workers") && call.method === "POST");
    assert.equal(configCall?.body.git_repository.repo_id, "42");
    assert.equal(configCall?.body.production_settings.deploy_command, "npx wrangler deploy --name demo-worker");
    await db.deploymentRun.update({ where: { id: run.id }, data: { nextPollAt: new Date(0) } });
    await worker.tick();
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } })).status, "succeeded");
  });
  await t.test("refresh tokens rotate once across concurrent requests", async () => {
    await db.deploymentConnection.update({ where: { userId_provider: { userId: owner.id, provider: "railway" } }, data: { expiresAt: new Date(0) } });
    const tokens = await Promise.all([connections.token(owner.id, "railway"), connections.token(owner.id, "railway"), connections.token(owner.id, "railway")]);
    assert.deepEqual(tokens, ["railway-refreshed", "railway-refreshed", "railway-refreshed"]);
    assert.equal(refreshes, 1);
  });
  await t.test("rate-limited monitoring backs off without resubmitting a build", async () => {
    const run = await (await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey: randomUUID() })).json();
    await worker.tick();
    await db.deploymentRun.update({ where: { id: run.id }, data: { nextPollAt: new Date(0) } });
    rateLimitPoll = true;
    await worker.tick();
    const waiting = await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } });
    assert.equal(waiting.status, "building");
    assert.equal(waiting.pollFailures, 1);
    assert.ok(waiting.nextPollAt.getTime() > Date.now() + 40_000);
    rateLimitPoll = false;
    await db.deploymentRun.update({ where: { id: run.id }, data: { nextPollAt: new Date(0) } });
    await worker.tick();
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } })).status, "succeeded");
  });
  await t.test("uncertain submissions are not retried automatically", async () => {
    simulateTimeout = true;
    const run = await (await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey: randomUUID() })).json();
    await worker.tick(); const count = calls.length;
    await worker.tick(); assert.equal(calls.length, count);
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } })).status, "needs_attention");
    simulateTimeout = false;
    const expired = await (await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey: randomUUID() })).json();
    await db.deploymentRun.update({ where: { id: expired.id }, data: { status: "submitting", leaseOwner: "dead-worker", leaseUntil: new Date(0) } });
    await worker.tick(); assert.equal(calls.length, count);
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: expired.id } })).errorCode, "submission_uncertain");
  });
  await t.test("changed hosting account and revoked project ownership cannot deploy existing resources", async () => {
    await db.deploymentConnection.update({ where: { userId_provider: { userId: owner.id, provider: "railway" } }, data: { externalId: "another-account" } });
    const first = await (await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey: randomUUID() })).json();
    const before = calls.filter(call => String(call.body.query).includes("serviceInstanceDeployV2(")).length;
    await worker.tick();
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: first.id } })).errorCode, "hosting_account_changed");
    assert.equal(calls.filter(call => String(call.body.query).includes("serviceInstanceDeployV2(")).length, before);
    await db.project.update({ where: { id: project.id }, data: { makerId: stranger.id } });
    assert.equal((await request(`/deployments/targets/${targetId}/deploy`, "POST", { requestKey: randomUUID() })).status, 404);
    assert.equal((await request(`/deployments/targets/${targetId}`, "DELETE")).status, 404);
  });
});

test("provider transport rejects arbitrary hosts and redacts provider errors", async t => {
  const http = new HostingHttp();
  await assert.rejects(() => http.request("https://evil.test/credentials"), (error: unknown) => error instanceof HostingError && error.code === "invalid_provider_url");
  t.mock.method(globalThis, "fetch", async () => Response.json({ secret: "must-not-escape" }, { status: 429, headers: { "Retry-After": "30" } }));
  await assert.rejects(() => http.request("https://api.cloudflare.com/client/v4/accounts"), (error: unknown) => error instanceof HostingError && error.code === "provider_rate_limited" && error.retryAfter === 30 && !error.message.includes("must-not-escape"));
});
