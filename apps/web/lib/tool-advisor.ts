import {
  businessIds, businesses, needIds, needKeywords,
  type BudgetMode, type BusinessType, type IranPriority, type NeedId, type TeamSize,
} from "./tool-advisor-data";
import {
  freeTierLabels, persianLabels, tools,
  type NeedOffer, type ToolDefinition, type ToolFreeTier,
} from "./tool-advisor-catalog";

export interface AdvisorInput {
  description: string;
  needs?: NeedId[];
  budget?: BudgetMode;
  iran?: IranPriority;
  team?: TeamSize | "auto";
  business?: BusinessType | "auto";
}

export type BusinessSource = "explicit" | "detected" | "default";
export type TeamSource = "explicit" | "detected" | "default";
export type BadgeId = "best" | "cheapest" | "best-free" | "easiest";
export type AlternativeReason = "specialist" | "cheaper" | "easier" | "powerful" | "iran" | "complementary";

export interface Recommendation {
  tool: ToolDefinition;
  offer: NeedOffer;
  score: number;
  badges: BadgeId[];
}

export interface AlternativeRecommendation extends Recommendation {
  reasons: AlternativeReason[];
}

export interface NeedRecommendation {
  need: NeedId;
  relevance: number;
  primary: Recommendation;
  alternatives: AlternativeRecommendation[];
}

export interface AdvisorProfile {
  business: BusinessType;
  businessSource: BusinessSource;
  team: TeamSize;
  teamSource: TeamSource;
  budget: BudgetMode;
  iran: IranPriority;
  selectedNeeds: NeedId[];
  detectedNeeds: NeedId[];
  needs: NeedId[];
}

export interface AdvisorResult {
  profile: AdvisorProfile;
  groups: NeedRecommendation[];
  fallback: boolean;
  plan: {
    primaryCount: number;
    freeStarterCount: number;
    monthlyTotal: number;
  };
}

const freeRank: Record<ToolFreeTier, number> = { none: 0, trial: 1, limited: 2, generous: 3 };
const toolOrder = new Map(tools.map((tool, index) => [tool.id, index]));
const needOrder = new Map(needIds.map((need, index) => [need, index]));
const teamSizes: TeamSize[] = ["solo", "small", "team", "large"];
const budgetModes: BudgetMode[] = ["lean", "balanced", "quality"];
const iranPriorities: IranPriority[] = ["important", "any"];

/** Folds Arabic/Persian letter variants, digits, ZWNJ and punctuation into a comparable form. */
export function normalizeText(value: string) {
  const digits = "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩";
  const latin = "01234567890123456789";
  const folded = value
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[يىئ]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[ةۀ]/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digits.indexOf(digit) >= 0 ? latin[digits.indexOf(digit)] : digit))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
  return folded.replace(/\s+/g, " ");
}

function hasKeyword(normalizedText: string, keyword: string) {
  const normalizedKeyword = normalizeText(keyword);
  if (!normalizedKeyword) return false;
  if (/^[\x00-\x7f]+$/.test(normalizedKeyword)) return ` ${normalizedText} `.includes(` ${normalizedKeyword} `);
  return normalizedText.includes(normalizedKeyword);
}

function matchedKeywords(normalizedText: string, keywords: string[]) {
  return keywords.filter((keyword) => hasKeyword(normalizedText, keyword));
}

export function detectBusiness(normalizedText: string): { business: BusinessType; matched: string[] } {
  let best: BusinessType = "general";
  let bestScore = 0;
  let bestMatches: string[] = [];
  for (const id of businessIds) {
    if (id === "general") continue;
    const matches = matchedKeywords(normalizedText, businesses[id].keywords);
    const score = matches.reduce((total, keyword) => total + 1 + keyword.trim().split(/\s+/).length * 0.5, 0);
    if (score > bestScore) {
      best = id;
      bestScore = score;
      bestMatches = matches;
    }
  }
  return { business: best, matched: bestMatches };
}

export function detectTeam(normalizedText: string, business: BusinessType): { team: TeamSize; detected: boolean } {
  const patterns = [
    /(?:team of|تیم)\s*(\d+)/,
    /(\d+)\s*(?:نفره?|نفر|عضو|کارمند|همکار|employee|employees|people|person|members?)/,
  ];
  for (const pattern of patterns) {
    const match = normalizedText.match(pattern);
    if (!match) continue;
    const count = Number(match[1]);
    if (!Number.isFinite(count) || count < 1) continue;
    return { team: count >= 10 ? "large" : count >= 4 ? "team" : count >= 2 ? "small" : "solo", detected: true };
  }
  if (/(^| )(تنها|فردی|خودم|solo|just me|freelanc\w*)( |$)/.test(normalizedText)) return { team: "solo", detected: true };
  if (/(^| )(سازمان|سازمانی|شرکت بزرگ|کارخانه بزرگ|enterprise|corporation|organization)( |$)/.test(normalizedText)) {
    return { team: "large", detected: true };
  }
  if (/(^| )(تیم|تیمم|همکار|همکاران|کارمند|کارمندان|شرکت|استارتاپ|team|employees|company|startup)( |$)/.test(normalizedText)) {
    return { team: "team", detected: true };
  }
  return { team: businesses[business].defaultTeam, detected: false };
}

