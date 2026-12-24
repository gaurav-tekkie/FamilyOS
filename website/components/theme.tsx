"use client";

import { useSyncExternalStore } from "react";
import { IconMoon, IconSun } from "./icons";

type Theme = "light" | "dark";

function apply(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
  window.localStorage.setItem("familyos-theme", theme);
  window.dispatchEvent(new Event("familyos-theme"));
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("familyos-theme", onStoreChange);
  return () => window.removeEventListener("familyos-theme", onStoreChange);
}

function snapshot(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, snapshot, () => "light" as Theme);

  function toggle() {
    apply(theme === "dark" ? "light" : "dark");
  }

  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-navy-900/10 bg-white/70 text-navy-900 dark:border-white/15 dark:bg-white/5 dark:text-white"
    >
      {theme === "dark" ? <IconSun /> : <IconMoon />}
    </button>
  );
}
