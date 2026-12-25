"use client";

import { useTranslator } from "../ui/locale-provider";
import Link from "../ui/locale-link";
import { season } from "../../lib/season";
import { BrandHat } from "../season/christmas";

export function Brand() {
  const t = useTranslator();
  return (
    <Link href="/" className="brand" aria-label={t("vhouse home")} dir="ltr">
      <img className="brand-mark" src="/brand/vhouse-mark-transparent.png" width="40" height="40" alt="" aria-hidden="true" />
      <span>house</span>
      {season && <BrandHat />}
    </Link>
  );
}
