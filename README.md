# Bindex

Bindex is a home inventory app for organizing items by home, room, and container. It combines a Next.js web app, a Payload CMS backend, and an Expo / React Native mobile app. MongoDB stores homes, rooms, containers, items, and checklists.

[![Open Bindex on the web](https://img.shields.io/badge/Web-Open_Bindex-2D6A4F?style=for-the-badge&logo=googlechrome&logoColor=white)](https://bindex.formable.app) [![Download Bindex on the App Store](https://img.shields.io/badge/App_Store-Download-0D96F6?style=for-the-badge&logo=apple&logoColor=white)](https://apps.apple.com/us/app/bindex-home-inventory/id6848941811) [![Join the Bindex TestFlight beta](https://img.shields.io/badge/TestFlight-Join_Beta-0D96F6?style=for-the-badge&logo=testflight&logoColor=white)](https://testflight.apple.com/join/6nx8kv2F)

## Features

- **Home inventory** — Organize rooms, containers, and items, then search and filter what you own.
- **Container labels and lookup** — Generate QR labels, print them, and open a container by scanning its code.
- **Checklists** — Combine tasks and inventory bins in a packing list, then check them off as you go.
- **Mobile app** — Sign in to a Bindex server, browse inventory, scan codes, and work with cached inventory while offline.
- **Starter inventory** — Create sample inventory for a new account and export inventory as JSON.
- **Admin tools** — Manage users, inventory, media, pages, and other CMS content through Payload at `/admin`.

## Screenshots

| iPhone Home | iPhone Rooms | iPhone Lists |
|:---:|:---:|:---:|
| ![Bindex iPhone Home screen showing the home inventory overview](appstore-assets/iPhone/01-home.png) | ![Bindex iPhone Rooms screen showing rooms and containers](appstore-assets/iPhone/02-rooms.png) | ![Bindex iPhone Lists screen showing inventory checklists](appstore-assets/iPhone/03-lists.png) |

| iPad Home | iPad Camping Gear bin |
|:---:|:---:|
| ![Bindex iPad Home screen showing the home inventory overview](appstore-assets/iPad/01-home.png) | ![Bindex iPad Camping Gear bin with its stored items](appstore-assets/iPad/02-bin.png) |

## Local setup

Use the Node.js and pnpm versions supported by [package.json](package.json). The repository pins pnpm through its `packageManager` field.

```bash
cp .env.example .env
pnpm install --frozen-lockfile
```

Set `DATABASE_URL` to a reachable MongoDB connection, `PAYLOAD_SECRET` to a strong secret, and `SERVER_URL` to the app's public origin. Local development can use `http://localhost:3000`. Configure `CRON_SECRET` and `PREVIEW_SECRET` with private values as well.

```bash
pnpm dev
```

Open `http://localhost:3000` for Bindex and `http://localhost:3000/admin` to create the first Payload admin account. Keep the initial admin account private. Use a separate customer account for mobile testing.

## Mobile app

The Expo app is in `apps/mobile`. It is excluded from the root pnpm workspace and has its own lockfile and dependencies.

```bash
cd apps/mobile
pnpm install --frozen-lockfile
pnpm start
```

Use `pnpm ios` or `pnpm android` from `apps/mobile` to build and run a native app. Development builds default to `http://localhost:3000`. Set the server URL in the app’s setup screen. A physical device needs a server address reachable on its network because `localhost` points to the device.

For a fresh checkout, generate the native iOS project before installing Pods because `apps/mobile/ios` is ignored by Git.

```bash
cd apps/mobile
pnpm generate:icons
pnpm exec expo prebuild --platform ios
cd ios && pod install && cd ..
pnpm ios:sim
```

`pnpm ios:sim` builds the `Bindex` scheme in `Trellis.xcworkspace`, then installs and launches `app.transformable.bindex` on a booted simulator or the first available iPhone. Set `SIM_UDID`, `SIM_DEVICE`, `DEVICE_HUB=1`, `BUILD_ONLY=1`, or `INSTALL_ONLY=1` to control the run. The legacy `Trellis` workspace and project filenames are expected.

Debug builds load JavaScript from Metro. Start the web/API server from the repository root with `pnpm dev`, then start Metro in another terminal.

```bash
cd apps/mobile
RCT_METRO_PORT=8081 pnpm exec expo start --dev-client --port 8081
```

For signing and release instructions, see the [TestFlight guide](docs/testflight.md).

## Data and API

Payload stores inventory in `homes`, `rooms`, `containers`, `items`, and `checklists`. User-scoped access keeps each account's inventory private. The standard Payload REST and GraphQL APIs are available through the admin app.

The mobile API lives under `/api/mobile/v1`. Users authenticate with Payload's `/api/users/login` endpoint. The Bindex endpoints provide home, room, container, item, checklist, and QR code lookup operations. Mobile routes apply account access checks before returning or changing inventory.

See [docs/checklists.md](docs/checklists.md) for checklist behavior and [docs/qr-links.md](docs/qr-links.md) for QR and app link setup. The [Payload export and import guide](docs/payload-export-import-media-migration.md) covers data migration with media.

## Optional services

| Configuration | Enables |
| --- | --- |
| `SMTP_HOST`, `SMTP_FROM_ADDRESS`, optional `SMTP_*` settings | Account and password reset email. |
| `BINDEX_STRIPE_PAYMENT_LINK`, `BINDEX_STRIPE_PAYMENT_LINK_ID`, `STRIPE_WEBHOOKS_SIGNING_SECRET` | Stripe account checkout through Payment Links. Requires SMTP, `SERVER_URL`, and an existing admin. |
| `REVENUECAT_PURCHASE_LINK`, `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_SECRET_API_KEY` | RevenueCat hosted checkout and subscriber webhook verification. |
| `REVENUECAT_IOS_PRODUCT_ID`, `REVENUECAT_ANDROID_PRODUCT_ID`, `REVENUECAT_ENVIRONMENT` | RevenueCat product mapping and environment selection. |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` | Public platform SDK keys in the mobile app. These are configured in `apps/mobile/.env` and must not contain server secrets. |

See the [RevenueCat guide](docs/revenuecat-payload-mobile.md) for web checkout, mobile purchases, and entitlement verification.

## Docker deployment

[docker-compose.yml](docker-compose.yml) runs the Bindex app with MongoDB and persistent volumes for database files and uploaded media. Copy `.env.example` to `.env`, set `PAYLOAD_SECRET`, `SERVER_URL`, `CRON_SECRET`, and `PREVIEW_SECRET`, then replace the default MongoDB credentials with private values.

```bash
docker compose up -d
```

Compose uses the published image `ghcr.io/transformable-app/transformable-bindex:latest` by default. Override it with `BINDEX_IMAGE`. Compose builds the internal MongoDB URL and passes `SERVER_URL` into `NEXT_PUBLIC_SERVER_URL` for the app container.

The optional `retention` profile runs a worker that calls the authenticated media retention endpoint.

```bash
docker compose --profile retention up -d
```

For a non-Docker deployment, provide a reachable MongoDB database and run `pnpm build` followed by `pnpm start`. Back up MongoDB and uploaded media.

## Development

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the web app and Payload admin. |
| `pnpm build` / `pnpm start` | Build and run the production server. |
| `pnpm exec tsc --noEmit` | Check TypeScript. |
| `pnpm lint` | Run ESLint. |
| `pnpm generate:types` | Regenerate Payload types after schema changes. |
| `pnpm generate:importmap` | Regenerate the admin component import map. |
| `pnpm test:int` | Run Vitest tests. |
| `pnpm test:e2e` | Run Playwright tests. |
| `pnpm test` | Run integration and end-to-end tests. |

### Project layout

- `src/app/(bindex)` — Bindex web routes.
- `src/app/(payload)` — Payload admin and API routes.
- `src/collections/Bindex.ts` — Home, room, container, item, and checklist collections.
- `src/endpoints/bindex.ts` — Inventory and mobile API endpoints.
- `apps/mobile` — Standalone Expo app.

See [AGENTS.md](AGENTS.md) for project conventions and the mobile simulator build workflow.
