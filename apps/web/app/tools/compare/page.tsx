import type { Metadata } from "next";
import { getTranslator } from "../../../lib/locale-server";
import { ToolCompare } from "../../../components/feature/tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return {
    title: t("Compare tools"),
    description: t("Compare pricing, ratings, tasks, capabilities and access from Iran side by side."),
  };
}

type Props = { searchParams: Promise<{ slugs?: string | string[] }> };

export default async function ToolComparePage({ searchParams }: Props) {
  const { slugs } = await searchParams;
  const raw = Array.isArray(slugs) ? slugs.join(",") : slugs ?? "";
  return <ToolCompare slugs={raw.split(",").map((slug) => slug.trim()).filter(Boolean)} />;
}
