import type { Metadata } from "next";
import { EntryPage, entryMetadata } from "../../../../components/ai-directory/entry-page";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return entryMetadata("hardware", (await params).slug);
}

export default async function Page({ params }: Props) {
  return <EntryPage kind="hardware" slug={(await params).slug} />;
}
