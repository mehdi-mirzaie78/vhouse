import { getTranslator } from "../../../lib/locale-server";
import type { Metadata } from "next";
import { ToolDetail } from "../../../components/feature/tools";
import { getToolPage } from "../../../lib/public-pages";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslator();
  const tool = await getToolPage((await params).slug);
  if (!tool) return { title: t("Tool") };
  return { title: tool.name, description: tool.tagline, openGraph: { title: tool.name, description: tool.tagline, url: `/tools/${tool.slug}` }, twitter: { card: "summary_large_image", title: tool.name, description: tool.tagline } };
}

export default async function ToolEntryPage({ params }: Props) {
  const { slug } = await params;
  return <ToolDetail slug={slug} key={slug} initialTool={await getToolPage(slug)} />;
}
