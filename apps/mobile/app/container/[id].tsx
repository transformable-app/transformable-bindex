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
  const { data, addItem, removeItem, renameBin } = useInventory()
  const { colors } = useTheme()
  const [name, setName] = useState('')
  const bin = data.containers.find((b) => b.id === id)
  const [draft, setDraft] = useState<string | null>(null)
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
          <Text style={{ color: colors.accent }}>‹ Back</Text>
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
        <TouchableOpacity
          onPress={() => {
            if (draft?.trim())
              void renameBin(bin.id, draft.trim())
                .then(() => setDraft(null))
                .catch((e) => Alert.alert(e.message))
          }}
        >
          <Text style={{ color: colors.accent, paddingVertical: 12 }}>Rename bin</Text>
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
              <Text style={{ color: colors.dim }}>Remove</Text>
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
          <Text style={{ color: colors.accentForeground, textAlign: 'center', fontWeight: '700' }}>Add item</Text>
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
          <Text style={{ textAlign: 'center', color: colors.ink }}>Print label</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}
