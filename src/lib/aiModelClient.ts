import type { BasePayload } from 'payload'
import type { ZodType } from 'zod'
import { resolveAIModelAPIKey } from '@/lib/aiModelCredentials'

export type TextAIModel = {
  id: string | number
  name: string
  provider?: 'openai-compatible' | 'gemini' | null
  baseURL: string
  modelID: string
  endpointPath?: string | null
  apiKey?: string | null
  apiKeyEncrypted?: string | null
  apiKeyEnvVar?: string | null
  enabled?: boolean | null
  supportsText?: boolean | null
  supportsStructuredOutput?: boolean | null
  supportsSearchGrounding?: boolean | null
}

export class AIModelError extends Error {
  constructor(message: string, readonly status = 502) { super(message); this.name = 'AIModelError' }
}

export async function resolveTextAIModel(payload: BasePayload, modelId?: string): Promise<{ model: TextAIModel; apiKey: string }> {
  const result = modelId
    ? await payload.findByID({ collection: 'ai-models', id: modelId, depth: 0, overrideAccess: true })
    : await payload.find({ collection: 'ai-models', where: { and: [{ enabled: { equals: true } }, { supportsText: { equals: true } }] }, limit: 100, pagination: false, depth: 0, overrideAccess: true }).then(({ docs }) => docs.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)) || Number(Boolean(b.supportsStructuredOutput)) - Number(Boolean(a.supportsStructuredOutput)))[0])
  if (!result) throw new AIModelError('Configure an enabled text model in Tools → AI Models.', 503)
  const model = result as unknown as TextAIModel
  if (!model.enabled || !model.supportsText) throw new AIModelError('The selected AI Model is disabled or does not support text.', 400)
  let apiKey: string
  try { apiKey = resolveAIModelAPIKey(model.apiKeyEncrypted || model.apiKey, model.apiKeyEnvVar) }
  catch (error) { throw new AIModelError(error instanceof Error ? error.message : 'AI model API key is not configured.', 503) }
  return { model, apiKey }
}

export async function generateStructuredJson<T>(options: {
  model: TextAIModel; apiKey: string; system: string; prompt: string; zodSchema: ZodType<T>;
  useSearchGrounding?: boolean; maxOutputTokens?: number; signal?: AbortSignal
}): Promise<T> {
  const { model, apiKey } = options
  let base: URL
  try { base = new URL(model.baseURL) } catch { throw new AIModelError('AI Model base URL is invalid.', 400) }
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password) throw new AIModelError('AI Model base URL must be HTTP(S) without embedded credentials.', 400)
  const gemini = model.provider === 'gemini'
  const endpoint = model.endpointPath ? new URL(model.endpointPath, base).toString() : gemini
    ? `${base.href.replace(/\/+$/, '')}/models/${encodeURIComponent(model.modelID)}:generateContent`
    : `${base.href.replace(/\/+$/, '')}/chat/completions`
  const body = gemini ? {
    systemInstruction: { parts: [{ text: options.system }] },
    contents: [{ role: 'user', parts: [{ text: options.prompt }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: options.maxOutputTokens ?? 12000, responseMimeType: 'application/json' },
    ...(options.useSearchGrounding && model.supportsSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
  } : {
    model: model.modelID,
    messages: [{ role: 'system', content: options.system }, { role: 'user', content: options.prompt }],
    response_format: model.supportsStructuredOutput ? { type: 'json_object' } : undefined,
    max_tokens: options.maxOutputTokens ?? 12000,
    temperature: 0.2,
  }
  let response: Response
  try {
    response = await fetch(endpoint, { method: 'POST', redirect: 'manual', signal: options.signal, headers: { 'content-type': 'application/json', ...(gemini ? { 'x-goog-api-key': apiKey } : { Authorization: `Bearer ${apiKey}` }) }, body: JSON.stringify(body) })
  } catch (error) { throw new AIModelError(error instanceof Error ? error.message : 'AI request failed.', 503) }
  if (response.status >= 300 && response.status < 400) throw new AIModelError(`AI endpoint redirected (HTTP ${response.status}); redirects are blocked to protect API keys.`)
  const raw = await response.text()
  if (!response.ok) throw new AIModelError(`AI endpoint returned ${response.status} for ${model.name}: ${raw.slice(0, 700)}`, response.status >= 500 ? 503 : 502)
  try {
    const data = JSON.parse(raw) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>; choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }> }
    const content = gemini
      ? data.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text || '').join('')
      : typeof data.choices?.[0]?.message?.content === 'string' ? data.choices[0].message.content : data.choices?.[0]?.message?.content?.map((part) => part.text || '').join('')
    const json = (content || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
    return options.zodSchema.parse(JSON.parse(json))
  } catch (error) { throw new AIModelError(`AI response was not valid structured JSON: ${error instanceof Error ? error.message : 'invalid response'}`) }
}
