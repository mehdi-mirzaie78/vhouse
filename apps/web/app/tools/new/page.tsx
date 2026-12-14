import { getTranslator } from "../../../lib/locale-server";
import type { Metadata } from "next";
import { ToolComposer } from "../../../components/feature/tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("Submit a tool") };
}

export default function NewToolPage() {
  return <ToolComposer />;
}