function costFit(tool: ToolDefinition) {
  const discount = tool.freeTier === "generous" ? 0.35 : tool.freeTier === "limited" ? 0.65 : tool.freeTier === "trial" ? 0.9 : 1;
  const pressure = tool.monthly === 0 ? 0 : tool.monthly * discount;
  return Math.max(0.1, 1 - Math.min(pressure, 40) / 44);
}

function teamFit(tool: ToolDefinition, team: TeamSize) {
  if (team === "solo") return Math.max(0.72, 1 - (tool.team - 1) * 0.035);
  if (team === "small") return tool.team >= 2 ? 1 : 0.65;
  if (team === "team") return tool.team >= 4 ? 1 : tool.team >= 3 ? 0.85 : 0.6;
  return tool.team >= 5 ? 1 : tool.team >= 4 ? 0.85 : 0.6;
}

function accessFit(tool: ToolDefinition, iran: IranPriority) {
  if (iran !== "important") return 0.85;
  if (tool.access === "local") return 1;
  if (tool.access === "self-hosted") return 0.92;
  return 0.5;
}

function scoreTool(tool: ToolDefinition, offer: NeedOffer, input: Required<Pick<AdvisorInput, "budget" | "iran">> & { team: TeamSize }) {
  const weights = input.budget === "lean"
    ? { fit: 46, cost: 26, ease: 7, power: 8, team: 5, persian: 4, access: input.iran === "important" ? 16 : 3 }
    : input.budget === "balanced"
      ? { fit: 54, cost: 14, ease: 8, power: 8, team: 5, persian: 5, access: input.iran === "important" ? 14 : 3 }
      : { fit: 60, cost: 3, ease: 6, power: 14, team: 5, persian: 5, access: input.iran === "important" ? 10 : 3 };
  const total = weights.fit + weights.cost + weights.ease + weights.power + weights.team + weights.persian + weights.access;
  const weighted =
    (offer.fit / 10) * weights.fit +
    costFit(tool) * weights.cost +
    (tool.ease / 5) * weights.ease +
    (tool.power / 5) * weights.power +
    teamFit(tool, input.team) * weights.team +
    (tool.persian === "good" ? 1 : tool.persian === "ok" ? 0.72 : 0.35) * weights.persian +
    accessFit(tool, input.iran) * weights.access;
  return Math.round((weighted / total) * 1000) / 10;
}

function sortCandidates<T extends { score: number; offer: NeedOffer; tool: ToolDefinition }>(list: T[]) {
  return [...list].sort((a, b) =>
    b.score - a.score ||
    b.offer.fit - a.offer.fit ||
    (toolOrder.get(a.tool.id) ?? 0) - (toolOrder.get(b.tool.id) ?? 0));
}

function assignBadges(candidates: Recommendation[]) {
  const byId = new Map<string, Set<BadgeId>>(candidates.map((candidate) => [candidate.tool.id, new Set()]));
  if (!candidates.length) return;
  byId.get(candidates[0].tool.id)?.add("best");
  const cheapest = [...candidates].sort((a, b) =>
    a.tool.monthly - b.tool.monthly ||
    freeRank[b.tool.freeTier] - freeRank[a.tool.freeTier] ||
    b.score - a.score)[0];
  byId.get(cheapest.tool.id)?.add("cheapest");
  const free = candidates
    .filter((candidate) => candidate.tool.freeTier === "generous" || candidate.tool.freeTier === "limited" || candidate.tool.monthly === 0)
    .sort((a, b) => freeRank[b.tool.freeTier] - freeRank[a.tool.freeTier] || b.score - a.score)[0];
  if (free) byId.get(free.tool.id)?.add("best-free");
  const assigned = new Set(candidates.filter((candidate) => (byId.get(candidate.tool.id)?.size ?? 0) > 0).map((candidate) => candidate.tool.id));
  const easiest = [...candidates].sort((a, b) =>
    b.tool.ease - a.tool.ease ||
    Number(assigned.has(a.tool.id)) - Number(assigned.has(b.tool.id)) ||
    b.score - a.score || (toolOrder.get(a.tool.id) ?? 0) - (toolOrder.get(b.tool.id) ?? 0))[0];
  byId.get(easiest.tool.id)?.add("easiest");
  for (const candidate of candidates) {
    candidate.badges = (["best", "cheapest", "best-free", "easiest"] as BadgeId[]).filter((badge) => byId.get(candidate.tool.id)?.has(badge));
  }
}

