import type { Metadata } from "next";
import { getTranslator } from "../../../lib/locale-server";
import { ToolAdvisor } from "../../../components/feature/tool-advisor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return {
    title: t("AI tool advisor"),
    description: t("Describe your work in one sentence and get tailored AI tool picks, costs, access from Iran and a practical first step."),
  };
}

export default function ToolAdvisorPage() {
  return <ToolAdvisor />;
}
