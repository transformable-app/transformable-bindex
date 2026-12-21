import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ThemeProvider, useTheme } from '@/providers/Theme'

function Controls() {
  const { theme, setTheme } = useTheme()
  return React.createElement(
    React.Fragment,
    null,
    React.createElement('span', { 'data-testid': 'theme' }, theme),
    React.createElement('button', { onClick: () => setTheme('light') }, 'Light'),
    React.createElement('button', { onClick: () => setTheme(null) }, 'System'),
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('shares the inventory preference and follows system changes only in system mode', () => {
  const values = new Map([['bindex-theme', 'dark']])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  })
  let listener: () => void = () => {}
  const media = {
    matches: false,
    addEventListener: (_: string, fn: () => void) => {
      listener = fn
    },
    removeEventListener: vi.fn(),
  }
  vi.stubGlobal('matchMedia', () => media)
  render(React.createElement(ThemeProvider, null, React.createElement(Controls)))
  expect(screen.getByTestId('theme').textContent).toBe('dark')
  expect(document.documentElement.style.colorScheme).toBe('dark')
  fireEvent.click(screen.getByText('Light'))
  expect(values.get('bindex-theme')).toBe('light')
  act(() => {
    media.matches = true
    listener()
  })
  expect(screen.getByTestId('theme').textContent).toBe('light')
  fireEvent.click(screen.getByText('System'))
  expect(values.has('bindex-theme')).toBe(false)
  expect(screen.getByTestId('theme').textContent).toBe('dark')
  act(() => {
    media.matches = false
    listener()
  })
  expect(document.documentElement.dataset.theme).toBe('light')
})
