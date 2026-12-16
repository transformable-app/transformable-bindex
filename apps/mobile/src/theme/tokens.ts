import { Platform } from 'react-native'

export type ThemeMode = 'light' | 'dark'

export const palette = {
  light: {
    paper: '#faf7e9',
    surface: '#fffef8',
    field: '#ffffff',
    hover: '#e3edd9',
    hero: '#cce891',
    accent: '#173f30',
    rust: '#173f30',
    selected: '#16392b',
    sprout: '#cce891',
    terracotta: '#bc512f',
    rule: '#d8d5c5',
    dim: '#466153',
    ink: '#173f30',
    done: '#205640',
    tile: '#e3edd9',
    warnBg: '#fae2d6',
    warnFg: '#bc512f',
  },
  dark: {
    paper: '#0f221a',
    surface: '#173127',
    field: '#132a21',
    hover: '#224436',
    hero: '#244a34',
    accent: '#cce891',
    rust: '#cce891',
    selected: '#cce891',
    sprout: '#cce891',
    terracotta: '#ef8039',
    rule: '#355747',
    dim: '#bdd2c5',
    ink: '#faf7e9',
    done: '#cce891',
    tile: '#224436',
    warnBg: '#3c251d',
    warnFg: '#ffae79',
  },
} as const

export type ThemeColors = (typeof palette)['light'] | (typeof palette)['dark']

export const fonts = {
  display: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
  body: Platform.select({ ios: 'System', android: 'sans-serif', default: 'sans-serif' }),
} as const
