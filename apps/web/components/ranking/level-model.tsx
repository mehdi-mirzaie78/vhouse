"use client";

import { useEffect, useRef, useState } from "react";
import type { Category } from "../../lib/types";
import { LevelCrest } from "./level-crest";
import type { LevelSceneHandle } from "./level-scene";
import styles from "./level-model.module.css";

export const tierColors = ["#8bc7ff", "#75e8c2", "#ffa5c9", "#ca9cff", "#ffd075"];

function canUseWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * The 3D level model. It loads three.js only once the model is on screen, renders while visible,
 * and shows the drawn crest until WebGL is ready or when WebGL is unavailable.
 */
export function LevelModel({ level, category, className }: { level: number; category: Category; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!element || !canUseWebGL()) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let handle: LevelSceneHandle | undefined;
    let visible = false;
    let cancelled = false;
    const update = () => handle?.setRunning(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !handle && canvas.current) {
        import("./level-scene").then(({ createLevelScene }) => {
          if (cancelled || handle || !canvas.current) return;
          handle = createLevelScene(canvas.current, { level, color: tierColors[level - 1] ?? tierColors[0], animate: !still });
          setLive(true);
          update();
        }).catch(() => undefined);
      }
      update();
    }, { threshold: .2 });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelled = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      handle?.dispose();
      setLive(false);
    };
  }, [level]);

  return (
    <div ref={root} className={`${styles.model} ${className ?? ""}`} data-live={live || undefined} aria-hidden="true">
      <canvas ref={canvas} />
      {!live && <div className={styles.poster}><LevelCrest category={category} level={level} compact /></div>}
    </div>
  );
}
