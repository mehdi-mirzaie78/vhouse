"use client";

import { useMemo } from "react";
import { usePathname as nextPathname, useRouter as nextRouter } from "next/navigation";
import { useLocale } from "../components/ui/locale-provider";
import { localePath, stripLocale } from "./locale-path";

export function usePathname() {
  return stripLocale(nextPathname());
}

export function useRouter() {
  const router = nextRouter();
  const locale = useLocale();
  return useMemo(() => ({
    ...router,
    push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(localePath(href, locale), options),
    replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(localePath(href, locale), options),
    prefetch: (href: string, options?: Parameters<typeof router.prefetch>[1]) => router.prefetch(localePath(href, locale), options),
  }), [router, locale]);
}
