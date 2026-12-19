import type { Metadata } from "next";
import { getTranslator } from "../../lib/locale-server";
import { Deployments } from "../../components/feature/deployments";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslator())("Deployments"), robots: { index: false, follow: false } };
}
export default async function DeploymentsPage({ searchParams }: { searchParams: Promise<{ project?: string; connection?: string }> }) {
  const query = await searchParams;
  return <Deployments initialProject={typeof query.project === "string" ? query.project : ""} connectionResult={typeof query.connection === "string" ? query.connection : ""} />;
}
