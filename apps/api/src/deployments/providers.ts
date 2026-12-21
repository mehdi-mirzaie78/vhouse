import { Inject, Injectable } from "@nestjs/common";
import type { HostProvider, RemoteRefs, Repository, TargetConfig, RemoteStatus } from "./contracts";
import { publicUrl } from "./contracts";
import { HostingError, HostingHttp } from "./http";

const enc = encodeURIComponent;
type Edge<T> = { edges: Array<{ node: T }> };
type Project = { id: string; name: string; environments: Edge<{ id: string; name: string }>; services: Edge<{ id: string; name: string }> };
export type DeploymentContext = {
  id: string; repository: Repository; branch: string; config: TargetConfig; remote: RemoteRefs;
  // Every network operation checks the current lease and ownership; credentials stay server-side.
  token(): Promise<string>;
  checkpoint(remote: RemoteRefs): Promise<void>;
};
export interface HostingAdapter {
  submit(context: DeploymentContext): Promise<RemoteStatus>;
  status(context: DeploymentContext, externalId: string): Promise<RemoteStatus>;
  logs(context: DeploymentContext, externalId: string): Promise<string[]>;
}

@Injectable()
export class RailwayAdapter implements HostingAdapter {
  constructor(@Inject(HostingHttp) private readonly http: HostingHttp) {}
  async projects(token: string) {
    // OAuth tokens expose selected resources through workspaces, not personal projects.
    const fields = "id name environments { edges { node { id name } } } services { edges { node { id name } } }";
    const data = await this.http.railway<{ me: { workspaces: Array<{ id: string; projects: Edge<Project> }> }; externalWorkspaces: Array<{ projects: Project[] }> }>(token,
      `query { me { workspaces { id projects(first: 100) { edges { node { ${fields} } } } } } externalWorkspaces { projects { ${fields} } } }`);
    const projects = [...data.me.workspaces.flatMap(workspace => workspace.projects.edges.map(edge => edge.node)), ...data.externalWorkspaces.flatMap(workspace => workspace.projects)];
    return [...new Map(projects.map(project => [project.id, project])).values()];
  }
  private async query<T>(context: DeploymentContext, query: string, variables: object = {}) {
    return this.http.railway<T>(await context.token(), query, variables);
  }
  async submit(c: DeploymentContext): Promise<RemoteStatus> {
    const remote = { ...c.remote };
    // Railway limits service names to 32 characters. Keep the full target ID
    // in the deterministic name while leaving room below that limit.
    const name = `vh-${c.id}`;
    if (!remote.projectId) {
      if (c.config.railwayProjectId) remote.projectId = c.config.railwayProjectId;
      else {
        const existing = (await this.projects(await c.token())).find(project => project.name === name);
        if (existing) remote.projectId = existing.id;
        else {
          const { me } = await this.query<{ me: { workspaces: Array<{ id: string }> } }>(c, "query { me { workspaces { id } } }");
          // Never guess which account should own resources or incur usage charges.
          if (me.workspaces.length !== 1) throw new HostingError("railway_workspace_required");
          remote.projectId = (await this.query<{ projectCreate: { id: string } }>(c, "mutation($input: ProjectCreateInput!) { projectCreate(input: $input) { id } }", { input: { name, isPublic: false, workspaceId: me.workspaces[0].id } })).projectCreate.id;
        }
      }
      await c.checkpoint(remote);
    }
    // Railway OAuth grants expose the member's selected resources through
    // `me.workspaces` / `externalWorkspaces`. Resolve the project from that
    // authorized list instead of using the account-token `project(id:)` path.
    const project = (await this.projects(await c.token())).find(item => item.id === remote.projectId);
    if (!project) throw new HostingError("provider_permission_required");
    const environment = project.environments.edges.map(e => e.node).find(e => c.config.railwayEnvironmentId ? e.id === c.config.railwayEnvironmentId : e.name === "production");
    if (!environment) throw new HostingError("railway_environment_required");
    remote.environmentId = environment.id;
    if (!remote.serviceId) {
      const existing = project.services.edges.find(e => e.node.name === name)?.node;
      remote.serviceId = existing?.id
        ?? (await this.query<{ serviceCreate: { id: string } }>(c, "mutation($input: ServiceCreateInput!) { serviceCreate(input: $input) { id } }", {
          input: { projectId: project.id, name, source: { repo: c.repository.fullName } },
        })).serviceCreate.id;
      // Creating from GitHub connects the default branch immediately. Avoid
      // a redundant source-change operation when that is already the target.
      if (!existing && c.branch === c.repository.defaultBranch) remote.connected = "true";
      await c.checkpoint(remote);
    }
    const variables = { serviceId: remote.serviceId, environmentId: remote.environmentId };
    await this.query(c, "mutation($serviceId: String!, $environmentId: String!, $input: ServiceInstanceUpdateInput!) { serviceInstanceUpdate(serviceId: $serviceId, environmentId: $environmentId, input: $input) }", {
      ...variables, input: { rootDirectory: c.config.rootDirectory, ...(c.config.buildCommand ? { buildCommand: c.config.buildCommand } : {}), ...(c.config.startCommand ? { startCommand: c.config.startCommand } : {}), ...(c.config.healthcheckPath ? { healthcheckPath: c.config.healthcheckPath } : {}), sleepApplication: true },
    });
    if (Object.keys(c.config.variables).length) {
      await this.query(c, "mutation($input: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $input) }", {
        input: { ...variables, projectId: project.id, variables: c.config.variables, skipDeploys: true },
      });
    }
    if (!remote.connected) {
      await this.query(c, "mutation($id: String!, $input: ServiceConnectInput!) { serviceConnect(id: $id, input: $input) { id } }", { id: remote.serviceId, input: { repo: c.repository.fullName, branch: c.branch } });
      remote.connected = "true";
      await c.checkpoint(remote);
    }
    if (!remote.url) {
      const existing = await this.query<{ domains: { serviceDomains: Array<{ domain: string }> } }>(c, "query($projectId: String!, $environmentId: String!, $serviceId: String!) { domains(projectId: $projectId, environmentId: $environmentId, serviceId: $serviceId) { serviceDomains { domain } } }", { ...variables, projectId: project.id });
      const domain = existing.domains.serviceDomains[0]?.domain ?? (await this.query<{ serviceDomainCreate: { domain: string } }>(c, "mutation($input: ServiceDomainCreateInput!) { serviceDomainCreate(input: $input) { domain } }", { input: variables })).serviceDomainCreate.domain;
      remote.url = publicUrl(`https://${domain}`) ?? "";
      await c.checkpoint(remote);
    }
    // V2 returns the actual deployment ID, avoiding timestamp-based matching of builds.
    const result = await this.query<{ serviceInstanceDeployV2: string }>(c, "mutation($serviceId: String!, $environmentId: String!) { serviceInstanceDeployV2(serviceId: $serviceId, environmentId: $environmentId) }", variables);
    if (!result.serviceInstanceDeployV2) throw new HostingError("provider_invalid_response");
    return { status: "building", externalId: result.serviceInstanceDeployV2 };
  }
  async status(c: DeploymentContext, externalId: string): Promise<RemoteStatus> {
    const result = await this.query<{ deployment: { status: string; staticUrl?: string } }>(c, "query($id: String!) { deployment(id: $id) { status staticUrl } }", { id: externalId });
    const state = result.deployment.status;
    return { externalId, status: state === "SUCCESS" || state === "SLEEPING" ? "succeeded" : ["FAILED", "CRASHED", "REMOVED", "SKIPPED"].includes(state) ? "failed" : "building", url: publicUrl(result.deployment.staticUrl?.startsWith("https://") ? result.deployment.staticUrl : result.deployment.staticUrl ? `https://${result.deployment.staticUrl}` : undefined) ?? publicUrl(c.remote.url) };
  }
  async logs(c: DeploymentContext, externalId: string) {
    const result = await this.query<{ buildLogs: Array<{ message: string }> }>(c, "query($id: String!) { buildLogs(deploymentId: $id, limit: 150) { message } }", { id: externalId });
    return result.buildLogs.map(line => line.message);
  }
}

