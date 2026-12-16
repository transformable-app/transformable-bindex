import React from 'react'
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router } from 'expo-router'
import { ArrowLeft, Check } from 'lucide-react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'

export default function RemindersScreen() {
  const { colors } = useTheme()
  const { tasks, toggleTask } = useGarden()

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.ink} />
          <Text style={[styles.backText, { color: colors.ink }]}>Back</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Reminders
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          {tasks.map((task) => (
            <TouchableOpacity
              key={task.id}
              onPress={() => void toggleTask(task.id)}
              style={[styles.row, { borderBottomColor: colors.rule }]}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: colors.ink,
                    backgroundColor: task.completed ? '#16392b' : 'transparent',
                  },
                ]}
              >
                {task.completed && <Check size={14} color="#faf7e9" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.taskTitle,
                    {
                      color: colors.ink,
                      textDecorationLine: task.completed ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {task.title}
                </Text>
                <Text style={[styles.dueText, { color: colors.dim }]}>Due {task.dueDate}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '700' },
  title: { fontSize: 32, letterSpacing: -1 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: { fontSize: 15, fontWeight: '600' },
  dueText: { fontSize: 12 },
})
