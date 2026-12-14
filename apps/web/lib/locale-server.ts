import { headers } from "next/headers";
import { resolveLocale, translator } from "./locale";

export async function getLocale() {
  return resolveLocale((await headers()).get("x-vhouse-locale") ?? undefined);
}

export async function getTranslator() {
  return translator(await getLocale());
}
