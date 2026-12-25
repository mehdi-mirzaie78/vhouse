import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { startTestApp } from "./test-app";
import { Database } from "../src/database";
import { registerAccount, verificationMailbox } from "./auth-helpers";
import { importToolPage, importToolsSnapshot, parseToolsSnapshot } from "../src/tools-import";
import { runToolsSync, type TaaftQuota, type TaaftSyncClient } from "../src/tools-sync";
import type { TaaftFeature, TaaftFeaturePage, TaaftToolDetail, TaaftToolListItem } from "../src/tools-snapshot";

const member = { email: "directory@example.com", password: "example-passphrase", name: "عضو فهرست", handle: "directory-member" };
const editor = { email: "directory-editor@example.com", password: "example-passphrase", name: "ویرایشگر فهرست", handle: "directory-editor" };

const featureWriting = {
  slug: "writing",
  sourceId: 25,
  name: "Writing",
  toolsCount: 2,
  modelsCount: 4,
  canonicalUrl: "https://theresanaiforthat.com/feature/writing/",
  url: "https://theresanaiforthat.com/feature/writing/",
};

const featureVideo = {
  slug: "videogen",
  sourceId: 30,
  name: "Video Generation",
  toolsCount: 1,
  modelsCount: 2,
  canonicalUrl: "https://theresanaiforthat.com/feature/videogen/",
  url: "https://theresanaiforthat.com/feature/videogen/",
};

function snapshotTool(index: number, overrides: Record<string, unknown> = {}) {
  const names = ["Copy Genius", "Story Forge", "Clip Maker"];
  const features = [["writing"], ["writing", "videogen"], ["videogen"]];
  return {
    source: "taaft",
    sourceId: String(1000 + index),
    slug: names[index].toLowerCase().replace(/\s+/g, "-"),
    name: names[index],
    tagline: `Tagline for ${names[index]}`,
    summary: `Summary for ${names[index]}`,
    description: `A useful writing and video tool named ${names[index]}.`,
    website: `https://tool-${index}.example.test/`,
    sourceUrl: `https://theresanaiforthat.com/ai/${names[index].toLowerCase().replace(/\s+/g, "-")}/`,
    sourceRefUrl: `https://theresanaiforthat.com/ai/${names[index].toLowerCase().replace(/\s+/g, "-")}/?ref=mcp`,
    websiteUrl: `https://tool-${index}.example.test/`,
    domain: `tool-${index}.example.test`,
    company: index === 0 ? "Copy Co" : null,
    companySlug: null,
    companyCountry: null,
    task: index === 2 ? "Video Generation" : "Writing",
    taskSlug: index === 2 ? "video-generation" : "writing",
    pricingModel: index === 0 ? "Freemium" : index === 1 ? "Paid" : "Open Source",
    pricing: index === 2 ? "open_source" : index === 1 ? "paid" : "freemium",
    category: index === 2 ? "videogen" : "writing",
    rating: index === 0 ? 4.8 : index === 1 ? 4.1 : null,
    ratingCount: index === 0 ? 120 : index === 1 ? 12 : 0,
    deal: null,
    sourceRank: index + 1,
    features: features[index],
    sourceTags: index === 0 ? ["copywriting"] : [],
    hasApi: index === 0,
    openSource: index === 2,
    agentic: index === 0,
    mcp: index === 2,
    local: false,
    noSignup: index === 0,
    featured: index === 0,
    sota: index === 1,
    pricingStartingPrice: index === 1 ? 19 : null,
    pricingBillingFrequency: "monthly",
    pricingPriceStr: null,
    releaseVersion: null,
    versionReleasedAt: null,
    launchDate: null,
    country: null,
    availability: null,
    language: null,
    sourceUpdatedAt: null,
    platforms: index === 0 ? { web: "https://tool-0.example.test/" } : {},
    taskPath: index === 2 ? ["video"] : ["writing"],
    ...overrides,
  };
}

const snapshot = parseToolsSnapshot({
  version: 1,
  source: "taaft",
  fetchedAt: "2026-12-24T10:00:00.000Z",
  attribution: {
    name: "There's An AI For That",
    url: "https://theresanaiforthat.com/",
    mcpUrl: "https://theresanaiforthat.com/mcp/",
  },
  features: [
    { ...featureWriting, sourceOffset: 1, sourceComplete: false },
    { ...featureVideo, sourceOffset: 1, sourceComplete: true },
  ],
  tools: [snapshotTool(0), snapshotTool(1), snapshotTool(2)],
});

