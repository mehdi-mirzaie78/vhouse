import { getTranslator } from "../../lib/locale-server";
import type { Metadata } from "next";
import { Projects } from "../../components/feature/projects";

import { stageLabels } from "../../lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("Products") };
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; stage?: string | string[]; sort?: string | string[] }> }) {
  const { q, stage, sort } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const initialStage = typeof stage === "string" && Object.hasOwn(stageLabels, stage) ? stage : "";
  const initialSort = sort === "recent" || sort === "updated" ? sort : "votes";
  return <Projects key={JSON.stringify([query, initialStage, initialSort])} initialQuery={query} initialStage={initialStage} initialSort={initialSort} />;
}
