import type { BasePayload } from 'payload'
import { getCached, setCached } from './cache'
import { bucketForWeatherCode, type WeatherBucket } from './weatherCodes'

export { bucketForWeatherCode, type WeatherBucket } from './weatherCodes'

export const WET_BUCKETS: readonly WeatherBucket[] = ['drizzle', 'rain', 'snow', 'storm']

export function isWetBucket(bucket: WeatherBucket | null | undefined): boolean {
  return Boolean(bucket && WET_BUCKETS.includes(bucket))
}

const DESCRIPTION_BY_BUCKET: Record<WeatherBucket, string> = {
  clear: 'Sunny',
  cloudy: 'Cloudy',
  fog: 'Morning fog',
  drizzle: 'Light drizzle',
  rain: 'Rain likely',
  snow: 'Frost / snow',
  storm: 'Storms possible',
}

export function describeBucket(bucket: WeatherBucket): string {
  return DESCRIPTION_BY_BUCKET[bucket]
}

export function wateringAdviceForBucket(bucket: WeatherBucket, tempMaxC?: number): string {
  if (bucket === 'rain' || bucket === 'storm') {
    return 'Skip overhead watering today — rain should cover bed moisture.'
  }
  if (bucket === 'snow') {
    return 'Protect tender seedlings with row cover or bring containers inside.'
  }
  if (typeof tempMaxC === 'number' && tempMaxC >= 29) {
    return 'Warm afternoon ahead — water deeply at the root zone this morning.'
  }
  return 'Check top 2 inches of soil moisture before watering seedlings.'
}

export type DayWeather = {
  date: string
  weatherCode: number
  bucket: WeatherBucket
  description: string
  tempMaxC?: number
  tempMinC?: number
  precipProbabilityPct?: number
  windMaxKmh?: number
}

const finiteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export async function fetchDayWeather({
  center,
  date,
  timeZone,
  payload,
  signal,
}: {
  center: [number, number]
  date: string
  timeZone?: string
  payload?: BasePayload
  signal?: AbortSignal
}): Promise<DayWeather | null> {
  const cacheKey = `weather:${center[0].toFixed(2)},${center[1].toFixed(2)}:${date}`

  if (payload) {
    const cached = await getCached<DayWeather>(payload, cacheKey)
    if (cached) return cached
  }

  const apiKey = process.env.OPEN_METEO_API_KEY?.trim()
  const host = apiKey ? 'customer-forecast-api.open-meteo.com' : 'api.open-meteo.com'
  const url = new URL('/v1/forecast', `https://${host}`)
  if (apiKey) url.searchParams.set('apikey', apiKey)
  url.searchParams.set('latitude', String(center[1]))
  url.searchParams.set('longitude', String(center[0]))
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
  )
  url.searchParams.set('start_date', date)
  url.searchParams.set('end_date', date)
  try {
    new Intl.DateTimeFormat('en', { timeZone: timeZone || 'UTC' })
    url.searchParams.set('timezone', timeZone || 'auto')
  } catch {
    url.searchParams.set('timezone', 'auto')
  }

  let data: { daily?: Record<string, unknown[]> }
  try {
    const res = await fetch(url.toString(), {
      signal: signal || AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    data = (await res.json()) as { daily?: Record<string, unknown[]> }
  } catch {
    return null
  }

  const daily = data?.daily
  if (!Array.isArray(daily?.time)) return null
  const index = daily.time.indexOf(date)
  if (index < 0) return null

  const code = finiteNumber(daily.weather_code?.[index]) ? daily.weather_code[index] : undefined
  const bucket = bucketForWeatherCode(code)
  const weather: DayWeather = {
    date,
    weatherCode: code ?? -1,
    bucket,
    description: describeBucket(bucket),
    ...(finiteNumber(daily.temperature_2m_max?.[index])
      ? { tempMaxC: Math.round(daily.temperature_2m_max[index]) }
      : {}),
    ...(finiteNumber(daily.temperature_2m_min?.[index])
      ? { tempMinC: Math.round(daily.temperature_2m_min[index]) }
      : {}),
    ...(finiteNumber(daily.precipitation_probability_max?.[index])
      ? { precipProbabilityPct: Math.round(daily.precipitation_probability_max[index]) }
      : {}),
    ...(finiteNumber(daily.wind_speed_10m_max?.[index])
      ? { windMaxKmh: Math.round(daily.wind_speed_10m_max[index]) }
      : {}),
  }

  if (payload) {
    await setCached(payload, cacheKey, 'weather', weather, 86400 / 4)
  }

  return weather
}
