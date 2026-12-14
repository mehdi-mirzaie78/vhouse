import { getLocale } from "../lib/locale-server";
import { translator } from "../lib/locale";
import { ogCard, ogSize } from "../lib/og";

export const alt = "vhouse";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image() {
  const locale = await getLocale();
  const t = translator(locale);
  return ogCard({
    locale,
    eyebrow: t("Build it. Ship it."),
    title: t("A community where independent makers build, share and launch together."),
    pills: [t("Projects"), t("Explore"), t("Builders"), t("Tools")].map((text, index) => ({ text, accent: index === 0 })),
    footer: "vhouse.org",
  });
}
