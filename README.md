# Bindex

Bindex is a home inventory app for organizing items by home, room, and container. It is built with Next.js and Payload CMS. The current web experience is available at `/`; the project also contains a mobile app workspace.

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

The repository includes `apps/mobile`. Its setup and completeness depend on the current app configuration; inspect that workspace's package scripts and Expo configuration before building or shipping it.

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
