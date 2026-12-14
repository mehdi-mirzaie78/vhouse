import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { localePath, stripLocale } from "../apps/web/lib/locale-path";
import { proxy } from "../apps/web/proxy";

test("page navigation keeps English across nested routes, queries and fragments", () => {
  for (const path of ["/", "/projects/hello", "/community?tab=help#post-1", "/login?next=%2Fprojects"]) {
    const english = localePath(path, "en");
    assert.ok(english === "/en" || english.startsWith("/en/"));
    assert.equal(localePath(english, "en"), english);
    assert.equal(localePath(english, "fa"), path);
  }
  assert.equal(stripLocale("/enough"), "/enough");
});

test("assets, API and external URLs keep their original destinations", () => {
  for (const path of ["/api/auth/login", "/admin/", "/pwa/icon.png", "https://example.com", "//example.com", "#comments", "/.well-known/oauth-authorization-server"]) {
    assert.equal(localePath(path, "en"), path);
  }
});

test("URL overrides stale cookies and untrusted locale headers", () => {
  for (const [path, language] of [["/projects", "fa"], ["/en/projects", "en"], ["/en", "en"]]) {
    const response = proxy(new NextRequest(`https://vhouse.org${path}?q=hello`, {
      headers: { cookie: "vhouse-locale=en", "x-vhouse-locale": "en" },
    }));
    assert.equal(response.headers.get("x-middleware-request-x-vhouse-locale"), language);
    if (language === "en") {
      assert.equal(response.headers.get("x-middleware-rewrite"), `https://vhouse.org${stripLocale(path)}?q=hello`);
    } else assert.equal(response.headers.get("x-middleware-rewrite"), null);
  }
});
