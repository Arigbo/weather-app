import { LuCloudOff, LuRefreshCw, LuWifiOff } from "react-icons/lu";
import { Button } from "./ui";

export function ForecastSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading forecast" className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="glass rounded-[2rem] p-7">
          <div className="skeleton h-7 w-40" />
          <div className="skeleton mt-2 h-4 w-56" />
          <div className="mt-6 flex items-center gap-4">
            <div className="skeleton size-24 rounded-full" />
            <div className="skeleton h-24 w-40" />
          </div>
          <div className="skeleton mt-6 h-4 w-3/4" />
        </div>
        <div className="glass rounded-3xl p-5">
          <div className="skeleton h-4 w-28" />
          <div className="mt-4 flex gap-3">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="skeleton h-24 w-14" />
            ))}
          </div>
        </div>
      </div>
      <div className="glass rounded-3xl p-5">
        <div className="skeleton h-4 w-32" />
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="skeleton mt-4 h-6" />
        ))}
      </div>
    </div>
  );
}

export function ErrorState({ message, offline, onRetry }: { message: string; offline: boolean; onRetry: () => void }) {
  const Icon = offline ? LuWifiOff : LuCloudOff;
  return (
    <div role="alert" className="glass mx-auto mt-10 max-w-md rounded-[2rem] p-8 text-center animate-fade-up">
      <Icon aria-hidden className="mx-auto size-12 text-ink-muted" />
      <h2 className="mt-4 text-xl font-semibold text-ink">{offline ? "You're offline" : "Couldn't load the forecast"}</h2>
      <p className="mt-2 text-sm text-ink-soft">
        {offline ? "Reconnect to the internet to get the latest forecast." : message}
      </p>
      <Button onClick={onRetry} className="mt-6">
        <LuRefreshCw aria-hidden /> Try again
      </Button>
    </div>
  );
}
