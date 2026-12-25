"use client";

import { Snowflake } from "lucide-react";
import { useTranslator } from "../ui/locale-provider";
import { setFestiveMotion, useFestiveMotion } from "./use-festive-motion";
import styles from "./christmas.module.css";

/** String of bulbs hanging from the lower edge of the site header. */
export function HeaderLights() {
  const moving = useFestiveMotion();
  return <div className={styles.lights} data-moving={moving || undefined} aria-hidden="true" />;
}

export function FestiveToggle() {
  const t = useTranslator();
  const moving = useFestiveMotion();
  return <button type="button" className={`icon-button ${styles.toggle}`} aria-label={t("Snow and twinkling lights")} aria-pressed={moving}
    title={t(moving ? "Pause snow and lights" : "Play snow and lights")} onClick={() => setFestiveMotion(!moving)}>
    <Snowflake size={18} aria-hidden />
  </button>;
}

/** Drawn in a 60×44 box; the brim centre sits near (27, 36). */
function HatShape() {
  return <g strokeLinejoin="round" strokeLinecap="round">
    <path d="M8 34C11 17 20 5 33 5c10 0 17 7 20 18-5-4-9-5-12-3 3 5 5 9 5 14Z" fill="#e5414f" stroke="#7d1b2a" strokeWidth="2" />
    <path d="M14 30c3-11 9-19 18-20" fill="none" stroke="#ff8088" strokeWidth="2.5" />
    <path d="M41 20c-3 1-5 3-6 5" fill="none" stroke="#7d1b2a" strokeWidth="1.8" />
    <rect x="3" y="30" width="48" height="11" rx="5.5" fill="#f8fbff" stroke="#9fb2c2" strokeWidth="1.6" />
    <circle cx="53" cy="25" r="5.5" fill="#f8fbff" stroke="#9fb2c2" strokeWidth="1.6" />
  </g>;
}

export function BrandHat() {
  return <svg className={styles.brandHat} viewBox="0 0 60 44" aria-hidden="true"><HatShape /></svg>;
}

/** For use inside the reading buddy's 120×112 artwork, resting on its left prong. */
export function BuddyHat() {
  return <g transform="translate(-1 -6) rotate(-13 27 36) scale(.98)"><HatShape /></g>;
}

/** Turns the hero globe into a tree ornament. Shares the globe's 560×404 view box. */
export function OrnamentCap() {
  return <g strokeLinecap="round" strokeLinejoin="round">
    <path d="M282-120V49" stroke="#ffd479" strokeWidth="1.3" />
    <circle cx="282" cy="56" r="7" stroke="#ffd479" strokeWidth="2.2" />
    <path d="M264 66q18-6 36 0v14q-18 7-36 0Z" fill="#4a3a1c" stroke="#ffd479" strokeWidth="1.5" />
    <path d="M271 65v17m7.5-18v19m7.5-19v19m7.5-18v17" stroke="#ffd479" strokeWidth="1" opacity=".7" />
    <g fill="#5c1c2b" stroke="#ff7a85" strokeWidth="1.5">
      <path d="m279 84-20 31 9-1 4 8 14-35Zm6 0 18 32-8-2-5 8-11-35Z" />
      <path d="M281 80c-10-15-36-19-38-7s22 19 38 11Zm2 0c10-15 36-19 38-7s-22 19-38 11Z" />
      <path d="M277 80q-11-4-22-5m32 5q11-4 22-5" fill="none" opacity=".7" />
      <rect x="275" y="75" width="14" height="13" rx="4.5" fill="#8b2a3a" />
    </g>
  </g>;
}

/** Gift and tree sketches that replace the globe's usual satellites. */
export function FestiveSatellites() {
  return <g strokeLinecap="round" strokeLinejoin="round">
    <g transform="translate(82 100)" stroke="#6fd3a0" strokeWidth="1.3">
      <path d="M62 40h24l21 21" strokeDasharray="3 5" opacity=".65" />
      <path d="M29 4 16 23h7L10 41h9L4 60h50L39 41h9L35 23h7Z" fill="#12302a" />
      <path d="M20 23q9 6 18 0M15 41q14 8 28 0" opacity=".7" />
      <path d="M25 60v8h8v-8" stroke="#d6a56b" fill="#3a2a1d" />
      <path d="m29-6 2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8Z" fill="#5a4517" stroke="#ffd479" />
      <g stroke="none">
        <circle cx="27" cy="17" r="2" fill="#ff7a85" /><circle cx="22" cy="34" r="2" fill="#ffd479" />
        <circle cx="35" cy="32" r="2" fill="#d5fa62" /><circle cx="17" cy="53" r="2" fill="#d5fa62" />
        <circle cx="30" cy="50" r="2" fill="#ff7a85" /><circle cx="42" cy="54" r="2" fill="#8bd8ff" />
      </g>
    </g>
    <g transform="translate(367 255)" stroke="#ff8d96" strokeWidth="1.3">
      <path d="M-4 20h-14l-22-20" strokeDasharray="3 5" opacity=".65" />
      <path d="M3 24v26l29 15 29-15V24L32 39Z" fill="#43182a" />
      <path d="M32 39v26" />
      <path d="M-1 15 32-2l33 17-33 17Z" fill="#6e2537" />
      <path d="M-1 15v9l33 17 33-17v-9L32 32Z" fill="#571d2e" />
      <g stroke="#ffd479">
        <path d="m15 7 34 17v33M49 7 15 24v33" />
        <path d="M32 14C17 9 13-6 22-7s10 12 10 21Zm0 0c15-5 19-20 10-21s-10 12-10 21Z" fill="#5a4517" />
      </g>
    </g>
  </g>;
}
