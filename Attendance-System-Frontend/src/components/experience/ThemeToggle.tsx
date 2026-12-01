"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  window.addEventListener("attendance-theme", listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener("attendance-theme", listener);
    window.removeEventListener("storage", listener);
  };
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme || "dark",
    () => "dark",
  );
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("attendance-theme", next); } catch {}
    window.dispatchEvent(new Event("attendance-theme"));
  }
  return (
    <button type="button" className="icon-button" onClick={toggle}
      aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
      title={theme === "dark" ? "Use light theme" : "Use dark theme"}>
      {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
