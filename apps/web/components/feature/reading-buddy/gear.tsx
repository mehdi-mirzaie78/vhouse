import type { Ref } from "react";
import styles from "../reading-buddy.module.css";

export function Mug() {
  return <g>
    <path d="M22 8h5q8 1 4 9-2 4-9 4" fill="none" stroke="#71878c" strokeWidth="4" />
    <path d="M2 5h23l-2 18q-8 7-19 0Z" fill="#36535c" stroke="#192e36" strokeWidth="1.5" />
    <path d="M5 8v12q3 3 5 3V9" fill="#68868a" />
    <ellipse cx="13.5" cy="5.5" rx="12" ry="4" fill="#f3d9ae" />
    <ellipse cx="13.5" cy="5.5" rx="9" ry="2.5" fill="#824831" />
    <path d="m9 5 4 1 4-2" stroke="#ffcf90" fill="none" />
    <path d="m9 12 4 8h4l5-9-5 1-2 4-2-4Z" fill="#d5fa62" />
  </g>;
}

export function Lighter() {
  return <g>
    <path d="m1 12 15-2-1 20-12 2-2-3Z" fill="#8767c4" stroke="#443456" />
    <path d="m4 14 9-1-1 14-8 1Z" fill="#c6a9ec" />
    <path d="m5 17 3 6 4-8" stroke="#50376a" strokeWidth="2" fill="none" />
    <path d="m1 12 1-7 12-1 2 6Z" fill="#bed0d1" stroke="#485962" />
    <circle cx="5" cy="4" r="3" fill="#607179" stroke="#d3dddb" />
    <path d="m9 7 3-.5" stroke="#485962" strokeDasharray="1 1" />
  </g>;
}

export function CigaretteStick({ lit, tip }: { lit?: boolean; tip?: Ref<SVGCircleElement> }) {
  return <g>
    <rect x="0" y="-2.5" width="32" height="5" rx="1" fill="#faf2db" stroke="#88867b" strokeWidth=".7" />
    <path d="M0-2.5h9v5H0Z" fill="#c58241" />
    <path d="M10-2.5v5" stroke="#bd9b44" />
    <path d="m16-2 3 4m4-4 3 4" stroke="#d1c9b8" />
    <circle ref={tip} cx="32" r="2.6" fill={lit ? "#ff7844" : "#767470"} className={lit ? styles.ember : ""} />
  </g>;
}

export function Orbit() {
  return <g transform="rotate(-23 17 13)">
    <circle cx="17" cy="13" r="8" fill="#a78bfa" stroke="#65538b" />
    <path d="M10 10q8 5 15 0m-16 5q9 6 15 0" fill="none" stroke="#dacbff" strokeWidth="1.2" />
    <path d="M9 10C-7 12 3 21 21 18c16-2 18-8 4-8" fill="none" stroke="#d5fa62" strokeWidth="2" />
  </g>;
}
