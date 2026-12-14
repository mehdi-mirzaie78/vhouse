export const PINNED_RESOURCES_STORAGE_KEY = "vhouse.admin.pinnedResources";
export const OPEN_SECTIONS_STORAGE_KEY = "vhouse.admin.openSections";
export const SIDER_WIDTH_STORAGE_KEY = "vhouse.admin.siderWidth";
export const SIDER_COLLAPSED_STORAGE_KEY = "vhouse.admin.siderCollapsed";

export const MIN_SIDER_WIDTH = 228;
export const MAX_SIDER_WIDTH = 340;
export const DEFAULT_SIDER_WIDTH = 264;

export function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors.
  }
}

export function clampSiderWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_SIDER_WIDTH;
  return Math.min(MAX_SIDER_WIDTH, Math.max(MIN_SIDER_WIDTH, Math.round(width)));
}

export function parseStoredSiderWidth(raw: string | null): number {
  if (!raw) return DEFAULT_SIDER_WIDTH;
  return clampSiderWidth(Number(raw));
}

export function parsePinnedResources(raw: string | null, validIds: readonly string[]): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const allowed = new Set(validIds);
    return parsed.filter((id): id is string => typeof id === "string" && allowed.has(id));
  } catch {
    return [];
  }
}

export function togglePinnedResource(current: readonly string[], id: string): string[] {
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

export function parseOpenSections(
  raw: string | null,
  validSections: readonly string[],
): string[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const allowed = new Set(validSections);
    return parsed.filter((item): item is string => typeof item === "string" && allowed.has(item));
  } catch {
    return null;
  }
}

export function toggleOpenSection(current: readonly string[], key: string): string[] {
  return current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
}

export function ensureOpenSection(current: readonly string[], key: string): string[] {
  return current.includes(key) ? [...current] : [...current, key];
}
