import { redirect } from "../../lib/locale-redirect";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; oauthError?: string | string[] }> }) {
  const { next, oauthError } = await searchParams;
  const query = new URLSearchParams();
  if (typeof next === "string") query.set("next", next);
  if (typeof oauthError === "string") query.set("oauthError", oauthError);
  const suffix = query.toString();
  await redirect(`/login${suffix ? `?${suffix}` : ""}`);
}
