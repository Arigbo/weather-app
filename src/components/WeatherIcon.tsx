import type { IconType } from "react-icons";
import {
  LuCloud,
  LuCloudDrizzle,
  LuCloudFog,
  LuCloudHail,
  LuCloudLightning,
  LuCloudMoon,
  LuCloudRain,
  LuCloudRainWind,
  LuCloudSnow,
  LuCloudSun,
  LuMoon,
  LuSun,
} from "react-icons/lu";
import { cn } from "@/lib/cn";
import { describeCode } from "@/lib/weather/codes";

function pick(code: number, isDay: boolean): { Icon: IconType; tone: string } {
  const { group } = describeCode(code);
  switch (group) {
    case "clear":
      return isDay
        ? { Icon: LuSun, tone: "text-amber-500 dark:text-amber-300" }
        : { Icon: LuMoon, tone: "text-indigo-500 dark:text-indigo-200" };
    case "partly":
      return isDay
        ? { Icon: LuCloudSun, tone: "text-amber-500 dark:text-amber-300" }
        : { Icon: LuCloudMoon, tone: "text-indigo-500 dark:text-indigo-200" };
    case "cloudy":
      return { Icon: LuCloud, tone: "text-slate-500 dark:text-slate-300" };
    case "fog":
      return { Icon: LuCloudFog, tone: "text-slate-500 dark:text-slate-300" };
    case "drizzle":
      return { Icon: LuCloudDrizzle, tone: "text-sky-600 dark:text-sky-300" };
    case "rain":
      return code === 65 || code === 82
        ? { Icon: LuCloudRainWind, tone: "text-blue-600 dark:text-blue-300" }
        : { Icon: LuCloudRain, tone: "text-sky-600 dark:text-sky-300" };
    case "snow":
      return { Icon: LuCloudSnow, tone: "text-cyan-600 dark:text-cyan-200" };
    case "storm":
      return code === 95
        ? { Icon: LuCloudLightning, tone: "text-violet-600 dark:text-violet-300" }
        : { Icon: LuCloudHail, tone: "text-violet-600 dark:text-violet-300" };
  }
}

export function WeatherIcon({
  code,
  isDay = true,
  className,
  title,
}: {
  code: number;
  isDay?: boolean;
  className?: string;
  /** Pass a label when the icon carries meaning not repeated in nearby text. */
  title?: string;
}) {
  const { Icon, tone } = pick(code, isDay);
  return (
    <Icon
      className={cn("shrink-0", tone, className)}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      title={title}
    />
  );
}
