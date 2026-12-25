"use client";

import { useState } from "react";
import styles from "./directory.module.css";

const tones = ["lime", "cyan", "violet", "orange", "rose"] as const;

function tone(name: string) {
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) >>> 0;
  return tones[hash % tones.length];
}

/** The product's own site icon, served from our API, over a lettered tile that stays when there is no icon. */
export function Logo({ kind = "tool", slug, name, size = "medium" }: {
  /** "none" shows the lettered tile only. */
  kind?: "tool" | "company" | "none";
  slug: string;
  name: string;
  size?: "small" | "medium" | "large";
}) {
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const letter = /[\p{L}\p{N}]/u.exec(name)?.[0]?.toUpperCase() ?? "?";
  return (
    <span className={styles.logo} data-size={size} data-tone={tone(name)} data-ready={state === "ready" || undefined} aria-hidden>
      <span>{letter}</span>
      {kind !== "none" && slug && state !== "missing" && (
        // The icon can finish loading before hydration, so the ref checks for that as well.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/ai/logos/${kind}/${encodeURIComponent(slug)}`} alt="" loading="lazy" decoding="async" width={48} height={48}
          ref={(image) => {
            if (image?.complete && state === "loading") setState(image.naturalWidth > 0 ? "ready" : "missing");
          }}
          onLoad={() => setState("ready")} onError={() => setState("missing")} />
      )}
    </span>
  );
}
