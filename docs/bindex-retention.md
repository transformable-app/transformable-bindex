# Bindex Lifetime and legacy media storage

For the reusable RevenueCat web checkout and native mobile purchase flow, see [RevenueCat, Payload, and mobile](revenuecat-payload-mobile.md).

## Launch the introductory offer

1. In [RevenueCat Billing](https://www.revenuecat.com/docs/web/web-billing/product-setup), connect Stripe and create a **non-consumable** product named `bindex_lifetime_1999` at **USD 19.99**. Attach it to a dedicated `bindex_lifetime` entitlement. Reserve that entitlement for the web and native Lifetime products listed in the integration guide.
2. Create an offering containing just this product and a [Web Purchase Link](https://www.revenuecat.com/docs/web/web-billing/web-purchase-links) for identified customers. Set the success return URL to the Bindex home page. In Funnels → Purchase Links, open the link and copy the **entire generated Sandbox URL** into `REVENUECAT_PURCHASE_LINK` for testing. Never enter the literal word `token`, a product ID, or an API key. Leave off the user ID. The checkout route appends the signed-in account ID. The dashboard sets the actual charge. There is no automatic price change.
3. Set `REVENUECAT_SECRET_API_KEY` to a RevenueCat v1 server key for subscriber lookup. Set a random `REVENUECAT_WEBHOOK_SECRET`. Configure RevenueCat to POST to `/api/bindex/revenuecat/webhook` with the Authorization header `Bearer <secret>`. Include non-renewing purchases, cancellations, refund reversals and expirations.
4. Test with an isolated sandbox project/database, sandbox link and `REVENUECAT_ENVIRONMENT=SANDBOX`. Verify the account can add a seventh bin after payment and loses that ability after a refund. In production use the production link and `REVENUECAT_ENVIRONMENT=PRODUCTION`. Refresh after webhook delivery. Existing Stripe invite links still work.

## Dormant backend retention

The retention worker and endpoint remain available as backend infrastructure, but they are not offered as a current user-facing Bindex feature. Do not direct users to download a media ZIP or describe photo upload/retention as part of current plans. Enabling cleanup is an operational decision: it deletes eligible Bindex media and clears associated item and container photo references while inventory records remain.

## Checkout references

Check the running app container after recreating it with the updated environment. RC01 means the purchase link is missing. RC02 means the purchase link or account ID is invalid. RC03 means the webhook secret is missing. RC04 means the RevenueCat v1 secret API key is missing. Never share secret values or publish sandbox links.
