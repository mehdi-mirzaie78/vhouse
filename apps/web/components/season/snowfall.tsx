"use client";

import { useEffect, useRef } from "react";
import { useFestiveMotion } from "./use-festive-motion";
import styles from "./christmas.module.css";

type Flake = { x: number; y: number; size: number; speed: number; sway: number; phase: number; alpha: number };

export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moving = useFestiveMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!moving || !canvas || !context) return;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let flakes: Flake[] = [];

    function flake(): Flake {
      const depth = Math.random();
      return {
        x: Math.random() * width, y: Math.random() * height,
        size: 0.8 + depth * 1.9, speed: 14 + depth * 30, sway: 5 + Math.random() * 13,
        phase: Math.random() * Math.PI * 2, alpha: 0.22 + depth * 0.45,
      };
    }
    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = width * ratio;
      canvas!.height = height * ratio;
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(80, Math.round(width * height / 15000));
      flakes = Array.from({ length: count }, (_, index) => flakes[index] ?? flake());
    }
    function draw(now: number) {
      const step = Math.min((now - last) / 1000, 0.05);
      last = now;
      context!.clearRect(0, 0, width, height);
      context!.fillStyle = document.documentElement.dataset.theme === "light" ? "#7fa3bd" : "#f2f8ff";
      for (const item of flakes) {
        item.y += item.speed * step;
        if (item.y > height + 4) { item.y = -4; item.x = Math.random() * width; }
        context!.globalAlpha = item.alpha;
        context!.beginPath();
        context!.arc(item.x + Math.sin(now / 1700 + item.phase) * item.sway, item.y, item.size, 0, Math.PI * 2);
        context!.fill();
      }
      frame = requestAnimationFrame(draw);
    }
    resize();
    frame = requestAnimationFrame((now) => { last = now; draw(now); });
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      context.clearRect(0, 0, width, height);
    };
  }, [moving]);

  return <canvas ref={canvasRef} className={styles.snow} aria-hidden="true" />;
}
