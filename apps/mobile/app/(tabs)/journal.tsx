import React, { useState } from 'react'
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'

export default function JournalScreen() {
  const { colors } = useTheme()
  const { journalEntries, addJournalNote } = useGarden()
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!note.trim() || saving) return
    setSaving(true)
    try {
      await addJournalNote(note)
      setNote('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.kicker, { color: colors.dim, fontFamily: fonts.body }]}>
          FIELD LOG
        </Text>
        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Garden journal
        </Text>

        <View style={styles.form}>
          <TextInput
            accessibilityLabel="Garden note"
            placeholder="What changed today?"
            placeholderTextColor={colors.dim}
            value={note}
            onChangeText={setNote}
            style={[
              styles.input,
              {
                color: colors.ink,
                backgroundColor: colors.field,
                borderColor: colors.rule,
                fontFamily: fonts.body,
              },
            ]}
          />
          <TouchableOpacity
            onPress={() => void submit()}
            style={[styles.saveBtn, { backgroundColor: '#16392b' }]}
          >
            <Text style={styles.saveBtnText}>{saving ? '…' : 'Save'}</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          {journalEntries.map((entry) => (
            <View key={entry.id} style={[styles.entry, { borderBottomColor: colors.rule }]}>
              <Text style={[styles.dateText, { color: colors.dim, fontFamily: fonts.body }]}>
                {entry.entryDate}
              </Text>
              <Text style={[styles.noteText, { color: colors.ink, fontFamily: fonts.body }]}>
                {entry.note}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontSize: 32, letterSpacing: -1 },
  form: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  saveBtn: { borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' },
  saveBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  entry: { paddingVertical: 12, borderBottomWidth: 1, gap: 4 },
  dateText: { fontSize: 12, fontWeight: '700' },
  noteText: { fontSize: 15, lineHeight: 21 },
})
