# Weather

A fast, installable weather app: current conditions, the next 24 hours, a 7-day outlook and detailed readings (UV, wind, humidity, air quality, sunrise/sunset), with **alerts and notifications** for rain, storms, extreme temperatures and an optional daily summary.

Built with Next.js 15 (App Router), React 19, TanStack Query, Jotai and Tailwind CSS 4. Forecast data comes from [Open-Meteo](https://open-meteo.com/), which needs **no API key**.

## Features

- **At a glance:** a large current-conditions card with a plain-language headline ("Rain likely around 4 PM (70%)"), feels-like temperature, and today's high/low.
- **Hourly and daily:** a scrollable 24-hour strip with rain chances and sunrise/sunset markers, plus 7-day rows with temperature-range bars that expand into full day details.
- **Details:** UV with risk band, wind with compass direction, humidity and dew point, precipitation, visibility, pressure, a sun arc, and US AQI with PM2.5.
- **Places:** keyboard-friendly search (press `/`), use-my-location, starred places with live temperatures, and recent searches. Everything is saved on the device.
- **Settings:** °C/°F, 12/24-hour clock, and light, dark or automatic theme. The background shifts with conditions and time of day.
- **Resilience:** instant repeat visits from the cached forecast, an offline banner, retry on error, auto-refresh every 15 minutes, and an offline app shell.
- **Accessibility:** semantic landmarks, screen-reader summaries for the hourly and daily rows, ARIA combobox search, visible focus, and reduced-motion support.
- **Installable** as a PWA on desktop, Android and iOS.

## Notifications

Alerts always appear in the app. Under **Settings → Notifications** you can also receive them as system notifications and choose which kinds you want:

| Alert | Trigger |
| --- | --- |
| Rain / snow | Precipitation chance ≥ your threshold (default 60%) within 6 h |
| Severe weather | Thunderstorm, heavy rain/snow or violent showers within 12 h; gusts ≥ 70 km/h |
| Extreme temperature | Feels-like ≥ 35 °C or ≤ −10 °C within 12 h |
| High UV | Today's UV index ≥ 8 |
| Daily summary | At your chosen local time |

The app uses the best delivery path available, in this order:

1. **Push** works even with the app closed. It needs the server set up as described below.
2. **Background sync** works for installed apps on Chromium browsers, which check about once an hour.
3. **While open** works whenever the app is open in a tab, including a background tab.

Each event is announced once (deduplicated by alert id across all three paths), and at most three notifications are sent per check. On iPhone and iPad, web notifications only work after **Share → Add to Home Screen**.

### Enabling server push

1. Generate VAPID keys with `npx web-push generate-vapid-keys`.
2. Create a free [Upstash Redis](https://upstash.com/) database, or add Vercel KV to the project.
3. Set the variables from [`.env.example`](.env.example) on your deployment.
4. Call `GET /api/cron/alerts` with `Authorization: Bearer $CRON_SECRET` once an hour. The included GitHub Actions workflow (`.github/workflows/weather-alerts.yml`) does this once you add the repository secrets `ALERTS_CRON_URL` and `CRON_SECRET`. On Vercel Pro you can use Vercel Cron instead. Hobby plans only allow daily crons, which is too infrequent for rain alerts.

In `next dev` an in-memory store is used, so you only need the VAPID keys to try push locally.

## Development

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (alerts, units, time, push, service worker)
npm run lint
npm run typecheck
npm run build
```

### Project layout

```
src/
  app/                 layout, page, PWA manifest, API routes
    api/alerts         evaluates alerts for background sync
    api/push/*         push config, subscribe/unsubscribe, test send
    api/cron/alerts    hourly push sweep
  components/          UI (Hero, HourlyForecast, DailyForecast, DetailsGrid, …)
  hooks/               data fetching, geolocation, notifications, theme
  lib/
    alerts.ts          pure alert rules shared by browser, server and cron
    weather/           Open-Meteo client, types, WMO weather codes
    push/              subscription store, sender, input validation
  state/atoms.ts       persisted user state
public/sw.js           service worker: push, clicks, background sync, offline shell
tests/                 Vitest suites
```

### Design notes

- **One alert engine.** `lib/alerts.ts` is pure and used everywhere, so the in-app panel, background sync and server push always agree.
- **Metric in, units out.** Forecasts are fetched once in metric and converted for display, so changing units never refetches.
- **Location-local time.** Open-Meteo returns wall-clock times for the location. They are formatted as UTC so the viewer's own timezone never shifts them.
- **Push endpoints are allow-listed** (FCM, Mozilla, Apple, WNS) so the server can't be used to send requests to arbitrary hosts.

Weather data by [Open-Meteo.com](https://open-meteo.com/) under CC BY 4.0. The free API is for non-commercial use; see their terms if you plan to commercialise.
