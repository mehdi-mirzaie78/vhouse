import { getLocale } from "../../../lib/locale-server";
import { translator } from "../../../lib/locale";
import { localDigits, ogCard, ogSize } from "../../../lib/og";
import { getToolPage } from "../../../lib/public-pages";

export const alt = "vhouse tool";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const locale = await getLocale();
  const t = translator(locale);
  const slug = (await params).slug;
  const tool = await getToolPage(slug);
  if (!tool) return ogCard({ locale, title: t("Tool"), footer: "vhouse.org" });
  return ogCard({
    locale,
    eyebrow: t("Tool"),
    title: tool.name,
    subtitle: tool.tagline,
    pills: tool.usedBy ? [{ text: t("Used by {count} projects", { count: localDigits(locale, tool.usedBy) }), accent: true }] : [],
    footer: `vhouse.org/tools/${slug}`,
  });
}
