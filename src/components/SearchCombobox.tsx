"use client";
import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LuHistory, LuLocateFixed, LuMapPin, LuSearch, LuStar, LuX } from "react-icons/lu";
import { useLocate } from "@/hooks/useLocate";
import { usePlaceSearch } from "@/hooks/useWeather";
import { cn } from "@/lib/cn";
import { describePlace } from "@/lib/weather/client";
import type { Place } from "@/lib/weather/types";
import { recentPlacesAtom, savedPlacesAtom, selectPlaceAtom } from "@/state/atoms";
import { Spinner } from "./ui";

export function flagEmoji(countryCode?: string): string {
  if (!countryCode || countryCode.length !== 2) return "";
  return String.fromCodePoint(...[...countryCode.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

type Option =
  | { kind: "locate"; key: string }
  | { kind: "place"; key: string; place: Place; source: "saved" | "recent" | "result" };

export function SearchCombobox({
  autoFocus,
  className,
  size = "md",
}: {
  autoFocus?: boolean;
  className?: string;
  size?: "md" | "lg";
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const saved = useAtomValue(savedPlacesAtom);
  const recent = useAtomValue(recentPlacesAtom);
  const selectPlace = useSetAtom(selectPlaceAtom);
  const { locate, locating } = useLocate();
  const search = usePlaceSearch(query);
  const searching = query.trim().length >= 2;

  const options: Option[] = useMemo(() => {
    if (searching) {
      return (search.data ?? []).map((place) => ({
        kind: "place" as const,
        key: `r-${place.id}-${place.name}`,
        place,
        source: "result" as const,
      }));
    }
    const savedIds = new Set(saved.map((p) => p.id));
    return [
      { kind: "locate" as const, key: "locate" },
      ...saved.map((place) => ({ kind: "place" as const, key: `s-${place.id}`, place, source: "saved" as const })),
      ...recent
        .filter((p) => !savedIds.has(p.id))
        .slice(0, 4)
        .map((place) => ({ kind: "place" as const, key: `h-${place.id}`, place, source: "recent" as const })),
    ];
  }, [searching, search.data, saved, recent]);

  useEffect(() => setActive(0), [query, options.length]);

  // "/" focuses search from anywhere, like most search-first apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const choose = async (opt: Option | undefined) => {
    if (!opt) return;
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    if (opt.kind === "locate") await locate();
    else selectPlace(opt.place);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open) choose(options[active]);
    } else if (e.key === "Escape") {
      if (query) setQuery("");
      else {
        setOpen(false);
        inputRef.current?.blur();
      }
    }
  };

  const showList = open && (options.length > 0 || searching);
  const activeId = showList && options[active] ? `${listId}-${options[active].key}` : undefined;
  const lg = size === "lg";

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div
        className={cn(
          "flex items-center gap-2 rounded-full border border-hairline bg-white/70 px-3.5 transition focus-within:bg-white focus-within:shadow-md dark:bg-white/10 dark:focus-within:bg-slate-800",
          lg ? "h-12" : "h-10",
        )}
      >
        <LuSearch aria-hidden className="shrink-0 text-ink-muted" />
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          aria-label="Search for a city"
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search city or town"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted",
            lg ? "text-base" : "text-sm",
          )}
        />
        {search.isFetching && searching ? (
          <Spinner className="text-ink-muted" />
        ) : query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="rounded-full p-1 text-ink-muted hover:text-ink"
          >
            <LuX />
          </button>
        ) : (
          <kbd className="hidden rounded border border-hairline px-1.5 text-[10px] font-medium text-ink-muted sm:inline">
            /
          </kbd>
        )}
      </div>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Locations"
          className="glass-strong absolute inset-x-0 top-full z-50 mt-2 max-h-[min(24rem,60vh)] overflow-y-auto rounded-2xl p-1.5"
        >
          {searching && !search.isFetching && options.length === 0 && (
            <li className="px-3 py-3 text-sm text-ink-muted" role="presentation">
              {search.isError ? "Search is unavailable right now." : `No places match “${query.trim()}”.`}
            </li>
          )}
          {options.map((opt, i) => {
            const isActive = i === active;
            const id = `${listId}-${opt.key}`;
            const base = cn(
              "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
              isActive && "bg-blue-600/10 dark:bg-white/10",
            );
            if (opt.kind === "locate") {
              return (
                <li
                  key={opt.key}
                  id={id}
                  role="option"
                  aria-selected={isActive}
                  className={cn(base, "font-medium text-blue-700 dark:text-blue-300")}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(opt)}
                >
                  {locating ? <Spinner /> : <LuLocateFixed aria-hidden />}
                  Use my current location
                </li>
              );
            }
            const Icon = opt.source === "saved" ? LuStar : opt.source === "recent" ? LuHistory : LuMapPin;
            const sub = describePlace(opt.place);
            return (
              <li
                key={opt.key}
                id={id}
                role="option"
                aria-selected={isActive}
                className={base}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(opt)}
              >
                <Icon aria-hidden className={cn("shrink-0 text-ink-muted", opt.source === "saved" && "text-amber-500")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{opt.place.name}</span>
                  {sub && <span className="block truncate text-xs text-ink-muted">{sub}</span>}
                </span>
                <span aria-hidden className="text-base">{flagEmoji(opt.place.countryCode)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
