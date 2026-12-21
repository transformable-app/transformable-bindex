'use client'

import React, { createContext, useCallback, use, useEffect, useState } from 'react'

import type { Theme, ThemeContextType } from './types'

import canUseDOM from '@/utilities/canUseDOM'
import { defaultTheme, getImplicitPreference, themeLocalStorageKey } from './shared'
import { themeIsValid } from './types'

const initialContext: ThemeContextType = {
  setTheme: () => null,
  theme: undefined,
}

const ThemeContext = createContext(initialContext)

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [theme, setThemeState] = useState<Theme | undefined>(
    canUseDOM ? (document.documentElement.getAttribute('data-theme') as Theme) : undefined,
  )

  const applyTheme = useCallback((value: Theme) => {
    document.documentElement.setAttribute('data-theme', value)
    document.documentElement.style.colorScheme = value
    setThemeState(value)
  }, [])

  const setTheme = useCallback(
    (themeToSet: Theme | null) => {
      try {
        if (themeToSet === null) window.localStorage.removeItem(themeLocalStorageKey)
        else window.localStorage.setItem(themeLocalStorageKey, themeToSet)
      } catch {
        /* Appearance remains available when storage is blocked. */
      }
      applyTheme(themeToSet ?? getImplicitPreference() ?? defaultTheme)
    },
    [applyTheme],
  )

  useEffect(() => {
    const resolve = () => {
      let preference: string | null = null
      try {
        preference = window.localStorage.getItem(themeLocalStorageKey)
      } catch {
        /* Use system. */
      }
      applyTheme(themeIsValid(preference) ? preference : (getImplicitPreference() ?? defaultTheme))
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    resolve()
    media.addEventListener('change', resolve)
    window.addEventListener('storage', resolve)
    return () => {
      media.removeEventListener('change', resolve)
      window.removeEventListener('storage', resolve)
    }
  }, [applyTheme])

  return <ThemeContext value={{ setTheme, theme }}>{children}</ThemeContext>
}

export const useTheme = (): ThemeContextType => use(ThemeContext)
