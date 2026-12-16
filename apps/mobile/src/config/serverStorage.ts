import AsyncStorage from '@react-native-async-storage/async-storage'

const SERVER_ORIGIN_KEY = 'trellis_server_origin'
const DEMO_MODE_KEY = 'trellis_demo_mode'

export const serverStorage = {
  get: () => AsyncStorage.getItem(SERVER_ORIGIN_KEY),
  set: (origin: string) => AsyncStorage.setItem(SERVER_ORIGIN_KEY, origin),
  clear: () => AsyncStorage.removeItem(SERVER_ORIGIN_KEY),
}

export const demoStorage = {
  get: async (): Promise<boolean> => (await AsyncStorage.getItem(DEMO_MODE_KEY)) === 'true',
  set: (enabled: boolean) =>
    enabled ? AsyncStorage.setItem(DEMO_MODE_KEY, 'true') : AsyncStorage.removeItem(DEMO_MODE_KEY),
}
