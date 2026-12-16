'use client'

import { SelectField, useField } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'

const DEFAULT_BASE_URLS = {
  'openai-compatible': 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
} as const

export const AIModelProviderField: SelectFieldClientComponent = ({ field, path }) => {
  const { setValue, value } = useField<string>({ path })
  const baseURLPath = [...path.split('.').slice(0, -1), 'baseURL'].join('.')
  const { setValue: setBaseURL } = useField<string>({ path: baseURLPath })

  return <SelectField field={field} path={path} value={value} onChange={(nextValue) => {
    if (typeof nextValue !== 'string' || !(nextValue in DEFAULT_BASE_URLS)) return
    setValue(nextValue)
    setBaseURL(DEFAULT_BASE_URLS[nextValue as keyof typeof DEFAULT_BASE_URLS])
  }} />
}

export default AIModelProviderField
