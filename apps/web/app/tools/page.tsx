import { getTranslator } from "../../lib/locale-server";
import type { Metadata } from "next";
import { ToolsBoard } from "../../components/feature/tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return {
    title: t("Tools"),
    description: t("Find the AI and vibe-coding tools builders use. See what works from Iran, what it costs, and which projects were built with it."),
  };
}

export default function ToolsPage() {
  return <ToolsBoard />;
}
