import { getLocale } from "../../../lib/locale-server";
import { translator } from "../../../lib/locale";
import { imageData, localDigits, ogCard, ogSize } from "../../../lib/og";
import { getMakerPage } from "../../../lib/public-pages";

export const alt = "vhouse builder";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const locale = await getLocale();
  const t = translator(locale);
  const handle = (await params).handle;
  const maker = await getMakerPage(handle);
  if (!maker) return ogCard({ locale, title: t("Builder"), footer: "vhouse.org" });
  const icon = maker.avatarMimeType ? await imageData(`/api/makers/${encodeURIComponent(handle)}/avatar`, 92, 92) : undefined;
  return ogCard({
    locale,
    eyebrow: t("Builder"),
    title: maker.name,
    subtitle: maker.bio || undefined,
    icon,
    pills: [
      { text: `${localDigits(locale, maker.projects.length)} ${t("Projects")}`, accent: true },
      ...maker.projects.slice(0, 3).map((project) => ({ text: project.name })),
    ],
    footer: `vhouse.org/builders/${handle}`,
  });
}
