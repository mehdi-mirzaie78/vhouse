import { z } from "zod";

export const hostProvider = z.enum(["railway", "cloudflare"]);
export const connectionProvider = z.enum(["github", ...hostProvider.options]);
export type HostProvider = z.infer<typeof hostProvider>;
export type ConnectionProvider = z.infer<typeof connectionProvider>;
const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const command = z.string().trim().max(1000);
export const repositoryName = z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/).max(200).refine(v => v.split("/").every(part => part !== "." && part !== ".."));
export const branchName = z.string().min(1).max(200).refine(v => !/[\s\x00-\x1f\x7f~^:?*\[\\]/.test(v) && !v.includes("..") && !v.startsWith("-") && !v.endsWith("/"));
export const targetConfig = z.object({
  serviceRole: z.enum(["fullstack", "web", "api"]).default("fullstack"),
  rootDirectory: z.string().max(200).default("/").refine(v => /^\/?[A-Za-z0-9_./-]*$/.test(v) && !v.split("/").includes("..")),
  buildCommand: command.default(""),
  startCommand: command.default(""),
  healthcheckPath: z.string().max(500).default("").refine(v => !v || (v.startsWith("/") && !/[\x00-\x1f\x7f]/.test(v))),
  variables: z.record(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/), z.string().max(5000)).default({}).refine(v => Object.keys(v).length <= 50),
  railwayProjectId: identifier.optional(),
  railwayEnvironmentId: identifier.optional(),
  cloudflareAccountId: z.string().regex(/^[a-f0-9]{32}$/).optional(),
  cloudflareWorkerName: z.string().regex(/^[a-z0-9][a-z0-9-]{0,61}$/).optional(),
  cloudflareBuildTokenId: identifier.optional(),
});
export type TargetConfig = z.infer<typeof targetConfig>;
export const createTarget = z.object({
  projectId: identifier,
  provider: hostProvider,
  name: z.string().trim().min(1).max(80),
  repository: repositoryName,
  installationId: z.number().int().positive(),
  branch: branchName,
  config: targetConfig,
}).superRefine((v, ctx) => {
  if (v.provider === "cloudflare" && (!v.config.cloudflareAccountId || !v.config.cloudflareWorkerName || !v.config.cloudflareBuildTokenId)) {
    ctx.addIssue({ code: "custom", path: ["config"], message: "Choose a Cloudflare account, Worker name and build token." });
  }
  if (v.provider === "railway" && Boolean(v.config.railwayProjectId) !== Boolean(v.config.railwayEnvironmentId)) {
    ctx.addIssue({ code: "custom", path: ["config"], message: "Choose both the Railway project and environment." });
  }
});
export type RemoteRefs = Record<string, string>;
export type Repository = { id: number; fullName: string; ownerId: number; owner: string; name: string; defaultBranch: string; private: boolean; installationId: number };
export type RemoteStatus = { status: "building" | "succeeded" | "failed"; externalId: string; url?: string };
export type TokenSet = { access_token: string; refresh_token?: string; scope?: string; expires_in?: number };

export function refs(value: unknown): RemoteRefs {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

export function publicUrl(raw: unknown) {
  if (typeof raw !== "string") return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}
