"use client";

import { useSyncExternalStore } from "react";

const storageKey = "vhouse:festive-motion";
const changeEvent = "vhouse:festive-motion";

function subscribe(notify: () => void) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener("change", notify);
  window.addEventListener("storage", notify);
  window.addEventListener(changeEvent, notify);
  return () => {
    preference.removeEventListener("change", notify);
    window.removeEventListener("storage", notify);
    window.removeEventListener(changeEvent, notify);
  };
}

let unsaved: boolean | undefined;
function read() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try { return localStorage.getItem(storageKey) !== "off"; } catch { return unsaved ?? true; }
}

export function setFestiveMotion(on: boolean) {
  unsaved = on;
  try { localStorage.setItem(storageKey, on ? "on" : "off"); } catch { /* Keep this tab usable without storage. */ }
  window.dispatchEvent(new Event(changeEvent));
}

/** False on the server, with reduced motion, and after the visitor pauses the decoration. */
export function useFestiveMotion() {
  return useSyncExternalStore(subscribe, read, () => false);
}
