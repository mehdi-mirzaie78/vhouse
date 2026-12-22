import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Database, isConflict } from "../database";
import { databaseUrl } from "../database-url";
import { decryptSecret, encryptSecret } from "../secrets";
import { createTarget, hostProvider, publicUrl, refs, targetConfig, type HostProvider, type TargetConfig } from "./contracts";
import { DeploymentConnections } from "./connections";
import { HostingAdapters, type DeploymentContext } from "./providers";
import { HostingError } from "./http";

const activeStatuses = ["queued", "submitting", "building"];
const leaseMs = 120_000;
const runSelect = { id: true, targetId: true, status: true, externalId: true, url: true, errorCode: true, createdAt: true, updatedAt: true, finishedAt: true } as const;
const canOwn = (userId: string) => ({ OR: [{ makerId: userId }, { coOwners: { some: { id: userId } } }] });

@Injectable()
export class DeploymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DeploymentsService.name);
  private timer?: ReturnType<typeof setInterval>;
  private pending?: Promise<void>;
  private stopping = false;
  constructor(@Inject(Database) readonly db: Database, @Inject(DeploymentConnections) readonly connections: DeploymentConnections, @Inject(HostingAdapters) readonly adapters: HostingAdapters) {}

  onModuleInit() {
    if (process.env.DEPLOYMENT_WORKER_ENABLED === "false") return;
    this.timer = setInterval(() => { if (!this.pending && !this.stopping) this.pending = this.tick().catch(() => { this.logger.warn("Deployment queue unavailable; the next poll will retry."); }).finally(() => { this.pending = undefined; }); }, 5_000);
    this.timer.unref();
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.pending; }

  async overview(userId: string) {
    const [uploads, connections, projects, targets] = await Promise.all([
      this.db.deploymentRequest.findMany({
        where: { userId, project: canOwn(userId), OR: [{ status: "succeeded" }, { status: "waiting_for_input", leaseUntil: { gt: new Date() } }], url: { endsWith: ".workers.dev" } },
        select: { projectId: true, url: true, runIds: true, status: true, leaseUntil: true }, orderBy: { updatedAt: "desc" }, take: 30,
      }),
      this.connections.list(userId),
      this.db.project.findMany({ where: canOwn(userId), select: { id: true, name: true, slug: true, repositoryUrl: true }, orderBy: { updatedAt: "desc" }, take: 100 }),
      this.db.deploymentTarget.findMany({ where: { userId, project: canOwn(userId) }, orderBy: { createdAt: "desc" }, take: 100, select: {
        encryptedConfig: true, id: true, projectId: true, provider: true, name: true, repository: true, branch: true, activeRunId: true,
        runs: { orderBy: { createdAt: "desc" }, take: 10, select: runSelect },
      } }),
    ]);
    const previewLinks = uploads.filter(row => row.status === "waiting_for_input").map(row => ({ projectId: row.projectId, url: row.url, expiresAt: row.leaseUntil }));
    const workerLinks = uploads.filter(row => row.status === "succeeded" && Array.isArray(row.runIds) && !row.runIds.length && row.url?.startsWith("https://"))
      .map(({ projectId, url }) => ({ projectId, url }));
    return { previewLinks, workerLinks, connections, projects, targets: targets.map(({ encryptedConfig, ...target }) => ({ ...target, serviceRole: this.config(encryptedConfig).serviceRole })) };
  }

  async destinations(userId: string, provider: HostProvider, accountId?: string, page = 1) {
    const token = await this.connections.token(userId, provider);
    if (provider === "railway") {
      return { projects: (await this.adapters.railway.projects(token)).map(project => ({ id: project.id, name: project.name, environments: project.environments.edges.map(edge => edge.node) })) };
    }
    if (accountId) {
      const tokens = await this.adapters.cloudflare.buildTokens(token, accountId);
      return { tokens: tokens.map(item => ({ id: item.build_token_uuid, name: item.build_token_name })) };
    }
    const accounts = await this.adapters.cloudflare.accounts(token, page);
    return { accounts, hasMore: accounts.length === 50 };
  }

  async add(userId: string, raw: unknown) {
    const parsed = createTarget.safeParse(raw);
    if (!parsed.success) throw new BadRequestException("Check the repository, branch and hosting settings.");
    const input = parsed.data;
    const project = await this.db.project.findFirst({ where: { id: input.projectId, ...canOwn(userId) }, select: { id: true } });
    if (!project) throw new NotFoundException("Project not found.");
    if (await this.db.deploymentTarget.count({ where: { userId } }) >= 50) throw new BadRequestException("The limit of 50 deployment services has been reached.");
    const repository = await this.connections.repository(userId, input.repository);
    const gh = await this.connections.token(userId, "github");
    await this.connections.http.github(gh, `/repos/${repository.fullName}/branches/${encodeURIComponent(input.branch)}`);
    const token = await this.connections.token(userId, input.provider);
    if (input.provider === "railway" && input.config.railwayProjectId) {
      const projects = await this.adapters.railway.projects(token);
      if (!projects.some(project => project.id === input.config.railwayProjectId && project.environments.edges.some(edge => edge.node.id === input.config.railwayEnvironmentId))) {
        throw new BadRequestException("Choose a project and environment accessible to your Railway account.");
      }
    }
    if (input.provider === "cloudflare") {
      const tokens = await this.adapters.cloudflare.buildTokens(token, input.config.cloudflareAccountId!);
      if (!tokens.some(item => item.build_token_uuid === input.config.cloudflareBuildTokenId)) throw new BadRequestException("Choose an available Cloudflare build token.");
    }
    const target = await this.db.deploymentTarget.create({ data: {
      userId, projectId: project.id, remote: { repositoryId: String(repository.id), ownerId: String(repository.ownerId), owner: repository.owner, name: repository.name, defaultBranch: repository.defaultBranch, private: String(repository.private) }, provider: input.provider, name: input.name, repository: repository.fullName, branch: input.branch,
      encryptedConfig: encryptSecret(JSON.stringify(input.config)),
      hostingAccountId: (await this.db.deploymentConnection.findUniqueOrThrow({ where: { userId_provider: { userId, provider: input.provider } } })).externalId,
    }, select: { id: true } });
    return target;
  }

  private async target(userId: string, targetId: string) {
    const row = await this.db.deploymentTarget.findFirst({ where: { id: targetId, userId, project: canOwn(userId) } });
    if (!row) throw new NotFoundException("Deployment service not found.");
    return row;
  }

  async enqueue(userId: string, targetId: string, requestKey: string) {
    await this.target(userId, targetId);
    const existing = await this.db.deploymentRun.findUnique({ where: { targetId_requestKey: { targetId, requestKey } }, select: runSelect });
    if (existing) return existing;
    try {
      return await this.db.$transaction(async tx => {
        // A portable no-op row update serializes this member's quota check across API replicas.
        await tx.$executeRaw`UPDATE "User" SET "id" = "id" WHERE "id" = ${userId}`;
        if (await tx.deploymentRun.count({ where: { target: { userId }, status: { in: activeStatuses } } }) >= 5) throw new ConflictException("Wait for your active deployments to finish.");
        const runId = randomUUID();
        const locked = await tx.deploymentTarget.updateMany({ where: { id: targetId, userId, activeRunId: null }, data: { activeRunId: runId } });
        if (!locked.count) throw new ConflictException("A deployment is already active for this service.");
        // A run and its per-service lock commit together. The key survives restarts/retries.
        return tx.deploymentRun.create({ data: { id: runId, targetId, requestKey }, select: runSelect });
      });
    } catch (error) {
      if (isConflict(error) || error instanceof ConflictException) {
        const replay = await this.db.deploymentRun.findUnique({ where: { targetId_requestKey: { targetId, requestKey } }, select: runSelect });
        if (replay) return replay;
      }
      throw error;
    }
  }

  async remove(userId: string, targetId: string) {
    await this.target(userId, targetId);
    const removed = await this.db.deploymentTarget.deleteMany({ where: { id: targetId, userId, activeRunId: null } });
    if (!removed.count) throw new ConflictException("Wait for the current deployment to finish.");
    return { removed: true }; // Remote applications deliberately remain in the user's hosting account.
  }

  private config(encrypted: string): TargetConfig { return targetConfig.parse(JSON.parse(decryptSecret(encrypted))); }

  private async context(runId: string, owner?: string): Promise<DeploymentContext> {
    const run = await this.db.deploymentRun.findUnique({ where: { id: runId }, include: { target: true } });
    if (!run) throw new HostingError("deployment_missing");
    const target = await this.target(run.target.userId, run.targetId);
    const provider = hostProvider.parse(target.provider);
    const verify = async () => {
      if (owner) {
        const current = await this.db.deploymentRun.findFirst({ where: { id: runId, leaseOwner: owner, leaseUntil: { gt: new Date() } } });
        if (!current) throw new HostingError("lease_lost");
      }
      await this.target(target.userId, target.id);
      const connection = await this.db.deploymentConnection.findUnique({ where: { userId_provider: { userId: target.userId, provider } } });
      if (!connection || connection.externalId !== target.hostingAccountId) throw new HostingError("hosting_account_changed");
    };
    const source = refs(target.remote);
    const repository = run.status === "submitting" || run.status === "queued" || !source.repositoryId
      ? await this.connections.repository(target.userId, target.repository)
      : { id: Number(source.repositoryId), ownerId: Number(source.ownerId), owner: source.owner, name: source.name, fullName: target.repository, defaultBranch: source.defaultBranch, private: source.private === "true", installationId: 0 };
    return { id: target.id, repository, branch: target.branch, config: this.config(target.encryptedConfig), remote: refs(target.remote),
      token: async () => { await verify(); return this.connections.token(target.userId, provider); },
      checkpoint: async remote => {
        await verify();
        await this.db.deploymentTarget.update({ where: { id: target.id }, data: { remote } });
      },
    };
  }

  async logs(userId: string, runId: string) {
    const run = await this.db.deploymentRun.findFirst({ where: { id: runId, target: { userId, project: canOwn(userId) } }, include: { target: true } });
    if (!run) throw new NotFoundException("Deployment not found.");
    if (!run.externalId) return { lines: [], status: run.status };
    const c = await this.context(run.id);
    const lines = await this.adapters.get(hostProvider.parse(run.target.provider)).logs(c, run.externalId);
    const secrets = Object.values(c.config.variables).filter(Boolean).sort((a, b) => b.length - a.length);
    return { status: run.status, lines: lines.slice(-150).map(line => {
      let sanitized = line.slice(0, 10_000).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
      for (const secret of secrets) sanitized = sanitized.split(secret).join("[redacted]");
      return sanitized;
    }) };
  }

  private async finish(runId: string, owner: string, status: string, data: { externalId?: string; url?: string; errorCode?: string } = {}) {
    await this.db.$transaction(async tx => {
      const run = await tx.deploymentRun.findFirst({ where: { id: runId, leaseOwner: owner }, select: { targetId: true, url: true, target: { select: { userId: true, projectId: true, encryptedConfig: true } } } });
      if (!run) return;
      const updated = await tx.deploymentRun.updateMany({ where: { id: runId, leaseOwner: owner }, data: { ...data, status, leaseOwner: null, leaseUntil: null, finishedAt: new Date() } });
      const website = publicUrl(data.url ?? run.url);
      if (updated.count && status === "succeeded" && website && this.config(run.target.encryptedConfig).serviceRole !== "api") {
        await tx.project.updateMany({ where: { id: run.target.projectId, website: "", ...canOwn(run.target.userId) }, data: { website } });
      }
      if (updated.count) await tx.deploymentTarget.updateMany({ where: { id: run.targetId, activeRunId: runId }, data: { activeRunId: null } });
    });
  }

  private async claim(owner: string, now: Date): Promise<Array<{ id: string; status: string }>> {
    const until = new Date(now.getTime() + leaseMs);
    if (/^postgres(?:ql)?:\/\//.test(databaseUrl())) {
      // Each replica gets different rows, without a shared queue mutex or waiting on another worker.
      return this.db.$queryRaw<Array<{ id: string; status: string }>>`
        WITH candidates AS (
          SELECT "id", "status" FROM "DeploymentRun"
          WHERE "status" IN ('queued', 'building') AND "nextPollAt" <= ${now}
            AND ("leaseUntil" IS NULL OR "leaseUntil" < ${now})
          ORDER BY "nextPollAt" ASC LIMIT 5 FOR UPDATE SKIP LOCKED
        )
        UPDATE "DeploymentRun" AS job
        SET "status" = CASE WHEN candidates."status" = 'queued' THEN 'submitting' ELSE 'building' END,
            "leaseOwner" = ${owner}, "leaseUntil" = ${until}, "updatedAt" = ${now}
        FROM candidates WHERE job."id" = candidates."id"
        RETURNING job."id", candidates."status" AS "status"`;
    }
    // SQLite is for local development; compare-and-set keeps competing local polls safe too.
    const due = await this.db.deploymentRun.findMany({ where: { status: { in: ["queued", "building"] }, nextPollAt: { lte: now }, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }, orderBy: { nextPollAt: "asc" }, take: 5, select: { id: true, status: true } });
    const claimed: Array<{ id: string; status: string }> = [];
    for (const row of due) {
      const updated = await this.db.deploymentRun.updateMany({ where: { id: row.id, status: row.status, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }, data: {
        status: row.status === "queued" ? "submitting" : "building", leaseOwner: owner, leaseUntil: until,
      } });
      if (updated.count) claimed.push(row);
    }
    return claimed;
  }

  // Public for a separately deployed worker and deterministic integration tests.
  async tick() {
    const now = new Date();
    const expired = await this.db.deploymentRun.findMany({ where: { status: "submitting", leaseUntil: { lt: now } }, take: 10, select: { id: true, leaseOwner: true } });
    for (const row of expired) {
      const owner = randomUUID();
      const claimed = await this.db.deploymentRun.updateMany({ where: { id: row.id, status: "submitting", leaseOwner: row.leaseOwner, leaseUntil: { lt: now } }, data: { leaseOwner: owner } });
      if (claimed.count) await this.finish(row.id, owner, "needs_attention", { errorCode: "submission_uncertain" });
    }
    const owner = randomUUID();
    const due = await this.claim(owner, now);
    // Bounded parallelism: five remote operations per worker, never one task per application.
    await Promise.all(due.map(async row => {
      const heartbeat = setInterval(() => { void this.db.deploymentRun.updateMany({ where: { id: row.id, leaseOwner: owner }, data: { leaseUntil: new Date(Date.now() + leaseMs) } }).catch(() => undefined); }, 20_000);
      heartbeat.unref();
      try {
        const run = await this.db.deploymentRun.findUniqueOrThrow({ where: { id: row.id }, include: { target: true } });
        const c = await this.context(row.id, owner);
        const adapter = this.adapters.get(hostProvider.parse(run.target.provider));
        const result = row.status === "queued" ? await adapter.submit(c) : await adapter.status(c, run.externalId!);
        if (result.status !== "building") await this.finish(row.id, owner, result.status, { externalId: result.externalId, url: result.url, errorCode: result.status === "failed" ? "build_failed" : undefined });
        else if (Date.now() - run.createdAt.getTime() > 24 * 3600_000) await this.finish(row.id, owner, "needs_attention", { errorCode: "monitoring_timeout" });
        // Check a freshly submitted build after one worker interval so small apps
        // can return their link quickly. Ongoing builds retain 15-second polling.
        else await this.db.deploymentRun.updateMany({ where: { id: row.id, leaseOwner: owner }, data: {
          status: "building", externalId: result.externalId, url: result.url, errorCode: null, pollFailures: 0, nextPollAt: new Date(Date.now() + (row.status === "queued" ? 5_000 : 15_000)), leaseOwner: null, leaseUntil: null,
        } });
      } catch (error) {
        const code = error instanceof HostingError ? error.code : "deployment_operation_failed";
        if (code === "lease_lost") return;
        if (row.status === "queued") await this.finish(row.id, owner, "needs_attention", { errorCode: code });
        else {
          const current = await this.db.deploymentRun.findUnique({ where: { id: row.id } });
          if (!current || current.pollFailures >= 8 || ["reconnect_required", "provider_permission_required"].includes(code)) await this.finish(row.id, owner, "needs_attention", { errorCode: code });
          else await this.db.deploymentRun.updateMany({ where: { id: row.id, leaseOwner: owner }, data: {
            pollFailures: { increment: 1 }, errorCode: code, nextPollAt: new Date(Date.now() + Math.max(error instanceof HostingError ? error.retryAfter * 1000 : 0, Math.min(300_000, 15_000 * 2 ** current.pollFailures))), leaseOwner: null, leaseUntil: null,
          } });
        }
      } finally { clearInterval(heartbeat); }
    }));
  }
}
