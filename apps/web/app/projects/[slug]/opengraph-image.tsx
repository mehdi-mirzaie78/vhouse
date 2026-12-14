import { getLocale } from "../../../lib/locale-server";
import { translator } from "../../../lib/locale";
import { imageData, localDigits, ogCard, ogSize } from "../../../lib/og";
import { getProjectPage } from "../../../lib/public-pages";
import { getProjectLevel } from "../../../lib/project-ranking";
import { categoryLabels, projectIcon, projectScreens } from "../../../lib/types";

export const alt = "vhouse project";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const locale = await getLocale();
  const t = translator(locale);
  const slug = (await params).slug;
  const project = await getProjectPage(slug);
  if (!project) return ogCard({ locale, title: t("Project"), footer: "vhouse.org" });
  const level = getProjectLevel(project.votes);
  const [icon, picture] = await Promise.all([
    imageData(projectIcon(project)?.url, 92, 92),
    imageData(projectScreens(project)[0]?.url, 440, 380, "inside"),
  ]);
  return ogCard({
    locale,
    eyebrow: project.maker.name,
    title: project.name,
    subtitle: project.tagline,
    icon,
    picture,
    pills: [
      { text: `${localDigits(locale, project.votes)} ${t("votes")}`, accent: true },
      { text: `${t("Level")} ${localDigits(locale, level.level)} – ${t(level.name)}` },
      { text: t(categoryLabels[project.category]) },
    ],
    footer: `vhouse.org/projects/${slug}`,
  });
}
