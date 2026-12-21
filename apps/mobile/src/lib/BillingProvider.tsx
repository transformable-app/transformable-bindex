import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react'
import { AppState, Platform, Text, TouchableOpacity, View } from 'react-native'
import type { PurchasesPackage } from 'react-native-purchases'
import { useSession } from '@/auth/AuthProvider'
import { sessionGeneration } from '@/auth/sessionGeneration'
import { useServer } from '@/config/ServerProvider'
import { useTheme } from '@/theme/ThemeProvider'
import { storeCheckout } from './storeCheckout'
import { createApiClient } from './api'
import { useInventory } from './InventoryContext'

const platformKey =
  Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY?.trim()
    : Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim()
      : undefined
const testStoreKey = process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_KEY?.trim()
const key = (() => {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return undefined
  if (__DEV__ && testStoreKey?.startsWith('test_')) return testStoreKey
  if (!__DEV__ && platformKey?.startsWith('test_')) return undefined
  return platformKey
})()
const billingOrigin = process.env.EXPO_PUBLIC_REVENUECAT_ORIGIN || 'https://bindex.formable.app'
const sdk = () =>
  (require('react-native-purchases') as typeof import('react-native-purchases')).default

// The native SDK is a singleton. Finish any store sheet before switching its identity.
let queue = Promise.resolve()
function serial<T>(work: () => Promise<T>) {
  const result = queue.then(work)
  queue = result.then(
    () => {},
    () => {},
  )
  return result
}
type State = {
  waiting?: boolean
  price?: string
  message?: string
  busy?: boolean
  pending?: boolean
}
const Context = createContext<(State & { run: (restore: boolean) => void }) | null>(null)

export function BillingProvider({ children }: PropsWithChildren) {
  const { session, token, isDemoMode, refresh } = useSession()
  const { origin } = useServer()
  const eligible = Boolean(key && origin === billingOrigin && !isDemoMode && token && session?.id)
  const account = eligible ? session?.revenuecatId : undefined
  const waiting = eligible && (!account || !session?.lifetimeProducts?.length)
  const [state, setState] = useState<State>({})
  const locked = useRef(false)
  const products = session?.lifetimeProducts
  const [pack, setPack] = useState<PurchasesPackage>()
  useEffect(() => {
    let active = true
    setPack(undefined)
    setState({})
    if (!account || !key || waiting) return
    void serial(async () => {
      if (!active) return
      const purchases = sdk()
      if (!(await purchases.isConfigured()))
        purchases.configure({ apiKey: key, appUserID: account })
      else if ((await purchases.getAppUserID()) !== account) await purchases.logIn(account)
      const item = (await purchases.getOfferings()).current?.lifetime
      if (!active) return
      if (!item || !products?.includes(item.product.identifier)) throw Error()
      setPack(item)
    }).catch(() => {
      if (active) setState({ message: 'Store pricing is unavailable. Try again later.' })
    })
    return () => {
      active = false
      void serial(async () => {
        const purchases = sdk()
        if ((await purchases.isConfigured()) && !(await purchases.isAnonymous()))
          await purchases.logOut()
      }).catch(() => {})
    }
  }, [account, waiting, products?.join('|')])
  useEffect(() => {
    if (!eligible) return
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active' && !locked.current) void refresh()
    })
    return () => sub.remove()
  }, [eligible, refresh])
  // Older sessions lack the server's billing mapping. Retry briefly during rolling deploys.
  useEffect(() => {
    if (!waiting) return
    const timers = [5000, 20000, 60000].map((delay) =>
      setTimeout(() => {
        if (AppState.currentState === 'active') void refresh()
      }, delay),
    )
    return () => timers.forEach(clearTimeout)
  }, [waiting, refresh])
  useEffect(() => {
    if (session?.entitlements.tier === 'lifetime' && state.pending) setState({})
  }, [session?.entitlements.tier, state.pending])
  async function run(restore: boolean) {
    if (!account || !origin || !token || locked.current || (!restore && !pack)) return
    locked.current = true
    const generation = sessionGeneration()
    const current = () => generation === sessionGeneration()
    setState({ busy: true })
    let completed = false
    try {
      const client = createApiClient(origin, async () => token)
      const info = await serial(async () => {
        const purchases = sdk()
        const me = await client.me()
        if (!restore && !pack) throw new Error('Missing package')
        return storeCheckout(
          purchases,
          account,
          me,
          current,
          restore ? { restore: true } : { restore: false, pack: pack! },
        )
      })
      if (!current()) return
      if (!info) {
        await refresh()
        if (current()) setState({})
        return
      }
      completed = true
      const found = Boolean(info.entitlements.active.bindex_lifetime)
      setState({ busy: true, message: 'Checking account access…' })
      for (const wait of [0, 1000, 2000, 4000]) {
        if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
        if (!current()) return
        const me = await client.me()
        if (!current()) return
        if (me.entitlements.tier === 'lifetime') {
          await refresh()
          if (current()) setState({})
          return
        }
        if (restore && !found) {
          setState({ message: 'No Lifetime purchase was found for this account.' })
          return
        }
      }
      setState({
        pending: true,
        message: 'Waiting for account verification. Refresh before trying again.',
      })
    } catch (error) {
      if (!current()) return
      if (error && typeof error === 'object' && 'userCancelled' in error && error.userCancelled)
        setState({})
      else if (
        completed ||
        (error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === sdk().PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR)
      )
        setState({
          pending: true,
          message: 'Verification pending. Refresh your account in Settings.',
        })
      else
        setState({
          message: restore
            ? 'Could not restore purchases. Try again.'
            : 'Could not complete checkout. Check your connection and try again.',
        })
    } finally {
      locked.current = false
    }
  }
  return (
    <Context.Provider
      value={eligible ? { ...state, waiting, price: pack?.product.priceString, run } : null}
    >
      {children}
    </Context.Provider>
  )
}

