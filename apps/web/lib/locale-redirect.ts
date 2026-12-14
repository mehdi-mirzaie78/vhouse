import { redirect as nextRedirect } from "next/navigation";
import { getLocale } from "./locale-server";
import { localePath } from "./locale-path";

export async function redirect(path: string): Promise<never> {
  nextRedirect(localePath(path, await getLocale()));
}
