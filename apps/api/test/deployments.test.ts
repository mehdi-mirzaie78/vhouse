import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../src/app";
import { inspectRepository } from "../src/deployments/inspect";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { AgentApiKeys } from "../src/agent-api-keys";
import { AgentActions } from "../src/agent-actions";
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
      const remoteProject = { id: "rp", name: `vh-${(await db.deploymentTarget.findFirst())?.id}`, environments: { edges: [{ node: { id: "env", name: "production" } }] }, services: { edges: serviceCreated ? [{ node: { id: "service", name: `vh-${(await db.deploymentTarget.findFirst())?.id}` } }] : [] } };
      if (query.startsWith("query { me { workspaces")) response = { data: { me: { workspaces: [{ id: "workspace", projects: { edges: projectCreated ? [{ node: remoteProject }] : [] } }] }, externalWorkspaces: [] } };
      else if (query.includes("projectCreate(")) { assert.equal(body.variables.input.workspaceId, "workspace"); projectCreated = true; response = { data: { projectCreate: { id: "rp" } } }; }
      else if (query.includes("serviceCreate(")) {
        assert.equal(body.variables.input.source.repo, "maker/demo");
        serviceCreated = true; response = { data: { serviceCreate: { id: "service" } } };
      }
      else if (query.includes("project(id:")) response = { data: { project: remoteProject } };
      else if (query.includes("serviceInstanceUpdate(")) { assert.equal(body.variables.input.healthcheckPath, "/api/health"); response = { data: { serviceInstanceUpdate: true } }; }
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
      else if (url.endsWith("/builds/builds/cloudflare-build")) response = { success: true, result: { status: "stopped", build_outcome: "success", preview_url: undefined } };
      else if (url.endsWith("/workers/subdomain")) response = { success: true, result: { subdomain: "maker" } };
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
      if (provider === "railway") assert.ok(new URL(start.url).searchParams.get("scope")?.split(" ").includes("email"));
      const state = new URL(start.url).searchParams.get("state");
      const result = await request(`/deployments/oauth/${provider}/callback?state=${state}&code=provider-code`);
      assert.equal(result.status, 303);
      assert.ok(result.headers.get("location")?.includes("connection=connected"));
      const saved = await db.deploymentConnection.findUniqueOrThrow({ where: { userId_provider: { userId: owner.id, provider } } });
      assert.equal(saved.externalId, `${provider}-account`);
      assert.ok(!saved.encryptedTokens.includes(`${provider}-secret`));
    }
  });
  await t.test("authorization errors preserve configuration failures without exposing provider descriptions", async () => {
    for (const [providerError, expected] of [["invalid_scope", "oauth_invalid_scope"], ["invalid_request", "oauth_invalid_request"], ["access_denied", "cancelled"], ["unknown", "oauth_provider_rejected"]]) {
      const start = await (await request("/deployments/connections/cloudflare/authorize", "POST", {})).json();
      const state = new URL(start.url).searchParams.get("state");
      const path = `/deployments/oauth/cloudflare/callback?state=${state}&error=${providerError}&error_description=private-data`;
      const result = await request(path);
      assert.equal(result.status, 303);
      assert.equal(new URL(result.headers.get("location")!).searchParams.get("connection"), expected);
      assert.ok(!result.headers.get("location")!.includes("private-data"));
      assert.equal((await request(path)).status, 400);
    }
  });
  await t.test("GitHub installation return never exchanges an unbound code", async () => {
    const before = calls.length;
    const path = "/deployments/oauth/github/callback?setup_action=install&installation_id=7&code=unbound";
    const result = await request(path);
    assert.equal(result.status, 303);
    assert.equal(result.headers.get("location"), "http://localhost:3000/deployments");
    assert.equal(calls.length, before);
    assert.equal((await request(path, "GET", undefined, "")).status, 401);
  });
  const targetInput = { projectId: project.id, provider: "railway", name: "API", repository: "maker/demo", installationId: 7, branch: "main", config: { healthcheckPath: "/api/health", variables: { TOKEN: "private-runtime-value" } } };
  let targetId = "", runId = "";
  await t.test("project ownership, configuration validation and private serialization", async () => {
    assert.equal((await request("/deployments/targets", "POST", targetInput, strangerCookie)).status, 404);
    assert.equal((await request("/deployments/targets", "POST", { ...targetInput, config: { rootDirectory: "../../etc" } })).status, 400);
    assert.equal((await request("/deployments/targets", "POST", { ...targetInput, config: { healthcheckPath: "https://example.test/" } })).status, 400);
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
    assert.equal((await db.deploymentRun.findUniqueOrThrow({ where: { id: runId } })).status, "building");
    await db.deploymentRun.update({ where: { id: runId }, data: { nextPollAt: new Date(0) } });
    await worker.tick();
    const run = await db.deploymentRun.findUniqueOrThrow({ where: { id: runId } });
    assert.equal(run.status, "succeeded"); assert.equal(run.url, "https://demo.up.railway.app/");
    assert.ok(!calls.some(call => String(call.body.query).includes("project(id:")), "Railway OAuth deploys should resolve projects from selected workspace/project access");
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
    assert.deepEqual(configCall?.body.previews_base_config, configCall?.body.production_settings);
    assert.equal(configCall?.body.previews_enabled, false);
    assert.equal(configCall?.body.production_settings.deploy_command, "npx wrangler deploy --name demo-worker");
    await db.deploymentRun.update({ where: { id: run.id }, data: { nextPollAt: new Date(0) } });
    await worker.tick();
    const completed = await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } });
    assert.equal(completed.status, "succeeded");
    assert.equal(completed.url, "https://demo-worker.maker.workers.dev/");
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
    const completed = await db.deploymentRun.findUniqueOrThrow({ where: { id: run.id } });
    assert.equal(completed.status, "succeeded");
    assert.equal(completed.url, "https://demo.up.railway.app/");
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
  await t.test("MCP prepares an owned multi-service deployment; only browser review queues it atomically", async () => {
    const first = await db.deploymentTarget.findUniqueOrThrow({where:{id:targetId}});
    const cfg = JSON.parse(decryptSecret(first.encryptedConfig));
    await db.deploymentTarget.update({where:{id:targetId},data:{encryptedConfig:encryptSecret(JSON.stringify({...cfg,serviceRole:'web'}))}});
    const apiTarget = await db.deploymentTarget.create({data:{projectId:project.id,userId:owner.id,provider:'railway',name:'Backend API',repository:first.repository,branch:first.branch,hostingAccountId:first.hostingAccountId,remote:first.remote as any,encryptedConfig:encryptSecret(JSON.stringify({...cfg,serviceRole:'api'}))}});
    const keys=app.get(AgentApiKeys);
    const legacyKey=await keys.create(owner.id,{name:'Legacy project-only agent'});
    assert.deepEqual((await keys.verify(legacyKey.token)).scopes,['vhouse:manage']);
    const legacyClient=new Client({name:'legacy-deployment-test',version:'1'});
    await legacyClient.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:`Bearer ${legacyKey.token}`}}}));
    try {
      const denied=await legacyClient.callTool({name:'read_deployment_status',arguments:{}}).then(result=>Boolean(result.isError),error=>/scope|401|403/i.test(error.message));
      assert.equal(denied,true,'existing project-only credentials must not gain hosting access');
    } finally {await legacyClient.close();await keys.revoke(owner.id,legacyKey.id);}
    const key=await keys.create(owner.id,{name:'Deployment integration test',allowDeployments:true});
    const client=new Client({name:'deployment-test',version:'1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:`Bearer ${key.token}`}}}));
    try {
      const names=(await client.listTools()).tools.map(tool=>tool.name);
      for(const name of ['read_deployment_status','inspect_deployment_repository','configure_deployment_service','prepare_deployment','read_deployment_logs']) assert.ok(names.includes(name),name);
      assert.ok(!names.some(name=>name.includes('confirm')));
      const invoke=async(name:string,args:Record<string,unknown>)=>{const r=await client.callTool({name,arguments:args});return {...r,data:JSON.parse((r.content as Array<{text:string}>)[0].text)};};
      const configured=await invoke('configure_deployment_service',{...targetInput,name:'MCP configured app'});
      assert.ok(!configured.isError,JSON.stringify(configured));
      assert.equal(Object.keys(configured.data).join(','),'id');
      const saved=await db.deploymentTarget.findUniqueOrThrow({where:{id:configured.data.id}});
      assert.notEqual(saved.encryptedConfig,JSON.stringify(targetInput.config));
      assert.ok(JSON.parse(decryptSecret(saved.encryptedConfig)));
      await db.deploymentTarget.delete({where:{id:saved.id}});
      const notOwned=await invoke('configure_deployment_service',{...targetInput,projectId:'not-owned',name:'Forbidden'});
      assert.equal(notOwned.isError,true);
      const overview=await invoke('read_deployment_status',{});
      assert.ok(!JSON.stringify(overview).includes('encryptedConfig'));
      assert.ok(!JSON.stringify(overview).includes('must-not-escape'));
      const frontendOnly=await invoke('prepare_deployment',{requestKey:randomUUID(),data:{projectId:project.id,targetIds:[targetId]}});
      assert.equal(frontendOnly.isError,true);
      const data={projectId:project.id,targetIds:[targetId,apiTarget.id]};
      const connection=await db.deploymentConnection.findUniqueOrThrow({where:{userId_provider:{userId:owner.id,provider:'railway'}}});
      await db.deploymentConnection.update({where:{id:connection.id},data:{encryptedTokens:encryptSecret(JSON.stringify({access_token:'revoked'})),expiresAt:new Date(0)}});
      const unavailable=await invoke('prepare_deployment',{requestKey:randomUUID(),data});
      assert.equal(unavailable.isError,true);
      await db.deploymentConnection.update({where:{id:connection.id},data:{encryptedTokens:connection.encryptedTokens,expiresAt:connection.expiresAt}});
      const prepared=await invoke('prepare_deployment',{requestKey:randomUUID(),data});
      assert.ok(!prepared.isError,JSON.stringify(prepared));
      const before=await db.deploymentRun.count();
      assert.equal((await request(`/agent/drafts/${prepared.data.id}/confirm`,'POST',{revision:1},strangerCookie)).status,404);
      // A stale active service causes the whole confirmation to roll back.
      await db.deploymentTarget.update({where:{id:apiTarget.id},data:{activeRunId:'existing-job'}});
      assert.equal((await request(`/agent/drafts/${prepared.data.id}/confirm`,'POST',{revision:1})).status,409);
      assert.equal(await db.deploymentRun.count(),before);
      assert.equal((await db.agentDraft.findUniqueOrThrow({where:{id:prepared.data.id}})).status,'pending');
      await db.deploymentTarget.update({where:{id:apiTarget.id},data:{activeRunId:null}});
      const confirmed=await request(`/agent/drafts/${prepared.data.id}/confirm`,'POST',{revision:1});
      assert.equal(confirmed.status,201);
      assert.equal(await db.deploymentRun.count(),before+2);
      const again=await request(`/agent/drafts/${prepared.data.id}/confirm`,'POST',{revision:1});
      assert.equal(again.status,201);assert.equal(await db.deploymentRun.count(),before+2);
      // This test checks queueing, not additional remote builds.
      await db.deploymentRun.updateMany({where:{requestKey:`review:${prepared.data.id}`},data:{status:'succeeded'}});
      await db.deploymentTarget.updateMany({where:{id:{in:data.targetIds}},data:{activeRunId:null}});
      await assert.rejects(()=>app.get(AgentActions).prepare(stranger.id,'test','deployment',data,randomUUID()));
      await db.deploymentTarget.update({where:{id:targetId},data:{encryptedConfig:first.encryptedConfig}});
    } finally {await client.close();await keys.revoke(owner.id,key.id);}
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

test("HTML network blocks are distinct from JSON permission failures", async t => {
  const http = new HostingHttp();
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("blocked secret", { status: 403, headers: { "Content-Type": "text/html; charset=UTF-8" } }));
  await assert.rejects(() => http.request("https://backboard.railway.com/oauth/token"), (error: unknown) => error instanceof HostingError && error.code === "provider_network_blocked" && !error.message.includes("secret"));
  mock.mock.mockImplementation(async () => Response.json({ error: "forbidden" }, { status: 403 }));
  await assert.rejects(() => http.request("https://backboard.railway.com/graphql/v2"), (error: unknown) => error instanceof HostingError && error.code === "provider_permission_required");
});

test("Railway repository authorization errors identify the provider GitHub installation", async t => {
  const http = new HostingHttp();
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ errors: [{ message: "User does not have access to the repo: private-repo" }], data: null }));
  await assert.rejects(() => http.railway("secret", "mutation {}"), (error: unknown) => error instanceof HostingError && error.code === "railway_repository_access_required");
  mock.mock.mockImplementation(async () => Response.json({ errors: [{ message: "private-token-value" }] }));
  await assert.rejects(() => http.railway("secret", "query {}"), (error: unknown) => error instanceof HostingError && error.code === "railway_operation_failed" && !error.message.includes("private-token-value"));
  mock.mock.mockImplementation(async () => Response.json({ errors: [{ message: "The service limit has been reached for this project: private-project" }], data: null }));
  await assert.rejects(() => http.railway("secret", "mutation($input: ServiceCreateInput!) { serviceCreate(input: $input) { id } }"),
    (error: unknown) => error instanceof HostingError && error.code === "railway_service_limit_reached" && !error.message.includes("private-project"));
  mock.mock.mockImplementation(async () => Response.json({ errors: [{ extensions: { code: "RESOURCE_LIMIT_EXCEEDED" }, message: "Free plan resource provision limit exceeded. Please upgrade to provision more resources!" }], data: null }));
  await assert.rejects(() => http.railway("secret", "mutation($input: ServiceCreateInput!) { serviceCreate(input: $input) { id } }"),
    (error: unknown) => error instanceof HostingError && error.code === "railway_service_limit_reached");
  mock.mock.mockImplementation(async () => Response.json({ errors: [{ message: "private-token-value" }], data: null }));
  await assert.rejects(() => http.railway("secret", "mutation($input: ServiceCreateInput!) { serviceCreate(input: $input) { id } }", { input: { projectId: "private-project", name: "vh-test" } }),
    (error: unknown) => error instanceof HostingError && error.code === "railway_service_create_failed" && !error.message.includes("private-project"));
});

