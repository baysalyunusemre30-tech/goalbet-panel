import { calculateForecast, type HistoricalFixture } from './forecast.ts'

const API_ORIGIN = 'https://v3.football.api-sports.io'
const PRODUCTION_ORIGIN = 'https://baysalyunusemre30-tech.github.io'

type Env = {
  API_FOOTBALL_KEY?: string
  ALLOWED_ORIGINS?: string
  PREDICTION_SCAN_LIMIT?: string
}

type ExecutionContext = {
  waitUntil(promise: Promise<unknown>): void
}

type ApiEnvelope<T> = {
  errors?: Record<string, unknown> | string[]
  response?: T
  paging?: { current?: number; total?: number }
}

type Team = { id?: number; name?: string; logo?: string }
type FixtureRecord = {
  fixture?: { id?: number; date?: string; timestamp?: number; status?: { short?: string; elapsed?: number | null } }
  league?: { id?: number; name?: string; country?: string; logo?: string; season?: number }
  teams?: { home?: Team; away?: Team }
  goals?: { home?: number | null; away?: number | null }
}

const json = (body: unknown, status = 200, headers?: HeadersInit) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  })

function corsHeaders(origin: string | null, env: Env): Headers {
  const headers = new Headers({ 'vary': 'Origin' })
  const allowed = (env.ALLOWED_ORIGINS ?? `${PRODUCTION_ORIGIN},http://localhost:5173`)
    .split(',')
    .map((value) => value.trim())
  if (origin && allowed.includes(origin)) {
    headers.set('access-control-allow-origin', origin)
    headers.set('access-control-allow-methods', 'GET, OPTIONS')
    headers.set('access-control-allow-headers', 'content-type')
    headers.set('access-control-max-age', '86400')
  }
  return headers
}

function validDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

function positiveInteger(value: string | null, max: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 && number <= max ? number : null
}

function cacheKey(requestUrl: URL, cacheScope: string): Request {
  const key = new URL(requestUrl)
  key.searchParams.set('_goalbet_cache', cacheScope)
  return new Request(key.toString(), { method: 'GET' })
}

async function fetchApi<T>(
  path: string,
  params: URLSearchParams,
  ttl: number,
  env: Env,
  context: ExecutionContext,
  requestUrl: URL,
): Promise<{ data?: T; pages?: number; error?: Response }> {
  if (!env.API_FOOTBALL_KEY) {
    return { error: json({ error: 'API_FOOTBALL_KEY is not configured on the Worker.' }, 503) }
  }

  const url = new URL(path, API_ORIGIN)
  url.search = params.toString()
  const cache = caches.default
  const key = cacheKey(requestUrl, `${path}?${params.toString()}`)
  const cached = await cache.match(key)
  if (cached) {
    const data = await cached.json() as ApiEnvelope<T>
    return { data: data.response, pages: data.paging?.total }
  }

  const upstream = await fetch(url, {
    headers: { 'x-apisports-key': env.API_FOOTBALL_KEY },
  })
  const remaining = upstream.headers.get('x-ratelimit-requests-remaining')
  const limit = upstream.headers.get('x-ratelimit-requests-limit')
  if (!upstream.ok) {
    const status = upstream.status === 429 ? 429 : 502
    return {
      error: json({
        error: status === 429 ? 'API-Football günlük istek sınırına ulaşıldı.' : 'API-Football isteği başarısız oldu.',
      }, status, {
        ...(remaining ? { 'x-api-requests-remaining': remaining } : {}),
        ...(limit ? { 'x-api-requests-limit': limit } : {}),
      }),
    }
  }

  const payload = await upstream.json() as ApiEnvelope<T>
  const errors = Array.isArray(payload.errors)
    ? payload.errors
    : Object.values(payload.errors ?? {})
  if (errors.length) {
    const rateLimited = errors.some((error) => String(error).toLowerCase().includes('limit'))
    return {
      error: json({
        error: rateLimited
          ? 'API-Football günlük istek sınırına ulaşıldı.'
          : 'API-Football yanıtında hata döndürdü.',
        details: errors,
      }, rateLimited ? 429 : 502, {
        ...(remaining ? { 'x-api-requests-remaining': remaining } : {}),
        ...(limit ? { 'x-api-requests-limit': limit } : {}),
      }),
    }
  }

  const response = json(payload, 200, {
    'cache-control': `public, max-age=${ttl}`,
    ...(remaining ? { 'x-api-requests-remaining': remaining } : {}),
    ...(limit ? { 'x-api-requests-limit': limit } : {}),
  })
  context.waitUntil(cache.put(key, response.clone()))
  return { data: payload.response, pages: payload.paging?.total }
}

