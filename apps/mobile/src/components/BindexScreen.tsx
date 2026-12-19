import React, { useState } from 'react'
import {
  Alert,
  FlatList,
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { router } from 'expo-router'
import Constants from 'expo-constants'
import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { useInventory } from '@/lib/InventoryContext'
import { useSession } from '@/auth/AuthProvider'
import { useTheme } from '@/theme/ThemeProvider'
import { binIcon } from '@/lib/binIcon'

export function BindexScreen({
  page,
}: {
  page: 'home' | 'rooms' | 'scan' | 'checklists' | 'settings'
}) {
  const { data, loading, offline, refresh, addBin, addRoom, toggle } = useInventory()
  const { colors } = useTheme()
  const { signOut, isDemoMode } = useSession()
  const [query, setQuery] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [room, setRoom] = useState(data.rooms[0]?.name ?? 'Garage')
  const [items, setItems] = useState('')
  const [zone, setZone] = useState('')
  const [newRoom, setNewRoom] = useState('')
  const [filter, setFilter] = useState('All rooms')
  const exportData = async () => {
    try {
      const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory
      if (!dir) {
        Alert.alert('Export failed', 'Could not locate export directory.')
        return
      }
      const uri = dir + 'bindex-inventory.json'
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(data, null, 2))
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
  const button = (label: string, fn: () => void) => (
    <TouchableOpacity onPress={fn} style={[s.button, { backgroundColor: colors.accent }]}>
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
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.top}>
          <View>
            <Text style={[s.kicker, { color: colors.dim }]}>
              MY HOME / {data.containers.length} CONTAINERS
            </Text>
            <Text style={[s.title, { color: colors.ink }]}>{title}</Text>
          </View>{' '}
          {page === 'home' && data.limit !== null && data.containers.length >= data.limit ? (
            <Text style={{ color: colors.dim }}>{data.limit} bin limit</Text>
          ) : (
            button('Refresh', () => void refresh())
          )}
        </View>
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
              <Text style={{ color: colors.dim }}>
                Select a bin to rename it or change its contents.
              </Text>
            ) : (
              <>
                {field(name, setName, 'New bin name')}
                {field(room, setRoom, 'Room name')}
                {field(zone, setZone, 'Shelf or zone')}
                {field(items, setItems, 'Items separated by commas')}
                {button('Add bin', () => {
                  if (!name.trim() || !data.rooms.some((r) => r.name === room.trim()))
                    return Alert.alert('Enter a bin name and an existing room.')
                  void addBin({ name: name.trim(), room: room.trim(), zoneLabel: zone, items })
                    .then(() => {
                      setName('')
                      setItems('')
                      setZone('')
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
                  <Text style={{ color: filter === x ? colors.accentForeground : colors.ink }}>{x}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={s.grid}>
              {data.containers
                .filter(
                  (b) =>
                    (filter === 'All rooms' || b.room === filter) &&
                    `${b.name} ${b.room} ${b.code} ${b.items.map((i) => i.name)}`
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
                    <Text style={[s.code, { color: colors.dim }]}>BX-{bin.code}</Text>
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
              <View key={r.id} style={[s.row, { borderColor: colors.rule }]}>
                <Text style={{ color: colors.ink, fontSize: 17 }}>{r.name}</Text>
                <Text style={{ color: colors.dim }}>
                  {data.containers.filter((b) => b.room === r.name).length} bins
                </Text>
              </View>
            ))}
            {field(newRoom, setNewRoom, 'New room name')}
            {button('Add room', () => {
              if (newRoom.trim()) void addRoom(newRoom.trim()).then(() => setNewRoom(''))
            })}
          </>
        )}
        {page === 'scan' && (
          <>
            <Text style={{ color: colors.dim, marginBottom: 16 }}>
              Camera scanning will be available on device. Enter the printed label code.
            </Text>
            {field(code, setCode, 'BX-4K9M')}
            {button('Find bin', () => {
              const target = data.containers.find(
                (b) => b.code === code.toUpperCase().replace(/^BX-/, '').trim(),
              )
              target
                ? router.push({ pathname: '/container/[id]', params: { id: target.id } })
                : Alert.alert('No bin found', 'Check the label code and try again.')
            })}
          </>
        )}
        {page === 'checklists' && (
          <>
            {data.containers.map((b) => (
              <TouchableOpacity
                key={b.id}
                onPress={() => void toggle(b.code)}
                style={[s.row, { borderColor: colors.rule }]}
              >
                <Text style={{ color: colors.ink }}>{b.name}</Text>
                <Text style={{ color: colors.dim }}>
                  {b.room} ·{' '}
                  {data.checklists[0]?.entries.some((e) => e.container === b.id && e.checked)
                    ? '✓'
                    : '○'}
                </Text>
              </TouchableOpacity>
            ))}
          </>
        )}
        {page === 'settings' && (
          <>
            {button('Print QR labels', () => router.push('/labels'))}
            {button('Export inventory JSON', () => void exportData())}
            <Text style={{ color: colors.dim, marginVertical: 14 }}>
              {isDemoMode
                ? 'Local demo · Cloud backup is off'
                : offline
                  ? 'Offline · changes are saved on this device'
                  : 'Connected to Bindex'}
            </Text>
            {button('Server settings', () => router.push('/(auth)/server-setup'))}
            {button('Sign out', () => void signOut())}
            <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, marginTop: 20 }}>
              ABOUT BINDEX
            </Text>
            <Text style={{ color: colors.dim, fontSize: 13, lineHeight: 19 }}>
              Bindex helps you organize your home inventory, find items by bin, and keep your inventory in sync with your self-hosted Payload server.
            </Text>
            <Text style={{ color: colors.dim, fontSize: 12, marginTop: 4 }}>
              Bindex · {Constants.expoConfig?.version ?? '0.1.0'}
            </Text>
            {button('bindex.formable.app', () => {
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
