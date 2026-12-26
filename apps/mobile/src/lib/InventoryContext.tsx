import { isBinEmoji } from '@web/lib/bindex/emoji'
import { FREE_MAX_CONTAINERS } from '@web/lib/bindex/pricing'
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react'
import { useSession } from '@/auth/AuthProvider'
import { useServer } from '@/config/ServerProvider'
import { cacheStorage, cacheKeys } from '@/cache/cacheStorage'
import { demoContainers, demoRooms } from '@web/lib/bindex/demoInventory'
import { offlineQueue } from '@/cache/offlineQueue'

export type BinItem = { id: string; name: string; quantity: number }
export type Bin = {
  createdAt?: string
  id: string
  code: string
  name: string
  room: string
  roomId?: string
  zoneLabel: string
  colorHex: string
  iconKey: string
  items: BinItem[]
}
export type Room = { id: string; name: string }
type Inventory = {
  limit: number | null
  home: { id: string; name: string }
  rooms: Room[]
  containers: Bin[]
  checklists: Array<{
    id: string
    title: string
    emoji?: string | null
    entries: Array<{ emoji?: string | null; container?: string; title?: string; checked: boolean }>
  }>
}
const empty: Inventory = {
  limit: FREE_MAX_CONTAINERS,
  home: { id: '', name: 'My Home' },
  rooms: [],
  containers: [],
  checklists: [],
}
const sample: Inventory = {
  limit: FREE_MAX_CONTAINERS,
  home: { id: 'demo-home', name: 'My Home' },
  rooms: demoRooms.map((name, i) => ({ id: `room-${i}`, name })),
  containers: demoContainers.map((bin, i) => ({
    id: `bin-${i}`,
    code: bin.code,
    name: bin.name,
    room: bin.room,
    roomId: `room-${demoRooms.indexOf(bin.room)}`,
    zoneLabel: bin.zone,
    colorHex: bin.color,
    iconKey: bin.icon,
    items: bin.items.map((name, j) => ({ id: `item-${i}-${j}`, name, quantity: 1 })),
  })),
  checklists: [{ id: 'demo-checklist', title: 'Pack for the move', entries: [] }],
}
type Ctx = {
  homes: Array<{ id: string; name: string }>
  selectHome: (id: string) => Promise<void>
  createHome: (name: string) => Promise<void>
  renameHome: (name: string) => Promise<void>
  deleteHome: () => Promise<void>
  updateBin: (
    id: string,
    input: { name: string; room: string; zoneLabel: string; iconKey?: string },
  ) => Promise<void>
  deleteBin: (id: string) => Promise<void>
  renameRoom: (id: string, name: string) => Promise<void>
  deleteRoom: (id: string) => Promise<void>
  renameBin: (id: string, name: string) => Promise<void>
  data: Inventory
  loading: boolean
  offline: boolean
  refresh: () => Promise<void>
  addBin: (input: {
    name: string
    room: string
    zoneLabel: string
    items: string
    iconKey?: string
  }) => Promise<void>
  addRoom: (name: string) => Promise<void>
  addList: (title: string, bins: string[], customItems?: string[]) => Promise<void>
  setChecklistEmoji: (listId: string, emoji: string, index?: number) => Promise<void>
  renameList: (listId: string, title: string) => Promise<void>
  deleteList: (listId: string) => Promise<void>
  addCustomItem: (listId: string, title: string) => Promise<void>
  updateCustomItem: (listId: string, index: number, title: string) => Promise<void>
  removeEntry: (listId: string, index: number) => Promise<void>
  toggleEntry: (listId: string, index: number) => Promise<void>
  addToList: (listId: string, binId: string) => Promise<void>
  toggle: (code: string, listId?: string) => Promise<void>
  addItem: (containerId: string, name: string) => Promise<void>
  removeItem: (containerId: string, itemId: string) => Promise<void>
}
const Context = createContext<Ctx | null>(null)
const rel = (value: unknown): string =>
  typeof value === 'object' && value && 'id' in value
    ? String((value as { id: string }).id)
    : String(value ?? '')

