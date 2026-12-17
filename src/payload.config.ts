import { deleteTrellisCache } from './endpoints/deleteTrellisCache'
import { seedTrellisCatalogEndpoint } from './endpoints/seedTrellis'
import { loadPlantLibraryEndpoint } from './endpoints/loadPlantLibrary'
import { trellisEndpoints } from './endpoints/trellis'
import { trellisCollections } from './collections/Trellis'
import { bindexCollections } from './collections/Bindex'
import { bindexEndpoints } from './endpoints/bindex'
import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import sharp from 'sharp'
import path from 'path'
import { buildConfig, PayloadRequest } from 'payload'
import { fileURLToPath } from 'url'

import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { openStandalonePageStorage } from './collections/Pages/standalonePageStorage'
import { Posts } from './collections/Posts'
import { Roles } from './collections/Roles'
import { Users } from './collections/Users'
import { BusinessProfiles } from './collections/BusinessProfiles'
import { ActivityLog } from './collections/ActivityLog'
import { ReusableSections } from './collections/ReusableSections'
import { AiModels } from './collections/AiModels'
import { VideoProcessingRuns } from './collections/VideoProcessingRuns'
import { VideoFrames } from './collections/VideoFrames'
import { FrameAnalyses } from './collections/FrameAnalyses'
import { VideoNarrations } from './collections/VideoNarrations'
import { LinkChecks } from './collections/LinkChecks'
import { LinkCheckRuns } from './collections/LinkChecks/runs'
import { SeoReports } from './collections/SeoReports'
import { SeoReportRuns } from './collections/SeoReports/runs'
import { SeoReportResults } from './collections/SeoReports/results'
import { SeoOpportunities } from './collections/SeoReports/opportunities'
import { SeoSettings } from './globals/SeoSettings'
import { Admin } from './Admin/config'
import { embedWidget } from './components/Admin/Dashboard/EmbedWidget/config'
import { Design } from './Design/config'
import { Footer } from './Footer/config'
import { Header } from './Header/config'
import { IndexPages } from './IndexPages/config'
import { MigrationTools } from './MigrationTools/config'
import { plugins } from './plugins'
import { activityLogPlugin } from './plugins/activityLog'
import { defaultLexical } from '@/fields/defaultLexical'
import { adminOnly } from './access/adminOnly'
import { getRuntimePublicSiteURL } from './utilities/getURL'
import { adminMigrationEndpoints } from './endpoints/adminMigration'
import { businessProfileEndpoints } from './endpoints/businessProfiles'
import { dittofeedEndpoints } from './endpoints/dittofeed'
import { tasks } from './jobs'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// Next sets PORT after picking an available dev port. Payload checks the Origin
// of cookie-authenticated POSTs even when the browser is on the same site.
const devPort = process.env.PORT
const devOrigins =
  process.env.NODE_ENV === 'development' &&
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(getRuntimePublicSiteURL()) &&
  devPort && /^\d+$/.test(devPort)
    ? [`http://localhost:${devPort}`, `http://127.0.0.1:${devPort}`]
    : []

const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587
const smtpSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465
const smtpTransportOptions = {
  auth:
    process.env.SMTP_USER && process.env.SMTP_PASS
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        }
      : undefined,
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpSecure,
}
const jobsAutoRunEnabled = process.env.PAYLOAD_JOBS_AUTORUN === 'true'
const jobsAutoRunCron = process.env.PAYLOAD_JOBS_AUTORUN_CRON || '* * * * *'

const email =
  process.env.SMTP_HOST && process.env.SMTP_FROM_ADDRESS
    ? nodemailerAdapter({
        defaultFromAddress: process.env.SMTP_FROM_ADDRESS,
        defaultFromName: process.env.SMTP_FROM_NAME || 'Trellis',
        transportOptions: smtpTransportOptions,
      })
    : undefined

