import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { Auth } from "../auth";
import { Database } from "../database";
import { readToken, sessionCookie, tokenHash } from "../identity";
import { encryptSecret, decryptSecret } from "../secrets";
import { connectionProvider, type ConnectionProvider, type Repository, type TokenSet } from "./contracts";
import { HostingError, HostingHttp } from "./http";

const tokensSchema = z.object({ access_token: z.string().min(1), refresh_token: z.string().optional(), expires_in: z.number().positive().optional(), scope: z.string().optional() });
const id = (v: string) => encodeURIComponent(v);
export function hostingSettings(provider: ConnectionProvider) {
  const prefix = `DEPLOY_${provider.toUpperCase()}`;
  return {
    clientId: process.env[`${prefix}_CLIENT_ID`]?.trim() ?? "",
    clientSecret: process.env[`${prefix}_CLIENT_SECRET`]?.trim() ?? "",
    scopes: provider === "github" ? "" : provider === "railway" ? "openid email profile offline_access workspace:member project:member"
      : process.env.DEPLOY_CLOUDFLARE_SCOPES?.trim() ?? "",
    authorize: provider === "railway" ? "https://backboard.railway.com/oauth/auth" : provider === "cloudflare" ? "https://dash.cloudflare.com/oauth2/auth" : "https://github.com/login/oauth/authorize",
    token: provider === "railway" ? "https://backboard.railway.com/oauth/token" : provider === "cloudflare" ? "https://dash.cloudflare.com/oauth2/token" : "https://github.com/login/oauth/access_token",
  };
}
function origin() { return new URL(process.env.APP_ORIGIN ?? "http://localhost:3000").origin; }
function callback(provider: ConnectionProvider) { return `${origin()}/api/deployments/oauth/${provider}/callback`; }
function session(request: Request) {
  const token = readToken(request.cookies?.[sessionCookie]);
  if (!token) throw new BadRequestException("Sign in again before connecting a hosting account.");
  return tokenHash(token);
}

@Injectable()
export class DeploymentConnections {
  constructor(@Inject(Database) readonly db: Database, @Inject(HostingHttp) readonly http: HostingHttp, @Inject(Auth) readonly auth: Auth) {}

  available(provider: ConnectionProvider) {
    const config = hostingSettings(provider);
    return Boolean(config.clientId && config.clientSecret && (provider !== "cloudflare" || config.scopes));
  }

  async list(userId: string) {
    const rows = await this.db.deploymentConnection.findMany({ where: { userId }, select: { provider: true, label: true, createdAt: true } });
    return connectionProvider.options.map(provider => ({ provider, configured: this.available(provider), connection: rows.find(row => row.provider === provider) ?? null,
      installUrl: provider === "github" && process.env.DEPLOY_GITHUB_APP_SLUG && /^[a-z0-9-]+$/.test(process.env.DEPLOY_GITHUB_APP_SLUG)
        ? `https://github.com/apps/${process.env.DEPLOY_GITHUB_APP_SLUG}/installations/new` : null }));
  }

