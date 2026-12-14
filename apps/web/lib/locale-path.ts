import type { Locale } from "./locale";

export function stripLocale(path: string) {
  return path.replace(/^\/en(?=\/|[?#]|$)/, "") || "/";
}

/** Localize page URLs while leaving API endpoints, files and external URLs alone. */
export function localePath(path: string, locale: Locale): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const plain = stripLocale(path);
  const pathname = plain.split(/[?#]/)[0];
  if (/^\/(api|_next|admin|\.well-known)(\/|$)/.test(pathname) || /\.[^/]+$/.test(pathname)) return path;
  if (locale === "fa") return plain.startsWith("/") ? plain : `/${plain}`;
  return `/en${plain === "/" ? "" : plain.startsWith("/") ? plain : `/${plain}`}`;
}
