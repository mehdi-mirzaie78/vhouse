import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Database } from "./database";
import { directorySources, findSource } from "./directory/sources";
import { directorySourceStatus, syncDirectorySource } from "./directory/sync";
import {
  exportToolsSnapshot,
  importToolsSnapshot,
  parseToolsSnapshot,
} from "./tools-import";
import {
  HttpTaaftMcpClient,
  TAAFT_DEFAULT_PAGE_LIMIT,
  TAAFT_DEFAULT_SPACING_MS,
  getToolsSyncStatus,
  runToolsSync,
  taaftSyncEnabled,
} from "./tools-sync";

function numericOption(args: string[], name: string): number | undefined {
  const prefix = `--${name}=`;
  const value = args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`--${name} must be a non-negative number.`);
  return parsed;
}

function stringOption(args: string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function flag(args: string[], name: string): boolean {
  return args.includes(`--${name}`);
}

async function main() {
  const [command = "sync", ...args] = process.argv.slice(2);
  if (command === "quota") {
    const quota = await new HttpTaaftMcpClient().quota();
    console.log(JSON.stringify(quota, null, 2));
    return;
  }

  const database = new Database();
  await database.$connect();
  try {
    if (command === "directory") {
      const names = args.filter((arg) => !arg.startsWith("--"));
      const unknown = names.filter((name) => !findSource(name));
      if (unknown.length) throw new Error(`Unknown source: ${unknown.join(", ")}. Use ${directorySources.map((source) => source.id).join(", ")}.`);
      let failed = false;
      for (const id of names.length ? names : directorySources.map((source) => source.id)) {
        const result = await syncDirectorySource(database, id, { trigger: "cli", force: flag(args, "force") });
        console.log(`${result.status.padEnd(9)} ${result.message}`);
        for (const warning of result.warnings) console.log(`          ${warning}`);
        failed ||= result.status === "failed";
      }
      if (failed) process.exitCode = 1;
      return;
    }

    if (command === "directory-status") {
      console.log(JSON.stringify(await directorySourceStatus(database), null, 2));
      return;
    }

    if (command === "hide-source" || command === "show-source") {
      const source = args[0];
      if (source !== "taaft") throw new Error(`Usage: ${command} taaft`);
      const hide = command === "hide-source";
      // The marker keeps tools that a moderator rejected from coming back with the rest.
      const { count } = await database.tool.updateMany({
        where: { source, status: hide ? "approved" : "rejected", ...(hide ? {} : { availability: "source-hidden" }) },
        data: { status: hide ? "rejected" : "approved", availability: hide ? "source-hidden" : null },
      });
      console.log(`${count} ${source} tool(s) ${hide ? "hidden" : "shown"}.`);
      return;
    }

    if (command === "sync") {
      if (!taaftSyncEnabled()) throw new Error("The TAAFT source is off. Read docs/TOOLS-DIRECTORY.md, then set TAAFT_SYNC_ENABLED=true if you have TAAFT's written consent. For the open sources run: npm run directory:sync -w @vhouse/api");
      const result = await runToolsSync(database, {
        trigger: "cli",
        maxRequests: numericOption(args, "max-requests"),
        detailLimit: numericOption(args, "details"),
        featureSlug: stringOption(args, "feature"),
        pageLimit: numericOption(args, "page-limit") ?? TAAFT_DEFAULT_PAGE_LIMIT,
        spacingMs: numericOption(args, "spacing") ?? TAAFT_DEFAULT_SPACING_MS,
        refreshAfterDays: numericOption(args, "refresh-days"),
        refreshCompleted: !flag(args, "no-refresh"),
        waitForMinuteQuota: !flag(args, "no-wait"),
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    if (command === "import-snapshot") {
      const file = args.find((arg) => !arg.startsWith("--"));
      if (!file) throw new Error("Usage: import-snapshot <snapshot.json> [--status=approved]");
      const input = JSON.parse(await readFile(resolve(file), "utf8"));
      const snapshot = parseToolsSnapshot(input);
      const report = await importToolsSnapshot(database, snapshot, {
        status: stringOption(args, "status") ?? "approved",
      });
      console.log(JSON.stringify({ file: resolve(file), ...report }, null, 2));
      return;
    }

    if (command === "export-snapshot") {
      const file = args.find((arg) => !arg.startsWith("--"));
      if (!file) throw new Error("Usage: export-snapshot <snapshot.json>");
      const snapshot = await exportToolsSnapshot(database);
      const target = resolve(file);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, JSON.stringify(snapshot));
      console.log(JSON.stringify({
        file: target,
        features: snapshot.features.length,
        tools: snapshot.tools.length,
      }, null, 2));
      return;
    }

    if (command === "status") {
      console.log(JSON.stringify(await getToolsSyncStatus(database), null, 2));
      return;
    }

    throw new Error(`Unknown command: ${command}. Use sync, quota, status, import-snapshot or export-snapshot.`);
  } finally {
    await database.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
