# RevenueCat Lifetime checkout for Payload, Next.js and mobile

Use this guide to port Bindex’s one-time Lifetime purchase to another Payload and Expo project. The website uses hosted checkout. The mobile app uses StoreKit or Google Play through RevenueCat. **Payload decides what the account can access.** A checkout redirect, an SDK callback or a locally cached purchase cannot grant access on its own.

The project owner verified hosted web checkout in sandbox. Native store testing is a separate release step. No real credentials belong in this guide.

## 1. Map the target project before copying code

| Decision | Bindex reference | Replace in the target |
| --- | --- | --- |
| Account | Payload `users`, MongoDB ObjectId | Auth collection, ID format, tenant scope and sign-in route |
| Product | `bindex_lifetime_1999`, USD 19.99 | Project-specific non-consumable and actual dashboard price |
| Entitlement | `bindex_lifetime` | Dedicated identifier granted only by that product |
| Checkout | `GET /api/bindex/checkout` | Project route, pricing page and success return URL |
| Webhook | `POST /api/bindex/revenuecat/webhook` | Public HTTPS endpoint for each environment |
| Free limits | One home, six bins, one checklist | Features and quotas enforced by the target API |
| Mobile refresh | `POST /api/mobile/v1/inventory/start` | Authenticated endpoint returning effective capabilities |

Keep the target’s existing grants and billing providers. Bindex’s older subscription and Stripe paths are compatibility code. A new Lifetime integration needs only the current product branch. For recurring plans, design separate expiry, renewal and cancellation rules.

## 2. Configure an isolated sandbox

