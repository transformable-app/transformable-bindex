import { isChecklistEmoji } from '@web/lib/bindex/emoji'
import { exportBins } from '@web/lib/bindex/binExport'
import React, { useEffect, useState } from 'react'
import Constants from 'expo-constants'
import {
  Alert,
  FlatList,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import {
  Check,
  ChevronDown,
  Download,
  Globe,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  type LucideIcon,
} from 'lucide-react-native'
import { router } from 'expo-router'
import * as FileSystem from 'expo-file-system'
import { File, Paths } from 'expo-file-system/next'
import * as Sharing from 'expo-sharing'
import { LifetimeActions } from '@/lib/BillingProvider'
import { useInventory } from '@/lib/InventoryContext'
import { useServer } from '@/config/ServerProvider'
import { useSession } from '@/auth/AuthProvider'
import { useTheme } from '@/theme/ThemeProvider'
import { binIcon } from '@/lib/binIcon'
import { formatCode, isValidPrefix, normalizePrefix } from '@web/lib/bindex/codes'
import { parseBinCode } from '@web/lib/bindex/links'

export function BindexScreen({
  page,
}: {
  page: 'home' | 'rooms' | 'scan' | 'checklists' | 'settings'
}) {
  const { data } = useInventory()
  return <HomeScreen key={data.home.id} page={page} />
}
function HomeScreen({ page }: { page: 'home' | 'rooms' | 'scan' | 'checklists' | 'settings' }) {
  const [homePanel, setHomePanel] = useState<'manage' | 'add' | null>(null)
  const managing = homePanel === 'manage'
  function togglePanel(panel: 'manage' | 'add') {
    setDraft(panel === 'manage' ? data.home.name : '')
    setHomePanel(homePanel === panel ? null : panel)
  }
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  async function manage(action: () => Promise<void>) {
    if (pending) return
    setPending(true)
    try {
      await action()
      setHomePanel(null)
      setDraft('')
    } catch (error) {
      Alert.alert('Could not update home', error instanceof Error ? error.message : 'Try again.')
    } finally {
      setPending(false)
    }
  }
  const {
    homes,
    selectHome,
    createHome,
    renameHome,
    deleteHome,
    data,
    loading,
    offline,
    refresh,
    addBin,
    addRoom,
    renameRoom,
    deleteRoom,
    toggle,
    addList,
    renameList,
    setChecklistEmoji,
    deleteList,
    updateCustomItem,
    removeEntry,
    addToList,
    addCustomItem,
    toggleEntry,
  } = useInventory()
  const { colors } = useTheme()
  const { origin } = useServer()
  const { signOut, isDemoMode, token, session, updateCodePrefix } = useSession()
  const [listTitle, setListTitle] = useState('')
  const [listBins, setListBins] = useState<string[]>([])
  const [customItems, setCustomItems] = useState('')
  const [newCustomItem, setNewCustomItem] = useState<Record<string, string>>({})
  const [savingList, setSavingList] = useState(false)
  const [emojiEditor, setEmojiEditor] = useState<{
    listId: string
    index?: number
    value: string
    label: string
  } | null>(null)
  const [savingEmoji, setSavingEmoji] = useState(false)
  const [manageChecklists, setManageChecklists] = useState(false)
  const [query, setQuery] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [room, setRoom] = useState('')
  const [roomPickerOpen, setRoomPickerOpen] = useState(false)
  const selectedRoom = data.rooms.find((r) => r.name === room)?.name ?? data.rooms[0]?.name ?? ''
  const [items, setItems] = useState('')
  const [emoji, setEmoji] = useState('')
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false)
  const [zone, setZone] = useState('')
  const [newRoom, setNewRoom] = useState('')
  const [roomDrafts, setRoomDrafts] = useState<Record<string, string>>({})
  const [roomBusy, setRoomBusy] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [prefixDraft, setPrefixDraft] = useState(session?.codePrefix ?? 'BX')
  const [savingPrefix, setSavingPrefix] = useState(false)
  useEffect(() => setPrefixDraft(session?.codePrefix ?? 'BX'), [session?.codePrefix])
  const codePrefix = normalizePrefix(session?.codePrefix ?? 'BX') || 'BX'
  const saveCodePrefix = async () => {
    if (savingPrefix) return
    const normalized = normalizePrefix(prefixDraft)
    if (!isValidPrefix(prefixDraft)) {
      Alert.alert('Invalid code prefix', 'Use 1 to 6 letters or numbers.')
      return
    }
    setSavingPrefix(true)
    try {
      await updateCodePrefix(normalized)
      setPrefixDraft(normalized)
      Alert.alert('Code prefix saved', `Your bin codes will use ${normalized}- across all homes.`)
    } catch (error) {
      Alert.alert(
        'Could not save code prefix',
        error instanceof Error ? error.message : 'Try again.',
      )
    } finally {
      setSavingPrefix(false)
    }
  }

  const deleteAccount = () => {
    if (isDemoMode || !token || !origin) return
    Alert.alert(
      'Delete your account and all homes?',
      'This permanently deletes your account, all homes you own, and their contents. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () => void confirmDeleteAccount(),
        },
      ],
    )
  }

  const confirmDeleteAccount = async () => {
    const password = deletePassword
    if (!password || deletingAccount || !origin || !token) return
    setDeletingAccount(true)
    try {
      const response = await fetch(`${origin}/api/bindex/account`, {
        method: 'DELETE',
        credentials: 'omit',
        headers: { Authorization: `JWT ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!response.ok || !result.ok) throw new Error(result.error || 'Account deletion failed.')
      setDeletePassword('')
      await signOut()
      Alert.alert('Account deleted', 'Your account and inventory have been deleted.')
    } catch (error) {
      Alert.alert(
        'Could not delete account',
        error instanceof Error ? error.message : 'Please try again.',
      )
    } finally {
      setDeletingAccount(false)
    }
  }
  const roomAction = async (action: () => Promise<void>) => {
    if (roomBusy) return
    setRoomBusy(true)
    try {
      await action()
    } catch (e) {
      Alert.alert('Could not save room', e instanceof Error ? e.message : 'Try again.')
    } finally {
      setRoomBusy(false)
    }
  }
  const [filter, setFilter] = useState('All rooms')
  const exportData = async () => {
    try {
      const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory
      if (!dir) {
        Alert.alert('Export failed', 'Could not locate export directory.')
        return
      }
      const uri = dir + 'bindex-inventory.json'
      await FileSystem.writeAsStringAsync(uri, JSON.stringify({ ...data, codePrefix }, null, 2))
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/json',
          dialogTitle: 'Export Bindex inventory',
        })
      } else {
        Alert.alert('Export saved', uri)
      }
    } catch {
      Alert.alert('Export failed', 'Could not write inventory file.')
    }
  }
  const exportBinsFile = async (format: 'csv' | 'xlsx') => {
    const isExcel = format === 'xlsx'
    const extension = isExcel ? 'xlsx' : 'csv'
    const mimeType = isExcel
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv'
    try {
      const bytes = exportBins(
        data.containers.map((bin) => ({
          ...bin,
          codePrefix,
        })),
        format,
      )
      const filename = `bindex-bins-${Date.now()}.${extension}`
      const file = new File(Paths.cache, filename)
      file.write(bytes)
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType,
          dialogTitle: `Export Bindex bins (${isExcel ? 'Excel' : 'CSV'})`,
        })
      } else {
        Alert.alert('Export saved', file.uri)
      }
    } catch (error) {
      Alert.alert(
        'Export failed',
        error instanceof Error ? error.message : 'Could not create the bins export file.',
      )
    }
  }
  const title =
    page === 'home'
      ? 'Home inventory'
      : page === 'rooms'
        ? 'Rooms'
        : page === 'scan'
          ? 'Find a bin'
          : page === 'checklists'
            ? 'Pack for the move'
            : 'Settings'
  const button = (Icon: LucideIcon, label: string, fn: () => void) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={fn}
      style={[s.button, { backgroundColor: colors.accent }]}
    >
      <Icon size={18} color={colors.accentForeground} accessible={false} />
      <Text style={[s.buttonText, { color: colors.accentForeground }]}>{label}</Text>
    </TouchableOpacity>
  )
  const field = (value: string, onChangeText: (x: string) => void, placeholder: string) => (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.dim}
      style={[
        s.input,
        { color: colors.ink, borderColor: colors.rule, backgroundColor: colors.surface },
      ]}
    />
  )
  return (
    <SafeAreaView style={[s.safe, { backgroundColor: colors.paper }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={s.content}
      >
        <View style={s.top}>
          <View>
            <Text style={[s.kicker, { color: colors.dim }]}>
              {data.home.name.toUpperCase()} / {data.containers.length} CONTAINERS
            </Text>
            <Text style={[s.title, { color: colors.ink }]}>{title}</Text>
          </View>
          {page === 'home' && data.limit !== null && data.containers.length >= data.limit ? (
            <Text style={{ color: colors.dim }}>{data.limit} bin limit</Text>
          ) : (
            button(RefreshCw, 'Refresh', () => void refresh())
          )}
        </View>
        {!isDemoMode && data.home.id && !offline && !loading ? (
          <View style={{ gap: 10 }} pointerEvents={pending ? 'none' : 'auto'}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={'Switch or manage homes, ' + data.home.name}
                accessibilityState={{ expanded: managing }}
                onPress={() => togglePanel('manage')}
                style={[
                  s.input,
                  {
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderColor: colors.rule,
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                <Text numberOfLines={1} style={{ flex: 1, color: colors.ink, fontWeight: '600' }}>
                  {pending ? 'Updating…' : data.home.name}
                </Text>
                <ChevronDown size={18} color={colors.dim} />
              </TouchableOpacity>
              {button(Plus, homePanel === 'add' ? 'Cancel' : 'Add home', () => togglePanel('add'))}
            </View>
            {homePanel === 'add' &&
              (data.limit === null ? (
                <View>
                  {field(draft, setDraft, 'New home name')}
                  {button(Save, 'Create home', () =>
                    draft.trim()
                      ? void manage(() => createHome(draft.trim()))
                      : Alert.alert('Enter a home name'),
                  )}
                </View>
              ) : (
                <View style={{ gap: 6, paddingBottom: 12 }}>
                  <Text style={{ color: colors.ink, fontWeight: '600' }}>
                    Add another home with Bindex Lifetime
                  </Text>
                  <Text style={{ color: colors.dim }}>
                    The free plan includes one home. Lifetime lets you add unlimited homes.
                  </Text>
                  {page !== 'settings' && <LifetimeActions />}
                </View>
              ))}
            {managing && (
              <>
                {homes.map((h) => (
                  <TouchableOpacity
                    key={h.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: h.id === data.home.id }}
                    onPress={() => void manage(() => selectHome(h.id))}
                    style={[s.input, { borderColor: colors.rule, justifyContent: 'center' }]}
                  >
                    <Text style={{ color: colors.ink }}>
                      {h.id === data.home.id ? '✓ ' : ''}
                      {h.name}
                    </Text>
                  </TouchableOpacity>
                ))}
                <Text style={{ color: colors.dim }}>Rename current home</Text>
                {field(draft, setDraft, 'Home name')}
                {draft.trim() && draft.trim() !== data.home.name
                  ? button(Save, 'Save name', () => void manage(() => renameHome(draft.trim())))
                  : null}
                {homes.length > 1 &&
                  button(Trash2, 'Delete current home', () =>
                    Alert.alert(
                      'Delete “' + data.home.name + '”?',
                      'All rooms, bins, items and checklists in this home will be permanently deleted.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete home',
                          style: 'destructive',
                          onPress: () => void manage(deleteHome),
                        },
                      ],
                    ),
                  )}
              </>
            )}
          </View>
        ) : null}
        {offline && (
          <Text style={[s.banner, { color: colors.dim }]}>Offline · showing saved inventory</Text>
        )}
        {page === 'home' && (
          <>
            {loading ? (
              <Text style={{ color: colors.dim }}>Loading inventory…</Text>
            ) : !data.home.id ? (
              <Text style={{ color: colors.dim }}>Connect to load your inventory.</Text>
            ) : data.limit !== null && data.containers.length >= data.limit ? (
              <View>
                <Text style={{ color: colors.dim }}>
                  Select a bin to rename it or change its contents.
                </Text>
                <LifetimeActions />
              </View>
            ) : (
              <>
                {field(name, setName, 'New bin name')}
                {data.rooms.length > 0 ? (
                  <>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Room, ${selectedRoom || 'none selected'}`}
                      accessibilityState={{ expanded: roomPickerOpen }}
                      onPress={() => setRoomPickerOpen(true)}
                      style={[
                        s.input,
                        {
                          borderColor: colors.rule,
                          backgroundColor: colors.surface,
                          justifyContent: 'center',
                        },
                      ]}
                    >
                      <Text style={{ color: selectedRoom ? colors.ink : colors.dim }}>
                        {selectedRoom || 'Select a room'} ▾
                      </Text>
                    </TouchableOpacity>
                    <Modal
                      visible={roomPickerOpen}
                      transparent
                      animationType="slide"
                      onRequestClose={() => setRoomPickerOpen(false)}
                    >
                      <View
                        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}
                      >
                        <View
                          accessibilityRole="radiogroup"
                          style={{
                            backgroundColor: colors.paper,
                            padding: 20,
                            paddingBottom: 36,
                            maxHeight: '80%',
                            borderTopLeftRadius: 18,
                            borderTopRightRadius: 18,
                          }}
                        >
                          <Text style={[s.binTitle, { color: colors.ink, marginBottom: 12 }]}>
                            Choose a room
                          </Text>
                          <ScrollView>
                            {data.rooms.map((r) => (
                              <TouchableOpacity
                                key={r.id}
                                accessibilityRole="radio"
                                accessibilityState={{ checked: selectedRoom === r.name }}
                                onPress={() => {
                                  setRoom(r.name)
                                  setRoomPickerOpen(false)
                                }}
                                style={[s.row, { borderColor: colors.rule }]}
                              >
                                <Text style={{ color: colors.ink }}>
                                  {r.name}
                                  {selectedRoom === r.name ? '  ✓' : ''}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() => setRoomPickerOpen(false)}
                            style={s.row}
                          >
                            <Text style={{ color: colors.accent }}>Cancel</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </Modal>
                  </>
                ) : (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => router.push('/rooms')}
                    style={s.row}
                  >
                    <Text style={{ color: colors.accent }}>
                      {loading ? 'Loading rooms…' : 'No rooms available. Go to Rooms to add one.'}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setEmojiPickerOpen(true)} style={s.row}>
                  <Text style={{ color: colors.ink }}>{emoji || '📦'} Choose bin emoji</Text>
                </TouchableOpacity>
                <Modal
                  visible={emojiPickerOpen}
                  transparent
                  animationType="slide"
                  onRequestClose={() => setEmojiPickerOpen(false)}
                >
                  <View style={{ flex: 1, backgroundColor: '#0008' }}>
                    <TouchableOpacity
                      accessibilityLabel="Close emoji picker"
                      accessibilityRole="button"
                      activeOpacity={1}
                      onPress={() => setEmojiPickerOpen(false)}
                      style={{ flex: 1 }}
                    />
                    <View
                      style={{
                        backgroundColor: colors.paper,
                        padding: 18,
                        borderTopLeftRadius: 20,
                        borderTopRightRadius: 20,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Text style={{ color: colors.ink, fontSize: 18 }}>Choose bin emoji</Text>
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={() => setEmojiPickerOpen(false)}
                        >
                          <Text style={{ padding: 10, color: colors.accent }}>Done</Text>
                        </TouchableOpacity>
                      </View>
                      <TextInput
                        value={emoji}
                        onChangeText={setEmoji}
                        placeholder="Type or paste emoji"
                        style={s.input}
                        returnKeyType="done"
                        onSubmitEditing={() => setEmojiPickerOpen(false)}
                      />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                        {[
                          '📦',
                          '🏠',
                          '🧸',
                          '👕',
                          '👟',
                          '📚',
                          '🍽️',
                          '🧹',
                          '🛠️',
                          '🎨',
                          '🎄',
                          '🏕️',
                          '⚽',
                          '🎮',
                          '💡',
                          '🧺',
                          '🧳',
                          '🪴',
                          '🚲',
                          '🐾',
                          '💊',
                          '🧴',
                          '🧻',
                          '🔌',
                          '🧵',
                          '🪣',
                          '🧯',
                          '🪜',
                          '🎁',
                          '🗃️',
                          '🧊',
                          '🪑',
                        ].map((e) => (
                          <TouchableOpacity
                            key={e}
                            onPress={() => {
                              setEmoji(e)
                              setEmojiPickerOpen(false)
                            }}
                            style={{ width: '16%', padding: 8, alignItems: 'center' }}
                          >
                            <Text style={{ fontSize: 26 }}>{e}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          setEmoji('')
                          setEmojiPickerOpen(false)
                        }}
                      >
                        <Text style={{ padding: 10, color: colors.accent }}>
                          Use automatic icon
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </Modal>
                {field(zone, setZone, 'Shelf or zone')}
                {field(items, setItems, 'Items separated by commas')}
                {button(Plus, 'Add bin', () => {
                  if (!name.trim()) return Alert.alert('Enter a bin name.')
                  if (!selectedRoom)
                    return Alert.alert(
                      'Add a room first',
                      'Go to Rooms and add a room before adding a bin.',
                    )
                  void addBin({
                    name: name.trim(),
                    room: selectedRoom,
                    zoneLabel: zone,
                    iconKey: emoji.trim() || 'package',
                    items,
                  })
                    .then(() => {
                      setName('')
                      setItems('')
                      setZone('')
                      setEmoji('')
                    })
                    .catch((e) => Alert.alert(e.message))
                })}
              </>
            )}
            {field(query, setQuery, 'Find an item, bin or code')}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chips}>
              {['All rooms', ...data.rooms.map((x) => x.name)].map((x) => (
                <TouchableOpacity
                  key={x}
                  onPress={() => setFilter(x)}
                  style={[
                    s.chip,
                    { backgroundColor: filter === x ? colors.accent : colors.surface },
                  ]}
                >
                  <Text style={{ color: filter === x ? colors.accentForeground : colors.ink }}>
                    {x}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={s.grid}>
              {data.containers
                .filter(
                  (b) =>
                    (filter === 'All rooms' || b.room === filter) &&
                    `${b.name} ${b.room} ${formatCode(b.code, codePrefix)} ${b.items.map((i) => i.name)}`
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                )
                .map((bin) => (
                  <TouchableOpacity
                    key={bin.id}
                    style={[s.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}
                    onPress={() =>
                      router.push({ pathname: '/container/[id]', params: { id: bin.id } })
                    }
                  >
                    <View style={[s.art, { backgroundColor: bin.colorHex }]}>
                      <Text style={s.emoji}>{binIcon(bin)}</Text>
                    </View>
                    <Text style={[s.code, { color: colors.dim }]}>
                      {formatCode(bin.code, codePrefix)}
                    </Text>
                    <Text style={[s.binTitle, { color: colors.ink }]}>{bin.name}</Text>
                    <Text style={{ color: colors.dim }}>
                      {bin.room} · {bin.zoneLabel}
                    </Text>
                    <Text style={{ color: colors.dim }}>{bin.items.length} items</Text>
                  </TouchableOpacity>
                ))}
            </View>
          </>
        )}
        {page === 'rooms' && (
          <>
            {data.rooms.map((r) => (
              <View
                key={r.id}
                style={[s.row, { borderColor: colors.rule, flexDirection: 'column', gap: 8 }]}
              >
                {field(
                  roomDrafts[r.id] ?? r.name,
                  (value) => setRoomDrafts((d) => ({ ...d, [r.id]: value })),
                  'Room name',
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {button(
                    Save,
                    roomBusy ? 'Saving…' : 'Save room',
                    () => void roomAction(() => renameRoom(r.id, roomDrafts[r.id] ?? r.name)),
                  )}
                  {button(Trash2, 'Delete room', () =>
                    Alert.alert(
                      'Delete room?',
                      'Bins and their items will be kept under Unassigned.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => void roomAction(() => deleteRoom(r.id)),
                        },
                      ],
                    ),
                  )}
                </View>
                <Text style={{ color: colors.dim }}>
                  {data.containers.filter((b) => b.room === r.name).length} bins
                </Text>
              </View>
            ))}
            {field(newRoom, setNewRoom, 'New room name')}
            {button(Plus, 'Add room', () => {
              if (newRoom.trim())
                void roomAction(async () => {
                  await addRoom(newRoom.trim())
                  setNewRoom('')
                })
            })}
          </>
        )}
        {page === 'scan' && (
          <>
            <Text style={{ color: colors.dim, marginBottom: 16 }}>
              Camera scanning will be available on device. Enter the printed label code.
            </Text>
            {field(code, setCode, `${codePrefix}-4K9M`)}
            {button(Search, 'Find bin', () => {
              const target = data.containers.find((b) => b.code === parseBinCode(code))
              target
                ? router.push({ pathname: '/container/[id]', params: { id: target.id } })
                : Alert.alert('No bin found', 'Check the label code and try again.')
            })}
          </>
        )}
        {page === 'checklists' && (
          <>
            <Modal
              transparent
              visible={!!emojiEditor}
              animationType="fade"
              onRequestClose={() => !savingEmoji && setEmojiEditor(null)}
            >
              {emojiEditor && (
                <View style={{ flex: 1, backgroundColor: '#0007', padding: 24, paddingTop: '25%' }}>
                  <View
                    style={{
                      backgroundColor: colors.surface,
                      padding: 18,
                      gap: 12,
                      borderRadius: 16,
                    }}
                  >
                    <Text numberOfLines={2} style={{ color: colors.ink, fontWeight: '600' }}>
                      Emoji for {emojiEditor.label}
                    </Text>
                    <TextInput
                      accessibilityLabel="Checklist emoji"
                      value={emojiEditor.value}
                      selectTextOnFocus
                      autoCorrect={false}
                      maxLength={32}
                      placeholder="Emoji"
                      placeholderTextColor={colors.dim}
                      onChangeText={(value) => setEmojiEditor({ ...emojiEditor, value })}
                      style={{
                        fontSize: 26,
                        textAlign: 'center',
                        padding: 8,
                        borderWidth: 1,
                        borderColor: colors.rule,
                        color: colors.ink,
                        borderRadius: 8,
                      }}
                    />
                    <View
                      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}
                    >
                      {['📦', '🧳', '🏠', '🛒', '🛠️', '🧸', '👕', '📚', '🎁', '⭐'].map((value) => (
                        <TouchableOpacity
                          key={value}
                          accessibilityRole="button"
                          onPress={() => setEmojiEditor({ ...emojiEditor, value })}
                          style={{
                            width: 44,
                            height: 44,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 24 }}>{value}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <TouchableOpacity disabled={savingEmoji} onPress={() => setEmojiEditor(null)}>
                        <Text style={{ padding: 10, color: colors.ink }}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={savingEmoji}
                        onPress={() => setEmojiEditor({ ...emojiEditor, value: '' })}
                      >
                        <Text style={{ padding: 10, color: colors.ink }}>Clear</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={savingEmoji}
                        onPress={async () => {
                          const value = emojiEditor.value.trim()
                          if (!isChecklistEmoji(value))
                            return Alert.alert('Enter one emoji or leave it blank.')
                          setSavingEmoji(true)
                          try {
                            await setChecklistEmoji(emojiEditor.listId, value, emojiEditor.index)
                            setEmojiEditor(null)
                          } catch (error) {
                            Alert.alert('Could not save emoji', String(error))
                          } finally {
                            setSavingEmoji(false)
                          }
                        }}
                      >
                        <Text style={{ padding: 10, color: colors.accent, fontWeight: '700' }}>
                          {savingEmoji ? 'Saving…' : 'Save'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}
            </Modal>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                manageChecklists ? 'Done managing checklists' : 'Manage checklists'
              }
              onPress={() => setManageChecklists((value) => !value)}
              style={{
                alignSelf: 'flex-end',
                paddingHorizontal: 14,
                paddingVertical: 10,
                marginBottom: 8,
              }}
            >
              <Text style={{ color: colors.ink, fontWeight: '600' }}>
                {manageChecklists ? 'Done' : 'Manage'}
              </Text>
            </TouchableOpacity>
            {manageChecklists && (
              <>
                {field(listTitle, setListTitle, 'New list name')}
                <Text style={{ color: colors.dim }}>
                  Add custom items and optionally choose bins
                </Text>
                <TextInput
                  value={customItems}
                  onChangeText={setCustomItems}
                  placeholder="Custom items, one per line"
                  multiline
                  style={{
                    color: colors.ink,
                    borderColor: colors.rule,
                    borderWidth: 1,
                    padding: 10,
                    marginVertical: 8,
                  }}
                />
                {data.containers.map((bin) => (
                  <TouchableOpacity
                    key={bin.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: listBins.includes(bin.id) }}
                    onPress={() =>
                      setListBins((ids) =>
                        ids.includes(bin.id) ? ids.filter((id) => id !== bin.id) : [...ids, bin.id],
                      )
                    }
                    style={[s.row, { borderColor: colors.rule }]}
                  >
                    <Text style={{ color: colors.ink }}>
                      {listBins.includes(bin.id) ? '✓ ' : '○ '}
                      {bin.name}
                    </Text>
                  </TouchableOpacity>
                ))}
                {button(Plus, savingList ? 'Saving…' : 'Create list', () => {
                  if (savingList || !listTitle.trim()) return
                  setSavingList(true)
                  void addList(
                    listTitle.trim(),
                    listBins,
                    customItems
                      .split('\n')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  )
                    .then(() => {
                      setListTitle('')
                      setListBins([])
                      setCustomItems('')
                    })
                    .catch((e) => Alert.alert('Could not create list', String(e)))
                    .finally(() => setSavingList(false))
                })}
              </>
            )}
            {data.checklists.map((list) => (
              <View key={list.id}>
                {!manageChecklists ? (
                  <Text style={[s.binTitle, { color: colors.ink, marginTop: 24 }]}>
                    {list.emoji && list.emoji + ' '}
                    {list.title}
                  </Text>
                ) : (
                  <TextInput
                    defaultValue={list.title}
                    onEndEditing={(e) => {
                      if (e.nativeEvent.text.trim() && e.nativeEvent.text !== list.title)
                        void renameList(list.id, e.nativeEvent.text)
                    }}
                    style={[
                      s.binTitle,
                      {
                        color: colors.ink,
                        marginTop: 24,
                        borderColor: colors.rule,
                        borderWidth: 1,
                        padding: 8,
                      },
                    ]}
                  />
                )}
                {manageChecklists && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() =>
                      setEmojiEditor({
                        listId: list.id,
                        label: list.title,
                        value: list.emoji ?? '',
                      })
                    }
                  >
                    <Text style={{ padding: 12, color: colors.accent }}>
                      {list.emoji ? list.emoji + ' Change emoji' : 'Add emoji'}
                    </Text>
                  </TouchableOpacity>
                )}
                {manageChecklists &&
                  button(Trash2, 'Delete list', () =>
                    Alert.alert(
                      'Delete list?',
                      `Delete “${list.title}” and its checklist entries?`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => void deleteList(list.id),
                        },
                      ],
                    ),
                  )}
                {!list.entries.length && (
                  <Text style={{ color: colors.dim }}>No items added yet.</Text>
                )}
                {list.entries.map((entry, index) => {
                  const bin = entry.container
                    ? data.containers.find((b) => b.id === entry.container)
                    : undefined
                  return bin || entry.title ? (
                    <View key={`${list.id}-${index}`} style={[s.row, { borderColor: colors.rule }]}>
                      <TouchableOpacity
                        accessibilityRole="checkbox"
                        accessibilityLabel={bin?.name ?? entry.title}
                        accessibilityState={{ checked: entry.checked }}
                        onPress={() => void toggleEntry(list.id, index)}
                        style={{
                          minWidth: 44,
                          minHeight: 44,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <View
                          style={{
                            width: 28,
                            height: 28,
                            borderWidth: 2,
                            borderRadius: 6,
                            borderColor: colors.accent,
                            backgroundColor: entry.checked ? colors.accent : 'transparent',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {entry.checked && (
                            <Check size={22} color={colors.accentForeground} accessible={false} />
                          )}
                        </View>
                      </TouchableOpacity>
                      {manageChecklists ? (
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Emoji for ${bin?.name ?? entry.title}`}
                          style={{
                            width: 44,
                            height: 44,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onPress={() =>
                            setEmojiEditor({
                              listId: list.id,
                              index,
                              label: bin?.name ?? entry.title ?? 'Item',
                              value: entry.emoji ?? '',
                            })
                          }
                        >
                          <Text style={{ fontSize: 21 }}>{entry.emoji || '☺️'}</Text>
                        </TouchableOpacity>
                      ) : null}
                      {entry.title && manageChecklists ? (
                        <TextInput
                          defaultValue={entry.title}
                          onEndEditing={(e) => {
                            if (e.nativeEvent.text.trim() && e.nativeEvent.text !== entry.title)
                              void updateCustomItem(list.id, index, e.nativeEvent.text)
                          }}
                          style={{ color: colors.ink, flex: 1, padding: 8 }}
                        />
                      ) : (
                        <Text style={{ color: colors.ink, flex: 1 }}>
                          {!manageChecklists && entry.emoji && entry.emoji + ' '}
                          {bin?.name ?? entry.title ?? 'Unavailable bin'}
                        </Text>
                      )}
                      {manageChecklists &&
                        button(Trash2, 'Remove', () => void removeEntry(list.id, index))}
                    </View>
                  ) : null
                })}
                {manageChecklists && (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TextInput
                      value={newCustomItem[list.id] ?? ''}
                      onChangeText={(value) =>
                        setNewCustomItem((current) => ({ ...current, [list.id]: value }))
                      }
                      placeholder="Add custom item"
                      style={{
                        color: colors.ink,
                        flex: 1,
                        borderColor: colors.rule,
                        borderWidth: 1,
                        padding: 8,
                      }}
                    />
                    {button(Plus, 'Add', () => {
                      void addCustomItem(list.id, newCustomItem[list.id] ?? '').then(() =>
                        setNewCustomItem((current) => ({ ...current, [list.id]: '' })),
                      )
                    })}
                  </View>
                )}
                {manageChecklists &&
                  data.containers
                    .filter((bin) => !list.entries.some((e) => e.container === bin.id))
                    .map((bin) => (
                      <View key={bin.id}>
                        {button(Plus, `Add ${bin.name}`, () => void addToList(list.id, bin.id))}
                      </View>
                    ))}
              </View>
            ))}
          </>
        )}
        {page === 'settings' && (
          <>
            <LifetimeActions settings />
            {!isDemoMode && session && (
              <>
                <Text style={{ color: colors.ink, fontWeight: '800', marginTop: 18 }}>
                  Bindex ID prefix
                </Text>
                <Text style={{ color: colors.dim, marginVertical: 6 }}>
                  Use 1–6 letters or numbers across all homes. Existing QR codes keep working.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    value={prefixDraft}
                    onChangeText={setPrefixDraft}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    accessibilityLabel="Bindex ID prefix"
                    editable={!savingPrefix}
                    placeholder="BX"
                    placeholderTextColor={colors.dim}
                    style={{
                      flex: 1,
                      borderWidth: 1,
                      borderColor: colors.rule,
                      borderRadius: 12,
                      padding: 12,
                      color: colors.ink,
                    }}
                  />
                  {button(
                    Save,
                    savingPrefix ? 'Saving…' : 'Save prefix',
                    () => void saveCodePrefix(),
                  )}
                </View>
              </>
            )}
            {button(Printer, 'Print QR labels', () => router.push('/labels'))}
            {button(Download, 'Export inventory JSON', () => void exportData())}
            {button(Download, 'Export bins (CSV)', () => void exportBinsFile('csv'))}
            {button(Download, 'Export bins (Excel)', () => void exportBinsFile('xlsx'))}
            <Text style={{ color: colors.dim, marginVertical: 14 }}>
              {isDemoMode
                ? 'Local demo · Cloud backup is off'
                : offline
                  ? 'Offline · changes are saved on this device'
                  : 'Connected to Bindex'}
            </Text>
            {button(Settings, 'Server settings', () => router.push('/(auth)/server-setup'))}
            {session && <Text style={{ color: colors.dim }}>Signed in as {session.email}</Text>}
            {button(
              LogOut,
              isDemoMode ? 'Exit demo to sign in or create an account' : 'Sign out',
              () => void signOut(),
            )}
            {!isDemoMode &&
              session &&
              (!session.roleNames?.length ||
              (session.roleNames.length === 1 && session.roleNames[0] === 'Customer') ? (
                <View style={{ marginTop: 24, gap: 10 }}>
                  <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '800' }}>
                    Delete account
                  </Text>
                  <Text style={{ color: colors.dim, lineHeight: 20 }}>
                    Permanently delete your account, every home you own, and their contents.
                  </Text>
                  <TextInput
                    value={deletePassword}
                    onChangeText={setDeletePassword}
                    placeholder="Confirm with your password"
                    placeholderTextColor={colors.dim}
                    secureTextEntry
                    autoCapitalize="none"
                    style={{
                      borderWidth: 1,
                      borderColor: colors.rule,
                      borderRadius: 12,
                      padding: 12,
                      color: colors.ink,
                    }}
                  />
                  <TouchableOpacity
                    disabled={!deletePassword || deletingAccount}
                    onPress={deleteAccount}
                    style={{
                      backgroundColor: '#a62929',
                      borderRadius: 12,
                      padding: 14,
                      alignItems: 'center',
                      opacity: !deletePassword || deletingAccount ? 0.5 : 1,
                    }}
                  >
                    <Text style={{ color: 'white', fontWeight: '800' }}>
                      {deletingAccount ? 'Deleting…' : 'Delete account permanently'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Text style={{ color: colors.dim }}>
                  Contact your server administrator to delete a staff account.
                </Text>
              ))}
            <Text
              style={{
                color: colors.accent,
                fontSize: 11,
                fontWeight: '800',
                letterSpacing: 1.4,
                marginTop: 20,
              }}
            >
              ABOUT BINDEX
            </Text>
            <Text style={{ color: colors.dim, fontSize: 13, lineHeight: 19 }}>
              Bindex helps you organize your home inventory, find items by bin, and keep your
              inventory in sync with your bindex.formable.app account or self-hosted server.
            </Text>
            <Text style={{ color: colors.dim, fontSize: 12, marginTop: 4 }}>
              Bindex · {Constants.expoConfig?.version ?? '0.1.0'}
            </Text>
            {button(Globe, 'bindex.formable.app', () => {
              void Linking.openURL('https://bindex.formable.app').catch(() =>
                Alert.alert('Could not open website', 'Please try again later.'),
              )
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}
const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  kicker: { fontSize: 10, letterSpacing: 1, fontFamily: 'monospace' },
  title: { fontSize: 28, fontWeight: '700', marginTop: 6 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    marginVertical: 7,
    alignSelf: 'flex-start',
  },
  buttonText: { fontWeight: '700' },
  input: { height: 46, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, marginVertical: 7 },
  chips: { marginVertical: 8, flexGrow: 0 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, marginRight: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { width: '48%', borderWidth: 1, borderRadius: 10, padding: 11, marginBottom: 3 },
  art: {
    height: 110,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emoji: { fontSize: 45, color: 'white' },
  code: { fontFamily: 'monospace', fontSize: 10, letterSpacing: 1 },
  binTitle: { fontSize: 16, fontWeight: '700', marginVertical: 5 },
  row: {
    paddingVertical: 17,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  banner: { padding: 8 },
})