function alternativeReasons(alternative: Recommendation, primary: Recommendation, iran: IranPriority): AlternativeReason[] {
  const reasons: AlternativeReason[] = [];
  if (alternative.offer.fit > primary.offer.fit) reasons.push("specialist");
  if (
    alternative.tool.monthly < primary.tool.monthly ||
    freeRank[alternative.tool.freeTier] > freeRank[primary.tool.freeTier]
  ) reasons.push("cheaper");
  if (alternative.tool.ease > primary.tool.ease) reasons.push("easier");
  if (alternative.tool.power > primary.tool.power) reasons.push("powerful");
  const accessValue = (tool: ToolDefinition) => tool.access === "local" ? 2 : tool.access === "self-hosted" ? 1 : 0;
  if (iran === "important" && accessValue(alternative.tool) > accessValue(primary.tool)) reasons.push("iran");
  return reasons.length ? reasons.slice(0, 2) : ["complementary"];
}

export function recommend(input: AdvisorInput): AdvisorResult {
  const description = typeof input.description === "string" ? input.description.slice(0, 1200) : "";
  const normalized = normalizeText(description);
  const budget: BudgetMode = input.budget && budgetModes.includes(input.budget) ? input.budget : "balanced";
  const iran: IranPriority = input.iran && iranPriorities.includes(input.iran) ? input.iran : "important";
  const selectedNeeds = [...new Set((input.needs ?? []).filter((need): need is NeedId => needIds.includes(need)))];
  const selectedSet = new Set(selectedNeeds);

  let business: BusinessType;
  let businessSource: BusinessSource;
  if (input.business && input.business !== "auto" && businessIds.includes(input.business)) {
    business = input.business;
    businessSource = "explicit";
  } else {
    const detected = detectBusiness(normalized);
    business = detected.business;
    businessSource = detected.business === "general" ? "default" : "detected";
  }

  let team: TeamSize;
  let teamSource: TeamSource;
  if (input.team && input.team !== "auto" && teamSizes.includes(input.team)) {
    team = input.team;
    teamSource = "explicit";
  } else {
    const detectedTeam = detectTeam(normalized, business);
    team = detectedTeam.team;
    teamSource = detectedTeam.detected ? "detected" : "default";
  }

  const preset = businesses[business].preset;
  const needScores = new Map<NeedId, number>();
  let hasNeedText = false;
  for (const need of needIds) {
    const matches = matchedKeywords(normalized, needKeywords[need]);
    if (matches.length) hasNeedText = true;
    const base = preset[need] ?? 0;
    const fromText = Math.min(10, matches.length * 4);
    needScores.set(need, base + fromText + (selectedSet.has(need) ? 14 : 0));
  }
  const hasConcreteSignal =
    businessSource === "detected" ||
    (businessSource === "explicit" && business !== "general") ||
    hasNeedText || selectedNeeds.length > 0;
  const fallback = !hasConcreteSignal;
  const rankedNeeds = needIds
    .filter((need) => (needScores.get(need) ?? 0) > 0)
    .sort((a, b) => (needScores.get(b) ?? 0) - (needScores.get(a) ?? 0) || (needOrder.get(a) ?? 0) - (needOrder.get(b) ?? 0));
  const topRelevance = needScores.get(rankedNeeds[0]) ?? 0;
  const threshold = fallback ? 0 : topRelevance >= 8 ? 4 : 3;
  const includedNeeds = rankedNeeds
    .filter((need) => selectedSet.has(need) || (needScores.get(need) ?? 0) >= threshold)
    .slice(0, Math.max(4, selectedNeeds.length));
  const alternativeLimit = includedNeeds.length <= 4 ? 2 : 1;

  const groups: NeedRecommendation[] = includedNeeds.map((need) => {
    const scored = sortCandidates(tools.flatMap((tool) => {
      const offer = tool.offers[need];
      if (!offer) return [];
      return [{ tool, offer, score: scoreTool(tool, offer, { budget, iran, team }), badges: [] as BadgeId[] }];
    }));
    const shortlist = scored.slice(0, 1 + alternativeLimit);
    assignBadges(shortlist);
    const [primary, ...rest] = shortlist;
    return {
      need,
      relevance: needScores.get(need) ?? 0,
      primary,
      alternatives: rest.map((alternative) => ({ ...alternative, reasons: alternativeReasons(alternative, primary, iran) })),
    };
  });

  const primaryTools = [...new Map(groups.map((group) => [group.primary.tool.id, group.primary.tool])).values()];

  return {
    profile: {
      business,
      businessSource,
      team,
      teamSource,
      budget,
      iran,
      selectedNeeds,
      detectedNeeds: includedNeeds.filter((need) => !selectedSet.has(need)),
      needs: includedNeeds,
    },
    groups,
    fallback,
    plan: {
      primaryCount: primaryTools.length,
      freeStarterCount: primaryTools.filter((tool) => freeRank[tool.freeTier] >= freeRank.limited || tool.monthly === 0).length,
      monthlyTotal: primaryTools.reduce((total, tool) => total + tool.monthly, 0),
    },
  };
}

export { freeTierLabels, persianLabels };
