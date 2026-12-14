import styles from "./tier-glyph.module.css";

/** Hand-drawn, animated glyphs for the five project levels: sprout, bolt, medal, rocket, crown. Drawn in currentColor with white light. */
export function TierGlyph({ level, size = 18 }: { level: number; size?: number }) {
  return (
    <svg className={styles.glyph} data-level={level} width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      {level <= 1 && <>
        <path className={styles.soil} d="M9.5 26.5h13" />
        <g className={styles.sprout}>
          <path className={styles.stem} d="M16 26v-9.5" />
          <path className={styles.leafLeft} d="M16 19.5c-.6-4-3.6-6.3-8-6 .4 4 3.6 6.4 8 6z" />
          <path className={styles.leafRight} d="M16 16.5c.4-5 3.8-8.2 8.8-8-.2 5-3.8 8.2-8.8 8z" />
          <path className={styles.light} d="M19 13.5c1.2-1.6 2.6-2.5 4-2.9" />
        </g>
      </>}
      {level === 2 && <>
        <path className={styles.bolt} d="M18.5 3.5 8 18h7l-2.5 10.5L24 13h-7.3z" />
        <path className={styles.light} d="M17 7.5 12 14.5" />
        <path className={styles.spark} d="M24.5 4.5v3M23 6h3" />
        <path className={styles.spark} d="M7 23.5v3M5.5 25h3" />
        <circle className={styles.spark} cx="26" cy="20" r="1.1" />
      </>}
      {level === 3 && <g className={styles.medal}>
        <path className={styles.ribbon} d="M10.5 3h4.2l3.3 7.5-3.4 2.3zM21.5 3h-4.2l-1.6 3.6 2.6 6.2 3.2-2.3z" />
        <circle className={styles.coin} cx="16" cy="20" r="8" />
        <path className={styles.star} d="m16 15.2 1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" />
        <path className={styles.shine} d="M10.5 22.5a6 6 0 0 1 4-8" />
      </g>}
      {level === 4 && <>
        <path className={styles.trail} d="M12 29.5v-2M16 31v-2.5M20 29.5v-2" />
        <path className={styles.flame} d="M13.4 22c-.2 3.2 1.1 5.4 2.6 7 1.5-1.6 2.8-3.8 2.6-7z" />
        <g className={styles.rocket}>
          <path className={styles.fin} d="M11.6 15.5 7.5 20.5l.6 2.3 4.6-1.6zM20.4 15.5l4.1 5-.6 2.3-4.6-1.6z" />
          <path className={styles.body} d="M16 2.5c4.4 3.2 6.2 8 5.6 14.2L19.8 22h-7.6l-1.8-5.3C9.8 10.5 11.6 5.7 16 2.5z" />
          <circle className={styles.window} cx="16" cy="11.5" r="2.6" />
          <path className={styles.light} d="M13.2 6.8c-.9 1.4-1.4 3-1.6 4.7" />
        </g>
      </>}
      {level >= 5 && <>
        <g className={styles.crown}>
          <path className={styles.body} d="M6 23.5 4.5 10.5l6.5 5.2L16 7l5 8.7 6.5-5.2-1.5 13z" />
          <path className={styles.band} d="M6.6 27h18.8" />
          <circle className={styles.gem} cx="16" cy="19" r="1.9" />
          <circle className={styles.gem} cx="10.5" cy="20" r="1.2" />
          <circle className={styles.gem} cx="21.5" cy="20" r="1.2" />
        </g>
        <path className={styles.sparkle} d="M4 2.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5C3.1 4.7 3.7 4.1 4 2.5z" />
        <path className={styles.sparkle} d="M27.5 1.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z" />
        <path className={styles.sparkle} d="M16 .5c.2 1.1.6 1.5 1.7 1.7-1.1.2-1.5.6-1.7 1.7-.2-1.1-.6-1.5-1.7-1.7C15.4 2 15.8 1.6 16 .5z" />
      </>}
    </svg>
  );
}
