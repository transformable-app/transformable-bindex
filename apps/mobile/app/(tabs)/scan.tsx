import { parseBinCode } from '@web/lib/bindex/links'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AppState,
  Alert,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { router, useFocusEffect } from 'expo-router'
import { useInventory } from '@/lib/InventoryContext'
import { useTheme } from '@/theme/ThemeProvider'
import { useSession } from '@/auth/AuthProvider'

export default function Scan() {
  const { data } = useInventory()
  const { session } = useSession()
  const { colors } = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [manual, setManual] = useState('')
  const [locked, setLocked] = useState(false)
  const [focused, setFocused] = useState(false)
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scanned = useRef(false)

  const closeCamera = () => {
    setCameraEnabled(false)
    setLocked(false)
    scanned.current = false
    if (unlockTimer.current) clearTimeout(unlockTimer.current)
    unlockTimer.current = null
  }

  const openCamera = async () => {
    if (!permission?.granted) {
      const result = await requestPermission()
      if (!result.granted) return
    }
    setCameraEnabled(true)
  }

  useFocusEffect(
    useCallback(() => {
      setLocked(false)
      scanned.current = false
      setFocused(true)
      return () => {
        setFocused(false)
        scanned.current = false
        if (unlockTimer.current) clearTimeout(unlockTimer.current)
        unlockTimer.current = null
      }
    }, []),
  )

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = state === 'active'
      setForeground(active)
      if (!active) {
        scanned.current = false
        if (unlockTimer.current) clearTimeout(unlockTimer.current)
        unlockTimer.current = null
        setLocked(false)
      }
    })
    return () => {
      sub.remove()
      if (unlockTimer.current) clearTimeout(unlockTimer.current)
    }
  }, [])

  const find = (raw: string) => {
    const code = parseBinCode(raw)
    if (!code) {
      scanned.current = true
      Alert.alert(
        'Invalid label',
        'Scan a Bindex QR code or enter a prefix followed by four characters.',
      )
      return
    }
    const bin = data.containers.find((x) => x.code === code)
    scanned.current = true
    if (bin) router.push({ pathname: '/container/[id]', params: { id: bin.id } })
    else Alert.alert('No bin found', `No container matches ${session?.codePrefix ?? 'BX'}-${code}`)
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ fontSize: 27, fontWeight: '700', color: colors.ink, marginBottom: 16 }}>
          Scan a label
        </Text>
        {permission?.granted && cameraEnabled && focused && foreground ? (
          <View style={{ gap: 12 }}>
            <View style={{ height: 360, borderRadius: 16, overflow: 'hidden' }}>
              <CameraView
                style={{ flex: 1 }}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={
                  locked || scanned.current
                    ? undefined
                    : (e) => {
                        if (scanned.current) return
                        scanned.current = true
                        setLocked(true)
                        find(e.data)
                        if (unlockTimer.current) clearTimeout(unlockTimer.current)
                        unlockTimer.current = setTimeout(() => {
                          setLocked(false)
                          scanned.current = false
                          unlockTimer.current = null
                        }, 1500)
                      }
                }
              />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 95,
                  left: '17%',
                  width: '66%',
                  height: 170,
                  borderColor: 'white',
                  borderWidth: 3,
                  borderRadius: 18,
                }}
              />
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close camera"
              onPress={closeCamera}
              style={{
                alignSelf: 'flex-end',
                paddingHorizontal: 18,
                paddingVertical: 11,
                backgroundColor: colors.surface,
                borderRadius: 9,
                marginBottom: 12,
              }}
            >
              <Text style={{ color: colors.ink, fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            onPress={() => void openCamera()}
            style={{ padding: 20, backgroundColor: colors.accent, borderRadius: 9 }}
          >
            <Text style={{ color: colors.accentForeground, textAlign: 'center' }}>
              {permission?.granted ? 'Open camera' : 'Allow camera access'}
            </Text>
          </TouchableOpacity>
        )}
        <Text style={{ color: colors.dim, marginTop: 22, marginBottom: 8 }}>
          Or enter a label code
        </Text>
        <TextInput
          value={manual}
          onChangeText={setManual}
          placeholder={`${session?.codePrefix ?? 'BX'}-4K9M`}
          placeholderTextColor={colors.dim}
          style={{
            padding: 13,
            borderWidth: 1,
            borderColor: colors.rule,
            borderRadius: 8,
            color: colors.ink,
          }}
        />
        <TouchableOpacity
          onPress={() => find(manual)}
          style={{ padding: 14, backgroundColor: colors.accent, borderRadius: 8, marginTop: 10 }}
        >
          <Text style={{ color: colors.accentForeground, textAlign: 'center' }}>Find bin</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}