export default buildConfig({
  onInit: async (payload) => {
    for (const name of ['Customer']) {
      const where = { name: { equals: name } }
      if (!(await payload.count({ collection: 'roles', where })).totalDocs) {
        try {
          await payload.create({ collection: 'roles', data: { name } })
        } catch (error) {
          if (!(await payload.count({ collection: 'roles', where })).totalDocs) throw error
        }
      }
    }
  },
  serverURL: getRuntimePublicSiteURL(),
  csrf: devOrigins,
  admin: {
    avatar: {
      Component: '@/components/AdminAvatar',
    },
    meta: {
      icons: [{ rel: 'icon', url: '/admin-favicon' }],
    },
    components: {
      graphics: {
        Icon: '@/components/AdminIcon',
        Logo: '@/components/AdminLogo',
      },
      providers: [
        '@/components/AdminSettingsRefresh#AdminSettingsRefreshProvider',
        '@/components/Admin/SentryInitProvider#SentryInitProvider',
      ],
      beforeLogin: ['@/components/BeforeLogin'],
      beforeDashboard: ['@/components/BeforeDashboard'],
    },
    dashboard: {
      defaultLayout: [{ widgetSlug: 'collections', width: 'full' }],
      widgets: [
        {
          slug: 'collections',
          Component: '@payloadcms/next/rsc#CollectionCards',
          minWidth: 'full',
        },
        embedWidget,
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    user: Users.slug,
    livePreview: {
      breakpoints: [
        {
          label: 'Mobile',
          name: 'mobile',
          width: 375,
          height: 667,
        },
        {
          label: 'Tablet',
          name: 'tablet',
          width: 768,
          height: 1024,
        },
        {
          label: 'Desktop',
          name: 'desktop',
          width: 1440,
          height: 900,
        },
      ],
    },
  },
  editor: defaultLexical,
  email,
  db: mongooseAdapter({
    afterOpenConnection: async (db) => {
      await openStandalonePageStorage(db)
      const mongo = db.connection.db!
      await mongo.collection('plants').createIndex({ slug: 1 }, { unique: true })
      await mongo.collection('plant-families').createIndex({ slug: 1 }, { unique: true })
      await mongo.collection('zones').createIndex({ zoneId: 1 }, { unique: true })
      await mongo.collection('gardens').createIndex({ user: 1 })
      await mongo.collection('beds').createIndex({ garden: 1 })
      await mongo.collection('plantings').createIndex({ user: 1, status: 1 })
      await mongo.collection('journal-entries').createIndex({ garden: 1, entryDate: -1 })
      await mongo.collection('reminders').createIndex({ user: 1, dueDate: 1 })
      await mongo.collection('homes').createIndex({ user: 1 })
      await mongo.collection('rooms').createIndex({ home: 1, sortOrder: 1 })
      await mongo.collection('rooms').createIndex({ home: 1, name: 1 })
      await mongo.collection('containers').createIndex({ user: 1, freeSlot: 1 }, {
        unique: true, partialFilterExpression: { freeSlot: { $type: 'number' } },
      })
      await mongo.collection('containers').createIndex({ home: 1, code: 1 }, { unique: true })
      await mongo.collection('containers').createIndex({ home: 1, room: 1 })
      await mongo.collection('containers').createIndex({ user: 1, clientId: 1 }, { sparse: true })
      await mongo.collection('items').createIndex({ home: 1, container: 1 })
      await mongo.collection('items').createIndex({ home: 1, name: 1 })
      await mongo.collection('items').createIndex({ user: 1, clientId: 1 }, { sparse: true })
      await mongo.collection('checklists').createIndex({ user: 1, home: 1 })

      const cache = mongo.collection('trellis-caches')
      const indexes = await cache.indexes().catch((error: { code?: number }) => {
        if (error.code === 26) return []
        throw error
      })
      const expiry = indexes.find(
        (index) => index.key.expiresAt === 1 && Object.keys(index.key).length === 1,
      )
      if (!expiry) await cache.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      else if (expiry.expireAfterSeconds !== 0) {
        await mongo.command({
          collMod: cache.collectionName,
          index: { name: expiry.name, expireAfterSeconds: 0 },
        })
      }
    },
    url: process.env.DATABASE_URL || '',
  }),
  collections: [
    ...trellisCollections,
    ...bindexCollections,
    Pages,
    Posts,
    BusinessProfiles,
    Media,
    Roles,
    Users,
    LinkChecks,
    LinkCheckRuns,
    SeoReports,
    SeoReportRuns,
    SeoReportResults,
    SeoOpportunities,
    VideoProcessingRuns,
    VideoFrames,
    FrameAnalyses,
    AiModels,
    VideoNarrations,
    ActivityLog,
    ReusableSections,
  ],
  cors: [getRuntimePublicSiteURL()].filter(
    (url): url is string => Boolean(url) && typeof url === 'string',
  ),
  folders: {
    browseByFolder: false,
  },
  endpoints: [
    ...bindexEndpoints,
    deleteTrellisCache,
    seedTrellisCatalogEndpoint,
    loadPlantLibraryEndpoint,
    ...trellisEndpoints,
    ...adminMigrationEndpoints,
    ...businessProfileEndpoints,
    ...dittofeedEndpoints,
  ],
  globals: [Admin, Design, Header, Footer, IndexPages, MigrationTools, SeoSettings],
  plugins: [...plugins, activityLogPlugin],
  secret: process.env.PAYLOAD_SECRET,
  sharp,
  upload: {
    requestSizeLimit: 6 * 1024 * 1024 * 1024,
    limits: {
      fileSize: 5 * 1024 * 1024 * 1024,
    },
  },
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  jobs: {
    access: {
      run: ({ req }: { req: PayloadRequest }): boolean => {
        if (req.user) return adminOnly({ req })
        const authHeader = req.headers.get('authorization')
        return (
          Boolean(process.env.CRON_SECRET) && authHeader === `Bearer ${process.env.CRON_SECRET}`
        )
      },
    },
    jobsCollectionOverrides: ({ defaultJobsCollection }) => ({
      ...defaultJobsCollection,
      access: {
        ...defaultJobsCollection.access,
        admin: adminOnly,
        read: adminOnly,
      },
      admin: {
        ...defaultJobsCollection.admin,
        group: 'System',
        hidden: false,
      },
    }),
    autoRun: jobsAutoRunEnabled
      ? [
          {
            allQueues: true,
            cron: jobsAutoRunCron,
          },
        ]
      : undefined,
    tasks,
  },
})