1. In [RevenueCat Billing](https://www.revenuecat.com/docs/web/web-billing/product-setup), connect the payment provider, create the product, attach the entitlement and put the product in an offering. Confirm the price and currency match the UI.
2. Under **Funnels → Purchase Links**, create a [Web Purchase Link](https://www.revenuecat.com/docs/web/web-billing/web-purchase-links) for identified customers. Set the return URL to the target app. Copy the generated sandbox base URL without an App User ID. Keep the entire `/sandbox/` prefix and token.
3. Configure a [webhook](https://www.revenuecat.com/docs/integrations/webhooks) with the target HTTPS URL and an Authorization header of `Bearer <shared-secret>`. Store only the secret value in the server variable. Use a separate RevenueCat v1 secret API key for subscriber reads.
4. Supply all four settings to the **running server**. Use separate sandbox and production data. A sandbox grant is a real database write.

```dotenv
# Template only. Replace every placeholder.
REVENUECAT_ENVIRONMENT=SANDBOX
REVENUECAT_PURCHASE_LINK=https://pay.rev.cat/sandbox/<generated-sandbox-token>/
REVENUECAT_WEBHOOK_SECRET=<random-shared-secret>
REVENUECAT_SECRET_API_KEY=<revenuecat-v1-server-key>
```

Keep secrets out of git, browser bundles, Expo configuration and logs. See [Compose](../docker-compose.yml) and the [environment template](../.env.example). Map each variable into the app service. After changing Compose environment values, recreate the app container. A restart alone retains the old environment. Deploy a new image first if the route code also changed.

```sh
# Bindex service name. Run in the intended deployment directory.
docker compose up -d --no-deps --force-recreate app
docker compose exec -T app node -e '
for (const key of ["PURCHASE_LINK","WEBHOOK_SECRET","SECRET_API_KEY","ENVIRONMENT"]) {
  const value = process.env["REVENUECAT_" + key]?.trim()
  console.log(key, value ? "SET" : "MISSING")
}'
```

## 3. Implement in dependency order

### Account and permissions

Start with [Users](../src/collections/Users/index.ts) and [pricing](../src/lib/bindex/pricing.ts). Add indexed `revenuecatId` and an `entitlements` group with `tier`, `source` and nullable `expiresAt`. Default to free. Restrict reads to owner and admins. Protect both registration and updates against clients supplying billing fields. Check custom signup handlers as well as collection access. Generate Payload types and any database migrations the target adapter requires.

Use one stable, opaque App User ID per account. Bindex uses `user.revenuecatId || user.id`. Resolve webhook IDs through the same mapping. The fallback in Bindex accepts 24-character MongoDB IDs. Adapt that check for UUIDs or integers and namespace IDs if projects share a RevenueCat customer space. Reject ambiguous matches.

### Authenticated checkout

Port the [URL helper](../src/lib/bindex/revenuecat.ts), [checkout route](../src/app/(payload)/api/bindex/checkout/route.ts), [pricing CTA](../src/app/(frontend)/pricing/page.tsx) and [sign-in continuation](../src/components/Bindex/AccountDialog.tsx).

- Authenticate request headers with Payload. Redirect signed-out users through sign-in, then resume checkout. Send existing owners back to pricing. Ignore any customer ID supplied by the browser.
- Accept only the exact HTTPS origin `https://pay.rev.cat`. Preserve the opaque token and optional sandbox prefix. Reject credentials, fragments, extra path segments and encoded path separators. Remove any `app_user_id` query parameter and append the encoded session ID exactly once.
- Return HTTP 303 with `Cache-Control: private, no-store`. Do not cache a redirect tied to an account.

| Configured base path | Redirect path |
| --- | --- |
| `/sandbox/abc123/` | `/sandbox/abc123/<encoded-account-id>` |
| `/abc123` | `/abc123/<encoded-account-id>` |

Bindex defaults to production unless the environment explicitly selects sandbox. It blocks sandbox paths in production. It also accepts single-token links in sandbox mode, so check the copied URL before testing. Selecting sandbox in the environment does not convert a live URL into a test link.

### Webhook and reconciliation

Port the [event schema](../src/lib/bindex/schema.ts), [webhook handler](../src/app/(payload)/api/bindex/revenuecat/webhook/route.ts) and `hasLifetime` from the URL helper.

1. Authenticate the webhook before processing JSON. Validate the event and filter by environment, product and event type. Bindex handles `NON_RENEWING_PURCHASE`, `CANCELLATION`, `EXPIRATION` and `REFUND_REVERSED` for Lifetime.
2. Resolve exactly one account. Ignore unrelated events and unknown or conflicting identities. Never create an account from an incoming event.
3. Fetch `GET https://api.revenuecat.com/v1/subscribers/<encoded-app-user-id>` with the server key as a Bearer token, no caching and a bounded timeout. Bindex sends `X-Is-Sandbox: true` in sandbox. Re-read state on retries so an old purchase event cannot by itself restore a refunded grant.
4. Require the dedicated entitlement, matching `product_identifier` and null `expires_date`. On success, persist the mapped ID and `{ tier: 'lifetime', source: 'revenuecat', expiresAt: null }`. Skip duplicate writes. When the verified grant disappears, revoke only RevenueCat-owned Lifetime access. Preserve independent grants. If the target allows simultaneous grants, track them separately and derive effective access.
5. Treat failed subscriber reads and malformed responses as errors. Leave the existing plan unchanged. Bindex uses privileged Local API operations for verified webhook reconciliation. For ordinary user operations pass `user` and `overrideAccess: false`. Pass `req` to nested hook operations.

### Native iOS and Android purchases

1. Register the iOS and Android apps in the same RevenueCat project as web billing. Use the actual bundle ID and package name (`app.transformable.bindex` for both here). Connect the platform credentials in RevenueCat. Create an App Store Connect **non-consumable** and a Google Play **one-time product**. Configure localized prices and availability. Import the products and attach them to the same `bindex_lifetime` entitlement as the web product.
2. Put each store’s product in the **Lifetime** package of the current offering for that app. The client reads `current.lifetime` and renders `product.priceString`. The native product identifiers may differ from each other and from the hosted product. Configure the matching server identifiers before releasing the client.
3. Send events for both stores to the webhook above, including non-renewing purchases and refunds. For this implementation, configure restore behavior to **keep purchases with the original App User ID**. Require sign-in to the original app account. Automatic transfers need separate handling of both accounts and RevenueCat TRANSFER events. This webhook does not implement transfers.
4. Use a separate sandbox backend and database for device testing. Configure the server to process SANDBOX events there. TestFlight purchases are sandbox purchases. Do not switch a live production database to sandbox to test a build.

| Where | Variable | Value |
| --- | --- | --- |
| Server runtime | `REVENUECAT_IOS_PRODUCT_ID` | Exact App Store product ID |
| Server runtime | `REVENUECAT_ANDROID_PRODUCT_ID` | Exact Google Play product ID |
| Expo build | `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` | Public Apple app SDK key from RevenueCat |
| Expo build | `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` | Public Google app SDK key from RevenueCat |
| Expo build | `EXPO_PUBLIC_REVENUECAT_ORIGIN` | Exact trusted API origin, no trailing slash. Defaults to `https://bindex.formable.app` |

The web product is always allowed. Add both native IDs to the deployment environment if they differ. The server key and webhook secret remain server-only. Public SDK keys are embedded in the JS bundle. Rebuild after changing them. For an isolated build, point the app’s selected server and billing origin at the same trusted backend. Selecting an arbitrary self-hosted server must never let that server choose identities in the hosted RevenueCat project.

**Install and build.** See [RevenueCat’s Expo integration](https://www.revenuecat.com/docs/getting-started/installation/expo). Use a native build for real purchases. Bindex uses Expo 53, React Native 0.79.2 and `react-native-purchases` 10.16.2. Check the target React Native peer range before choosing a version. In this checkout SDK 9.15.3 hit a Swift initializer conflict under Xcode 27, and SDK 12.4.0 required React Native 0.88.

```sh
# In the standalone Expo package, with an existing iOS workspace
cd apps/mobile
pnpm add react-native-purchases@10.16.2
# Supply public settings from .env.example via the mobile build environment
(cd ios && pod install)
CONFIG=Release pnpm ios:sim
```

For an existing older pod lock, update only the affected pods with `pod update RNPurchases PurchasesHybridCommon RevenueCat` in the iOS directory. On projects without native directories, generate them using the project’s Expo prebuild workflow. Never copy another app’s signing identity or store keys.

**Port the client in this order.**

1. Extend the [authenticated session endpoint](../src/endpoints/mobile.ts) and [session type](../src/lib/bindex/client.ts). Bindex returns `revenuecatId` (mapped ID or Payload user ID), `lifetimeProducts` (allowed IDs), `entitlements` and `isPro`. Never accept the billing identity from a client request. Deploy this API before the mobile app.
2. Mount one [BillingProvider](../apps/mobile/src/lib/BillingProvider.tsx) below auth and inventory in the [root layout](../apps/mobile/app/_layout.tsx). Configure with the platform key and authenticated [App User ID](https://www.revenuecat.com/docs/customers/identifying-customers). Serialize native calls, switch identities on account change and clear SDK identity on sign-out. Missing keys, demo mode, an untrusted origin or a missing mapped ID hide billing controls.
3. Use the [store checkout guard](../apps/mobile/src/lib/storeCheckout.ts) before opening a sheet. Re-read the account, verify the SDK identity and session generation, and check the selected product against the server list. Offer upgrades in Settings and at free limits. Always allow an eligible signed-in user to [restore purchases](https://www.revenuecat.com/docs/getting-started/restoring-purchases) from Settings even if pricing cannot load.
4. After purchase or restore, check the server session immediately and after delays of 1, 2 and 4 seconds. Refresh auth and inventory on confirmation. Show pending verification for delayed grants. App foreground and manual refresh re-read server access. Restore recovers store history and checks Payload. It does not repair a missed webhook by itself. If the store shows ownership without a Payload grant, compare the account and environment, inspect webhook history and retry delivery before attempting another purchase.

**Native acceptance checks.** Use a signed iOS sandbox or TestFlight build and a Google Play internal test build with license testers. Verify localized pricing, successful purchase, cancellation, interrupted network, delayed verification, refund, restore after reinstall and account switching. Check web-to-mobile and mobile-to-web access. Test a second account on the same device and confirm it cannot inherit the first account’s purchase. Verify no store controls appear on demo or untrusted servers. A simulator build or mocked SDK test does not establish a successful store transaction.

### Web and mobile access

Enforce limits in [collection hooks](../src/collections/Bindex.ts) and protected endpoints. Return effective access from the server. Bindex’s [inventory startup endpoint](../src/endpoints/bindexStarter.ts) returns `{ limit: 6 }` for free users and `{ limit: null }` for unlimited access. This endpoint also seeds inventory. In another app, reuse its account endpoint or add a read-only capabilities endpoint.

The [web workspace](../src/components/Bindex/GalleryWorkspace.tsx) and [mobile provider](../apps/mobile/src/lib/InventoryContext.tsx) load the same limit. The [mobile screen](../apps/mobile/src/components/BindexScreen.tsx) displays the upgrade explanation or enables adding homes. Preserve the difference between a missing response and explicit `null`. Refresh the signed-in account after webhook delivery. In a new mobile client, refresh on foreground and sign-in, scope offline data by server and account, and clear it on sign-out. Never unlock from a deep link or cached checkout result.

## 4. Diagnose checkout

| Signal | Meaning and next check |
| --- | --- |
| RC01 | Missing or blank purchase link. Check the running container and Compose mapping. |
| RC02 | Invalid URL or customer ID. Check the host, token, path and deployed helper. Older Bindex builds rejected the valid `/sandbox/<token>/` shape. |
| RC03 | Missing webhook secret. Check the server runtime. |
| RC04 | Missing subscriber API key. Check the server runtime. |
| RC05 | Sandbox link in production. Use the generated live link for live sales. |
| HTTP 303 to sign-in | Checkout has no authenticated session. This does not test the link. |
| Webhook 401 / 400 / 503 | Check authorization, then schema, or missing configuration and subscriber lookup failures respectively. |
| HTTP 200 with `synced: false` | Inspect environment, product, event type, account mapping and existing state. Delivery alone does not prove access changed. |

Retry from the authenticated checkout endpoint. Reloading the pricing URL with an old `ref` displays the previous error. Never paste a secret, full customer redirect or authorization header into a support report.

## 5. Verify and release

Run the reference checks from the Bindex root. Adapt scripts to the destination repository.

```sh
pnpm test:int tests/unit/bindex
pnpm exec tsc --noEmit
pnpm --dir apps/mobile exec tsc --noEmit
```

- [ ] Review [checkout and webhook tests](../tests/unit/bindexLifetime.spec.ts). Cover both URL shapes, wrong hosts, wrong environments, forged IDs, missing configuration, duplicate deliveries, refunds and upstream failures.
- [ ] Use two non-admin sandbox accounts. Confirm free limits server-side. Buy as A with test payment details. Check webhook delivery, subscriber state, Payload fields, then refresh web and mobile as A. In Bindex, create a second home or seventh bin. Confirm B remains free.
- [ ] Refund the purchase, refresh both clients and verify the API denies new over-limit records while existing inventory remains readable. Replay an earlier purchase notification and confirm access stays revoked.
- [ ] For live rollout use a production database, matching webhook credentials, `REVENUECAT_ENVIRONMENT=PRODUCTION` and the generated `https://pay.rev.cat/<production-token>` link. Remove test links from customer-facing deployments. Verify the signed-in redirect without charging a customer.
- [ ] Report automated results, sandbox evidence and production checks separately. Record the tested app versions and any unverified paths without including private values.
