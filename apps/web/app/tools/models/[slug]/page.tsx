import type { Metadata } from "next";
import { EntryPage, entryMetadata } from "../../../../components/ai-directory/entry-page";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return entryMetadata("model", (await params).slug);
}

export default async function Page({ params }: Props) {
  return <EntryPage kind="model" slug={(await params).slug} />;
}
