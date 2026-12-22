// Local acceptance only: real browser -> MCP -> API/queue -> Git checkout ->
// npm install/test -> running Node app -> verified HTTPS URL. GitHub/Railway
// account/network contracts are fixtures, never real provider acceptance.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, access, chmod, rm } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import { createServer as createTlsServer, get as httpsGet } from 'node:https';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createApp } from '../apps/api/src/app';
import { Database } from '../apps/api/src/database';
import { AgentApiKeys } from '../apps/api/src/agent-api-keys';
import { HostingHttp, HostingError } from '../apps/api/src/deployments/http';
import { DeploymentsService } from '../apps/api/src/deployments/service';
import { encryptSecret } from '../apps/api/src/secrets';
import { newToken, tokenHash } from '../apps/api/src/identity';

async function main() {
  const repoRoot = resolve(__dirname, '..');
  const previewOrigin = new URL(process.env.VHOUSE_ACCEPTANCE_WEB_ORIGIN || 'http://127.0.0.1:3100');
  if (!['127.0.0.1', 'localhost'].includes(previewOrigin.hostname)) throw new Error('Use a local web preview only.');
  const directory = await mkdtemp(join(tmpdir(), 'vhouse-local-acceptance-'));
  const source = join(directory, 'source'), remote = join(directory, 'source.git'), release = join(directory, 'release');
  const stages: Array<{ name: string; elapsedMs: number }> = [];
  const started = performance.now();
  function stage(name: string) { const result = { name, elapsedMs: Math.round(performance.now() - started) }; stages.push(result); console.log(JSON.stringify(result)); }
  let backendOrigin = '', runtimeOrigin = '';
  function proxy(req: any, res: any, target: string, path: string) {
    const destination = new URL(target);
    const upstream = httpRequest({ hostname: destination.hostname, port: destination.port, path, method: req.method, headers: { ...req.headers, host: destination.host } }, response => {
      res.writeHead(response.statusCode || 502, response.headers); response.pipe(res);
    });
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end('Local acceptance upstream unavailable'); });
    req.pipe(upstream);
  }
  const gateway = createServer((req, res) => {
    const path = req.url || '/';
    if (path === '/.well-known/oauth-protected-resource/api/mcp') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ resource: origin + '/api/mcp' }));
      return;
    }
    if (path.startsWith('/api/')) {
      if (!backendOrigin) { res.writeHead(503); res.end(); return; }
      proxy(req, res, backendOrigin, path.slice(4));
    } else proxy(req, res, previewOrigin.origin, path);
  });
  await new Promise<void>(resolve => gateway.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(gateway.address() as any).port}`;
  process.env.DATABASE_URL = `file:${join(directory, 'test.db')}`;
  process.env.APP_ORIGIN = origin;
  process.env.NODE_ENV = 'test';
  process.env.COOKIE_SECURE = 'false';
  process.env.DEPLOYMENT_WORKER_ENABLED = 'false';
  process.env.INTEGRATION_ENCRYPTION_KEY = 'ab'.repeat(32);
  for (const provider of ['GITHUB', 'RAILWAY']) {
    process.env[`DEPLOY_${provider}_CLIENT_ID`] = 'local-fixture';
    process.env[`DEPLOY_${provider}_CLIENT_SECRET`] = 'local-fixture';
  }
  await writeFile(join(directory, 'test.db'), '');
  execFileSync(join(repoRoot, 'node_modules/.bin/prisma'), ['db', 'push', '--schema', 'prisma/schema.prisma'], { cwd: join(repoRoot, 'apps/api'), stdio: 'pipe' });
  const app = await createApp(false);
  await app.listen(0, '127.0.0.1'); backendOrigin = await app.getUrl();
  const db = app.get(Database), worker = app.get(DeploymentsService);
  const user = await db.user.create({ data: { email: 'fresh-journey@example.test', handle: 'fresh-journey', name: 'Fictional local deployment tester' } });
  const apiKey = await app.get(AgentApiKeys).create(user.id, { name: 'Local acceptance agent', allowDeployments: true });
  const session = newToken();
  await db.session.create({ data: { userId: user.id, tokenHash: tokenHash(session), expiresAt: new Date(Date.now() + 3600000) } });
  for (const provider of ['github', 'railway']) await db.deploymentConnection.create({ data: { userId: user.id, provider, externalId: `${provider}-local-account`, label: 'Local test adapter', encryptedTokens: encryptSecret(JSON.stringify({ access_token: `${provider}-local-fixture` })) } });
  await cp(join(repoRoot, 'tests/fixtures/deployment-smoke'), source, { recursive: true });
  assert.equal(await db.project.count(), 0);
  await assert.rejects(() => access(join(source, '.git')));
  stage('Confirmed fresh account, zero projects, and source with no Git repository');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-keyout', join(directory, 'tls.key'), '-out', join(directory, 'tls.crt')], { stdio: 'pipe' });
  await chmod(join(directory, 'tls.key'), 0o600);
  const certificate = await readFile(join(directory, 'tls.crt'));
  const tls = createTlsServer({ key: await readFile(join(directory, 'tls.key')), cert: certificate }, (req, res) => {
    if (!runtimeOrigin) { res.writeHead(503); res.end('Not deployed'); return; }
    proxy(req, res, runtimeOrigin, req.url || '/');
  });
  await new Promise<void>(resolve => tls.listen(0, '127.0.0.1', resolve));
  const deployedUrl = `https://127.0.0.1:${(tls.address() as any).port}/`;
  async function verifiedGet(url: string) {
    return new Promise<{ status: number; body: string }>((resolve, reject) => {
      httpsGet(url, { ca: certificate }, res => { let body = ''; res.setEncoding('utf8'); res.on('data', chunk => body += chunk); res.on('end', () => resolve({ status: res.statusCode || 0, body })); }).on('error', reject);
    });
  }
  let child: ChildProcess | undefined, projectName = '', serviceName = '', submitted = 0;
  let lastHostingOperation = '';
  const buildLogs: string[] = [];
  const repository = { id: 1, full_name: 'fixture/deployment-smoke', name: 'deployment-smoke', owner: { id: 1, login: 'fixture' }, default_branch: 'main', private: true };
  function git(args: string[], cwd = source) { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  const project = () => ({ id: 'local-project', name: projectName, environments: { edges: [{ node: { id: 'local-env', name: 'production' } }] }, services: { edges: serviceName ? [{ node: { id: 'local-service', name: serviceName } }] : [] } });
  app.get(HostingHttp).request = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
    const path = new URL(url).pathname;
    if (url.startsWith('https://api.github.com/')) {
      if (path === '/user/installations') return { installations: [{ id: 1, account: { login: 'fixture' } }], total_count: 1 } as T;
      if (path === '/user/installations/1/repositories') return { repositories: [repository], total_count: 1 } as T;
      if (path === '/repos/fixture/deployment-smoke') return repository as T;
      if (path.endsWith('/branches/main')) { assert.ok(git(['rev-parse', 'main'])); return { name: 'main' } as T; }
      if (path.endsWith('/branches')) return [{ name: 'main' }] as T;
      if (path.includes('/git/trees/')) return { truncated: false, tree: git(['ls-tree', '-r', '--name-only', 'main']).split('\n').map(path => ({ type: 'blob', path })) } as T;
      if (path.includes('/contents/')) {
        const file = decodeURIComponent(path.split('/contents/')[1]);
        try { const bytes = execFileSync('git', ['show', `main:${file}`], { cwd: source, stdio: 'pipe' }); return { type: 'file', encoding: 'base64', size: bytes.length, content: bytes.toString('base64') } as T; }
        catch { throw new HostingError('provider_resource_missing'); }
      }
    }
    if (url === 'https://backboard.railway.com/graphql/v2') {
      const body = JSON.parse(String(init.body)), query: string = body.query;
      lastHostingOperation = `${query} ${JSON.stringify(body.variables || {})}`;
      let data: unknown;
      if (query.startsWith('query { me { workspaces')) data = { me: { workspaces: [{ id: 'local-workspace', projects: { edges: projectName ? [{ node: project() }] : [] } }] }, externalWorkspaces: [] };
      else if (query.startsWith('query { projects {')) data = { projects: { edges: projectName ? [{ node: project() }] : [] } };
      else if (query.includes('project(id:')) data = { project: project() };
      else if (query.includes('projectCreate(')) { projectName = body.variables.input.name; data = { projectCreate: { id: 'local-project' } }; }
      else if (query.includes('serviceCreate(')) { serviceName = body.variables.input.name; data = { serviceCreate: { id: 'local-service' } }; }
      else if (query.includes('serviceInstanceUpdate(')) { assert.ok(['npm start', 'npm run start'].includes(body.variables.input.startCommand)); assert.equal(body.variables.input.healthcheckPath, '/api/health'); data = { serviceInstanceUpdate: true }; }
      else if (query.includes('serviceConnect(')) { assert.equal(body.variables.input.repo, repository.full_name); data = { serviceConnect: { id: 'local-service' } }; }
      else if (query.includes('domains(')) data = { domains: { serviceDomains: [{ domain: new URL(deployedUrl).host }] } };
      else if (query.includes('serviceInstanceDeployV2(')) {
        submitted++;
        assert.equal(submitted, 1, 'No duplicate hosting submissions');
        git(['clone', '--branch', 'main', remote, release], directory);
        assert.equal(git(['rev-parse', 'HEAD'], release), git(['rev-parse', 'HEAD']));
        buildLogs.push(execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--offline'], { cwd: release, encoding: 'utf8' }));
        buildLogs.push(execFileSync('npm', ['test'], { cwd: release, encoding: 'utf8' }));
        assert.equal(JSON.parse(await readFile(join(release, 'package.json'), 'utf8')).scripts.start, 'node server.mjs');
        child = spawn(process.execPath, ['server.mjs'], { cwd: release, env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
        const port = await new Promise<number>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Local runtime failed to start')), 10000);
          child!.once('message', (message: any) => { clearTimeout(timeout); resolve(message.port); });
          child!.once('error', reject); child!.once('exit', code => reject(new Error(`Runtime exited: ${code}`)));
        });
        runtimeOrigin = `http://127.0.0.1:${port}`;
        assert.equal((await verifiedGet(new URL('/api/health', deployedUrl).href)).status, 200);
        stage('Worker cloned committed source, installed and tested it, and started a real app');
        data = { serviceInstanceDeployV2: 'local-build-1' };
      } else if (query.includes('deployment(id:')) {
        const health = await verifiedGet(new URL('/api/health', deployedUrl).href);
        assert.equal(JSON.parse(health.body).marker, 'vhouse-deployment-smoke-20261221');
        data = { deployment: { status: child && child.exitCode === null && health.status === 200 ? 'SUCCESS' : 'FAILED', staticUrl: deployedUrl } };
      } else if (query.includes('buildLogs(')) data = { buildLogs: buildLogs.map(message => ({ message })) };
      else throw new Error(`Unexpected local hosting operation: ${query}`);
      return { data } as T;
    }
    throw new Error(`External request refused by local acceptance: ${url}`);
  };
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome' });
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addCookies([{ name: 'vhouse_session', value: session, url: origin }]);
  const page = await context.newPage();
  const client = new Client({ name: 'fresh-local-acceptance', version: '1' });
  try {
    const userStarted = performance.now();
    await page.goto(`${origin}/en/deployments`);
    await page.getByRole('radio', { name: /Deploy to Railway/ }).check();
    await page.getByRole('button', { name: 'Copy deployment request', exact: true }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copied.includes(`${origin}/api/mcp`));
    assert.ok(copied.includes('start_deployment_request') && copied.includes('hosting:railway'));
    stage('Copied the actual page MCP request, with no existing project selected');
    await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${apiKey.token}` } } }));
    async function invoke(name: string, args: Record<string, unknown> = {}) {
      const result = await client.callTool({ name, arguments: args });
      const firstText = (result.content as Array<{ text?: string }>)[0]?.text;
      let data: unknown;
      try { data = JSON.parse(firstText || ''); }
      catch { throw new Error(`${name} returned a non-JSON MCP result: ${JSON.stringify(result)}`); }
      assert.ok(!result.isError, `${name}: ${JSON.stringify(data)}`);
      return data;
    }
    assert.equal((await invoke('read_deployment_status')).projects.length, 0);
    assert.equal((await invoke('read_deployment_destinations', { provider: 'railway' })).projects.length, 0);
    const request = await invoke('start_deployment_request', { prompt: `Deploy this fictional website and API from my fresh workspace.\n\n${copied}`, authorize: true, hosting: 'railway', requestKey: randomUUID() });
    assert.equal(request.projectId, null);
    await invoke('claim_deployment_request', { requestId: request.id });
    git(['init', '-b', 'main']);
    execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund', '--offline'], { cwd: source, stdio: 'pipe' });
    git(['add', '.']);
    git(['-c', 'user.name=Fictional local tester', '-c', 'user.email=local@example.test', 'commit', '-m', 'Initial full-stack deployment test']);
    git(['init', '--bare', remote], directory);
    git(['remote', 'add', 'origin', remote]); git(['push', '-u', 'origin', 'main']);
    stage('Agent initialized Git and pushed to a new local fixture remote');
    await invoke('read_deployment_repositories');
    await invoke('read_deployment_repositories', { installationId: 1 });
    const inspection = await invoke('inspect_deployment_repository', { repository: repository.full_name, branch: 'main' });
    assert.ok(inspection.components.some((component: any) => ['npm start', 'npm run start'].includes(component.startCommand)), JSON.stringify(inspection));
    const registered = await invoke('publish_deployment_project', { requestId: request.id, project: { name: 'Local Deployment Acceptance', tagline: 'A fictional full-stack deployment acceptance app', description: 'A fictional test with a working website and backend in one Node.js service. Created from a fresh workspace for local deployment acceptance.', stage: 'building', category: 'dev', tags: ['local-test'] } });
    assert.equal(await db.project.count(), 1);
    assert.equal(await db.projectImage.count({ where: { projectId: registered.id } }), 1);
    stage('MCP registered the project and generated its cover with no manual form or approval');
    const service = await invoke('configure_deployment_service', { projectId: registered.id, provider: 'railway', name: 'Full application', repository: repository.full_name, branch: 'main', installationId: 1, config: { rootDirectory: '/', serviceRole: 'fullstack', buildCommand: 'npm ci --ignore-scripts --offline --no-audit --no-fund && npm test', startCommand: inspection.components[0].startCommand, healthcheckPath: '/api/health' } });
    const deployment = await invoke('deploy_requested_application', { requestId: request.id, targetIds: [service.id] });
    const duplicate = await invoke('deploy_requested_application', { requestId: request.id, targetIds: [service.id] });
    assert.deepEqual(duplicate.runIds, deployment.runIds);
    let overview: any;
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      await worker.tick();
      overview = await invoke('read_deployment_status');
      const run = overview.targets[0].runs[0];
      if (run.status === 'succeeded') break;
      if (['failed', 'needs_attention'].includes(run.status)) throw new Error(`Local deployment failed: ${run.errorCode}; last provider operation: ${lastHostingOperation}`);
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.equal(overview.targets[0].runs[0].status, 'succeeded');
    assert.equal(overview.targets[0].runs[0].url, deployedUrl);
    const requests = await invoke('read_deployment_requests', { requestId: request.id });
    assert.equal(requests[0].status, 'succeeded');
    assert.equal(requests[0].url, deployedUrl);
    assert.equal((await verifiedGet(deployedUrl)).status, 200);
    const runtimeContext = await browser.newContext({ ignoreHTTPSErrors: true }); // Ephemeral local test CA only; verifiedGet above verifies its certificate.
    const runtimePage = await runtimeContext.newPage();
    await runtimePage.goto(deployedUrl);
    await runtimePage.getByRole('button', { name: 'Test the backend' }).click();
    await runtimePage.getByRole('status').filter({ hasText: 'Backend verified. Checks: 1' }).waitFor();
    stage('Returned HTTPS URL served the deployed website and its interactive backend');
    const report = { result: 'passed', boundary: 'Local GitHub/Railway contract adapters; real Git, API, MCP, queue, install, tests, process and HTTPS verification. Does not verify live provider OAuth or hosting.', userActions: ['Copy MCP request', 'Paste/send request to connected agent'], additionalProjectForms: 0, additionalApprovalScreens: 0, hostingSubmissions: submitted, agentToVerifiedUrlMs: Math.round(performance.now() - userStarted), deployedUrl, localPreviewUrl: runtimeOrigin, stages };
    const reportPath = resolve(process.env.VHOUSE_ACCEPTANCE_REPORT || '/tmp/vhouse-deployment-local-acceptance.json');
    await writeFile(reportPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ...report, reportPath }));
    if (process.env.VHOUSE_ACCEPTANCE_KEEP_ALIVE === 'true') {
      await client.close();
      await browser.close();
      console.log(`Local test deployment remains available at ${runtimeOrigin} (HTTPS test endpoint: ${deployedUrl}). Ctrl+C stops it.`);
      await new Promise<void>(resolve => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); });
    }
  } finally {
    await client.close().catch(() => undefined);
    await browser.close();
    if (child && child.exitCode === null) { child.kill(); await new Promise(resolve => child!.once('exit', resolve)); }
    await new Promise<void>(resolve => tls.close(() => resolve()));
    await app.close();
    await new Promise<void>(resolve => gateway.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }

}
main().catch(error => { console.error(error); process.exit(1); });
