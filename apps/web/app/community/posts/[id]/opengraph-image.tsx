import { getLocale } from "../../../../lib/locale-server";
import { translator } from "../../../../lib/locale";
import { localDigits, ogCard, ogSize } from "../../../../lib/og";
import { getPostPage } from "../../../../lib/public-pages";

export const alt = "vhouse community post";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getLocale();
  const t = translator(locale);
  const id = (await params).id;
  const post = await getPostPage(id);
  if (!post) return ogCard({ locale, title: t("Community"), footer: "vhouse.org" });
  return ogCard({
    locale,
    eyebrow: `${t("Community")} · ${post.maker.name}`,
    title: post.title,
    subtitle: post.body,
    pills: [
      { text: t("{count} replies", { count: localDigits(locale, post.replyCount) }), accent: true },
      ...(post.project ? [{ text: post.project.name }] : []),
    ],
    footer: `vhouse.org/community/posts/${id}`,
  });
}
