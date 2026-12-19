import { Platform } from 'react-native'

export type ThemeMode = 'light' | 'dark'

export const palette = {
  light: {
    paper: '#f7f8f5',
    surface: '#ffffff',
    field: '#ffffff',
    hover: '#e8efeb',
    hero: '#e8efeb',
    accent: '#18654e',
    accentForeground: '#ffffff',
    rust: '#18654e',
    selected: '#18654e',
    sprout: '#c8d9cf',
    terracotta: '#d66a48',
    rule: '#dedfd9',
    dim: '#56645f',
    ink: '#192d26',
    done: '#18654e',
    tile: '#e8efeb',
    warnBg: '#fae2d6',
    warnFg: '#bc512f',
  },
  dark: {
    paper: '#111715',
    surface: '#192320',
    field: '#141d1a',
    hover: '#22312b',
    hero: '#22312b',
    accent: '#2c9977',
    accentForeground: '#10251e',
    rust: '#2c9977',
    selected: '#2c9977',
    sprout: '#2c9977',
    terracotta: '#e17d5c',
    rule: '#2a3934',
    dim: '#9fb0a9',
    ink: '#f3f5f2',
    done: '#2c9977',
    tile: '#22312b',
    warnBg: '#3c251d',
    warnFg: '#ffae79',
  },
} as const

export type ThemeColors = (typeof palette)['light'] | (typeof palette)['dark']

export const fonts = {
  display: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
  body: Platform.select({ ios: 'System', android: 'sans-serif', default: 'sans-serif' }),
} as const
