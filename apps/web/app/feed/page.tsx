import { redirect } from "../../lib/locale-redirect";

export default async function FeedRedirect({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  await redirect(`/community${query.size ? `?${query}` : ""}`);
}
