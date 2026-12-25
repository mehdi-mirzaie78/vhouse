import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { Database } from "./database";
import { dueSources, syncDirectorySource } from "./directory/sync";
import { runToolsSync, taaftSyncEnabled } from "./tools-sync";

function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function nonNegativeInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
}

/**
 * Keeps the AI directory current without anyone running a command.
 *
 * Every few minutes it asks which sources are due (each has its own interval
 * and its last run is stored in the database, so restarts do not reset the
 * clock) and syncs them one after another. One failing source never blocks the
 * others and is retried within 30 minutes. TOOLS_SYNC_AUTO=false turns it off.
 */
@Injectable()
export class ToolsSyncScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ToolsSyncScheduler.name);
  private timer?: ReturnType<typeof setInterval>;
  private initialTimer?: ReturnType<typeof setTimeout>;
  private running = false;
  private lastTaaftAt = 0;

  // The explicit token matters: tsx emits no constructor metadata, so Nest cannot infer it.
  constructor(@Inject(Database) private readonly db: Database) {}

  private enabled() {
    const configured = process.env.TOOLS_SYNC_AUTO?.trim().toLowerCase();
    if (configured === "true") return true;
    if (configured === "false") return false;
    return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "production";
  }

  onApplicationBootstrap() {
    if (!this.enabled()) return;
    const checkMinutes = 5;
    const initialDelayMs = positiveNumber(process.env.TOOLS_SYNC_INITIAL_DELAY_SECONDS, 10) * 1000;
    this.logger.log(`AI directory sync enabled; due sources are checked every ${checkMinutes} minutes.`);
    this.initialTimer = setTimeout(() => void this.tick(), initialDelayMs);
    this.initialTimer.unref?.();
    this.timer = setInterval(() => void this.tick(), checkMinutes * 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.timer) clearInterval(this.timer);
    this.initialTimer = undefined;
    this.timer = undefined;
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      for (const source of await dueSources(this.db)) {
        const result = await syncDirectorySource(this.db, source, { trigger: "schedule" });
        if (result.status === "failed") this.logger.warn(`${source}: ${result.message}`);
        else this.logger.log(result.message);
        for (const warning of result.warnings.slice(0, 5)) this.logger.warn(`${source}: ${warning}`);
      }
      await this.taaft();
    } catch (error) {
      this.logger.warn(`Scheduled directory sync failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }

  // Off by default: see "TAAFT" in docs/TOOLS-DIRECTORY.md before enabling it.
  private async taaft() {
    const intervalMs = positiveNumber(process.env.TOOLS_SYNC_INTERVAL_MINUTES, 360) * 60_000;
    if (!taaftSyncEnabled() || Date.now() - this.lastTaaftAt < intervalMs) return;
    this.lastTaaftAt = Date.now();
    const active = await this.db.toolSyncRun.findFirst({
      where: { source: "taaft", status: "running", startedAt: { gte: new Date(Date.now() - 15 * 60_000) } },
      select: { id: true },
    });
    if (active) return;
    const result = await runToolsSync(this.db, {
      trigger: "schedule",
      maxRequests: nonNegativeInteger(process.env.TOOLS_SYNC_MAX_REQUESTS, 100) || 100,
      detailLimit: nonNegativeInteger(process.env.TOOLS_SYNC_DAILY_DETAILS, 15),
      spacingMs: positiveNumber(process.env.TOOLS_SYNC_SPACING_MS, 2_300),
      waitForMinuteQuota: true,
    });
    this.logger.log(result.message);
  }
}