const fakeQuota: TaaftQuota = {
  minute: { limit: 30, used: 0, resets_at: "2026-12-24T12:00:00.000Z" },
  day: { limit: 100, used: 0, resets_at: "2026-12-25T00:00:00.000Z" },
};

function fakeClient(overrides: Partial<TaaftSyncClient> = {}): TaaftSyncClient {
  const features: TaaftFeature[] = [
    { id: 25, name: "Writing", slug: "writing", tools_count: 2, models_count: 4, canonical_url: featureWriting.canonicalUrl, url: featureWriting.url },
    { id: 30, name: "Video Generation", slug: "videogen", tools_count: 1, models_count: 2, canonical_url: featureVideo.canonicalUrl, url: featureVideo.url },
  ];
  const listing: TaaftToolListItem[] = [
    {
      ai_id: 2001, name: "Sync Writer", slug: "sync-writer", tagline: "Writes clear copy",
      short_description: "A synced writing assistant", pricing_model: "freemium", rating: 4.4,
      company: "Sync Co", task: "Writing", canonical_url: "https://theresanaiforthat.com/ai/sync-writer/",
      website_url: "https://sync-writer.example.test/",
    },
    {
      ai_id: 2002, name: "Sync Clip", slug: "sync-clip", tagline: "Generates short videos",
      short_description: "A synced video generator", pricing_model: "paid", rating: 4.9,
      task: "Video Generation",
    },
  ];
  return {
    quota: async () => ({ minute: { ...fakeQuota.minute }, day: { ...fakeQuota.day } }),
    features: async () => features,
    featureTools: async (feature, offset, limit): Promise<TaaftFeaturePage> => {
      if (feature === "writing") {
        return { offset, limit, total: 2, tools: listing, has_more: false, next_offset: null };
      }
      return { offset, limit, total: 2, tools: listing, has_more: offset === 0, next_offset: offset === 0 ? 1 : null };
    },
    tool: async (slug) => {
      const detail: TaaftToolDetail = {
        ...listing[0],
        slug,
        description: "Rich detail description for Sync Writer.",
        has_api: true,
        mcp: true,
        features: ["writing"],
        tags: ["copywriting"],
      };
      return detail;
    },
    ...overrides,
  };
}