export function InventoryProvider({ children }: PropsWithChildren) {
  const { session, token, isDemoMode } = useSession()
  const { origin } = useServer()
  const [data, setData] = useState(empty)
  const [loading, setLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  const [homes, setHomes] = useState<Array<{ id: string; name: string }>>([])
  const request = useCallback(
    async (path: string, method = 'GET', body?: unknown) => {
      const response = await fetch(`${origin}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `JWT ${token}` } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw Object.assign(
          new Error(
            body?.error?.message ??
              body?.message ??
              (typeof body?.error === 'string' ? body.error : `Bindex API ${response.status}`),
          ),
          { status: response.status },
        )
      }
      return response.json()
    },
    [origin, token],
  )
  const mutate = useCallback(
    async (path: string, method: string, body?: unknown, localId?: string) => {
      try {
        return await request(path, method, body)
      } catch (error) {
        if (
          !isDemoMode &&
          session?.id &&
          !(error && typeof error === 'object' && 'status' in error)
        ) {
          await offlineQueue.enqueue(`bindex:${session.id}`, {
            kind: 'bindex_request',
            payload: { path, method, body, localId },
          })
          setOffline(true)
          return null
        }
        throw error
      }
    },
    [request, isDemoMode, session],
  )
  const generation = useRef(0)
  const refresh = useCallback(
    async (preferred?: string) => {
      const version = ++generation.current
      if (isDemoMode || !session || !origin) {
        setHomes([])
        setData(isDemoMode ? sample : empty)
        setOffline(false)
        setLoading(false)
        return
      }
      try {
        // Older servers can reject sample creation while the user's inventory is readable.
        const plan = await request('/api/mobile/v1/inventory/start', 'POST', {}).catch((error) => {
          if (error?.status !== 400) throw error
          return { limit: session.isPro ? null : FREE_MAX_CONTAINERS }
        })
        const homes = await request('/api/mobile/v1/homes')
        const listed: Inventory['home'][] = (homes.docs ?? []).map((h: any) => ({
          id: rel(h.id),
          name: h.name,
        }))
        const saved = await cacheStorage.get<string>(`bindex:home:${session.id}`)
        let home = listed.find((h) => h.id === (preferred ?? saved?.value)) ?? listed[0]
        if (!home) {
          const created = await request('/api/homes', 'POST', {
            user: session.id,
            name: 'My Home',
            codePrefix: 'BX',
          })
          home = created.doc ?? created
        }
        const snapshot = await request(`/api/mobile/v1/homes/${home.id}`)
        if (version !== generation.current) return
        setHomes(listed.length ? listed : [{ id: rel(home.id), name: home.name }])
        await cacheStorage.set(`bindex:home:${session.id}`, rel(home.id))
        const rooms = (snapshot.rooms ?? []).map((r: any) => ({ id: rel(r.id), name: r.name }))
        const bins = (snapshot.containers ?? []).map((b: any) => ({
          id: rel(b.id),
          createdAt: b.createdAt,
          code: b.code,
          name: b.name,
          room: rooms.find((r: Room) => r.id === rel(b.room))?.name ?? 'Unassigned',
          roomId: rel(b.room),
          zoneLabel: b.zoneLabel ?? '',
          colorHex: b.colorHex ?? '#317863',
          iconKey: b.iconKey ?? 'package',
          items: (snapshot.items ?? [])
            .filter((i: any) => rel(i.container) === rel(b.id))
            .map((i: any) => ({ id: rel(i.id), name: i.name, quantity: i.quantity ?? 1 })),
        }))
        const next: Inventory = {
          limit: plan.limit,
          home: { id: rel(home.id), name: home.name },
          rooms,
          containers: bins,
          checklists: (snapshot.checklists ?? []).map((list: Inventory['checklists'][number]) => ({
            ...list,
            entries: (list.entries ?? []).map((e) => ({
              ...e,
              container: e.container ? rel(e.container) : undefined,
            })),
          })),
        }
        if (version !== generation.current) return
        setData(next)
        setOffline(false)
        await cacheStorage.set(cacheKeys.inventory(`bindex:${session.id}`), next)
      } catch (error) {
        if (version !== generation.current) return
        if (preferred) throw error
        const cached = await cacheStorage.get<Inventory>(
          cacheKeys.inventory(`bindex:${session.id}`),
        )
        const saved = await cacheStorage.get<string>(`bindex:home:${session.id}`)
        if (version !== generation.current) return
        setData(!saved || saved.value === cached?.value.home.id ? (cached?.value ?? empty) : empty)
        setOffline(true)
      } finally {
        if (version === generation.current) setLoading(false)
      }
    },
    [isDemoMode, session, origin, request],
  )
  const selectHome = useCallback(
    async (id: string) => {
      await refresh(id)
    },
    [refresh],
  )
  const createHome = useCallback(
    async (name: string) => {
      const result = await request('/api/homes', 'POST', {
        user: session?.id,
        name: name.trim(),
        codePrefix: 'BX',
      })
      await refresh(result.doc.id)
    },
    [request, refresh, session?.id],
  )
  const renameHome = useCallback(
    async (name: string) => {
      await request(`/api/homes/${data.home.id}`, 'PATCH', { name: name.trim() })
      await refresh(data.home.id)
    },
    [data.home.id, request, refresh],
  )
  const deleteHome = useCallback(async () => {
    const fallback = homes.find((h) => h.id !== data.home.id)
    if (!fallback) return
    await request(`/api/homes/${data.home.id}`, 'DELETE')
    setData(empty)
    setHomes(homes.filter((h) => h.id !== data.home.id))
    await cacheStorage.remove(cacheKeys.inventory(`bindex:${session?.id}`))
    await refresh(fallback.id)
  }, [data.home.id, homes, request, refresh, session?.id])
  useEffect(() => {
    void refresh().then(async () => {
      if (!isDemoMode && session?.id && !offline) {
        const ids = new Map<string, string>()
        const replace = (value: any): any =>
          typeof value === 'string'
            ? [...ids].reduce((text, [local, server]) => text.replaceAll(local, server), value)
            : Array.isArray(value)
              ? value.map(replace)
              : value && typeof value === 'object'
                ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replace(v)]))
                : value
        const replay = await offlineQueue.flush(`bindex:${session.id}`, async (item) => {
          if (item.kind === 'bindex_request') {
            const path = replace(item.payload.path)
            const result = await request(path, item.payload.method, replace(item.payload.body))
            if (item.payload.localId && result?.id) ids.set(item.payload.localId, String(result.id))
          }
        })
        if (replay.processed) await refresh()
      }
    })
  }, [refresh, isDemoMode, session, offline, request])
  useEffect(() => {
    if (!loading && session?.id && data.home.id && !isDemoMode)
      void cacheStorage.set(cacheKeys.inventory(`bindex:${session.id}`), data)
  }, [data, loading, session?.id, isDemoMode])
  const updateBin = useCallback(
    async (
      id: string,
      input: { name: string; room: string; zoneLabel: string; iconKey?: string },
    ) => {
      if (!input.name.trim()) throw new Error('Enter a bin name.')
      if (input.iconKey !== undefined && input.iconKey !== 'package' && !isBinEmoji(input.iconKey))
        throw new Error('Choose an emoji for the bin icon.')
      const room = data.rooms.find((r) => r.id === input.room)
      if (!isDemoMode)
        await request(`/api/mobile/v1/containers/${id}`, 'PATCH', {
          ...input,
          name: input.name.trim(),
          room: room?.id ?? null,
        })
      setData((d) => ({
        ...d,
        containers: d.containers.map((b) =>
          b.id === id
            ? {
                ...b,
                name: input.name.trim(),
                room: room?.name ?? 'Unassigned',
                roomId: room?.id,
                zoneLabel: input.zoneLabel,
                ...(input.iconKey !== undefined ? { iconKey: input.iconKey } : {}),
              }
            : b,
        ),
      }))
    },
    [data.rooms, isDemoMode, request],
  )
  const deleteBin = useCallback(
    async (id: string) => {
      if (!isDemoMode) await request(`/api/mobile/v1/containers/${id}`, 'DELETE')
      setData((d) => ({
        ...d,
        containers: d.containers.filter((b) => b.id !== id),
        checklists: d.checklists.map((l) => ({
          ...l,
          entries: l.entries.filter((e) => e.container !== id),
        })),
      }))
    },
    [isDemoMode, request],
  )
  const renameRoom = useCallback(
    async (id: string, name: string) => {
      if (!name.trim()) throw new Error('Enter a room name.')
      if (!isDemoMode) await request(`/api/mobile/v1/rooms/${id}`, 'PATCH', { name: name.trim() })
      setData((d) => ({
        ...d,
        rooms: d.rooms.map((r) => (r.id === id ? { ...r, name: name.trim() } : r)),
        containers: d.containers.map((b) => (b.roomId === id ? { ...b, room: name.trim() } : b)),
      }))
    },
    [isDemoMode, request],
  )
  const deleteRoom = useCallback(
    async (id: string) => {
      if (!isDemoMode) await request(`/api/mobile/v1/rooms/${id}`, 'DELETE')
      setData((d) => ({
        ...d,
        rooms: d.rooms.filter((r) => r.id !== id),
        containers: d.containers.map((b) =>
          b.roomId === id ? { ...b, roomId: undefined, room: 'Unassigned' } : b,
        ),
      }))
    },
    [isDemoMode, request],
  )
  const addRoom = useCallback(
    async (name: string) => {
      if (isDemoMode) {
        setData((d) => ({ ...d, rooms: [...d.rooms, { id: `room-${Date.now()}`, name }] }))
        return
      }
      const localId = `local-room-${Date.now()}`
      const room = await mutate(
        `/api/mobile/v1/homes/${data.home.id}/rooms`,
        'POST',
        { name },
        localId,
      )
      setData((d) =>
        d.home.id !== data.home.id
          ? d
          : {
              ...d,
              rooms: [...d.rooms, { id: rel(room?.id ?? localId), name }],
            },
      )
    },
    [isDemoMode, mutate, data.home.id],
  )
  const addBin = useCallback(
    async (input: {
      name: string
      room: string
      zoneLabel: string
      items: string
      iconKey?: string
    }) => {
      if (input.iconKey !== undefined && input.iconKey !== 'package' && !isBinEmoji(input.iconKey))
        throw new Error('Choose an emoji for the bin icon.')
      if (
        !data.home.id ||
        data.containers.length >=
          (data.limit === null ? Infinity : (data.limit ?? FREE_MAX_CONTAINERS))
      )
        throw new Error('Bin limit reached.')
      const names = input.items
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
      const code = Math.random().toString(36).slice(2, 6).toUpperCase()
      const room = data.rooms.find((r) => r.name === input.room)
      const localId = `local-bin-${Date.now()}`
      const local = {
        createdAt: new Date().toISOString(),
        id: localId,
        code,
        name: input.name,
        room: input.room,
        roomId: room?.id,
        zoneLabel: input.zoneLabel,
        colorHex: '#317863',
        iconKey: input.iconKey || 'package',
        items: names.map((name, i) => ({ id: `${code}-${i}`, name, quantity: 1 })),
      }
      if (isDemoMode) {
        setData((d) => ({ ...d, containers: [local, ...d.containers] }))
        return
      }
      if (!room) throw new Error('Choose a room first')
      const result = await mutate(
        `/api/mobile/v1/homes/${data.home.id}/containers`,
        'POST',
        {
          room: room.id,
          name: input.name,
          zoneLabel: input.zoneLabel,
          ...(input.iconKey !== undefined ? { iconKey: input.iconKey } : {}),
          code,
          items: names,
          clientId: localId,
        },
        localId,
      )
      if (result) await refresh()
      else
        setData((d) =>
          d.home.id !== data.home.id ? d : { ...d, containers: [local, ...d.containers] },
        )
    },
    [isDemoMode, data, mutate, refresh],
  )
  const addItem = useCallback(
    async (containerId: string, name: string) => {
      setData((d) => ({
        ...d,
        containers: d.containers.map((b) =>
          b.id === containerId
            ? { ...b, items: [...b.items, { id: `i-${Date.now()}`, name, quantity: 1 }] }
            : b,
        ),
      }))
      if (isDemoMode) return
      await mutate(`/api/mobile/v1/containers/${containerId}/items`, 'POST', { name })
    },
    [isDemoMode, mutate],
  )
  const removeItem = useCallback(
    async (containerId: string, itemId: string) => {
      setData((d) => ({
        ...d,
        containers: d.containers.map((b) =>
          b.id === containerId ? { ...b, items: b.items.filter((i) => i.id !== itemId) } : b,
        ),
      }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/items/${itemId}`, 'DELETE')
    },
    [isDemoMode, mutate],
  )
  const addList = useCallback(
    async (title: string, bins: string[], customItems: string[] = []) => {
      if (!data.home.id) throw new Error('Load your inventory first.')
      const localId = `local-list-${Date.now()}`
      const entries = [
        ...bins.map((container) => ({ container, checked: false })),
        ...customItems.map((title) => ({ title, checked: false })),
      ]
      const result = isDemoMode
        ? null
        : await mutate(
            `/api/mobile/v1/homes/${data.home.id}/checklists`,
            'POST',
            { title, entries },
            localId,
          )
      setData((d) =>
        d.home.id !== data.home.id
          ? d
          : {
              ...d,
              checklists: [...d.checklists, { id: result?.id ?? localId, title, entries }],
            },
      )
    },
    [data.home.id, isDemoMode, mutate],
  )
  const addCustomItem = useCallback(
    async (listId: string, title: string) => {
      const list = data.checklists.find((c) => c.id === listId)
      if (!list || !title.trim()) return
      const entries = [...list.entries, { title: title.trim(), checked: false }]
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, entries } : c)),
      }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', { entries })
    },
    [data.checklists, isDemoMode, mutate],
  )
  const setChecklistEmoji = useCallback(
    async (listId: string, emoji: string, index?: number) => {
      const list = data.checklists.find((c) => c.id === listId)
      if (!list || (index !== undefined && !list.entries[index])) return
      const change =
        index === undefined
          ? { emoji }
          : { entries: list.entries.map((entry, i) => (i === index ? { ...entry, emoji } : entry)) }
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', change)
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, ...change } : c)),
      }))
    },
    [data.checklists, isDemoMode, mutate],
  )
  const renameList = useCallback(
    async (listId: string, title: string) => {
      const value = title.trim()
      if (!value) return
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, title: value } : c)),
      }))
      if (!isDemoMode)
        await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', { title: value })
    },
    [isDemoMode, mutate],
  )
  const deleteList = useCallback(
    async (listId: string) => {
      setData((d) => ({ ...d, checklists: d.checklists.filter((c) => c.id !== listId) }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'DELETE')
    },
    [isDemoMode, mutate],
  )
  const updateCustomItem = useCallback(
    async (listId: string, index: number, title: string) => {
      const list = data.checklists.find((c) => c.id === listId)
      if (!list || !list.entries[index]?.title || !title.trim()) return
      const entries = list.entries.map((entry, i) =>
        i === index ? { ...entry, title: title.trim() } : entry,
      )
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, entries } : c)),
      }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', { entries })
    },
    [data.checklists, isDemoMode, mutate],
  )
  const removeEntry = useCallback(
    async (listId: string, index: number) => {
      const list = data.checklists.find((c) => c.id === listId)
      if (!list) return
      const entries = list.entries.filter((_, i) => i !== index)
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, entries } : c)),
      }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', { entries })
    },
    [data.checklists, isDemoMode, mutate],
  )
  const toggleEntry = useCallback(
    async (listId: string, index: number) => {
      const list = data.checklists.find((c) => c.id === listId)
      if (!list || !list.entries[index]) return
      const entries = list.entries.map((entry, i) =>
        i === index ? { ...entry, checked: !entry.checked } : entry,
      )
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, entries } : c)),
      }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', { entries })
    },
    [data.checklists, isDemoMode, mutate],
  )
  const addToList = useCallback(
    async (listId: string, binId: string) => {
      const list = data.checklists.find((c) => c.id === listId)
      if (!list || list.entries.some((e) => e.container === binId)) return
      const entries = [...list.entries, { container: binId, checked: false }]
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === listId ? { ...c, entries } : c)),
      }))
      if (!isDemoMode) await mutate(`/api/mobile/v1/checklists/${listId}`, 'PATCH', { entries })
    },
    [data.checklists, isDemoMode, mutate],
  )
  const toggle = useCallback(
    async (code: string, listId?: string) => {
      const bin = data.containers.find((b) => b.code === code)
      if (!bin) return
      const list = data.checklists.find((c) => c.id === listId) ?? data.checklists[0]
      const entries = list?.entries ?? []
      const exists = entries.find((e) => rel(e.container) === bin.id)
      const next = [
        ...entries.filter((e) => rel(e.container) !== bin.id),
        { container: bin.id, checked: !exists?.checked },
      ]
      setData((d) => ({
        ...d,
        checklists: d.checklists.map((c) => (c.id === list?.id ? { ...c, entries: next } : c)),
      }))
      if (!isDemoMode && list?.id)
        await mutate(`/api/mobile/v1/checklists/${list.id}`, 'PATCH', { entries: next })
    },
    [data, isDemoMode, mutate],
  )
  const renameBin = useCallback(
    async (id: string, name: string) => {
      if (!isDemoMode) await mutate('/api/containers/' + id, 'PATCH', { name })
      setData((d) => ({
        ...d,
        containers: d.containers.map((b) => (b.id === id ? { ...b, name } : b)),
      }))
    },
    [isDemoMode, mutate],
  )
  const value = useMemo(
    () => ({
      homes,
      selectHome,
      createHome,
      renameHome,
      deleteHome,
      updateBin,
      deleteBin,
      renameRoom,
      deleteRoom,
      addList,
      setChecklistEmoji,
      renameList,
      deleteList,
      updateCustomItem,
      removeEntry,
      addCustomItem,
      toggleEntry,
      addToList,
      renameBin,
      data,
      loading,
      offline,
      refresh,
      addBin,
      addRoom,
      toggle,
      addItem,
      removeItem,
    }),
    [
      homes,
      selectHome,
      createHome,
      renameHome,
      deleteHome,
      updateBin,
      deleteBin,
      renameRoom,
      deleteRoom,
      addList,
      setChecklistEmoji,
      renameList,
      deleteList,
      updateCustomItem,
      removeEntry,
      addCustomItem,
      toggleEntry,
      addToList,
      renameBin,
      data,
      loading,
      offline,
      refresh,
      addBin,
      addRoom,
      toggle,
      addItem,
      removeItem,
    ],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export const useInventory = () => {
  const value = useContext(Context)
  if (!value) throw new Error('InventoryProvider missing')
  return value
}
