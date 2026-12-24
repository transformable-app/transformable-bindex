# Bindex

Bindex is a home inventory app for organizing items by home, room, and container. It is built with Next.js and Payload CMS. The current web experience is available at `/`; the project also contains a mobile app workspace.

[![Open Bindex on the web](https://img.shields.io/badge/Web-Open_Bindex-2D6A4F?style=for-the-badge&logo=googlechrome&logoColor=white)](https://bindex.formable.app) [![Download Bindex on the App Store](https://img.shields.io/badge/App_Store-Download-0D96F6?style=for-the-badge&logo=apple&logoColor=white)](https://apps.apple.com/us/app/bindex-home-inventory/id6848941811) [![Join the Bindex TestFlight beta](https://img.shields.io/badge/TestFlight-Join_Beta-0D96F6?style=for-the-badge&logo=testflight&logoColor=white)](https://testflight.apple.com/join/6nx8kv2F)

## Implemented in this checkout

- **Home inventory workspace** — Browse rooms and containers, search and filter inventory, view container contents, and manage items and checklists.
- **Container labels and codes** — Generate unique container codes, print labels, and look up a container by its code.
- **Accounts and inventory data** — Payload collections cover homes, rooms, containers, items, and checklists, with user-scoped access.
- **Starter inventory** — A starter flow can create demo inventory for a signed-in user. Inventory export is available as JSON.
- **Free plan limits** — Server-side rules limit free accounts to a configured number of containers; paid entitlement checks are present in the backend.

## Planned or incomplete

The mobile workspace and subscription purchase flow should be treated as in progress unless configured and verified for your environment. A UI prototype or backend entitlement hook does not by itself mean that a production payment flow or mobile release is available.

## Local setup

Use the Node.js and pnpm versions specified in [package.json](package.json).

```sh
cp .env.example .env
pnpm install --frozen-lockfile
```

Configure the required database and Payload values in `.env` (see `.env.example`), including `DATABASE_URL` and `PAYLOAD_SECRET`. Set `SERVER_URL` to the public origin used by the app. Then start the development server:

```sh
pnpm dev
```

Open `http://localhost:3000` for Bindex and `http://localhost:3000/admin` to create or manage Payload users and data. The database must be reachable before starting the app.

## Mobile workspace

The repository includes `apps/mobile` (standalone Expo / React Native app; not in `pnpm-workspace.yaml`). Its setup and completeness depend on the current app configuration; inspect that workspace's package scripts and Expo configuration before building or shipping it.

See the [RevenueCat web checkout and native mobile purchase guide](docs/revenuecat-payload-mobile.md) for the reusable purchase and entitlement flow.

### Running on iOS Simulator (Xcode CLI / Device Hub)

```sh
# 1. Install mobile JS dependencies and CocoaPods
cd apps/mobile
pnpm install
cd ios && pod install && cd ..

# 2. Build, install, and launch on a booted simulator (e.g. Device Hub) or default iPhone
pnpm ios:sim
```

- `apps/mobile/scripts/run-ios-simulator.sh` builds `ios/Trellis.xcworkspace` (scheme `Bindex`, bundle ID `app.transformable.bindex`) via `xcodebuild` and deploys with `xcrun simctl`. Override with `SIM_UDID=<udid>`, `SIM_DEVICE="iPhone 16"`, `DEVICE_HUB=1`, `BUILD_ONLY=1`, or `INSTALL_ONLY=1`.
- `Debug` builds connect to Metro on `:8081`:
  ```sh
  RCT_METRO_PORT=8081 pnpm exec expo start --dev-client --port 8081
  ```
- Keep the web/API server running from the repo root (`pnpm dev`) when testing sign-in and sync; dev builds default `API_ORIGIN` to `http://localhost:3000` (see `apps/mobile/src/lib/api.ts`).
- `apps/mobile/ios/Podfile` clamps Pod `IPHONEOS_DEPLOYMENT_TARGET` to `>= 15.1` and disables `fmt` C++20 `consteval` for Xcode 27 compatibility; re-run `pod install` after native or Podfile updates.

## Development commands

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
