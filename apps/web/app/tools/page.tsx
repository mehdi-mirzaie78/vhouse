import { getTranslator } from "../../lib/locale-server";
import type { Metadata } from "next";
import { ToolsBoard } from "../../components/feature/tools";
import { Highlights } from "../../components/ai-directory/highlights";
import { getOverview } from "../../lib/ai-directory-server";
import { toolSorts, type ToolSort } from "../../lib/tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return {
    title: t("Tools"),
    description: t("Find the AI and vibe-coding tools builders use. See what works from Iran, what it costs, and which projects were built with it."),
  };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function ToolsPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, overview] = await Promise.all([searchParams, getOverview()]);
  const sortValue = one(params.sort);
  const pageValue = Number.parseInt(one(params.page), 10);
  return <ToolsBoard counts={overview?.counts} highlights={overview && <Highlights overview={overview} />} initial={{
    q: one(params.q).slice(0, 80),
    category: one(params.category),
    feature: one(params.feature),
    pricing: one(params.pricing),
    flag: one(params.flag),
    sort: Object.hasOwn(toolSorts, sortValue) ? sortValue as ToolSort : undefined,
    page: Number.isFinite(pageValue) && pageValue > 0 ? pageValue : undefined,
  }} />;
}
