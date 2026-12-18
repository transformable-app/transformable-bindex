import type { CollectionConfig } from 'payload'

export const BindexCache: CollectionConfig = {
  slug: 'bindex-cache',
  admin: { hidden: true },
  graphQL: false,
  access: {
    create: () => false,
    read: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'cacheKey', type: 'text', required: true, unique: true, index: true },
    {
      name: 'kind',
      type: 'select',
      options: ['job'],
      required: true,
    },
    { name: 'payload', type: 'json', required: true },
    { name: 'expiresAt', type: 'date', required: true },
  ],
}
