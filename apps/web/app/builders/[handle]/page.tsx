import { CollectionPage, collectionMetadata } from "../../../components/feature/collection";
import { isCollection } from "../../../lib/collections";
import { getTranslator } from "../../../lib/locale-server";
import type { Metadata } from "next";
import { MakerDetail } from "../../../components/feature/makers";
import { getMakerPage } from "../../../lib/public-pages";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslator();
  const { handle } = await params;
  const maker = await getMakerPage(handle);
  const path = "/builders/" + handle;
  if (!maker && isCollection(path)) return collectionMetadata(path);
  if (!maker) return { title: t("Builder") };
  const description = maker.bio || t("{name} on vhouse", { name: maker.name });
  return { title: maker.name, description, openGraph: { title: maker.name, description, type: "profile", url: `/builders/${maker.handle}` }, twitter: { card: "summary_large_image", title: maker.name, description } };
}

export default async function MakerPage({ params }: Props) {
  const { handle } = await params;
  const maker = await getMakerPage(handle);
  const path = "/builders/" + handle;
  if (!maker && isCollection(path)) return <CollectionPage path={path} />;
  return <MakerDetail key={handle} handle={handle} initialMaker={maker} />;
}
