import { z } from 'zod'

export const revenuecatWebhookInput = z.object({
  event: z.object({
    type: z.string().min(1),
    app_user_id: z.string().min(1),
    product_id: z.string().optional(),
    entitlement_ids: z.array(z.string()).optional(),
    expiration_at_ms: z.number().nullable().optional(),
  }),
})
