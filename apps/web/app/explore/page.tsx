import { Explore } from "../../components/feature/explore";
import { getTranslator } from "../../lib/locale-server";

export async function generateMetadata() {
  const t = await getTranslator();
  return { title: t("Explore") };
}

export default function ExplorePage() {
  return <Explore />;
}
