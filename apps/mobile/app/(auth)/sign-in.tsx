import React, { useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { parseBinCode } from '@web/lib/bindex/links'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowRight, KeyRound, Server, Package, UserPlus } from 'lucide-react-native'
import { useSession } from '@/auth/AuthProvider'
import { useServer } from '@/config/ServerProvider'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { Boxes } from 'lucide-react-native'

export default function SignInScreen() {
  const { binCode } = useLocalSearchParams<{ binCode?: string }>()
  const destination = typeof binCode === 'string' ? parseBinCode(binCode) : null
  const { colors } = useTheme()
  const auth = useSession()
  const server = useServer()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(auth.error)

  const disabled =
    busy ||
    !server.config ||
    !email.trim() ||
    !password ||
    (creating && (password.length < 12 || password.length > 128))

  async function submit() {
    if (disabled) return
    let created = false
    setBusy(true)
    setError(null)
    try {
      if (creating) {
        if (!server.origin) throw new Error('Connect to a compatible Bindex server first.')
        const response = await fetch(`${server.origin}/api/bindex/account`, {
          method: 'POST',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plan: 'free',
            name: name.trim() || undefined,
            email: email.trim().toLowerCase(),
            password,
          }),
        })
        if (!response.ok) {
          const result = (await response.json().catch(() => ({}))) as { error?: string }
          throw new Error(
            result.error ||
              (response.status === 409
                ? 'An account with this email already exists.'
                : 'Could not create account. Check your details and try again.'),
          )
        }
        created = true
        setCreating(false)
      }
      await auth.signIn(email.trim().toLowerCase(), password)
      router.replace(
        destination
          ? { pathname: '/bin/[code]', params: { code: `BX-${destination}` } }
          : '/(tabs)',
      )
    } catch (cause) {
      setError(
        created
          ? 'Account created. Sign in to continue.'
          : cause instanceof Error
            ? cause.message
            : 'Please try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function continueInDemo() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await auth.enterDemoMode()
      router.replace('/(tabs)')
    } finally {
      setBusy(false)
    }
  }

  const serverUnavailable = !server.config

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <Boxes size={38} color={colors.ink} />
            <Text style={[styles.brandName, { color: colors.ink, fontFamily: fonts.display }]}>
              Bindex
            </Text>
          </View>

          <Text style={[styles.kicker, { color: colors.dim, fontFamily: fonts.body }]}>
            HOME INVENTORY
          </Text>
          <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
            Find what you packed.
          </Text>
          <Text style={[styles.subtitle, { color: colors.dim, fontFamily: fonts.body }]}>
            Sign in to sync your inventory across devices. New accounts start with six bins you can
            rename and fill.
          </Text>

          {server.origin && (
            <View
              style={[
                styles.serverPill,
                { backgroundColor: colors.surface, borderColor: colors.rule },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[styles.serverText, { color: colors.dim, fontFamily: fonts.body }]}
              >
                Server: {server.origin}
                {serverUnavailable ? ' (offline or unverified)' : ''}
              </Text>
            </View>
          )}

          <View style={styles.form}>
            {creating && (
              <TextInput
                accessibilityLabel="Name (optional)"
                autoCapitalize="words"
                maxLength={100}
                placeholder="Name (optional)"
                placeholderTextColor={colors.dim}
                value={name}
                onChangeText={setName}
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
            )}
            <TextInput
              accessibilityLabel="Email"
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              keyboardType="email-address"
              placeholder="Email"
              placeholderTextColor={colors.dim}
              value={email}
              onChangeText={setEmail}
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
            <TextInput
              accessibilityLabel="Password"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              autoComplete={creating ? 'new-password' : 'current-password'}
              placeholder="Password"
              placeholderTextColor={colors.dim}
              value={password}
              onChangeText={setPassword}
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
              accessibilityRole="button"
              disabled={disabled}
              onPress={() => void submit()}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: disabled ? colors.rule : '#173f30',
                },
              ]}
            >
              <Text style={[styles.primaryBtnText, { fontFamily: fonts.body }]}>
                {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
              </Text>
              <ArrowRight size={16} color="#faf7e9" />
            </TouchableOpacity>
          </View>

          {creating && (
            <Text style={[styles.subtitle, { color: colors.dim, fontFamily: fonts.body }]}>
              Use a password with 12 to 128 characters.
            </Text>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              setCreating(!creating)
              setError(null)
            }}
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.surface, borderColor: colors.rule },
            ]}
          >
            <UserPlus size={16} color={colors.ink} />
            <Text style={[styles.secondaryBtnText, { color: colors.ink, fontFamily: fonts.body }]}>
              {creating ? 'Already have an account? Sign in' : 'Create a free account'}
            </Text>
          </TouchableOpacity>

          {(error || server.error) && (
            <View
              style={[
                styles.errorCard,
                { backgroundColor: colors.warnBg, borderColor: colors.warnFg },
              ]}
            >
              <Text style={[styles.errorTitle, { color: colors.warnFg, fontFamily: fonts.body }]}>
                Sign-in unavailable
              </Text>
              <Text style={[styles.errorBody, { color: colors.ink, fontFamily: fonts.body }]}>
                {error ?? server.error}
              </Text>
            </View>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void continueInDemo()}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.hero, borderColor: colors.ink },
              ]}
            >
              <Package size={16} color={colors.ink} />
              <Text
                style={[styles.secondaryBtnText, { color: colors.ink, fontFamily: fonts.body }]}
              >
                Explore sample bins
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.push('/(auth)/forgot-password')}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surface, borderColor: colors.rule },
              ]}
            >
              <KeyRound size={16} color={colors.ink} />
              <Text
                style={[styles.secondaryBtnText, { color: colors.ink, fontFamily: fonts.body }]}
              >
                Forgot password
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.push('/(auth)/server-setup')}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surface, borderColor: colors.rule },
              ]}
            >
              <Server size={16} color={colors.ink} />
              <Text
                style={[styles.secondaryBtnText, { color: colors.ink, fontFamily: fonts.body }]}
              >
                Change server
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 24, paddingTop: 32, gap: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  brandName: { fontSize: 26, fontWeight: '700' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  title: { fontSize: 34, fontWeight: '700', lineHeight: 40 },
  subtitle: { fontSize: 15, lineHeight: 22 },
  serverPill: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  serverText: { fontSize: 12 },
  form: { gap: 12, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 40,
    paddingVertical: 15,
    marginTop: 4,
  },
  primaryBtnText: { color: '#faf7e9', fontSize: 16, fontWeight: '700' },
  errorCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  errorTitle: { fontSize: 13, fontWeight: '800' },
  errorBody: { fontSize: 13, lineHeight: 19 },
  actions: { gap: 10, marginTop: 8 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 40,
    paddingVertical: 14,
  },
  secondaryBtnText: { fontSize: 15, fontWeight: '700' },
})
