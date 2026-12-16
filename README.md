# Trellis

Trellis is a garden planner and planting calendar app with a Next.js web planner and SEO plant library, a Payload CMS backend, and an Expo / React Native mobile app.

## Features

- **Morning Web Planner (`/`)** — Warm morning planner workspace synced live with an interactive mobile preview (`Today`, `Calendar`, `Beds`, `Journal`, `Seeds`) inspired by `workshop/trellis/01-morning.html`.
- **Plant Reference & SEO (`/plants`, `/plants/[slug]`, `/zones/[zone]/what-to-plant`)** — Growing guides, frost-date planting windows, spacing specs, companion planting links, and USDA hardiness zone hubs.
- **Payload CMS Backend (`/admin`)** — Manage `plants`, `plant-families`, `zones`, `task-templates`, `gardens`, `beds`, `plantings`, `journal-entries`, `seed-inventory`, and `reminders`.
- **Mobile App (`apps/mobile`)** — Expo Router React Native app with onboarding wizard (location & USDA zone detection), planting calendar, visual bed layout editor, garden journal with offline queue, seed inventory, and RevenueCat-backed paywall (`Free for 5 plants · $2.99/mo · $24.99/yr · $59.99 lifetime`).

## Local setup

Use the Node.js and pnpm versions supported by [package.json](package.json).

```bash
cp .env.example .env
pnpm install --frozen-lockfile
```

Set these values in `.env`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | MongoDB connection, for example `mongodb://127.0.0.1:27017/trellis_local`. |
| `PAYLOAD_SECRET` | Strong secret for Payload authentication. |
| `SERVER_URL` | Public server origin, such as `http://localhost:3000`. |
| `CRON_SECRET` | Secret for authenticated job requests. |
| `PREVIEW_SECRET` | Secret for draft preview requests. |

```bash
pnpm dev
```

Open `http://localhost:3000/admin` to create the first Admin account and click **Seed Trellis plant catalog** on the dashboard (or run `pnpm seed:trellis`). Open `http://localhost:3000` for the Trellis Morning web planner.

The seed adds missing records to **Plants**, **Plant Families**, **Zones**, and **Task Templates** under **Trellis Catalog** in admin. Existing entries and companion edits are preserved on reruns. To refresh unreviewed seeded records after catalog updates, run `pnpm seed:trellis sync`. To also create the optional demo garden, run `pnpm seed:trellis demo`.

## Mobile app

```bash
cd apps/mobile
pnpm install --frozen-lockfile
pnpm generate:icons
pnpm start
```

## API & Subscriptions

The mobile & web API lives under `/api/mobile/v1` and `/api/trellis/*`:

- `POST /api/mobile/v1/zone-lookup` / `POST /api/trellis/zone-lookup` — Location/coordinates to USDA zone and frost dates.
- `POST /api/mobile/v1/plantings/generate-calendar` — Frost-window planting calendar calculation.
- `POST /api/trellis/revenuecat/webhook` — Mirrors RevenueCat subscription entitlements onto `users.entitlements` (`free` | `pro` | `lifetime`).
- Free-tier enforcement (`FREE_MAX_DISTINCT_PLANTS = 5`, `FREE_MAX_GARDENS = 1`) is enforced server-side in Payload `beforeChange` hooks on `gardens` and `plantings`.

## Development

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the web app and Payload admin. |
| `pnpm build` / `pnpm start` | Build / run the production server. |
| `pnpm exec tsc --noEmit` | Check TypeScript. |
| `pnpm lint` | Run ESLint. |
| `pnpm generate:types` | Regenerate Payload types after schema changes. |
| `pnpm generate:importmap` | Regenerate the admin component import map. |
| `pnpm test:int` | Run Vitest unit and integration tests. |
| `pnpm test:e2e` | Run Playwright tests. |
