import https from "node:https";
import type { Database } from "./database";
import { Prisma } from "./generated/prisma/client";
import {
  importToolDetail,
  importToolPage,
  syncFeatureCatalog,
} from "./tools-import";
import type {
  TaaftFeature,
  TaaftFeaturePage,
  TaaftToolDetail,
  TaaftToolListItem,
} from "./tools-snapshot";

/**
 * Public TAAFT MCP quota is 30 requests per minute and 100 per day per IP.
 * Keep a little headroom for retries or another local process sharing the IP.
 */
export const TAAFT_MCP_URL = "https://theresanaiforthat.com/mcp/";
export const TAAFT_DEFAULT_SPACING_MS = 2_300;
export const TAAFT_DEFAULT_PAGE_LIMIT = 100;
export const TAAFT_DAILY_LIMIT = 100;
export const TAAFT_MINUTE_LIMIT = 30;

/**
 * TAAFT's terms forbid storing its database or building a competing directory
 * from it without written consent, so this source only runs when an operator
 * who has that consent turns it on.
 */
export function taaftSyncEnabled() {
  return process.env.TAAFT_SYNC_ENABLED?.trim().toLowerCase() === "true";
}

export interface TaaftQuotaBucket {
  limit: number;
  used: number;
  resets_at: string;
}

export interface TaaftQuota {
  minute: TaaftQuotaBucket;
  day: TaaftQuotaBucket;
}

export interface TaaftSyncClient {
  quota(): Promise<TaaftQuota>;
  features(): Promise<TaaftFeature[]>;
  featureTools(feature: string, offset: number, limit: number): Promise<TaaftFeaturePage>;
  tool(slug: string): Promise<TaaftToolListItem | TaaftToolDetail | null>;
}

export class TaaftMcpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "TaaftMcpError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function extractContentText(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const result = payload.result;
  if (!isRecord(result)) return null;
  if (result.isError === true) {
    const content = Array.isArray(result.content) ? result.content : [];
    const text = content
      .map((item) => (isRecord(item) && typeof item.text === "string" ? item.text : ""))
      .filter(Boolean)
      .join(" ");
    throw new TaaftMcpError(text || "TAAFT MCP tool returned an error.");
  }
  const content = Array.isArray(result.content) ? result.content : [];
  for (const item of content) {
    if (isRecord(item) && item.type === "text" && typeof item.text === "string") return item.text;
  }
  if (isRecord(result.structuredContent)) return JSON.stringify(result.structuredContent);
  return null;
}

function parseJsonRpcPayload(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new TaaftMcpError("TAAFT MCP returned an empty response.");
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Fall through to SSE parsing when a stream starts with a JSON-ish preamble.
    }
  }
  // Streamable HTTP servers may answer a JSON-RPC request with SSE frames.
  const messages: unknown[] = [];
  let data: string[] = [];
  const flush = () => {
    if (!data.length) return;
    const joined = data.join("\n").trim();
    data = [];
    if (!joined) return;
    try {
      messages.push(JSON.parse(joined));
    } catch {
      // Ignore keep-alive or non-JSON SSE frames; the final JSON-RPC frame matters.
    }
  };
  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    else if (!line.trim()) flush();
  }
  flush();
  if (!messages.length) {
    throw new TaaftMcpError(`TAAFT MCP returned an unreadable response: ${trimmed.slice(0, 120)}`);
  }
  return messages[messages.length - 1];
}

function parseToolPayload<T>(payload: unknown): T {
  if (!isRecord(payload)) throw new TaaftMcpError("TAAFT MCP returned an invalid JSON-RPC response.");
  if (payload.error) {
    const error = isRecord(payload.error) ? payload.error : {};
    throw new TaaftMcpError(
      typeof error.message === "string" ? error.message : "TAAFT MCP JSON-RPC error.",
    );
  }
  const text = extractContentText(payload);
  if (!text) throw new TaaftMcpError("TAAFT MCP response is missing tool content.");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new TaaftMcpError(`TAAFT MCP returned non-JSON tool content: ${text.slice(0, 120)}`);
  }
}

export class HttpTaaftMcpClient implements TaaftSyncClient {
  constructor(
    private readonly endpoint = process.env.TAAFT_MCP_URL || TAAFT_MCP_URL,
    private readonly timeoutMs = 25_000,
  ) {}

