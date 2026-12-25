import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";

const block = 512;
const maxEntryBytes = 2 * 1024 * 1024;
const maxTotalBytes = 400 * 1024 * 1024;

function text(buffer: Buffer, start: number, length: number) {
  const slice = buffer.subarray(start, start + length);
  const end = slice.indexOf(0);
  return slice.subarray(0, end === -1 ? length : end).toString("utf8");
}

function paxPath(body: string): string | null {
  // PAX records look like "<length> path=<value>\n".
  return /(?:^|\n)\d+ path=([^\n]*)\n/.exec(body)?.[1] ?? null;
}

/**
 * Streams a .tar.gz and yields the text of entries accepted by `keep`. Paths
 * are relative to the archive root folder. Nothing is written to disk, so
 * entry names can never escape a directory.
 */
export async function* readTarball(
  stream: Readable,
  keep: (path: string) => boolean,
): AsyncGenerator<{ path: string; text: string }> {
  const gunzip = createGunzip();
  stream.on("error", (error) => gunzip.destroy(error));
  let pending: Buffer = Buffer.alloc(0);
  let total = 0;
  let current: { path: string; size: number; padded: number; type: string; wanted: boolean } | null = null;
  let chunks: Buffer[] = [];
  let read = 0;
  let longName: string | null = null;

  for await (const chunk of stream.pipe(gunzip) as AsyncIterable<Buffer>) {
    total += chunk.length;
    if (total > maxTotalBytes) throw new Error("The catalog archive is larger than expected.");
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    for (;;) {
      if (!current) {
        if (pending.length < block) break;
        const header = pending.subarray(0, block);
        pending = pending.subarray(block);
        if (header[0] === 0) continue;
        const size = Number.parseInt(text(header, 124, 12).trim() || "0", 8);
        if (!Number.isFinite(size) || size < 0) throw new Error("The catalog archive is damaged.");
        const type = String.fromCharCode(header[156]);
        const prefix = text(header, 345, 155);
        const name = text(header, 0, 100);
        const full: string = longName ?? (prefix ? `${prefix}/${name}` : name);
        const isMeta = type === "x" || type === "g" || type === "L";
        if (!isMeta) longName = null;
        const path = full.split("/").slice(1).join("/");
        const isFile = type === "0" || type === "\0";
        current = {
          path, size, type,
          padded: Math.ceil(size / block) * block,
          wanted: (isMeta || (isFile && keep(path))) && size <= maxEntryBytes,
        };
        chunks = [];
        read = 0;
      }
      const take = Math.min(pending.length, current.padded - read);
      if (take > 0) {
        if (current.wanted) chunks.push(pending.subarray(0, take));
        pending = pending.subarray(take);
        read += take;
      }
      if (read < current.padded) break;
      const done = current;
      current = null;
      if (!done.wanted) continue;
      const body = Buffer.concat(chunks).subarray(0, done.size).toString("utf8");
      if (done.type === "x") longName = paxPath(body) ?? longName;
      else if (done.type === "L") longName = body.replace(/\0+$/, "");
      else if (done.type !== "g") yield { path: done.path, text: body };
    }
  }
  if (current) throw new Error("The catalog archive ended early.");
}