async function cachedResponse<T>(
  requestUrl: URL,
  cacheScope: string,
  ttl: number,
  context: ExecutionContext,
  create: () => Promise<T>,
): Promise<Response> {
  const cache = caches.default
  const key = cacheKey(requestUrl, cacheScope)
  const cached = await cache.match(key)
  if (cached) {
    const headers = new Headers(cached.headers)
    headers.set('x-goalbet-cache', 'HIT')
    return new Response(cached.body, { status: cached.status, headers })
  }
  const response = json(await create(), 200, {
    'cache-control': `public, max-age=${ttl}`,
    'x-goalbet-cache': 'MISS',
  })
  context.waitUntil(cache.put(key, response.clone()))
  return response
}

function queryParams(input: Record<string, string | number>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(input)) params.set(key, String(value))
  return params
}

async function handleApiRequest(
  request: Request,
  env: Env,
  context: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url)
  const route = url.pathname
  if (route === '/health') {
    return json({ status: 'ok', apiKeyConfigured: Boolean(env.API_FOOTBALL_KEY) })
  }

  if (route === '/api/leagues') {
    const season = url.searchParams.get('season')
    const page = url.searchParams.has('page') ? positiveInteger(url.searchParams.get('page'), 100) : 1
    if (!page) return json({ error: 'Invalid page.' }, 400)
    const params = queryParams({ current: 'true', page })
    if (season) {
      if (!/^\d{4}$/.test(season)) return json({ error: 'Invalid season.' }, 400)
      params.set('season', season)
    }
    const result = await fetchApi<unknown[]>('/leagues', params, 21600, env, context, url)
    return result.error ?? json(result.data ?? [], 200, { 'x-api-pages': String(result.pages ?? 1) })
  }

  if (route === '/api/fixtures') {
    const live = url.searchParams.get('live') === 'all'
    const date = url.searchParams.get('date')
    if (!live && !validDate(date)) return json({ error: 'A valid date (YYYY-MM-DD) is required.' }, 400)
    const page = url.searchParams.has('page') ? positiveInteger(url.searchParams.get('page'), 100) : 1
    if (!page) return json({ error: 'Invalid page.' }, 400)
    const params = queryParams({ ...(live ? { live: 'all' } : { date: date! }), page, timezone: 'Europe/Istanbul' })
    const ttl = live ? 15 : 180
    const result = await fetchApi<FixtureRecord[]>('/fixtures', params, ttl, env, context, url)
    return result.error ?? json(result.data ?? [], 200, {
      'x-api-pages': String(result.pages ?? 1),
    })
  }

  if (route === '/api/odds') {
    const live = url.searchParams.get('live') === 'all'
    const date = url.searchParams.get('date')
    if (!live && !validDate(date)) return json({ error: 'A valid date (YYYY-MM-DD) is required.' }, 400)
    const page = url.searchParams.has('page') ? positiveInteger(url.searchParams.get('page'), 100) : 1
    if (!page) return json({ error: 'Invalid page.' }, 400)
    const params = live
      ? new URLSearchParams({ page: String(page) })
      : queryParams({ date: date!, page })
    const result = await fetchApi<unknown[]>(live ? '/odds/live' : '/odds', params, live ? 20 : 600, env, context, url)
    return result.error ?? json(result.data ?? [], 200, { 'x-api-pages': String(result.pages ?? 1) })
  }

  if (route === '/api/picks') {
    const date = url.searchParams.get('date')
    if (!validDate(date)) return json({ error: 'A valid date (YYYY-MM-DD) is required.' }, 400)
    const scanLimit = Math.min(20, Math.max(5, Number(env.PREDICTION_SCAN_LIMIT) || 10))
    return cachedResponse(url, `daily-picks:${date}:${scanLimit}`, 900, context, async () => {
      const fixtureResult = await fetchApi<FixtureRecord[]>(
        '/fixtures',
        queryParams({ date: date!, timezone: 'Europe/Istanbul', page: 1 }),
        180,
        env,
        context,
        new URL(`/api/fixtures?date=${date}`, url.origin),
      )
      if (fixtureResult.error) {
        return {
          error: 'Fikstür verisi alınamadı.',
          scanned: 0,
          total: 0,
          fixturePages: 1,
          modeled: 0,
          picks: [],
          notice: 'API-Football isteği başarısız oldu.',
        }
      }

      const upcoming = (fixtureResult.data ?? []).filter((match) =>
        match.fixture?.id
        && match.teams?.home?.id
        && match.teams?.away?.id
        && ['NS', 'TBD'].includes(match.fixture.status?.short ?? ''),
      )
      const count = Math.min(scanLimit, upcoming.length)
      const sampled = count === upcoming.length
        ? upcoming
        : Array.from({ length: count }, (_, index) =>
          upcoming[Math.floor((index * (upcoming.length - 1)) / Math.max(1, count - 1))],
        )
      const uniqueTeams = new Map<number, number>()
      for (const match of sampled) {
        const season = match.league?.season
        if (match.teams?.home?.id) uniqueTeams.set(match.teams.home.id, season ?? 0)
        if (match.teams?.away?.id) uniqueTeams.set(match.teams.away.id, season ?? 0)
      }
      const historyEntries = await Promise.all(
        [...uniqueTeams].map(async ([teamId, season]) => {
          const historyParams = queryParams({ team: teamId, last: 10, ...(season ? { season } : {}) })
          const result = await fetchApi<HistoricalFixture[]>(
            '/fixtures',
            historyParams,
            43200,
            env,
            context,
            new URL(`/api/team-form?team=${teamId}&season=${season}`, url.origin),
          )
          return [teamId, result.data ?? []] as const
        }),
      )
      const histories = new Map(historyEntries)
      const leagueHistory = new Map<number, HistoricalFixture>()
      for (const history of histories.values()) {
        for (const match of history) {
          if (match.league?.id && match.fixture?.id && Number.isInteger(match.goals?.home) && Number.isInteger(match.goals?.away)) {
            leagueHistory.set(match.fixture.id, match)
          }
        }
      }
      const forecasts = sampled.flatMap((match) => {
        const homeId = match.teams?.home?.id
        const awayId = match.teams?.away?.id
        const fixtureId = match.fixture?.id
        const leagueId = match.league?.id
        if (!homeId || !awayId || !fixtureId || !leagueId) return []
        const leagueSamples = [...leagueHistory.values()].filter((item) => item.league?.id === leagueId)
        const leagueHomeGoals = leagueSamples.length >= 5
          ? leagueSamples.reduce((sum, item) => sum + (item.goals?.home ?? 0), 0) / leagueSamples.length
          : 1.45
        const leagueAwayGoals = leagueSamples.length >= 5
          ? leagueSamples.reduce((sum, item) => sum + (item.goals?.away ?? 0), 0) / leagueSamples.length
          : 1.15
        const forecast = calculateForecast(
          homeId,
          awayId,
          histories.get(homeId) ?? [],
          histories.get(awayId) ?? [],
          leagueHomeGoals,
          leagueAwayGoals,
          leagueId,
        )
        if (!forecast) return []
        const choices = [
          { key: 'home', label: match.teams?.home?.name ?? 'Ev sahibi', probability: forecast.home },
          { key: 'draw', label: 'Beraberlik', probability: forecast.draw },
          { key: 'away', label: match.teams?.away?.name ?? 'Deplasman', probability: forecast.away },
        ]
        const pick = choices.sort((a, b) => b.probability - a.probability)[0]
        return [{
          fixtureId,
          date: match.fixture?.date,
          league: match.league?.name,
          country: match.league?.country,
          home: match.teams?.home?.name,
          away: match.teams?.away?.name,
          pick: pick.label,
          pickKey: pick.key,
          probability: pick.probability,
          forecast,
        }]
      })
      forecasts.sort((a, b) =>
        (b.probability * b.forecast.confidence) - (a.probability * a.forecast.confidence),
      )
      return {
        source: 'GoalBet Poisson model; recent API-Football results only',
        scanned: sampled.length,
        total: upcoming.length,
        fixturePages: fixtureResult.pages ?? 1,
        modeled: forecasts.length,
        picks: forecasts.slice(0, 5),
        notice: 'İstatistiksel tahmindir; garanti veya kesin sonuç değildir. Oranlar olasılık modelinde kullanılmaz.',
      }
    })
  }

  return json({ error: 'Not found.' }, 404)
}

export default {
  async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    const origin = request.headers.get('origin')
    const cors = corsHeaders(origin, env)

    if (request.method === 'OPTIONS') {
      if (origin && !cors.has('access-control-allow-origin')) return json({ error: 'Origin not allowed.' }, 403)
      return new Response(null, { status: 204, headers: cors })
    }
    if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405, { allow: 'GET, OPTIONS' })
    if (origin && !cors.has('access-control-allow-origin')) return json({ error: 'Origin not allowed.' }, 403)

    try {
      const response = await handleApiRequest(request, env, context)
      const headers = new Headers(response.headers)
      cors.forEach((value, key) => headers.set(key, value))
      return new Response(response.body, { status: response.status, headers })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown Worker error'
      const response = json({ error: `API proxy error: ${message}` }, 502)
      cors.forEach((value, key) => response.headers.set(key, value))
      return response
    }
  },
}
