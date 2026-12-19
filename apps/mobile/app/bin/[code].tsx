import React, { useEffect, useState } from 'react'
import { ActivityIndicator, SafeAreaView, Text, TouchableOpacity } from 'react-native'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { parseBinCode } from '@web/lib/bindex/links'
import { useSession } from '@/auth/AuthProvider'
import { useInventory } from '@/lib/InventoryContext'
import { useTheme } from '@/theme/ThemeProvider'

export default function LinkedBin() {
  const params = useLocalSearchParams<{ code: string }>()
  const code = parseBinCode(typeof params.code === 'string' ? params.code : '')
  const { session, isLoading, isDemoMode } = useSession()
  const { data, refresh } = useInventory()
  const { colors } = useTheme()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    setReady(false)
    if (session && !isDemoMode)
      void refresh().finally(() => {
        if (active) setReady(true)
      })
    return () => {
      active = false
    }
  }, [session, isDemoMode, refresh])
  if (isLoading) return <ActivityIndicator />
  if (!session || isDemoMode)
    return <Redirect href={{ pathname: '/(auth)/sign-in', params: { binCode: code ?? '' } }} />
  if (!ready) return <ActivityIndicator accessibilityLabel="Loading bin" />
  const bin = code ? data.containers.find((item) => parseBinCode(item.code) === code) : undefined
  if (bin) return <Redirect href={{ pathname: '/container/[id]', params: { id: bin.id } }} />
  return (
    <SafeAreaView style={{ flex: 1, padding: 24, backgroundColor: colors.paper }}>
      <Text style={{ color: colors.ink }}>This bin is not available in your inventory.</Text>
      <TouchableOpacity
        onPress={() => {
          setReady(false)
          void refresh().finally(() => setReady(true))
        }}
      >
        <Text style={{ color: colors.accent }}>Try again</Text>
      </TouchableOpacity>
    </SafeAreaView>
  )
}