  async call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const url = new URL(this.endpoint);
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    });
    const text = await new Promise<string>((resolve, reject) => {
      const request = https.request(
        url,
        {
          method: "POST",
          family: 4,
          timeout: this.timeoutMs,
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "Content-Length": Buffer.byteLength(body),
            "User-Agent": "vhouse-tools-directory/1.0 (+https://vhouse.org/tools)",
          },
        },
        (response) => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer | string) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          });
          response.on("end", () => {
            const output = Buffer.concat(chunks).toString("utf8");
            const status = response.statusCode ?? 0;
            if (status < 200 || status >= 300) {
              reject(
                new TaaftMcpError(
                  `TAAFT MCP HTTP ${status}: ${output.slice(0, 200) || "request failed"}`,
                  status,
                ),
              );
              return;
            }
            resolve(output);
          });
          response.on("error", reject);
        },
      );
      request.on("timeout", () => {
        request.destroy(new TaaftMcpError("TAAFT MCP request timed out."));
      });
      request.on("error", (error) => {
        reject(error instanceof TaaftMcpError
          ? error
          : new TaaftMcpError(`TAAFT MCP network error: ${error.message}`));
      });
      request.end(body);
    });
    return parseToolPayload<T>(parseJsonRpcPayload(text));
  }

  quota() {
    return this.call<TaaftQuota>("get_quota");
  }

  async features() {
    const payload = await this.call<{ features?: TaaftFeature[] }>("list_features");
    return Array.isArray(payload.features) ? payload.features : [];
  }

  featureTools(feature: string, offset: number, limit: number) {
    return this.call<TaaftFeaturePage>("list_feature_tools", { feature, offset, limit });
  }

  tool(slug: string) {
    return this.call<{ tool?: TaaftToolListItem | TaaftToolDetail } | TaaftToolListItem>("get_tool", { slug })
      .then((payload) => {
        if (isRecord(payload) && "tool" in payload) {
          return (payload.tool as TaaftToolListItem | TaaftToolDetail | undefined) ?? null;
        }
        return payload as TaaftToolListItem | null;
      });
  }
}

