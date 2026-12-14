"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { useLocale } from "./locale-provider";
import { localePath } from "../../lib/locale-path";

export default function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
  const locale = useLocale();
  const localized = typeof href === "string" ? localePath(href, locale)
    : { ...href, pathname: href.pathname ? localePath(href.pathname, locale) : href.pathname };
  return <NextLink {...props} href={localized} />;
}
