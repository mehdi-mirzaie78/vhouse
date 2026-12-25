import {
  normalizeToolPricing,
  resolvePrimaryCategory,
  taaftSourceAttribution,
  taskSlugFor,
  toolSearchText,
} from "./tools-directory";

export interface TaaftDeal {
  has_deal?: boolean;
  code?: string | null;
  deal_type?: string | null;
  discount_percent?: number | null;
  discount_amount?: number | null;
  credits_amount?: number | null;
  free_trial_days?: number | null;
  applies_to?: string | null;
  expires_at?: string | null;
  description_trial_days?: string | null;
  is_lifetime_plan?: boolean;
}

export interface TaaftFeature {
  id: number;
  entity_type?: string;
  name: string;
  slug: string;
  canonical_url?: string;
  url?: string;
  tools_count: number;
  models_count?: number;
}

export interface TaaftToolListItem {
  ai_id: number;
  name: string;
  slug: string;
  object_type?: string;
  canonical_url?: string;
  url?: string;
  website_url?: string;
  company?: string | null;
  task?: string | null;
  tagline?: string | null;
  short_description?: string | null;
  pricing_model?: string | null;
  rating?: number | null;
  deal?: TaaftDeal | null;
}

export interface TaaftToolDetail extends TaaftToolListItem {
  record_kind?: string;
  object_key?: string;
  domain?: string | null;
  company_slug?: string | null;
  company_country?: string | null;
  task_slug?: string | null;
  task_path?: string[];
  tags?: string[];
  features?: string[];
  description?: string | null;
  pricing_starting_price?: number | null;
  pricing_billing_frequency?: string | null;
  pricing_price_str?: string | null;
  has_api?: boolean;
  open_source?: boolean;
  agent?: boolean;
  mcp?: boolean;
  local?: boolean;
  no_signup?: boolean;
  platform_urls?: Record<string, string>;
  ratings_count?: number | null;
  sota?: boolean;
  featured?: boolean;
  release_version?: string | null;
  version_release_date?: string | null;
  launch_date?: string | null;
  country?: string | null;
  availability?: string | null;
  language?: string | null;
  updated_at?: string | null;
}

export interface TaaftFeaturePage {
  feature?: Partial<TaaftFeature>;
  tools: TaaftToolListItem[];
  total?: number;
  offset?: number;
  limit?: number;
  has_more?: boolean;
  next_offset?: number | null;
}

export interface ToolsSnapshotFeature {
  slug: string;
  sourceId: number | null;
  name: string;
  toolsCount: number;
  modelsCount: number;
  canonicalUrl: string | null;
  url: string | null;
  sourceOffset?: number;
  sourceComplete?: boolean;
}

export interface ToolsSnapshotTool {
  source: "taaft";
  sourceId: string;
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  description: string;
  website: string;
  sourceUrl: string;
  sourceRefUrl: string;
  websiteUrl: string | null;
  domain: string | null;
  company: string | null;
  companySlug: string | null;
  companyCountry: string | null;
  task: string;
  taskSlug: string;
  pricingModel: string;
  pricing: string;
  category: string;
  rating: number | null;
  ratingCount: number;
  deal: TaaftDeal | null;
  sourceRank: number;
  features: string[];
  sourceTags: string[];
  hasApi: boolean;
  openSource: boolean;
  agentic: boolean;
  mcp: boolean;
  local: boolean;
  noSignup: boolean;
  featured: boolean;
  sota: boolean;
  pricingStartingPrice: number | null;
  pricingBillingFrequency: string | null;
  pricingPriceStr: string | null;
  releaseVersion: string | null;
  versionReleasedAt: string | null;
  launchDate: string | null;
  country: string | null;
  availability: string | null;
  language: string | null;
  sourceUpdatedAt: string | null;
  platforms: Record<string, string>;
  taskPath: string[];
}

export interface ToolsSnapshot {
  version: 1;
  source: "taaft";
  fetchedAt: string;
  attribution: ReturnType<typeof taaftSourceAttribution>;
  features: ToolsSnapshotFeature[];
  tools: ToolsSnapshotTool[];
}

interface AccumulatedTool extends ToolsSnapshotTool {
  featureSet: Set<string>;
}