export interface ToolsSyncOptions {
  trigger?: string;
  maxRequests?: number;
  detailLimit?: number;
  featureSlug?: string;
  pageLimit?: number;
  spacingMs?: number;
  refreshAfterDays?: number;
  refreshCompleted?: boolean;
  waitForMinuteQuota?: boolean;
  client?: TaaftSyncClient;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

export interface ToolsSyncResult {
  runId: string;
  status: string;
  requests: number;
  featuresTouched: number;
  toolsSeen: number;
  toolsCreated: number;
  toolsUpdated: number;
  toolsUnchanged: number;
  errors: number;
  lastError: string | null;
  pendingFeatures: number;
  quotaDayRemaining: number;
  quotaMinuteRemaining: number;
  stoppedReason: string;
  message: string;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function quotaBucketRemaining(bucket: TaaftQuotaBucket | null | undefined, now: Date): number | null {
  if (!bucket) return null;
  const resets = new Date(bucket.resets_at);
  if (!Number.isNaN(resets.getTime()) && resets.getTime() <= now.getTime()) return bucket.limit;
  return Math.max(0, bucket.limit - bucket.used);
}

function quotaSnapshot(bucket: TaaftQuotaBucket | null | undefined): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return bucket ? bucket as unknown as Prisma.InputJsonValue : Prisma.DbNull;
}

export async function fetchTaaftQuota(client = new HttpTaaftMcpClient()): Promise<TaaftQuota> {
  return client.quota();
}

export async function getToolsSyncStatus(database: Database) {
  const [runs, featureRows, toolCounts] = await Promise.all([
    database.toolSyncRun.findMany({
      where: { source: "taaft" },
      orderBy: { startedAt: "desc" },
      take: 10,
    }),
    database.toolFeature.findMany({
      where: { source: "taaft" },
      orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
      select: {
        slug: true,
        name: true,
        toolsCount: true,
        sourceOffset: true,
        sourceComplete: true,
        lastSyncedAt: true,
      },
    }),
    Promise.all([
      database.tool.count({ where: { source: "taaft", status: "approved" } }),
      database.tool.count({ where: { source: "taaft", detailFetchedAt: null } }),
      database.tool.count({ where: { source: "taaft", detailFetchedAt: { not: null } } }),
    ]),
  ]);
  const [tools, detailsMissing, detailsFetched] = toolCounts;
  const pendingFeatures = featureRows.filter((feature) => !feature.sourceComplete).length;
  const inProgress = featureRows
    .filter((feature) => !feature.sourceComplete)
    .slice(0, 12)
    .map((feature) => ({
      ...feature,
      percent: feature.toolsCount > 0
        ? Math.min(100, Math.round((feature.sourceOffset / feature.toolsCount) * 100))
        : 0,
    }));
  return {
    source: "taaft",
    latest: runs[0] ?? null,
    runs,
    quota: runs[0] ? { minute: runs[0].quotaMinute, day: runs[0].quotaDay } : null,
    features: {
      total: featureRows.length,
      completed: featureRows.length - pendingFeatures,
      pending: pendingFeatures,
      progress: inProgress,
    },
    tools: {
      imported: tools,
      detailsMissing,
      detailsFetched,
    },
    attribution: {
      name: "There's An AI For That",
      url: "https://theresanaiforthat.com/",
      mcpUrl: TAAFT_MCP_URL,
    },
  };
}

/**
 * Quota-aware, resumable sync against the public TAAFT MCP server.
 *
 * The catalog and every feature keep durable cursors (`ToolFeature.sourceOffset`
 * and `sourceComplete`), so a run can stop after any page when the daily quota
 * is spent and continue from the exact next offset on a later run.
 */
export async function runToolsSync(
  database: Database,
  options: ToolsSyncOptions = {},
): Promise<ToolsSyncResult> {
  const client = options.client ?? new HttpTaaftMcpClient();
  const now = options.now ?? (() => new Date());
  const sleep = options.sleep ?? defaultSleep;
  const spacingMs = Math.max(0, options.spacingMs ?? TAAFT_DEFAULT_SPACING_MS);
  const pageLimit = Math.min(100, Math.max(1, Math.round(options.pageLimit ?? TAAFT_DEFAULT_PAGE_LIMIT)));
  const maxRequests = Math.min(TAAFT_DAILY_LIMIT, Math.max(0, Math.round(options.maxRequests ?? TAAFT_DAILY_LIMIT)));
  const detailLimit = Math.max(0, Math.round(options.detailLimit ?? 0));
  // Reserve room for detail enrichment inside the same run budget so feature
  // paging cannot starve tool details until every feature is fully paged.
  const plannedDetailRequests = Math.min(detailLimit, maxRequests);
  const featureRequestBudget = Math.max(0, maxRequests - plannedDetailRequests);
  const refreshAfterDays = Math.max(0, options.refreshAfterDays ?? 7);
  const refreshCompleted = options.refreshCompleted ?? true;
  const waitForMinuteQuota = options.waitForMinuteQuota ?? false;
  const trigger = options.trigger ?? "cli";

  const run = await database.toolSyncRun.create({
    data: { source: "taaft", status: "running", trigger },
  });

  let requests = 0;
  let featuresTouched = 0;
  let toolsSeen = 0;
  let toolsCreated = 0;
  let toolsUpdated = 0;
  let toolsUnchanged = 0;
  let errors = 0;
  let lastError: string | null = null;
  let quota: TaaftQuota | null = null;
  let lastRequestAt = 0;
  let stoppedReason = "completed";
  const touchedFeatures = new Set<string>();

  const recordRun = async (extra: Partial<Prisma.ToolSyncRunUpdateInput> = {}) => {
    await database.toolSyncRun.update({
      where: { id: run.id },
      data: {
        requests,
        featuresSynced: touchedFeatures.size,
        toolsSeen,
        toolsCreated,
        toolsUpdated,
        toolsUnchanged,
        errors,
        quotaMinute: quotaSnapshot(quota?.minute),
        quotaDay: quotaSnapshot(quota?.day),
        ...extra,
      },
    });
  };

  const throttle = async () => {
    if (spacingMs <= 0 || lastRequestAt === 0) return;
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < spacingMs) await sleep(spacingMs - elapsed);
  };

  const minuteRemaining = () => {
    if (!quota) return TAAFT_MINUTE_LIMIT;
    const resets = new Date(quota.minute.resets_at);
    const used = quota.minute.used;
    if (!Number.isNaN(resets.getTime()) && resets.getTime() <= now().getTime()) {
      quota.minute = { ...quota.minute, used: 0, resets_at: new Date(now().getTime() + 60_000).toISOString() };
      return quota.minute.limit;
    }
    return Math.max(0, quota.minute.limit - used);
  };

  const dayRemaining = () => {
    if (!quota) return TAAFT_DAILY_LIMIT;
    const resets = new Date(quota.day.resets_at);
    if (!Number.isNaN(resets.getTime()) && resets.getTime() <= now().getTime()) {
      quota.day = { ...quota.day, used: 0, resets_at: new Date(now().getTime() + 24 * 3600_000).toISOString() };
      return quota.day.limit;
    }
    return Math.max(0, quota.day.limit - quota.day.used);
  };