test("tools directory supports snapshots, facets, saves, compare, alternatives, and resumable sync", { timeout: 180000 }, async (t) => {
  process.env.COOKIE_SECURE = "false";
  const { app, base } = await startTestApp(t);
  const mailbox = verificationMailbox(t);
  function request(path: string, method = "GET", body?: object, session?: string) {
    const headers = new Headers();
    if (session) headers.set("Cookie", session);
    if (body) headers.set("Content-Type", "application/json");
    return fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  }
  const post = (path: string, body: object) => request(path, "POST", body);
  const memberCookie = await registerAccount(mailbox, post, member);
  const editorCookie = await registerAccount(mailbox, post, editor);
  const database = app.get(Database);
  const adminRole = await database.role.findUniqueOrThrow({ where: { key: "admin" } });
  const { id: editorId } = await database.user.findUniqueOrThrow({ where: { handle: editor.handle } });
  await database.userRole.create({ data: { userId: editorId, roleId: adminRole.id } });

  // Explicit snapshot import: creates features, tools and links, and is idempotent.
  const firstImport = await importToolsSnapshot(database, snapshot);
  assert.deepEqual(firstImport, { features: 2, tools: 3, created: 3, updated: 0, links: 4 });
  const secondImport = await importToolsSnapshot(database, snapshot);
  assert.equal(secondImport.created, 0);
  assert.equal(secondImport.updated, 3);
  assert.equal(secondImport.links, 0);
  assert.equal(await database.toolFeatureLink.count(), 4);
  assert.equal(await database.toolFeature.count(), 2);

  const copy = await database.tool.findUniqueOrThrow({ where: { slug: "copy-genius" } });
  assert.equal(copy.status, "approved");
  assert.equal(copy.submitterId, null);
  assert.equal(copy.category, "writing");
  assert.equal(copy.pricing, "freemium");
  assert.equal(copy.source, "taaft");
  assert.equal(await database.tool.count(), 3);

  // Community moderation fields survive a snapshot refresh.
  await database.tool.update({
    where: { id: copy.id },
    data: { worksFromIran: "yes", iranPayment: "yes", persianSupport: "yes", voteCount: 4, viewCount: 9, detailFetchedAt: new Date("2026-12-24T11:00:00Z") },
  });
  await importToolsSnapshot(database, snapshot);
  const preserved = await database.tool.findUniqueOrThrow({ where: { id: copy.id } });
  assert.equal(preserved.worksFromIran, "yes");
  assert.equal(preserved.voteCount, 4);
  assert.equal(preserved.viewCount, 9);
  assert.ok(preserved.detailFetchedAt);

  // Public list supports Persian-normalized search, feature/category/flag filters, sorting and facets.
  const list = await (await request("/tools?limit=2&sort=rating&feature=writing")).json();
  assert.equal(list.meta.total, 2);
  assert.equal(list.meta.pages, 1);
  assert.equal(list.meta.hasMore, false);
  assert.deepEqual(list.items.map((item: { slug: string }) => item.slug), ["copy-genius", "story-forge"]);
  assert.ok(list.items[0].rating > list.items[1].rating);
  assert.deepEqual(list.items[0].features.map((feature: { slug: string }) => feature.slug), ["writing"]);
  assert.ok(list.facets.features.some((feature: { value: string; count: number }) => feature.value === "writing" && feature.count === 2));
  assert.ok(list.facets.pricing.some((pricing: { value: string }) => pricing.value === "freemium"));
  assert.equal((await request("/tools?pricing=paid")).status, 200);
  const paid = await (await request("/tools?pricing=paid")).json();
  assert.deepEqual(paid.items.map((item: { slug: string }) => item.slug), ["story-forge"]);
  const flagged = await (await request("/tools?flag=mcp")).json();
  assert.deepEqual(flagged.items.map((item: { slug: string }) => item.slug), ["clip-maker"]);

  // Persian search text is normalized (Arabic yeh/kaf, ZWNJ and digits).
  const persianTool = await database.tool.create({
    data: {
      slug: "persian-writer",
      name: "نویسندهٔ فارسی",
      tagline: "متن‌های فارسی روان می‌نویسد",
      description: "ابزار آزمایشی نوشتن متن فارسی برای جستجوی فارسی.",
      website: "https://persian-writer.example.test/",
      category: "writing",
      tags: [],
      pricing: "free",
      status: "approved",
      searchText: "نویسنده فارسی متن های فارسی روان می نویسد",
    },
  });
  const persianSearch = await (await request(`/tools?q=${encodeURIComponent("نويسنده فارسي")}`)).json();
  assert.deepEqual(persianSearch.items.map((item: { slug: string }) => item.slug), [persianTool.slug]);

  // Detail view records views and includes alternatives with shared features and usedBy metadata.
  await database.project.create({
    data: {
      slug: "copy-project",
      name: "پروژهٔ کپی",
      tagline: "پروژه‌ای که با Copy Genius ساخته شده",
      description: "پروژهٔ آزمایشی برای شمارش استفاده از ابزار فهرست.",
      category: "dev",
      stage: "building",
      website: "",
      tags: [],
      art: "workspace",
      makerId: (await database.user.findUniqueOrThrow({ where: { handle: member.handle } })).id,
      aiStack: [{ id: "harness/copy-genius", name: "Copy Genius", kind: "harness" }],
    },
  });
  await database.tool.update({ where: { slug: "copy-genius" }, data: { catalogId: "harness/copy-genius" } });
  const detail = await (await request("/tools/copy-genius")).json();
  assert.equal(detail.slug, "copy-genius");
  assert.equal(detail.usedBy, 1);
  assert.equal(detail.projects.length, 1);
  assert.ok(detail.viewCount >= 1);
  assert.equal(detail.alternatives[0].slug, "story-forge");
  assert.deepEqual(detail.alternatives[0].sharedFeatures, ["writing"]);
  assert.equal(detail.alternatives[0].saved, false);

  // Saves require a member and are idempotent.
  assert.equal((await request("/tools/copy-genius/save", "PUT", { saved: true })).status, 401);
  assert.equal((await request("/tools/missing/save", "PUT", { saved: true }, memberCookie)).status, 404);
  assert.deepEqual(await (await request("/tools/copy-genius/save", "PUT", { saved: true }, memberCookie)).json(), { saved: true, saves: 1 });
  assert.deepEqual(await (await request("/tools/copy-genius/save", "PUT", { saved: true }, memberCookie)).json(), { saved: true, saves: 1 });
  assert.equal((await (await request("/tools/copy-genius", "GET", undefined, memberCookie)).json()).saved, true);
  assert.equal((await (await request("/tools/copy-genius/save", "PUT", { saved: false }, memberCookie)).json()).saves, 0);
  await request("/tools/copy-genius/save", "PUT", { saved: true }, memberCookie);

  // Compare supports 1-4 slugs, reports missing ones and keeps order.
  const compare = await (await request("/tools/compare?slugs=clip-maker,missing,copy-genius", "GET", undefined, memberCookie)).json();
  assert.deepEqual(compare.items.map((item: { slug: string }) => item.slug), ["clip-maker", "copy-genius"]);
  assert.deepEqual(compare.missing, ["missing"]);
  assert.equal(compare.items[1].saved, true);
  assert.equal((await request("/tools/compare?slugs=bad!slug")).status, 400);
  assert.equal((await request("/tools/compare?slugs=")).status, 400);

  const alternatives = await (await request("/tools/copy-genius/alternatives?limit=1")).json();
  assert.equal(alternatives.items.length, 1);
  assert.equal(alternatives.items[0].slug, "story-forge");
  assert.equal((await request("/tools/missing/alternatives")).status, 404);

  // Meta endpoint exposes facets, sync progress and attribution.
  const meta = await (await request("/tools/meta")).json();
  assert.equal(meta.totals.approved, 4);
  assert.equal(meta.totals.features, 2);
  assert.ok(meta.features.some((feature: { value: string; count: number }) => feature.value === "writing" && feature.count === 2));
  assert.ok(meta.pricing.some((pricing: { value: string; count: number }) => pricing.value === "free" && pricing.count === 1));
  assert.deepEqual(meta.sorts, ["top", "popular", "rating", "used", "new"]);
  assert.equal(meta.attribution.name, "There's An AI For That");

  // Quota-aware sync uses durable feature offsets and creates tools/links/detail enrichment.
  await database.toolFeature.updateMany({
    data: { sourceOffset: 0, sourceComplete: true, lastSyncedAt: new Date("2026-12-24T11:00:00.000Z") },
  });
  await database.toolFeature.update({ where: { slug: "videogen" }, data: { sourceOffset: 0, sourceComplete: false } });
  const calls: Array<{ feature: string; offset: number }> = [];
  const client = fakeClient({
    featureTools: async (feature, offset, limit) => {
      calls.push({ feature, offset });
      if (feature === "writing") {
        return { offset, limit, total: 2, tools: [], has_more: false };
      }
      const all: TaaftToolListItem[] = [
        {
          ai_id: 2003, name: "Sync Video One", slug: "sync-video-one", tagline: "Generates short clips",
          pricing_model: "paid", task: "Video Generation", rating: 4.2,
        },
        {
          ai_id: 2004, name: "Sync Video Two", slug: "sync-video-two", tagline: "Generates longer clips",
          pricing_model: "free", task: "Video Generation", rating: 4.7,
        },
      ];
      const page = all.slice(offset, offset + 1);
      return { offset, limit, total: 2, tools: page, has_more: offset + 1 < 2, next_offset: offset + 1 < 2 ? offset + 1 : null };
    },
  });
  // Only the first page fits in this run (2 requests = feature catalog + first page; get_quota is free).
  const sync = await runToolsSync(database, {
    client,
    maxRequests: 2,
    detailLimit: 0,
    spacingMs: 0,
    pageLimit: 1,
    featureSlug: "videogen",
    now: () => new Date("2026-12-24T12:00:00.000Z"),
    sleep: async () => {},
  });
  assert.equal(sync.status, "partial");
  assert.equal(sync.stoppedReason, "request_budget");
  assert.equal(sync.requests, 2);
  assert.equal(sync.toolsCreated, 1);
  assert.equal(sync.pendingFeatures, 1);
  const videoFeature = await database.toolFeature.findUniqueOrThrow({ where: { slug: "videogen" } });
  assert.equal(videoFeature.sourceOffset, 1);
  assert.equal(videoFeature.sourceComplete, false);
  const run = await database.toolSyncRun.findUniqueOrThrow({ where: { id: sync.runId } });
  assert.equal(run.status, "partial");
  assert.ok(run.quotaDay);
  assert.ok(calls.some((call) => call.feature === "videogen" && call.offset === 0));

  // Resuming advances from the durable offset and enriches one tool with details.
  const resumed = await runToolsSync(database, {
    client: fakeClient({
      featureTools: async (feature, offset, limit) => {
        assert.equal(feature, "videogen");
        assert.equal(offset, 1);
        const all: TaaftToolListItem[] = [
          { ai_id: 2003, name: "Sync Video One", slug: "sync-video-one", tagline: "Generates short clips", pricing_model: "paid", task: "Video Generation" },
          { ai_id: 2004, name: "Sync Video Two", slug: "sync-video-two", tagline: "Generates longer clips", pricing_model: "free", task: "Video Generation" },
        ];
        return { offset, limit, total: 2, tools: [all[1]], has_more: false, next_offset: null };
      },
    }),
    maxRequests: 3,
    detailLimit: 1,
    spacingMs: 0,
    pageLimit: 1,
    featureSlug: "videogen",
    now: () => new Date("2026-12-24T12:01:00.000Z"),
    sleep: async () => {},
  });
  assert.equal(resumed.stoppedReason, "completed");
  assert.equal((await database.toolFeature.findUniqueOrThrow({ where: { slug: "videogen" } })).sourceComplete, true);
  assert.equal((await database.toolFeature.findUniqueOrThrow({ where: { slug: "videogen" } })).sourceOffset, 2);
  assert.equal(await database.tool.findUnique({ where: { source_sourceId: { source: "taaft", sourceId: "2004" } } }).then((row) => row?.slug), "sync-video-two");
  assert.ok(await database.tool.count({ where: { source: "taaft", detailFetchedAt: { not: null } } }) >= 1);

  // Admin sync status exposes progress; trigger validates permissions and payloads.
  const status = await (await request("/admin/tools/sync", "GET", undefined, editorCookie)).json();
  assert.equal(status.source, "taaft");
  assert.ok(status.runs.length >= 2);
  assert.equal(status.attribution.name, "There's An AI For That");
  assert.equal((await request("/admin/tools/sync", "GET", undefined, memberCookie)).status, 403);
  assert.equal((await request("/admin/tools/sync", "POST", { maxRequests: 0 }, editorCookie)).status, 400);
  assert.equal((await request("/admin/tools/sync", "POST", { maxRequests: 1 }, memberCookie)).status, 403);

  // Deleting a member removes their saved-tool rows and decrements cached save counts.
  const { id: memberId } = await database.user.findUniqueOrThrow({ where: { handle: member.handle } });
  assert.equal((await request(`/admin/users/${memberId}`, "DELETE", undefined, editorCookie)).status, 200);
  assert.equal(await database.toolSave.count({ where: { userId: memberId } }), 0);
  assert.equal((await database.tool.findUniqueOrThrow({ where: { slug: "copy-genius" } })).saveCount, 0);
});