  async authorize(provider: ConnectionProvider, request: Request, project?: string, locale = "fa") {
    const user = await this.auth.require(request);
    if (!this.available(provider)) throw new ServiceUnavailableException("This connection has not been configured by V-House yet.");
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    // Fail before leaving V-House if stable encryption has not been configured.
    const encryptedVerifier = encryptSecret(verifier);
    const stateHash = tokenHash(state);
    const returnPath = `${locale === "en" ? "/en" : ""}/deployments${project ? `?project=${encodeURIComponent(project)}` : ""}`;
    await this.db.deploymentOAuthState.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { userId: user.id, provider }] } });
    await this.db.deploymentOAuthState.create({ data: { stateHash, provider, userId: user.id, sessionHash: session(request), encryptedVerifier, returnPath, expiresAt: new Date(Date.now() + 600_000) } });
    const config = hostingSettings(provider);
    const url = new URL(config.authorize);
    for (const [key, value] of Object.entries({ client_id: config.clientId, response_type: "code", redirect_uri: callback(provider), state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" })) url.searchParams.set(key, value);
    if (config.scopes) url.searchParams.set("scope", config.scopes);
    if (provider !== "github") url.searchParams.set("prompt", "consent");
    return { url: url.href };
  }

  private async exchange(provider: ConnectionProvider, body: URLSearchParams) {
    const config = hostingSettings(provider);
    const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
    if (provider === "github") { body.set("client_id", config.clientId); body.set("client_secret", config.clientSecret); }
    else headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`;
    const data = await this.http.request<unknown>(config.token, { method: "POST", headers, body });
    const parsed = tokensSchema.safeParse(data);
    if (!parsed.success) throw new HostingError("reconnect_required");
    return parsed.data;
  }

  async complete(provider: ConnectionProvider, request: Request) {
    const user = await this.auth.require(request);
    // GitHub's installation return is separate from the state-bound OAuth grant.
    // Never exchange its code or trust installation_id; list authorized installs using
    // the existing user token when the signed-in member returns to the form.
    if (provider === "github" && !request.query.state && request.query.setup_action === "install") {
      return new URL("/deployments", origin()).href;
    }
    const state = typeof request.query.state === "string" && request.query.state.length <= 200 ? request.query.state : "";
    const record = await this.db.deploymentOAuthState.findUnique({ where: { stateHash: tokenHash(state) } });
    if (!record || record.provider !== provider || record.userId !== user.id || record.sessionHash !== session(request) || record.expiresAt < new Date()) {
      throw new BadRequestException("The connection link expired or belongs to another session. Start again from V-House.");
    }
    const consumed = await this.db.deploymentOAuthState.deleteMany({ where: { stateHash: record.stateHash, sessionHash: record.sessionHash } });
    if (consumed.count !== 1) throw new ConflictException("This connection link has already been used.");
    const destination = new URL(record.returnPath, origin());
    if (request.query.error) {
      const code = request.query.error === "access_denied" ? "cancelled"
        : request.query.error === "invalid_scope" ? "oauth_invalid_scope"
        : request.query.error === "invalid_request" ? "oauth_invalid_request" : "oauth_provider_rejected";
      new Logger("DeploymentOAuth").warn({ provider, stage: "authorization", code });
      destination.searchParams.set("connection", code);
      return destination.href;
    }
    let stage = "token_exchange";
    try {
      const code = z.string().min(1).max(2048).parse(request.query.code);
      const tokens = await this.exchange(provider, new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: callback(provider), code_verifier: decryptSecret(record.encryptedVerifier) }));
      stage = "identity";
      let externalId: string, label: string;
      if (provider === "github") {
        const account = await this.http.github<{ id: number; login: string }>(tokens.access_token, "/user");
        externalId = String(account.id); label = account.login;
      } else {
        const url = provider === "railway" ? "https://backboard.railway.com/oauth/me" : "https://dash.cloudflare.com/oauth2/userinfo";
        const account = await this.http.request<{ sub: string; name?: string; email?: string }>(url, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
        externalId = account.sub; label = account.name || account.email || `${provider} account`;
      }
      if (!externalId || !label) throw new HostingError("provider_invalid_response");
      stage = "save_connection";
      const existing = await this.db.deploymentConnection.findUnique({ where: { userId_provider: { userId: user.id, provider } } });
      if (existing && existing.externalId !== externalId) throw new HostingError("different_account_connected");
      // Reconnecting must not race an in-flight token rotation or deployment submission.
      const active = await this.db.deploymentRun.count({ where: { target: { userId: user.id, ...(provider === "github" ? {} : { provider }) }, status: { in: ["queued", "submitting", "building"] } } });
      if (active) throw new HostingError("deployment_in_progress");
      const data = { externalId, label: label.slice(0, 100), encryptedTokens: encryptSecret(JSON.stringify(tokens)), expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null, refreshOwner: null, refreshUntil: null };
      await this.db.deploymentConnection.upsert({ where: { userId_provider: { userId: user.id, provider } }, create: { userId: user.id, provider, ...data }, update: { ...data, revision: { increment: 1 } } });
      destination.searchParams.set("connection", "connected");
    } catch (error) {
      new Logger("DeploymentOAuth").warn({ provider, stage, code: error instanceof HostingError ? error.code : "connection_failed" });
      destination.searchParams.set("connection", error instanceof HostingError ? error.code : "connection_failed");
    }
    return destination.href;
  }

  async token(userId: string, provider: ConnectionProvider): Promise<string> {
    for (let attempt = 0; attempt < 100; attempt++) {
      const row = await this.db.deploymentConnection.findUnique({ where: { userId_provider: { userId, provider } } });
      if (!row) throw new HostingError("reconnect_required");
      const tokens = tokensSchema.parse(JSON.parse(decryptSecret(row.encryptedTokens)));
      if (!row.expiresAt || row.expiresAt.getTime() > Date.now() + 60_000) return tokens.access_token;
      if (!tokens.refresh_token) throw new HostingError("reconnect_required");
      const owner = randomUUID();
      const now = new Date();
      const acquired = await this.db.deploymentConnection.updateMany({ where: { id: row.id, revision: row.revision, OR: [{ refreshUntil: null }, { refreshUntil: { lt: now } }] }, data: { refreshOwner: owner, refreshUntil: new Date(Date.now() + 60_000) } });
      if (!acquired.count) { await new Promise(resolve => setTimeout(resolve, 200)); continue; }
      try {
        const refreshed = await this.exchange(provider, new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token }));
        const updated = await this.db.deploymentConnection.updateMany({ where: { id: row.id, revision: row.revision, refreshOwner: owner }, data: {
          encryptedTokens: encryptSecret(JSON.stringify({ ...tokens, ...refreshed })), expiresAt: new Date(Date.now() + (refreshed.expires_in ?? 3600) * 1000), revision: { increment: 1 }, refreshOwner: null, refreshUntil: null,
        } });
        if (!updated.count) throw new HostingError("reconnect_required");
        return refreshed.access_token;
      } catch (error) {
        // A timed-out rotating refresh cannot safely be retried with the old token.
        await this.db.deploymentConnection.updateMany({ where: { id: row.id, refreshOwner: owner }, data: { encryptedTokens: encryptSecret(JSON.stringify({ access_token: "revoked" })), expiresAt: new Date(0), revision: { increment: 1 }, refreshOwner: null, refreshUntil: null } });
        throw error;
      }
    }
    throw new HostingError("connection_busy");
  }

  async disconnect(userId: string, provider: ConnectionProvider) {
    const active = await this.db.deploymentRun.count({ where: { target: { userId, ...(provider === "github" ? {} : { provider }) }, status: { in: ["queued", "submitting", "building"] } } });
    if (active) throw new ConflictException("Wait for active deployments to finish before disconnecting.");
    await this.db.deploymentConnection.deleteMany({ where: { userId, provider } });
    await this.db.deploymentOAuthState.deleteMany({ where: { userId, provider } });
    return { disconnected: true };
  }

  async installations(userId: string, page = 1) {
    const token = await this.token(userId, "github");
    const data = await this.http.github<{ installations: Array<{ id: number; account: { login: string } }>; total_count: number }>(token, `/user/installations?per_page=30&page=${page}`);
    return { items: data.installations.map(item => ({ id: item.id, name: item.account.login })), hasMore: page * 30 < data.total_count };
  }

  async repositories(userId: string, installationId: number, page = 1) {
    const token = await this.token(userId, "github");
    const data = await this.http.github<{ repositories: Array<{ id: number; full_name: string; name: string; owner: { id: number; login: string }; default_branch: string; private: boolean }>; total_count: number }>(token, `/user/installations/${installationId}/repositories?per_page=30&page=${page}`);
    return { items: data.repositories.map(item => ({ id: item.id, fullName: item.full_name, name: item.name, owner: item.owner.login, ownerId: item.owner.id, defaultBranch: item.default_branch, private: item.private, installationId } satisfies Repository)), hasMore: page * 30 < data.total_count };
  }

  async repository(userId: string, fullName: string): Promise<Repository> {
    const token = await this.token(userId, "github");
    const item = await this.http.github<{ id: number; full_name: string; name: string; owner: { id: number; login: string }; default_branch: string; private: boolean }>(token, `/repos/${fullName.split("/").map(id).join("/")}`);
    if (item.full_name.toLowerCase() !== fullName.toLowerCase()) throw new NotFoundException("Repository is not available.");
    return { id: item.id, fullName: item.full_name, name: item.name, owner: item.owner.login, ownerId: item.owner.id, defaultBranch: item.default_branch, private: item.private, installationId: 0 };
  }

  async branches(userId: string, repository: string, page = 1) {
    const token = await this.token(userId, "github");
    const data = await this.http.github<Array<{ name: string }>>(token, `/repos/${repository.split("/").map(id).join("/")}/branches?per_page=30&page=${page}`);
    return { items: data.map(item => item.name), hasMore: data.length === 30 };
  }
}
