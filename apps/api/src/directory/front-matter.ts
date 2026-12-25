/**
 * Reads the small YAML subset used by the best-of-ai catalog: scalars, inline
 * arrays, block lists of scalars and (for data files) lists of flat maps.
 * Anything else is ignored rather than guessed at.
 */
export type FrontMatterValue = string | number | boolean | null | Array<string | number | boolean | null>;
export type FrontMatter = Record<string, FrontMatterValue>;

function splitInline(value: string): string[] {
  const parts: string[] = [];
  let quote = "";
  let current = "";
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quote) {
      current += char;
      if (quote === '"' && char === "\\") current += value[++index] ?? "";
      else if (char === quote) {
        if (quote === "'" && value[index + 1] === "'") current += value[++index];
        else quote = "";
      }
    } else if (char === "," ) {
      parts.push(current);
      current = "";
    } else {
      if ((char === "'" || char === '"') && !current.trim()) quote = char;
      current += char;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

function scalar(raw: string): string | number | boolean | null {
  const value = raw.trim();
  if (value.startsWith("'")) {
    const end = value.lastIndexOf("'");
    return value.slice(1, end > 0 ? end : undefined).replaceAll("''", "'");
  }
  if (value.startsWith('"')) {
    const text = value.slice(0, value.lastIndexOf('"') + 1);
    try {
      return JSON.parse(text) as string;
    } catch {
      return text.slice(1, -1);
    }
  }
  const plain = value.replace(/\s+#.*$/, "");
  if (plain === "" || plain === "~" || plain === "null") return null;
  if (plain === "true") return true;
  if (plain === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(plain)) return Number(plain);
  return plain;
}

function parseValue(raw: string): FrontMatterValue {
  const value = raw.trim();
  if (value.startsWith("[") && value.endsWith("]")) return splitInline(value.slice(1, -1)).map(scalar);
  return scalar(value);
}

export function parseMapping(text: string): FrontMatter {
  const result: FrontMatter = {};
  let listKey: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && listKey) {
      const current = result[listKey];
      const list = Array.isArray(current) ? current : [];
      list.push(scalar(item[1]));
      result[listKey] = list;
      continue;
    }
    const pair = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/.exec(line);
    if (!pair) continue;
    listKey = pair[2]?.trim() ? null : pair[1];
    result[pair[1]] = pair[2]?.trim() ? parseValue(pair[2]) : null;
  }
  return result;
}

export function parseFrontMatter(source: string): { data: FrontMatter; body: string } {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(source);
  if (!match) return { data: {}, body: source.trim() };
  return { data: parseMapping(match[1]), body: match[2].trim() };
}

/** Parses a top-level YAML list of flat maps, such as data/leaderboard.yaml. */
export function parseMapList(source: string): FrontMatter[] {
  return source
    .split(/^-(?=\s)/m)
    .slice(1)
    .map((block) => parseMapping(block.split(/\r?\n/).map((line) => line.trim()).join("\n")))
    .filter((row) => Object.keys(row).length > 0);
}
