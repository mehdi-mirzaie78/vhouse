import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const maxBytes = 512 * 1024;
const freshMs = 30 * 86_400_000;
const missMs = 86_400_000;

/** Hosts whose icon would describe the platform rather than the product. */
const sharedHosts = new Set([
  "github.com", "gitlab.com", "huggingface.co", "openrouter.ai", "npmjs.com", "pypi.org", "marketplace.visualstudio.com",
  "chromewebstore.google.com", "apps.apple.com", "play.google.com", "arxiv.org",
  // Imported links that redirect through another directory carry that directory's icon.
  "theresanaiforthat.com",
]);

export interface Logo { body: Buffer; type: string }

/** Only raster formats are accepted, judged by their bytes and never by the upstream header. */
export function imageType(body: Buffer): string | null {
  if (body.length < 12) return null;
  if (body.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (body.readUInt32BE(0) === 0x00000100) return "image/x-icon";
  if (body[0] === 0xff && body[1] === 0xd8) return "image/jpeg";
  if (body.toString("latin1", 0, 3) === "GIF") return "image/gif";
  if (body.toString("latin1", 0, 4) === "RIFF" && body.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export function logoHost(website: string): string | null {
  try {
    const host = new URL(website).hostname.toLowerCase().replace(/^www\./, "");
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) && !sharedHosts.has(host) ? host : null;
  } catch {
    return null;
  }
}

const pending = new Map<string, Promise<Logo | null>>();

/**
 * Site icons are fetched by the API from one fixed icon service and cached on
 * disk, so visitors' browsers never contact a third party while browsing.
 */
export function siteLogo(host: string, fetcher: typeof fetch = fetch): Promise<Logo | null> {
  const running = pending.get(host);
  if (running) return running;
  const job = load(host, fetcher).finally(() => pending.delete(host));
  pending.set(host, job);
  return job;
}

async function load(host: string, fetcher: typeof fetch): Promise<Logo | null> {
  const directory = process.env.LOGO_CACHE_DIR || join(tmpdir(), "vhouse-logos");
  const file = join(directory, createHash("sha256").update(host).digest("hex"));
  let cached: Buffer | null = null;
  try {
    const info = await stat(file);
    cached = await readFile(file);
    if (Date.now() - info.mtimeMs < (cached.length ? freshMs : missMs)) return asLogo(cached);
  } catch {
    // Not cached yet.
  }
  let body: Buffer = Buffer.alloc(0);
  try {
    const response = await fetcher(`https://icons.duckduckgo.com/ip3/${host}.ico`, { signal: AbortSignal.timeout(8_000) });
    if (response.ok) {
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length <= maxBytes && imageType(bytes)) body = bytes;
    } else if (response.status !== 404) {
      return cached ? asLogo(cached) : null;
    }
  } catch {
    // A network failure is not proof that the icon is missing, so it is not cached.
    return cached ? asLogo(cached) : null;
  }
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(file, body);
  } catch {
    // A read-only disk only costs the cache.
  }
  return asLogo(body);
}

function asLogo(body: Buffer): Logo | null {
  const type = imageType(body);
  return type ? { body, type } : null;
}
