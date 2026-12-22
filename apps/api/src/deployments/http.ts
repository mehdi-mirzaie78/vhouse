import { Agent, request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { Injectable } from "@nestjs/common";

export class HostingError extends Error {
  constructor(readonly code: string, readonly retryAfter = 0) { super(code); }
}

// No provider response bodies enter exceptions/logs: they may echo credentials or build variables.
@Injectable()
export class HostingHttp {
  private proxyAgent?: Agent;
  onModuleDestroy() { this.proxyAgent?.destroy(); }
  private async send(url: string, init: RequestInit): Promise<Response> {
    const proxy = process.env.DEPLOY_HTTPS_PROXY;
    if (!proxy) return fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(15_000) });
    // Node 24 supports CONNECT proxies per agent, keeping provider credentials on TLS.
    const agentOptions = { keepAlive: true, proxyEnv: { HTTPS_PROXY: proxy } };
    this.proxyAgent ??= new Agent(agentOptions);
    const outgoing = new Request(url, init);
    const body = outgoing.body ? Buffer.from(await outgoing.arrayBuffer()) : undefined;
    return new Promise((resolve, reject) => {
      const req = httpsRequest(url, { method: outgoing.method, headers: Object.fromEntries(outgoing.headers), agent: this.proxyAgent, signal: AbortSignal.timeout(15_000) }, res => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(res.headers)) {
          if (Array.isArray(value)) value.forEach(item => headers.append(name, item));
          else if (value !== undefined) headers.set(name, value);
        }
        resolve(new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, { status: res.statusCode ?? 502, headers }));
      });
      req.on("error", reject);
      req.end(body);
    });
  }
  // A fixed origin shape and path keep the public check separate from credentialed API calls.
  async verifyWorker(origin: string, requestId: string) {
    if (!/^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/.test(origin))
      throw new HostingError("invalid_provider_url");
    for (const path of ["/.well-known/vhouse-deployment.json", "/"]) {
      const response = await this.send(origin + path, { method: "GET" }).catch(() => { throw new HostingError("provider_unreachable"); });
      try {
        if (response.status !== 200) throw new HostingError("worker_verification_failed");
        if (path === "/") continue;
        const reader = response.body?.getReader();
        if (!reader) throw new HostingError("worker_verification_failed");
        try {
          const chunks: Uint8Array[] = [];
          let size = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if ((size += value.length) > 1024) throw new Error();
            chunks.push(value);
          }
          if (JSON.parse(Buffer.concat(chunks).toString()).requestId !== requestId) throw new Error();
        } catch { throw new HostingError("worker_verification_failed"); }
        finally { reader.releaseLock(); }
      } finally { await response.body?.cancel().catch(() => undefined); }
    }
  }

  async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port || !["api.cloudflare.com", "dash.cloudflare.com", "backboard.railway.com", "api.github.com", "github.com"].includes(parsed.hostname)) {
      throw new HostingError("invalid_provider_url");
    }
    let response: Response;
    try { response = await this.send(url, init); }
    catch { throw new HostingError("provider_unreachable"); }
    if (!response.ok) {
      // HTML 403 responses come from an edge/network block, not OAuth resource consent.
      const edgeBlocked = response.status === 403 && (response.headers.get("content-type") ?? "").toLowerCase().includes("text/html");
      const code = edgeBlocked ? "provider_network_blocked" : response.status === 401 ? "reconnect_required" : response.status === 403 ? "provider_permission_required"
        : response.status === 429 ? "provider_rate_limited" : response.status === 404 ? "provider_resource_missing" : "provider_request_failed";
      const header = response.headers.get("retry-after");
      const delay = header && /^\d+$/.test(header) ? Number(header) : 0;
      await response.body?.cancel();
      throw new HostingError(code, Math.min(3600, delay));
    }
    // Bound provider data (including build logs), rather than buffering an unbounded response.
    const reader = response.body?.getReader();
    if (!reader) throw new HostingError("provider_invalid_response");
    let size = 0;
    const chunks: Uint8Array[] = [];
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2_000_000) { await reader.cancel(); throw new HostingError("provider_response_too_large"); }
        chunks.push(value);
      }
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
    } catch (error) {
      if (error instanceof HostingError) throw error;
      throw new HostingError("provider_invalid_response");
    }
  }

  async railway<T>(token: string, query: string, variables: object = {}) {
    const result = await this.request<{ data?: T; errors?: Array<{ message?: string; extensions?: { code?: unknown } }> }>("https://backboard.railway.com/graphql/v2", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }),
    });
    const details = result.errors?.map(error => `${String(error.extensions?.code ?? "")} ${error.message ?? ""}`.toLowerCase()).join(" ") ?? "";
    if (details.includes("does not have access to the repo")) throw new HostingError("railway_repository_access_required");
    if (/forbidden|permission|not authorized|unauthorized|access denied/.test(details)) throw new HostingError("provider_permission_required");
    if (/rate.?limit|too many requests/.test(details)) throw new HostingError("provider_rate_limited");
    if (/resource[_\s-]?limit[_\s-]?exceeded|provision limit|provision more resources|service.?limit|maximum.*services|service quota|trial quota/.test(details)) {
      throw new HostingError("railway_service_limit_reached");
    }
    if (/invalid.*service|service.*invalid|name.*length|too long/.test(details)) throw new HostingError("railway_service_validation_failed");
    if (result.errors?.length || !result.data) {
      // Keep GraphQL details out of persisted run errors because they may echo
      // repository or variable values, but retain the root operation for safe diagnosis.
      const field = query.match(/\b(?:query|mutation)\b(?:\s+\w+)?(?:\s*\([^)]*\))?\s*\{\s*([A-Za-z_][A-Za-z0-9_]*)/i)?.[1];
      const operation = field?.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
      throw new HostingError(operation ? `railway_${operation}_failed` : "railway_operation_failed");
    }
    return result.data;
  }

  async cloudflare<T>(token: string, path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
    const result = await this.request<{ success: boolean; result: T }>(`https://api.cloudflare.com/client/v4${path}`, { ...init, headers });
    if (!result.success || result.result == null) throw new HostingError("cloudflare_operation_failed");
    return result.result;
  }

  github<T>(token: string, path: string) {
    return this.request<T>(`https://api.github.com${path}`, { headers: {
      Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "vhouse-deployments",
    } });
  }
}