test('manifest inspection is bounded, advisory and never returns arbitrary repository scripts', async()=>{
 const paths:string[]=[];
 const fake={repository:async()=>({}),token:async()=> 'fictional-token',http:{github:async(_token:string,path:string)=>{
  paths.push(path);
  const pkg=path.includes('/contents/frontend/package.json?')?{name:'Web',dependencies:{next:'16'},scripts:{build:'echo UNTRUSTED',start:'next start'}}:path.includes('/contents/backend/package.json?')?{name:'API',dependencies:{'@nestjs/core':'11'},scripts:{build:'nest build','start:prod':'node dist/main.js'}}:undefined;
  if(!pkg)throw new HostingError('provider_resource_missing');
  const content=Buffer.from(JSON.stringify(pkg)).toString('base64');return {type:'file',size:200,encoding:'base64',content};
 }}} as unknown as DeploymentConnections;
 const result=await inspectRepository(fake,'owner','maker/demo','main');
 assert.equal(result.fullStackDetected,true);assert.deepEqual(result.components.map(c=>c.role),['api','application']);
 assert.ok(!JSON.stringify(result).includes('UNTRUSTED'));assert.equal(paths.length,12);
 await assert.rejects(()=>inspectRepository(fake,'owner','../secret','main'));assert.equal(paths.length,12);
});
