import { ArrowLeft, Plus, Printer, Save, Trash2 } from 'lucide-react-native'
import React, { useState } from 'react'
import {
  Alert,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { useInventory } from '@/lib/InventoryContext'
import { printContainerLabels } from '@/lib/printLabels'
import { useTheme } from '@/theme/ThemeProvider'
import { binIcon } from '@/lib/binIcon'

export default function ContainerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, addItem, removeItem, updateBin, deleteBin } = useInventory()
  const { colors } = useTheme()
  const [name, setName] = useState('')
  const bin = data.containers.find((b) => b.id === id)
  const [draft, setDraft] = useState<string | null>(null)
  const [roomId, setRoomId] = useState<string | null>(null)
  const [zone, setZone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const perform = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (e) {
      Alert.alert('Could not save bin', e instanceof Error ? e.message : 'Try again.')
    } finally {
      setBusy(false)
    }
  }
  if (!bin)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper, padding: 24 }}>
        <Text style={{ color: colors.ink }}>Container not found.</Text>
      </SafeAreaView>
    )
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView contentContainerStyle={{ padding: 22 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <ArrowLeft size={18} color={colors.accent} accessible={false} />
            <Text style={{ color: colors.accent }}>Back</Text>
          </View>
        </TouchableOpacity>
        <View
          style={{
            height: 170,
            backgroundColor: bin.colorHex,
            marginVertical: 20,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 64, color: 'white' }}>{binIcon(bin)}</Text>
        </View>
        <Text style={{ color: colors.dim, fontFamily: 'monospace' }}>BX-{bin.code}</Text>
        <Text style={{ color: colors.ink, fontSize: 28, fontWeight: '700', marginVertical: 5 }}>
          {bin.name}
        </Text>
        <TextInput
          accessibilityLabel="Bin name"
          value={draft ?? bin.name}
          onChangeText={setDraft}
          style={{
            borderWidth: 1,
            borderColor: colors.rule,
            color: colors.ink,
            padding: 12,
            borderRadius: 8,
          }}
        />
        <Text style={{ color: colors.ink, marginTop: 12 }}>Room</Text>
        {[{ id: '', name: 'Unassigned' }, ...data.rooms].map((room) => (
          <TouchableOpacity
            key={room.id}
            onPress={() => setRoomId(room.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: (roomId ?? bin.roomId ?? '') === room.id }}
          >
            <Text style={{ color: colors.accent, padding: 10 }}>
              {(roomId ?? bin.roomId ?? '') === room.id ? '● ' : '○ '}
              {room.name}
            </Text>
          </TouchableOpacity>
        ))}
        <TextInput
          accessibilityLabel="Bin location"
          value={zone ?? bin.zoneLabel}
          onChangeText={setZone}
          placeholder="Location within room"
          style={{ color: colors.ink, padding: 12, borderWidth: 1, borderColor: colors.rule }}
        />
        <TouchableOpacity
          disabled={busy}
          onPress={() =>
            void perform(() =>
              updateBin(bin.id, {
                name: draft ?? bin.name,
                room: roomId ?? bin.roomId ?? '',
                zoneLabel: zone ?? bin.zoneLabel,
              }),
            )
          }
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Save size={18} color={colors.accent} accessible={false} />
            <Text style={{ color: colors.accent, paddingVertical: 12 }}>
              {busy ? 'Saving…' : 'Save bin'}
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          disabled={busy}
          onPress={() =>
            Alert.alert(
              'Delete bin?',
              'This permanently removes this bin, its items, and its checklist entries.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () =>
                    void perform(async () => {
                      await deleteBin(bin.id)
                      router.back()
                    }),
                },
              ],
            )
          }
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Trash2 size={18} color={colors.ink} accessible={false} />
            <Text style={{ color: colors.ink, paddingVertical: 12 }}>Delete bin</Text>
          </View>
        </TouchableOpacity>
        <Text style={{ color: colors.dim }}>
          {bin.room} · {bin.zoneLabel}
        </Text>
        <Text style={{ color: colors.ink, fontSize: 19, fontWeight: '700', marginTop: 24 }}>
          Items
        </Text>
        {bin.items.map((item) => (
          <View
            key={item.id}
            style={{
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderColor: colors.rule,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ color: colors.ink }}>
              {item.name} · {item.quantity}
            </Text>
            <TouchableOpacity onPress={() => void removeItem(bin.id, item.id)}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <Trash2 size={18} color={colors.dim} accessible={false} />
                <Text style={{ color: colors.dim }}>Remove</Text>
              </View>
            </TouchableOpacity>
          </View>
        ))}
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Add an item"
          placeholderTextColor={colors.dim}
          style={{
            borderWidth: 1,
            borderColor: colors.rule,
            color: colors.ink,
            padding: 12,
            marginTop: 18,
            borderRadius: 8,
          }}
        />
        <TouchableOpacity
          onPress={() => {
            if (name.trim()) void addItem(bin.id, name.trim()).then(() => setName(''))
          }}
          style={{ backgroundColor: colors.accent, padding: 14, borderRadius: 8, marginTop: 10 }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Plus size={18} color={colors.accentForeground} accessible={false} />
            <Text
              style={{ color: colors.accentForeground, textAlign: 'center', fontWeight: '700' }}
            >
              Add item
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => void printContainerLabels([bin])}
          style={{
            padding: 14,
            marginTop: 12,
            borderWidth: 1,
            borderColor: colors.rule,
            borderRadius: 8,
          }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Printer size={18} color={colors.ink} accessible={false} />
            <Text style={{ textAlign: 'center', color: colors.ink }}>Print label</Text>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}