test("tools sync reserves detail budget, rotates stalest features, and keeps enriched details on list refresh", { timeout: 120000 }, async (t) => {
  process.env.COOKIE_SECURE = "false";
  const { app } = await startTestApp(t);
  const database = app.get(Database);
  await importToolsSnapshot(database, snapshot);
  await database.toolFeature.update({
    where: { slug: "writing" },
    data: { sourceOffset: 0, sourceComplete: false, lastSyncedAt: new Date("2026-12-24T00:00:00.000Z") },
  });
  await database.toolFeature.update({
    where: { slug: "videogen" },
    data: { sourceOffset: 0, sourceComplete: false, lastSyncedAt: new Date("2026-12-23T00:00:00.000Z") },
  });

  const listWriting: TaaftToolListItem[] = [{
    ai_id: 1000,
    name: "Copy Genius",
    slug: "copy-genius",
    tagline: "Tagline for Copy Genius",
    short_description: "Summary for Copy Genius",
    pricing_model: "Freemium",
    rating: 4.8,
    canonical_url: "https://theresanaiforthat.com/ai/copy-genius/",
    website_url: "https://tool-0.example.test/",
    task: "Writing",
  }];
  const listVideo: TaaftToolListItem[] = [{
    ai_id: 1002,
    name: "Clip Maker",
    slug: "clip-maker",
    tagline: "Tagline for Clip Maker",
    short_description: "Summary for Clip Maker",
    pricing_model: "Open Source",
    rating: 4.2,
    canonical_url: "https://theresanaiforthat.com/ai/clip-maker/",
    task: "Video Generation",
  }];
  const callOrder: string[] = [];
  const client = fakeClient({
    features: async () => {
      callOrder.push("features");
      return [
        { id: 25, name: "Writing", slug: "writing", tools_count: 1, models_count: 4, canonical_url: featureWriting.canonicalUrl, url: featureWriting.url },
        { id: 30, name: "Video Generation", slug: "videogen", tools_count: 2, models_count: 2, canonical_url: featureVideo.canonicalUrl, url: featureVideo.url },
      ];
    },
    featureTools: async (feature, offset, limit): Promise<TaaftFeaturePage> => {
      callOrder.push(`${feature}:${offset}`);
      if (feature === "writing") {
        return { offset, limit, total: 1, tools: offset === 0 ? listWriting : [], has_more: false, next_offset: null };
      }
      return offset === 0
        ? { offset, limit, total: 2, tools: listVideo, has_more: true, next_offset: 1 }
        : { offset, limit, total: 2, tools: [], has_more: false, next_offset: null };
    },
    tool: async (slug) => {
      callOrder.push(`detail:${slug}`);
      return {
        ...listWriting[0],
        slug,
        description: "Full detail description for Copy Genius.",
        tags: ["copywriting", "marketing"],
        has_api: true,
        mcp: true,
        no_signup: true,
        deal: { has_deal: true, deal_type: "discount", discount_percent: 50 },
        platform_urls: { web: "https://tool-0.example.test/" },
        updated_at: "2026-12-20T00:00:00.000Z",
      };
    },
  });

  const result = await runToolsSync(database, {
    client: client as unknown as TaaftSyncClient,
    maxRequests: 4,
    detailLimit: 1,
    spacingMs: 0,
    pageLimit: 100,
    refreshCompleted: false,
    now: () => new Date("2026-12-24T12:00:00.000Z"),
    sleep: async () => {},
  });
  // One detail call is reserved inside the four-request budget even though a feature remains pending.
  assert.equal(result.requests, 4);
  assert.equal(result.status, "partial");
  assert.equal(result.pendingFeatures, 1);
  assert.deepEqual(callOrder.slice(0, 4), ["features", "videogen:0", "writing:0", "detail:copy-genius"]);
  const enriched = await database.tool.findUniqueOrThrow({ where: { slug: "copy-genius" } });
  assert.ok(enriched.detailFetchedAt);
  assert.equal(enriched.description, "Full detail description for Copy Genius.");
  assert.equal(enriched.mcp, true);
  assert.equal(enriched.noSignup, true);
  assert.deepEqual(enriched.platforms, { web: "https://tool-0.example.test/" });
  assert.ok(enriched.deal);

  // A later bare list-page refresh must not erase rich detail fields or the search index.
  await importToolPage(
    database,
    { slug: "writing", name: "Writing", sourceId: 25, toolsCount: 1 },
    { offset: 0, limit: 100, total: 1, tools: listWriting, has_more: false, next_offset: null },
    { status: "approved" },
  );
  const refreshed = await database.tool.findUniqueOrThrow({ where: { slug: "copy-genius" } });
  assert.equal(refreshed.description, "Full detail description for Copy Genius.");
  assert.equal(refreshed.mcp, true);
  assert.equal(refreshed.noSignup, true);
  assert.deepEqual(refreshed.sourceTags, ["copywriting", "marketing"]);
  assert.deepEqual(refreshed.platforms, { web: "https://tool-0.example.test/" });
  assert.ok(refreshed.deal);
  assert.ok(refreshed.searchText?.includes("copywriting"));
  assert.ok(refreshed.searchText?.includes("detail"));
});
