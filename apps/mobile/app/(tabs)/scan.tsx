import { parseBinCode } from '@web/lib/bindex/links'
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
import { CameraView, useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { useInventory } from '@/lib/InventoryContext'
import { useTheme } from '@/theme/ThemeProvider'

export default function Scan() {
  const { data } = useInventory()
  const { colors } = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [manual, setManual] = useState('')
  const [locked, setLocked] = useState(false)

  const find = (raw: string) => {
    const code = parseBinCode(raw)
    if (!code) {
      Alert.alert(
        'Invalid label',
        'Scan a Bindex QR code or enter BX- followed by four characters.',
      )
      return
    }
    const bin = data.containers.find((x) => x.code === code)
    if (bin) router.push({ pathname: '/container/[id]', params: { id: bin.id } })
    else Alert.alert('No bin found', `No container matches BX-${code}`)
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
        {permission?.granted ? (
          <View style={{ height: 360, borderRadius: 16, overflow: 'hidden' }}>
            <CameraView
              style={{ flex: 1 }}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={
                locked
                  ? undefined
                  : (e) => {
                      setLocked(true)
                      find(e.data)
                      setTimeout(() => setLocked(false), 1500)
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
        ) : (
          <TouchableOpacity
            onPress={() => void requestPermission()}
            style={{ padding: 20, backgroundColor: colors.accent, borderRadius: 9 }}
          >
            <Text style={{ color: colors.accentForeground, textAlign: 'center' }}>
              Allow camera access
            </Text>
          </TouchableOpacity>
        )}
        <Text style={{ color: colors.dim, marginTop: 22, marginBottom: 8 }}>
          Or enter a label code
        </Text>
        <TextInput
          value={manual}
          onChangeText={setManual}
          placeholder="BX-4K9M"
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
