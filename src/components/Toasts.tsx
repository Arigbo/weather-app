"use client";
import { useAtom } from "jotai";
import { LuCircleAlert, LuCircleCheck, LuInfo, LuX } from "react-icons/lu";
import { cn } from "@/lib/cn";
import { toastsAtom } from "@/state/atoms";

export function Toasts() {
  const [toasts, setToasts] = useAtom(toastsAtom);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 pb-[env(safe-area-inset-bottom)]"
    >
      {toasts.map((t) => {
        const Icon = t.tone === "error" ? LuCircleAlert : t.tone === "success" ? LuCircleCheck : LuInfo;
        return (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className="glass-strong pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl px-4 py-3 text-sm text-ink animate-fade-up"
          >
            <Icon
              aria-hidden
              className={cn(
                "mt-0.5 shrink-0 text-base",
                t.tone === "error" ? "text-red-600 dark:text-red-400" : t.tone === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600",
              )}
            />
            <p className="flex-1">{t.message}</p>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setToasts((ts) => ts.filter((x) => x.id !== t.id))}
              className="text-ink-muted hover:text-ink"
            >
              <LuX />
            </button>
          </div>
        );
      })}
    </div>
  );
}
