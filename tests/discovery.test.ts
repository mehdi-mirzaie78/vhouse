import { completedSteps } from "../apps/web/lib/product-funnels";
import { test } from "node:test";
import assert from "node:assert/strict";
import { discoveryOrder, shareUrl } from "../apps/web/lib/discovery";
import { entries } from "../apps/web/lib/collections";
import type { Project } from "../apps/web/lib/types";

function project(slug: string, votes: number, day: number, category: Project["category"] = "other"): Project {
  return { slug, name: slug, tagline: "A project", category, createdAt: new Date(2026, 0, day).toISOString(),
    stage: "live", tags: [], images: [], maker: { name: "Builder", handle: "builder", bio: "" },
    description: "", art: "code", voted: false, website: "", votes };
}

test("discovery prioritizes unseen projects, includes a recent launch and does not lose items", () => {
  const projects = [project("popular", 50, 1), project("second", 40, 2), project("third", 20, 3),
    project("new", 1, 4), project("seen", 100, 5)];
  const order = discoveryOrder(projects, ["seen"], []);
  assert.deepEqual(order.map(p => p.slug), ["popular", "second", "new", "third", "seen"]);
  assert.equal(projects[0].slug, "popular");
  assert.deepEqual(discoveryOrder([], [], []), []);
  assert.equal(discoveryOrder([projects[0], projects[0]], [], []).length, 1);
});

test("saved categories influence discovery without moving seen projects to the front", () => {
  const projects = [project("saved", 20, 1, "ai"), project("new", 2, 2, "ai"), project("other", 15, 3)];
  assert.equal(discoveryOrder(projects, ["saved"], ["saved"])[0].slug, "new");
});

test("shared links use a localized canonical project path, no referrer query, and campaign attribution", () => {
  const url = new URL(shareUrl("https://vhouse.org", "demo", "en", "telegram", "explore"));
  assert.equal(url.pathname, "/en/projects/demo");
  assert.equal(url.searchParams.get("utm_source"), "telegram");
  assert.equal(url.searchParams.get("utm_content"), "explore_demo");
  assert.equal(new URL(shareUrl(url.origin, "test", "fa", "x", "detail")).pathname, "/projects/test");
});

test("collections select relevant public records", () => {
  const projects = [project("ai-helper", 1, 1, "ai"), project("email", 2, 2)];
  assert.deepEqual(entries("/projects/ai", projects, [], []).map(item => item.name), ["ai-helper"]);
  assert.equal(entries("/projects/mobile", projects, [], []).length, 0);
  assert.equal(entries("/builders/frontend", [], [], [{name:"A", handle:"a", bio:"React developer"}])[0].href, "/builders/a");
});

test("funnels require ordered actions and only count Explore interactions on that surface", () => {
  assert.equal(completedSteps("discovery", [
    { event: "explore_open" }, { event: "explore_three" }, { event: "project_save", surface: "card" }, { event: "project_view" },
  ]), 2);
  assert.equal(completedSteps("acquisition", [
    { event: "session_start" }, { event: "project_view" }, { event: "project_share" }, { event: "sign_up" },
  ]), 4);
  assert.equal(completedSteps("publication", [
    { event: "session_start" }, { event: "project_submit_start" }, { event: "project_publish" },
  ]), 2);
});
