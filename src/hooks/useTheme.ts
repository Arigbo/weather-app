"use client";
import { useAtomValue } from "jotai";
import { useEffect } from "react";
import { themeAtom } from "@/state/atoms";

/** Applies the theme preference to <html data-theme>, following the OS when "system". */
export function useApplyTheme() {
  const pref = useAtomValue(themeAtom);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = pref === "dark" || (pref === "system" && mq.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b1220" : "#5aa7f0");
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [pref]);
}
