"use client";
import { useSetAtom } from "jotai";
import Link from "next/link";
import { LuCloudSun, LuLocateFixed, LuSettings } from "react-icons/lu";
import { useLocate } from "@/hooks/useLocate";
import { settingsOpenAtom } from "@/state/atoms";
import { SearchCombobox } from "./SearchCombobox";
import { IconButton, Spinner } from "./ui";

export function TopBar({ showSearch = true }: { showSearch?: boolean }) {
  const openSettings = useSetAtom(settingsOpenAtom);
  const { locate, locating } = useLocate();
  return (
    <header className="sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <div className="glass mx-auto flex max-w-6xl items-center gap-2 rounded-full py-1.5 pr-1.5 pl-3 sm:gap-3">
        <Link href="/" className="flex shrink-0 items-center gap-1.5 font-semibold tracking-tight text-ink" aria-label="Weather home">
          <LuCloudSun aria-hidden className="size-6 text-amber-500 dark:text-amber-300" />
          <span className="hidden sm:inline">Weather</span>
        </Link>
        {showSearch ? <SearchCombobox className="min-w-0 flex-1 sm:mx-auto sm:max-w-md" /> : <div className="flex-1" />}
        {showSearch && (
          <IconButton label="Use my current location" onClick={locate} disabled={locating}>
            {locating ? <Spinner /> : <LuLocateFixed />}
          </IconButton>
        )}
        <IconButton label="Settings" onClick={() => openSettings(true)}>
          <LuSettings />
        </IconButton>
      </div>
    </header>
  );
}
