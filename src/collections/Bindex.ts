import { isChecklistEmoji } from '@/lib/bindex/emoji'
import {
  APIError,
  type Access,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
} from 'payload'
import { adminOnly } from '@/access/adminOnly'
import { generateCode } from '@/lib/bindex/codes'
import {
  FREE_MAX_CONTAINERS,
  FREE_MAX_CHECKLISTS,
  FREE_MAX_HOMES,
  isPaidEntitlement,
} from '@/lib/bindex/pricing'

const ownOrAdmin: Access = ({ req }) => {
  if (req.user?.collection !== 'users') return false
  if (adminOnly({ req })) return true
  return { user: { equals: req.user.id } }
}

const ownership = [
  { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
  { name: 'home', type: 'relationship', relationTo: 'homes', required: true, index: true },
] as const

const enforceFreeLimit: CollectionBeforeChangeHook = async ({
  collection,
  operation,
  data,
  req,
}) => {
  const slug = collection.slug
  if (
    operation !== 'create' ||
    (slug !== 'homes' && slug !== 'checklists') ||
    !req.user ||
    adminOnly({ req })
  )
    return data
  const owner = await req.payload.findByID({
    collection: 'users',
    id: req.user.id,
    depth: 0,
    overrideAccess: true,
    req,
  })
  if (isPaidEntitlement(owner.entitlements)) return data
  const limit = slug === 'homes' ? FREE_MAX_HOMES : FREE_MAX_CHECKLISTS
  const count = await req.payload.count({
    collection: slug,
    where: { user: { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  if (count.totalDocs >= limit)
    throw new APIError(
      'Upgrade to Bindex Lifetime to add another ' +
        (slug === 'homes' ? 'home' : 'checklist') +
        '.',
      403,
    )
  return data
}

const relationId = (value: unknown) =>
  typeof value === 'object' && value && 'id' in value ? value.id : value

const validateHome: CollectionBeforeValidateHook = async ({
  data,
  originalDoc,
  operation,
  req,
  collection,
}) => {
  if (!data) return data
  const home = relationId(data.home ?? originalDoc?.home)
  const owner = relationId(data.user ?? originalDoc?.user)
  if (
    !home ||
    !owner ||
    (operation === 'update' &&
      (home !== relationId(originalDoc?.home) || owner !== relationId(originalDoc?.user)))
  )
    throw new APIError('Inventory must stay in its original home.', 400)
  if (operation === 'create') {
    const parent = await req.payload.findByID({
      collection: 'homes',
      id: String(home),
      depth: 0,
      req,
      disableErrors: true,
    })
    if (!parent || relationId(parent.user) !== owner) throw new APIError('Invalid home.', 400)
  }
  const room = collection.slug === 'containers'
  const links: unknown[] = room
    ? [data.room]
    : collection.slug === 'items'
      ? [data.container]
      : collection.slug === 'checklists' && Array.isArray(data.entries)
        ? data.entries.map((entry: { container?: unknown } | null) => entry?.container)
        : []
  const ids = [...new Set(links.map(relationId).filter(Boolean))]
  if (ids.length) {
    const count = await req.payload.count({
      collection: room ? 'rooms' : 'containers',
      where: { id: { in: ids }, home: { equals: home }, user: { equals: owner } },
      req,
    })
    if (count.totalDocs !== ids.length) throw new APIError('Choose inventory from this home.', 400)
  }
  return data
}

const makeCollection = (
  slug: string,
  fields: CollectionConfig['fields'],
  title: string,
): CollectionConfig => ({
  slug,
  admin: { group: 'Bindex', useAsTitle: title },
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    read: ownOrAdmin,
    update: ownOrAdmin,
    delete: ownOrAdmin,
  },
  hooks: {
    beforeChange: [enforceFreeLimit],
    beforeValidate: [
      ({ req, data, originalDoc }) => {
        if (data && !adminOnly({ req }) && req.user) data.user = originalDoc?.user ?? req.user.id
        return data
      },
      validateHome,
    ],
  },
  fields,
  timestamps: true,
})

export const Homes: CollectionConfig = {
  slug: 'homes',
  admin: { group: 'Bindex', useAsTitle: 'name' },
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    read: ownOrAdmin,
    update: ownOrAdmin,
    delete: ownOrAdmin,
  },
  hooks: {
    afterDelete: [
      async ({ req, doc }) => {
        if (req.context?.deletingBindexAccount) return
        const where = { home: { equals: doc.id }, user: { equals: relationId(doc.user) } }
        for (const collection of ['checklists', 'items', 'containers', 'rooms'] as const) {
          const result = await req.payload.delete({
            collection,
            where,
            req,
            context: { deletingBindexHome: true },
          })
          if (result.errors.length) throw new APIError('Could not remove all home inventory.', 500)
        }
      },
    ],
    beforeChange: [enforceFreeLimit],
    beforeValidate: [
      ({ req, data, originalDoc }) => {
        if (data && !adminOnly({ req }) && req.user) data.user = originalDoc?.user ?? req.user.id
        return data
      },
    ],
  },
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'name', type: 'text', required: true, defaultValue: 'My Home' },
    { name: 'codePrefix', type: 'text', required: true, defaultValue: 'BX' },
    { name: 'revision', type: 'number', defaultValue: 1 },
  ],
  timestamps: true,
}

const roomsBase = makeCollection(
  'rooms',
  [
    ...ownership,
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', index: true },
    { name: 'icon', type: 'text' },
    { name: 'zones', type: 'text', hasMany: true },
    { name: 'sortOrder', type: 'number', defaultValue: 0 },
    { name: 'clientId', type: 'text', index: true },
    { name: 'revision', type: 'number', defaultValue: 1 },
  ],
  'name',
)

export const Rooms: CollectionConfig = {
  ...roomsBase,
  hooks: {
    ...roomsBase.hooks,
    beforeDelete: [
      async ({ req, id }) => {
        // Account removal already handles dependents with an explicit owner filter.
        if (req.context?.deletingBindexAccount || req.context?.deletingBindexHome) return
        await req.payload.update({
          collection: 'containers',
          where: { room: { equals: id } },
          data: { room: null },
          req,
        })
      },
    ],
  },
}

const containersBase = makeCollection(
  'containers',
  [
    ...ownership,
    { name: 'room', type: 'relationship', relationTo: 'rooms', index: true },
    { name: 'zoneLabel', type: 'text' },
    { name: 'code', type: 'text', required: true, index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'colorHex', type: 'text', defaultValue: '#317863' },
    { name: 'iconKey', type: 'text', defaultValue: 'package' },
    { name: 'photo', type: 'upload', relationTo: 'media' },
    { name: 'notes', type: 'textarea' },
    {
      name: 'freeSlot',
      type: 'number',
      admin: { hidden: true },
      access: { create: () => false, update: () => false },
    },
    { name: 'archived', type: 'checkbox', defaultValue: false },
    { name: 'clientId', type: 'text', index: true },
    { name: 'revision', type: 'number', defaultValue: 1 },
  ],
  'name',
)

export const Containers: CollectionConfig = {
  ...containersBase,
  hooks: {
    ...containersBase.hooks,
    beforeDelete: [
      async ({ req, id }) => {
        // Account removal already handles dependents with an explicit owner filter.
        if (req.context?.deletingBindexAccount || req.context?.deletingBindexHome) return
        await req.payload.delete({ collection: 'items', where: { container: { equals: id } }, req })
        const lists = await req.payload.find({
          collection: 'checklists',
          where: { 'entries.container': { equals: id } },
          pagination: false,
          depth: 0,
          req,
        })
        for (const list of lists.docs)
          await req.payload.update({
            collection: 'checklists',
            id: list.id,
            data: {
              entries: (list.entries ?? []).filter(
                (e) =>
                  (typeof e.container === 'object' && e.container
                    ? e.container.id
                    : e.container) !== id,
              ),
            },
            req,
          })
      },
    ],
    beforeChange: [
      async ({ data, operation, originalDoc, req, context }) => {
        const next = data ?? {}
        const ownerValue = next.user ?? originalDoc?.user
        const ownerId =
          typeof ownerValue === 'string'
            ? ownerValue
            : ownerValue && typeof ownerValue === 'object' && 'id' in ownerValue
              ? String(ownerValue.id)
              : req.user?.id
        if (
          operation === 'create' &&
          !context.bypassFreeTierLimit &&
          ownerId &&
          !adminOnly({ req })
        ) {
          const owner = await req.payload.findByID({
            collection: 'users',
            id: ownerId,
            depth: 0,
            overrideAccess: true,
            req,
            disableErrors: true,
          })
          if (!isPaidEntitlement(owner?.entitlements)) {
            const existing = await req.payload.find({
              collection: 'containers',
              where: { user: { equals: ownerId } },
              depth: 0,
              limit: FREE_MAX_CONTAINERS,
              overrideAccess: true,
              req,
            })
            if (existing.totalDocs >= FREE_MAX_CONTAINERS)
              throw new APIError(
                `Free plan allows ${FREE_MAX_CONTAINERS} containers. Upgrade to Bindex Lifetime for more.`,
                403,
              )
            // A unique per-owner slot also prevents simultaneous creates exceeding the limit.
            const used = new Set(existing.docs.map((doc) => doc.freeSlot))
            let slot = 1
            while (used.has(slot)) slot++
            next.freeSlot = slot
          }
        }
        if (operation === 'create' && !next.code) next.code = generateCode()
        if (typeof next.code === 'string')
          next.code = next.code
            .trim()
            .toUpperCase()
            .replace(/^[A-Z0-9]{1,6}-(?=[A-Z0-9]{4}$)/, '')
        if (operation === 'update') next.revision = Number(originalDoc?.revision ?? 0) + 1
        return next
      },
    ],
  },
}

export const Items = makeCollection(
  'items',
  [
    ...ownership,
    {
      name: 'container',
      type: 'relationship',
      relationTo: 'containers',
      required: true,
      index: true,
    },
    { name: 'name', type: 'text', required: true, index: true },
    { name: 'quantity', type: 'number', min: 1, defaultValue: 1 },
    { name: 'category', type: 'text' },
    { name: 'photo', type: 'upload', relationTo: 'media' },
    { name: 'notes', type: 'textarea' },
    { name: 'clientId', type: 'text', index: true },
    { name: 'revision', type: 'number', defaultValue: 1 },
  ],
  'name',
)

const checklistEmoji = {
  name: 'emoji',
  type: 'text',
  validate: (value: unknown) =>
    value == null || isChecklistEmoji(value) || 'Enter one emoji or leave blank.',
} as const

export const Checklists = makeCollection(
  'checklists',
  [
    ...ownership,
    { name: 'title', type: 'text', required: true },
    checklistEmoji,
    {
      name: 'kind',
      type: 'select',
      options: ['moving', 'trip', 'seasonal', 'audit', 'custom'],
      defaultValue: 'moving',
    },
    {
      name: 'entries',
      type: 'array',
      validate: (value) =>
        !Array.isArray(value) ||
        value.every((entry) =>
          Boolean(
            entry &&
            typeof entry === 'object' &&
            (('container' in entry && entry.container) ||
              ('title' in entry && typeof entry.title === 'string' && entry.title.trim())),
          ),
        ) ||
        'Each entry needs a bin or custom item title.',
      fields: [
        { name: 'container', type: 'relationship', relationTo: 'containers' },
        { name: 'title', type: 'text' },
        { ...checklistEmoji },
        { name: 'checked', type: 'checkbox', defaultValue: false },
        { name: 'checkedAt', type: 'date' },
        { name: 'note', type: 'text' },
      ],
    },
    { name: 'clientId', type: 'text', index: true },
    { name: 'revision', type: 'number', defaultValue: 1 },
  ],
  'title',
)

export const bindexCollections = [Homes, Rooms, Containers, Items, Checklists]
