# Bindex Lifetime and media storage

## Launch the introductory offer

1. In [RevenueCat Billing](https://www.revenuecat.com/docs/web/web-billing/product-setup), connect Stripe and create a **non-consumable** product named `bindex_lifetime_1999` at **USD 19.99**. Attach it to a dedicated `bindex_lifetime` entitlement. Keep that entitlement exclusive to this product.
2. Create an offering containing just this product and a [Web Purchase Link](https://www.revenuecat.com/docs/web/web-billing/web-purchase-links) for identified customers. Set the success return URL to the Bindex home page. In Funnels → Purchase Links, open the link and copy the **entire generated Sandbox URL** into `REVENUECAT_PURCHASE_LINK` for testing. Never enter the literal word `token`, a product ID, or an API key. Leave off the user ID. The checkout route appends the signed-in account ID. The dashboard sets the actual charge. There is no automatic price change.
3. Set `REVENUECAT_SECRET_API_KEY` to a RevenueCat v1 server key for subscriber lookup. Set a random `REVENUECAT_WEBHOOK_SECRET`. Configure RevenueCat to POST to `/api/bindex/revenuecat/webhook` with the Authorization header `Bearer <secret>`. Include non-renewing purchases, cancellations, refund reversals and expirations.
4. Test with an isolated sandbox project/database, sandbox link and `REVENUECAT_ENVIRONMENT=SANDBOX`. Verify the account can add a seventh bin after payment and loses that ability after a refund. In production use the production link and `REVENUECAT_ENVIRONMENT=PRODUCTION`. Refresh after webhook delivery. Existing Stripe invite links still work.

## Activate retention

Both plans retain uploaded originals and generated sizes for one calendar year from creation in UTC. February 29 anniversaries fall on February 28. In Settings, download the media ZIP and inventory JSON before expiry. ZIP filenames start with the media ID to match inventory references. Files live in the configured Payload media directory, which defaults to public/media.

Notify existing users and allow time for export before enabling cleanup. **The first run also removes existing uploads already over a year old.** Only media with a Bindex uploader marker qualifies. Cleanup clears item and container photo references and deletes the media through Payload. Inventory records remain. External backups have their own retention policies.

For Docker Compose, set `COMPOSE_PROFILES=retention` and run `docker compose up -d` after deploying the updated image. The worker runs hourly and drains batches of 50. Alternatively, schedule an hourly POST to `/api/bindex/retention` with `Authorization: Bearer <CRON_SECRET>` and repeat while `hasMore` is true. Use one scheduler. Monitor failed requests. This endpoint deletes files immediately.

## Checkout references

Check the running app container after recreating it with the updated environment. RC01 means the purchase link is missing. RC02 means the purchase link or account ID is invalid. RC03 means the webhook secret is missing. RC04 means the RevenueCat v1 secret API key is missing. Never share secret values or publish sandbox links.