function cleanText(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function boolean(value: unknown): boolean {
  return value === true;
}

function detailRecord(tool: TaaftToolListItem): Partial<TaaftToolDetail> {
  return tool as Partial<TaaftToolDetail>;
}

function mergeTool(accumulator: Map<string, AccumulatedTool>, tool: TaaftToolListItem, featureSlug: string | null, rank: number) {
  if (!tool || typeof tool.ai_id !== "number" || !cleanText(tool.name) || !cleanText(tool.slug)) return;
  const detail = detailRecord(tool);
  const id = String(tool.ai_id);
  const existing = accumulator.get(id);
  const task = cleanText(tool.task, cleanText(detail.task, existing?.task ?? ""));
  const summary = cleanText(tool.short_description, cleanText(detail.description, existing?.summary ?? ""));
  const description = cleanText(detail.description) || summary || existing?.description || cleanText(tool.tagline, tool.name);
  const openSource = boolean(detail.open_source) || existing?.openSource === true;
  const pricingModel = cleanText(tool.pricing_model, cleanText(detail.pricing_model, existing?.pricingModel ?? ""));
  const deal = (tool.deal && typeof tool.deal === "object" ? tool.deal : existing?.deal ?? null);
  const sourceUrl = cleanText(tool.canonical_url, cleanText(detail.canonical_url, existing?.sourceUrl ?? `https://theresanaiforthat.com/ai/${tool.slug}/`));
  const sourceRefUrl = cleanText(tool.url, cleanText(detail.url, existing?.sourceRefUrl ?? sourceUrl));
  const websiteUrl = cleanText(tool.website_url, cleanText(detail.website_url, existing?.websiteUrl ?? ""));
  const rating = numeric(tool.rating) ?? numeric(detail.rating) ?? existing?.rating ?? null;
  const ratingCount = numeric(detail.ratings_count) ?? existing?.ratingCount ?? 0;
  const merged: AccumulatedTool = {
    source: "taaft",
    sourceId: id,
    slug: cleanText(tool.slug, existing?.slug ?? ""),
    name: cleanText(tool.name, existing?.name ?? ""),
    tagline: cleanText(tool.tagline, existing?.tagline ?? "") || cleanText(tool.name, existing?.name ?? ""),
    summary: summary || existing?.summary || "",
    description,
    website: websiteUrl || sourceUrl,
    sourceUrl,
    sourceRefUrl,
    websiteUrl: websiteUrl || existing?.websiteUrl || null,
    domain: cleanText(detail.domain, existing?.domain ?? "") || null,
    company: cleanText(tool.company, cleanText(detail.company, existing?.company ?? "")) || null,
    companySlug: cleanText(detail.company_slug, existing?.companySlug ?? "") || null,
    companyCountry: cleanText(detail.company_country, existing?.companyCountry ?? "") || null,
    task,
    taskSlug: taskSlugFor(task),
    pricingModel,
    pricing: normalizeToolPricing(pricingModel, openSource),
    category: existing?.category ?? "other",
    rating,
    ratingCount: Math.max(0, Math.round(ratingCount)),
    deal,
    sourceRank: Math.min(existing?.sourceRank ?? rank, rank),
    features: [],
    sourceTags: Array.isArray(detail.tags) ? detail.tags.filter((tag): tag is string => typeof tag === "string") : existing?.sourceTags ?? [],
    hasApi: boolean(detail.has_api) || Boolean(existing?.hasApi),
    openSource,
    agentic: boolean(detail.agent) || Boolean(existing?.agentic),
    mcp: boolean(detail.mcp) || Boolean(existing?.mcp),
    local: boolean(detail.local) || Boolean(existing?.local),
    noSignup: boolean(detail.no_signup) || Boolean(existing?.noSignup),
    featured: boolean(detail.featured) || Boolean(existing?.featured),
    sota: boolean(detail.sota) || Boolean(existing?.sota),
    pricingStartingPrice: numeric(detail.pricing_starting_price) ?? existing?.pricingStartingPrice ?? null,
    pricingBillingFrequency: cleanText(detail.pricing_billing_frequency, existing?.pricingBillingFrequency ?? "") || null,
    pricingPriceStr: cleanText(detail.pricing_price_str, existing?.pricingPriceStr ?? "") || null,
    releaseVersion: cleanText(detail.release_version, existing?.releaseVersion ?? "") || null,
    versionReleasedAt: cleanText(detail.version_release_date, existing?.versionReleasedAt ?? "") || null,
    launchDate: cleanText(detail.launch_date, existing?.launchDate ?? "") || null,
    country: cleanText(detail.country, existing?.country ?? "") || null,
    availability: cleanText(detail.availability, existing?.availability ?? "") || null,
    language: cleanText(detail.language, existing?.language ?? "") || null,
    sourceUpdatedAt: cleanText(detail.updated_at, existing?.sourceUpdatedAt ?? "") || null,
    platforms: detail.platform_urls && typeof detail.platform_urls === "object" ? detail.platform_urls : existing?.platforms ?? {},
    taskPath: Array.isArray(detail.task_path) ? detail.task_path.filter((item): item is string => typeof item === "string") : existing?.taskPath ?? [],
    featureSet: existing?.featureSet ?? new Set<string>(),
  };
  if (featureSlug) merged.featureSet.add(featureSlug);
  accumulator.set(id, merged);
}

// Normalizes a rich get_tool payload while retaining whatever feature links
// the directory already knows about, since get_tool does not return features.
export function normalizeTaaftTool(
  tool: TaaftToolListItem | TaaftToolDetail,
  featureSlugs: string[] = [],
  rank = 1,
): ToolsSnapshotTool | null {
  const accumulator = new Map<string, AccumulatedTool>();
  mergeTool(accumulator, tool, null, rank);
  const entry = accumulator.get(String(tool?.ai_id));
  if (!entry) return null;
  for (const slug of featureSlugs) entry.featureSet.add(slug);
  const { featureSet, ...rest } = entry;
  return {
    ...rest,
    features: [...featureSet],
    category: resolvePrimaryCategory(rest.task, [...featureSet]) ?? "other",
  };
}

export function buildToolsSnapshot(
  features: TaaftFeature[],
  pageSets: Array<{ feature: TaaftFeature | { slug: string }; pages: Array<{ offset: number; tools: TaaftToolListItem[] }> }>,
  fetchedAt = new Date().toISOString(),
): ToolsSnapshot {
  const featureBySlug = new Map(features.map((feature) => [feature.slug, feature]));
  const accumulator = new Map<string, AccumulatedTool>();
  for (const pageSet of pageSets) {
    const featureSlug = pageSet.feature.slug;
    for (const page of pageSet.pages) {
      page.tools.forEach((tool, index) => mergeTool(accumulator, tool, featureSlug, page.offset + index + 1));
    }
  }
  const featureCounts: Record<string, number> = {};
  for (const feature of features) featureCounts[feature.slug] = feature.tools_count ?? 0;
  const offsets = new Map<string, { offset: number; complete: boolean }>();
  for (const pageSet of pageSets) {
    const total = featureBySlug.get(pageSet.feature.slug)?.tools_count ?? 0;
    for (const page of pageSet.pages) {
      const end = page.offset + page.tools.length;
      const current = offsets.get(pageSet.feature.slug);
      offsets.set(pageSet.feature.slug, {
        offset: Math.max(current?.offset ?? 0, end),
        complete: Boolean(current?.complete || (total > 0 ? end >= total : page.tools.length === 0 && page.offset === 0)),
      });
    }
  }
  const tools: ToolsSnapshotTool[] = [...accumulator.values()].map((entry) => {
    const featureSlugs = [...entry.featureSet];
    const category = resolvePrimaryCategory(entry.task, featureSlugs, featureCounts) ?? "other";
    const { featureSet: _featureSet, ...tool } = entry;
    return { ...tool, category, features: featureSlugs };
  }).sort((a, b) => a.sourceRank - b.sourceRank || a.name.localeCompare(b.name));
  return {
    version: 1,
    source: "taaft",
    fetchedAt,
    attribution: taaftSourceAttribution(),
    features: features.map((feature) => {
      const progress = offsets.get(feature.slug);
      return {
        slug: feature.slug,
        sourceId: typeof feature.id === "number" ? feature.id : null,
        name: feature.name,
        toolsCount: feature.tools_count ?? 0,
        modelsCount: feature.models_count ?? 0,
        canonicalUrl: feature.canonical_url ?? null,
        url: feature.url ?? null,
        sourceOffset: progress?.offset ?? 0,
        sourceComplete: progress?.complete ?? (feature.tools_count ?? 0) === 0,
      };
    }),
    tools,
  };
}

export function snapshotSearchText(tool: ToolsSnapshotTool, featureNames: Record<string, string> = {}): string {
  return toolSearchText([
    tool.name,
    tool.tagline,
    tool.summary,
    tool.description,
    tool.task,
    tool.company,
    tool.sourceTags.join(" "),
    tool.features.map((slug) => `${slug} ${featureNames[slug] ?? ""}`).join(" "),
  ]);
}
