import { Explore } from "../../components/feature/explore";
import { getTranslator } from "../../lib/locale-server";

export async function generateMetadata() {
  const t = await getTranslator();
  const title = t("Explore");
  return { title, openGraph: { title: `${title} | vhouse`, url: "/explore" }, twitter: { title: `${title} | vhouse` } };
}

export default function ExplorePage() {
  return <Explore />;
}
