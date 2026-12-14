import { getTranslator } from "../../../lib/locale-server";
import type { Metadata } from "next";
import { ToolDetail } from "../../../components/feature/tools";
import { getToolPage } from "../../../lib/public-pages";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslator();
  const tool = await getToolPage((await params).slug);
  return tool ? { title: tool.name, description: tool.tagline } : { title: t("Tool") };
}

export default async function ToolEntryPage({ params }: Props) {
  const { slug } = await params;
  return <ToolDetail slug={slug} key={slug} initialTool={await getToolPage(slug)} />;
}
