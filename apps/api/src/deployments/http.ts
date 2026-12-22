import { Injectable } from "@nestjs/common";

export class HostingError extends Error {
  constructor(readonly code: string, readonly retryAfter = 0) { super(code); }
}

// No provider response bodies enter exceptions/logs: they may echo credentials or build variables.
@Injectable()
export class HostingHttp {
  // This public probe is limited to an exact Cloudflare Workers URL shape and
  // never sends hosting credentials to the deployed application.
  async verifyWorker(origin: string, requestId: string) {
    if (!/^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/.test(origin)) {
      throw new HostingError("invalid_provider_url");
    }
    for (const path of ["/.well-known/vhouse-deployment.json", "/"]) {
      let response: Response;
      try { response = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(15_000) }); }
      catch { throw new HostingError("provider_unreachable"); }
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
            if ((size += value.length) > 1024) throw new Error("response too large");
            chunks.push(value);
          }
          if (JSON.parse(Buffer.concat(chunks).toString()).requestId !== requestId) throw new Error("marker mismatch");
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
    try { response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(15_000) }); }
    catch { throw new HostingError("provider_unreachable"); }
    if (!response.ok) {
      const code = response.status === 401 ? "reconnect_required" : response.status === 403 ? "provider_permission_required"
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
    const result = await this.request<{ data?: T; errors?: unknown[] }>("https://backboard.railway.com/graphql/v2", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }),
    });
    if (result.errors?.length || !result.data) throw new HostingError("railway_operation_failed");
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