  const countCall = () => {
    requests += 1;
    if (quota) {
      quota.day.used = Math.min(quota.day.limit, quota.day.used + 1);
      quota.minute.used = Math.min(quota.minute.limit, quota.minute.used + 1);
    }
    lastRequestAt = Date.now();
  };

  const waitForNextMinute = async () => {
    if (!waitForMinuteQuota || !quota) return false;
    const resets = new Date(quota.minute.resets_at);
    const waitMs = Math.max(1_000, (Number.isNaN(resets.getTime()) ? 60_000 : resets.getTime() - now().getTime()) + 1_200);
    await sleep(waitMs);
    quota.minute = {
      ...quota.minute,
      used: 0,
      resets_at: new Date(now().getTime() + 60_000).toISOString(),
    };
    return true;
  };

  const ensureMinuteBudget = async (): Promise<boolean> => {
    if (minuteRemaining() > 0) return true;
    return waitForNextMinute();
  };

  const isQuotaError = (error: unknown) =>
    error instanceof TaaftMcpError && (error.status === 429 || /quota|rate.?limit/i.test(error.message));

  try {
    quota = await client.quota();
    await recordRun();

    if (dayRemaining() <= 0) {
      stoppedReason = "quota_exhausted";
      const pendingFeatures = await database.toolFeature.count({
        where: { source: "taaft", sourceComplete: false },
      });
      const message = `Daily TAAFT MCP quota is exhausted (${quota.day.used}/${quota.day.limit}). Resets at ${quota.day.resets_at}.`;
      await recordRun({ status: "quota_exhausted", finishedAt: now(), message, errors });
      return {
        runId: run.id,
        status: "quota_exhausted",
        requests,
        featuresTouched: 0,
        toolsSeen: 0,
        toolsCreated: 0,
        toolsUpdated: 0,
        toolsUnchanged: 0,
        errors,
        lastError,
        pendingFeatures,
        quotaDayRemaining: 0,
        quotaMinuteRemaining: minuteRemaining(),
        stoppedReason,
        message,
      };
    }

    if (requests < featureRequestBudget) {
      if (!(await ensureMinuteBudget())) {
        stoppedReason = "quota_minute";
      } else {
        await throttle();
        try {
          const catalog = await client.features();
          countCall();
          const featureCount = await syncFeatureCatalog(database, catalog, now());
          if (featureCount > 0) await recordRun();
        } catch (error) {
          errors += 1;
          lastError = error instanceof Error ? error.message : String(error);
          if (isQuotaError(error)) stoppedReason = "quota_exhausted";
          await recordRun({ error: lastError });
          if (stoppedReason === "quota_exhausted") throw error;
        }
      }
    } else {
      stoppedReason = "request_budget";
    }

    if (refreshCompleted && refreshAfterDays >= 0) {
      const cutoff = new Date(now().getTime() - refreshAfterDays * 24 * 3600_000);
      await database.toolFeature.updateMany({
        where: {
          source: "taaft",
          sourceComplete: true,
          ...(options.featureSlug ? { slug: options.featureSlug } : {}),
          OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lte: cutoff } }],
        },
        data: { sourceOffset: 0, sourceComplete: false },
      });
    }

    // Round-robin one page per incomplete feature so every category advances
    // before any single large feature consumes the remaining daily quota.
    while (stoppedReason === "completed" && requests < featureRequestBudget && dayRemaining() > 0) {
      const features = await database.toolFeature.findMany({
        where: {
          source: "taaft",
          sourceComplete: false,
          ...(options.featureSlug ? { slug: options.featureSlug } : {}),
        },
        orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          sourceId: true,
          toolsCount: true,
          modelsCount: true,
          canonicalUrl: true,
          url: true,
          sourceOffset: true,
          sortOrder: true,
          lastSyncedAt: true,
        },
      });
      if (!features.length) break;
      // Sync the stalest features first so a partial day still rotates through
      // every feature over consecutive runs instead of always favoring the top.
      features.sort((a, b) =>
        (a.lastSyncedAt?.getTime() ?? 0) - (b.lastSyncedAt?.getTime() ?? 0)
        || a.sortOrder - b.sortOrder
        || a.slug.localeCompare(b.slug));

      let progressed = false;
      for (const feature of features) {
        if (requests >= featureRequestBudget) break;
        if (dayRemaining() <= 0) {
          stoppedReason = "quota_exhausted";
          break;
        }
        if (!(await ensureMinuteBudget())) {
          stoppedReason = "quota_minute";
          break;
        }
        await throttle();
        try {
          const page = await client.featureTools(feature.slug, feature.sourceOffset, pageLimit);
          countCall();
          const report = await importToolPage(database, feature, page, { status: "approved" });
          featuresTouched += 1;
          toolsSeen += report.seen;
          toolsCreated += report.created;
          toolsUpdated += report.updated;
          toolsUnchanged += Math.max(0, report.seen - report.created - report.updated);
          touchedFeatures.add(feature.slug);
          if (report.sourceOffset > feature.sourceOffset) progressed = true;
          await recordRun();
        } catch (error) {
          errors += 1;
          lastError = error instanceof Error ? error.message : String(error);
          await recordRun({ error: lastError });
          if (isQuotaError(error)) {
            stoppedReason = "quota_exhausted";
            break;
          }
          // A malformed page or network glitch should not spin forever on the
          // same feature in this run; the cursor stays put for the next run.
          touchedFeatures.add(feature.slug);
        }
      }
      if (stoppedReason !== "completed") break;
      if (requests >= featureRequestBudget) break;
      if (!progressed) {
        stoppedReason = "stalled";
        break;
      }
    }

    // Enrich the top tools with detail fields using the reserved detail budget.
    if (plannedDetailRequests > 0 && stoppedReason === "completed" && requests < maxRequests && dayRemaining() > 0) {
      const pendingDetails = await database.tool.findMany({
        where: {
          source: "taaft",
          sourceId: { not: null },
          detailFetchedAt: null,
          status: "approved",
        },
        orderBy: [
          { popularity: "desc" },
          { ratingScore: "desc" },
          { sourceRank: "asc" },
          { name: "asc" },
        ],
        select: { sourceSlug: true, slug: true },
        take: plannedDetailRequests,
      });
      for (const pending of pendingDetails) {
        if (requests >= maxRequests) break;
        if (dayRemaining() <= 0) {
          stoppedReason = "quota_exhausted";
          break;
        }
        if (!(await ensureMinuteBudget())) {
          stoppedReason = "quota_minute";
          break;
        }
        await throttle();
        try {
          const toolSlug = pending.sourceSlug ?? pending.slug;
          const detail = await client.tool(toolSlug);
          countCall();
          if (detail) {
            const report = await importToolDetail(database, detail, { status: "approved", fetchedAt: now() });
            if (report.created) toolsCreated += 1;
            else if (report.updated) toolsUpdated += 1;
            else toolsUnchanged += 1;
          }
          await recordRun();
        } catch (error) {
          errors += 1;
          lastError = error instanceof Error ? error.message : String(error);
          await recordRun({ error: lastError });
          if (isQuotaError(error)) {
            stoppedReason = "quota_exhausted";
            break;
          }
        }
      }
    }

    const pendingFeatures = await database.toolFeature.count({
      where: { source: "taaft", sourceComplete: false },
    });
    if (stoppedReason === "completed" && pendingFeatures > 0) stoppedReason = "request_budget";
    const status = stoppedReason === "quota_exhausted"
      ? "quota_exhausted"
      : stoppedReason === "completed"
        ? "completed"
        : "partial";
    const dayLeft = dayRemaining();
    const minuteLeft = minuteRemaining();
    const message = `TAAFT sync ${status}: ${requests} request(s), ${touchedFeatures.size} feature(s), ${toolsCreated} created, ${toolsUpdated} updated, ${errors} error(s). ${pendingFeatures} feature(s) pending. Daily quota remaining: ${dayLeft}.`;
    await recordRun({
      status,
      finishedAt: now(),
      message,
      cursor: {
        pendingFeatures,
        stoppedReason,
        detailLimit,
        maxRequests,
        featureSlug: options.featureSlug ?? null,
      } as Prisma.InputJsonValue,
      error: errors ? (lastError ?? "One or more requests failed.") : null,
    });

    return {
      runId: run.id,
      status,
      requests,
      featuresTouched: touchedFeatures.size,
      toolsSeen,
      toolsCreated,
      toolsUpdated,
      toolsUnchanged,
      errors,
      lastError,
      pendingFeatures,
      quotaDayRemaining: dayLeft,
      quotaMinuteRemaining: minuteLeft,
      stoppedReason,
      message,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordRun({
      status: "failed",
      finishedAt: now(),
      error: message,
      message: `TAAFT sync failed after ${requests} request(s): ${message}`,
    });
    throw error;
  }
}
