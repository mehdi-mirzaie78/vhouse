import { test } from "node:test";
import assert from "node:assert/strict";
import { detectBusiness, normalizeText, recommend } from "../apps/web/lib/tool-advisor";
import { needIds } from "../apps/web/lib/tool-advisor-data";

test("text normalization handles Persian letter variants, ZWNJ and digits", () => {
  assert.equal(normalizeText("می‌خوام ۲ تا كافه‌ی كوچيك داشته باشم!"), "می خوام 2 تا کافه ی کوچیک داشته باشم");
  assert.equal(normalizeText("E-commerce  &  SEO"), "e commerce seo");
});

test("Persian café description is understood and grouped into real workflow recommendations", () => {
  const description = "یه کافه کوچیک دارم؛ می‌خوام منوی آنلاین بسازم، به دایرکت‌ها سریع جواب بدم و هر هفته پست اینستاگرام بذارم.";
  const result = recommend({ description });
  assert.equal(result.fallback, false);
  assert.equal(result.profile.business, "cafe");
  assert.equal(result.profile.businessSource, "detected");
  for (const need of ["support", "content", "visual", "site"]) assert.ok(result.profile.needs.includes(need as never));
  assert.equal(result.groups[0].primary.badges.includes("best"), true);
  for (const group of result.groups) {
    assert.equal(result.profile.needs.includes(group.need), true);
    assert.equal(group.primary.tool.offers[group.need], group.primary.offer);
    assert.equal(group.primary.badges.includes("best"), true);
    assert.ok(group.alternatives.length >= 1 && group.alternatives.length <= 2);
    const alternativeIds = group.alternatives.map((alternative) => alternative.tool.id);
    assert.equal(new Set(alternativeIds).size, alternativeIds.length);
    for (const alternative of group.alternatives) {
      assert.notEqual(alternative.tool.id, group.primary.tool.id);
      assert.ok(alternative.reasons.length >= 1);
    }
  }
  assert.deepEqual(recommend({ description }), result);
});

test("English descriptions detect the business, needs and voice-compatible phrases", () => {
  const result = recommend({
    description: "I run an online clothing shop. I need a better online store, product descriptions and Instagram posts.",
  });
  assert.equal(result.profile.business, "shop");
  assert.equal(result.fallback, false);
  assert.ok(result.profile.needs.includes("site"));
  assert.ok(result.profile.needs.includes("content"));
});

test("budget, Iran access and team size change the shortlist instead of returning a static list", () => {
  const base = { description: "فروشگاه آنلاین پوشاک دارم و سایت فروشگاهی می‌خوام", needs: ["site"] as const };
  const leanIran = recommend({ ...base, needs: [...base.needs], budget: "lean", iran: "important", team: "small" });
  const qualityAny = recommend({ ...base, needs: [...base.needs], budget: "quality", iran: "any", team: "large" });
  assert.equal(leanIran.groups[0].primary.tool.id, "woocommerce");
  assert.equal(qualityAny.groups[0].primary.tool.id, "shopify");
  assert.notEqual(leanIran.groups[0].primary.tool.id, qualityAny.groups[0].primary.tool.id);
  assert.ok(leanIran.groups[0].primary.score > 0 && qualityAny.groups[0].primary.score > 0);
});

test("team size is detected from Persian and English descriptions and explicit overrides win", () => {
  const detected = recommend({ description: "تیم ۶ نفرهٔ نرم‌افزاری داریم و برای کدنویسی سریع‌تر به کمک نیاز داریم." });
  assert.equal(detected.profile.business, "tech");
  assert.equal(detected.profile.team, "team");
  assert.equal(detected.profile.teamSource, "detected");
  assert.ok(detected.profile.needs.includes("coding"));
  assert.ok(detected.groups.find((group) => group.need === "coding")?.primary.tool.offers.coding);

  const override = recommend({ description: "تیم ۶ نفره داریم", team: "solo" });
  assert.equal(override.profile.team, "solo");
  assert.equal(override.profile.teamSource, "explicit");

  const english = recommend({ description: "team of 12 engineers building a SaaS" });
  assert.equal(english.profile.business, "tech");
  assert.equal(english.profile.team, "large");
  assert.equal(english.profile.teamSource, "detected");
});

test("explicit quick needs are all respected, including more than four selections", () => {
  const result = recommend({ description: "", needs: [...needIds], business: "general", budget: "balanced", iran: "important" });
  assert.equal(result.profile.businessSource, "explicit");
  assert.equal(result.fallback, false);
  assert.equal(result.groups.length, needIds.length);
  assert.deepEqual(new Set(result.profile.needs), new Set(needIds));
  for (const group of result.groups) {
    assert.equal(group.primary.tool.offers[group.need], group.primary.offer);
    assert.equal(group.alternatives.length, 1);
  }
});

test("unrecognized text falls back honestly to general recommendations", () => {
  const result = recommend({ description: "سلام" });
  assert.equal(result.fallback, true);
  assert.equal(result.profile.business, "general");
  assert.equal(result.profile.businessSource, "default");
  assert.equal(result.groups.length, 4);
  assert.ok(result.groups.length > 0);
  assert.equal(recommend({ description: "" }).fallback, true);
  assert.equal(detectBusiness(normalizeText("یه کسب‌وکار کوچیک دارم")).business, "general");
});

test("plan summary counts unique primary tools and free starters", () => {
  const result = recommend({ description: "یه کافه کوچیک دارم؛ به دایرکت‌ها جواب بدم و پست اینستاگرام بذارم." });
  assert.ok(result.plan.primaryCount >= 2);
  assert.ok(result.plan.freeStarterCount >= 1);
  assert.ok(result.plan.freeStarterCount <= result.plan.primaryCount);
  assert.ok(result.plan.monthlyTotal >= 0);
});