type Worker = { id: string; tag: string };
@Injectable()
export class CloudflareAdapter implements HostingAdapter {
  constructor(@Inject(HostingHttp) private readonly http: HostingHttp) {}
  accounts(token: string, page = 1) { return this.http.cloudflare<Array<{ id: string; name: string }>>(token, `/accounts?per_page=50&page=${page}`); }
  buildTokens(token: string, accountId: string) {
    return this.http.cloudflare<Array<{ build_token_uuid: string; build_token_name: string }>>(token, `/accounts/${enc(accountId)}/builds/tokens`);
  }
  private async call<T>(c: DeploymentContext, path: string, init?: RequestInit) {
    return this.http.cloudflare<T>(await c.token(), `/accounts/${enc(c.config.cloudflareAccountId!)}${path}`, init);
  }
  async submit(c: DeploymentContext): Promise<RemoteStatus> {
    const remote = { ...c.remote };
    const workerName = c.config.cloudflareWorkerName!;
    if (!remote.workerCreated) {
      const workers = await this.call<Worker[]>(c, "/workers/scripts");
      if (workers.some(worker => worker.id === workerName)) throw new HostingError("worker_name_in_use");
      const body = new FormData();
      body.append("metadata", JSON.stringify({ main_module: "worker.js", compatibility_date: "2026-01-01" }));
      body.append("worker.js", new Blob(['export default { fetch() { return new Response("Deployment pending", {status:503}); } };'], { type: "application/javascript+module" }), "worker.js");
      await this.call(c, `/workers/scripts/${enc(workerName)}`, { method: "PUT", body });
      remote.workerCreated = "true";
      remote.workerName = workerName;
      await c.checkpoint(remote);
    }
    if (!remote.workerTag) {
      const workers = await this.call<Worker[]>(c, "/workers/scripts");
      const worker = workers.find(item => item.id === workerName);
      if (!worker?.tag) throw new HostingError("provider_resource_missing");
      remote.workerTag = worker.tag;
      await c.checkpoint(remote);
    }
    if (!remote.connected) {
      const buildSettings = {
        build_command: c.config.buildCommand || "npm run build",
        deploy_command: `npx wrangler deploy --name ${workerName}`,
        build_token_uuid: c.config.cloudflareBuildTokenId,
        root_directory: c.config.rootDirectory,
        environment_variables: Object.fromEntries(Object.entries(c.config.variables).map(([key, value]) => [key, { value, is_secret: true }])),
      };
      await this.call(c, "/builds/workers", { method: "POST", body: JSON.stringify({
        script_tag: remote.workerTag,
        git_repository: { provider_type: "github", provider_account_id: String(c.repository.ownerId), provider_account_name: c.repository.owner, repo_id: String(c.repository.id), repo_name: c.repository.name, branch: c.branch },
        production_settings: buildSettings,
        // Required by Builds even when preview deployments are disabled.
        previews_base_config: buildSettings,
        previews_enabled: false,
      }) });
      remote.connected = "true";
      await c.checkpoint(remote);
    }
    const result = await this.call<{ build_uuid: string }>(c, `/builds/workers/${enc(remote.workerTag)}/builds`, { method: "POST", body: JSON.stringify({ branch: c.branch }) });
    if (!result.build_uuid) throw new HostingError("provider_invalid_response");
    return { status: "building", externalId: result.build_uuid };
  }
  async status(c: DeploymentContext, externalId: string): Promise<RemoteStatus> {
    const result = await this.call<{ status: string; build_outcome?: string; preview_url?: string }>(c, `/builds/builds/${enc(externalId)}`);
    const status = result.build_outcome === "success" ? "succeeded" : ["fail", "failure", "failed", "error", "cancelled", "canceled"].includes(result.build_outcome ?? result.status) ? "failed" : "building";
    let url = status === "succeeded" ? publicUrl(result.preview_url) : undefined;
    if (status === "succeeded" && !url) {
      // Production builds need not return a preview_url. Resolve the account's
      // workers.dev name instead of losing the application's live link.
      const account = await this.call<{ subdomain: string }>(c, "/workers/subdomain");
      if (/^[a-z0-9-]+$/.test(account.subdomain)) {
        url = publicUrl(`https://${c.config.cloudflareWorkerName}.${account.subdomain}.workers.dev/`);
      }
    }
    return { externalId, status, url };
  }
  async logs(c: DeploymentContext, externalId: string) {
    const result = await this.call<unknown>(c, `/builds/builds/${enc(externalId)}/logs`);
    // The Builds API returns a log payload; support its line objects without exposing the envelope.
    const lines = Array.isArray(result) ? result : result && typeof result === "object" && "lines" in result && Array.isArray(result.lines) ? result.lines : [];
    return lines.slice(-150).map(line => typeof line === "string" ? line : Array.isArray(line) ? line.filter(value => typeof value === "string").join(" ") : line && typeof line === "object" && "message" in line ? String(line.message) : "");
  }
}

@Injectable()
export class HostingAdapters {
  constructor(@Inject(RailwayAdapter) readonly railway: RailwayAdapter, @Inject(CloudflareAdapter) readonly cloudflare: CloudflareAdapter) {}
  get(provider: HostProvider): HostingAdapter { return provider === "railway" ? this.railway : this.cloudflare; }
}