export function LifetimeActions({ settings = false }: { settings?: boolean }) {
  const billing = useContext(Context)
  const { session, refresh } = useSession()
  const { data, offline } = useInventory()
  const { colors } = useTheme()
  if (!billing) return null
  const paid = data.limit === null || session?.isPro
  const action = (label: string, onPress: () => void, primary = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={billing.busy || offline}
      onPress={onPress}
      style={{
        paddingVertical: 13,
        paddingHorizontal: primary ? 14 : 0,
        alignSelf: 'flex-start',
        borderRadius: 8,
        backgroundColor: primary ? colors.accent : 'transparent',
        opacity: billing.busy || offline ? 0.5 : 1,
      }}
    >
      <Text style={{ fontWeight: '700', color: primary ? colors.accentForeground : colors.accent }}>
        {label}
      </Text>
    </TouchableOpacity>
  )
  if (billing.waiting)
    return (
      <View style={{ marginVertical: 8 }}>
        <Text style={{ color: colors.dim }}>
          Purchase details are unavailable for this account. Refresh to check again.
        </Text>
        {action('Refresh purchase details', () => void refresh())}
      </View>
    )
  return (
    <View style={{ gap: 4, marginVertical: 8 }}>
      {settings && session?.entitlements.tier === 'lifetime' && (
        <Text style={{ color: colors.ink }}>Bindex Lifetime</Text>
      )}
      {!paid &&
        !billing.pending &&
        billing.price &&
        action('Upgrade to Lifetime · ' + billing.price, () => billing.run(false), true)}
      {settings && action('Restore purchases', () => billing.run(true))}
      {billing.pending && !paid && action('Refresh access', () => void refresh())}
      {(billing.message || billing.busy) && (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.dim }}>
          {billing.message || 'Contacting store…'}
        </Text>
      )}
    </View>
  )
}
