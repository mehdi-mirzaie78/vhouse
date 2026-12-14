import { NextResponse, type NextRequest } from "next/server";
import { stripLocale } from "./lib/locale-path";

export function proxy(request: NextRequest) {
  const english = /^\/en(?:\/|$)/.test(request.nextUrl.pathname);
  const headers = new Headers(request.headers);
  // Always overwrite the header: the URL, rather than a cookie, selects the language.
  headers.set("x-vhouse-locale", english ? "en" : "fa");
  if (!english) return NextResponse.next({ request: { headers } });
  // Use the original origin; NextURL normalizes loopback hosts to localhost.
  const url = new URL(request.url);
  url.pathname = stripLocale(url.pathname);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = {
  matcher: ["/((?!api/|_next/|admin/|\\.well-known/|.*\\.[^/]+$).*)"],
};
