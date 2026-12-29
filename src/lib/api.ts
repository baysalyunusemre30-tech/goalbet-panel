export type ApiLeague = {
  league: { id: number; name: string; type?: string; logo?: string }
  country: { name: string; code?: string | null; flag?: string | null }
  seasons?: Array<{ year: number; current: boolean }>
}

export type ApiTeam = { id: number; name: string; logo?: string }

export type ApiFixture = {
  fixture: {
    id: number
    date: string
    timestamp: number
    status: { short: string; long?: string; elapsed?: number | null }
  }
  league: { id: number; name: string; country: string; logo?: string; season?: number }
  teams: { home: ApiTeam; away: ApiTeam }
  goals: { home: number | null; away: number | null }
}

export type OddsValue = { value: string; odd: string }
export type OddsMarket = { id: number; name: string; values: OddsValue[] }
export type OddsBookmaker = { id: number; name: string; bets: OddsMarket[] }
export type ApiOdds = { fixture: { id: number }; bookmakers: OddsBookmaker[] }

export type MatchForecast = {
  home: number
  draw: number
  away: number
  over25: number
  under25: number
  bothTeamsScore: number
  expectedHomeGoals: number
  expectedAwayGoals: number
  sampleHome: number
  sampleAway: number
  confidence: number
}

export type DailyPick = {
  fixtureId: number
  date?: string
  league?: string
  country?: string
  home?: string
  away?: string
  pick: string
  pickKey: 'home' | 'draw' | 'away'
  probability: number
  forecast: MatchForecast
}

export type DailyPicks = {
  source: string
  scanned: number
  total: number
  fixturePages?: number
  modeled: number
  picks: DailyPick[]
  notice: string
}

export type ApiResult<T> = {
  data: T
  pages: number
  cache: string | null
}

const apiBase = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '')

export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  if (!apiBase) {
    throw new Error('Canlı API proxy adresi yapılandırılmamış. README içindeki Cloudflare Worker kurulumunu tamamlayın.')
  }
  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`)
  } catch {
    throw new Error('API proxy’ye bağlanılamadı. Worker adresini veya bağlantıyı kontrol edin.')
  }

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body
      ? String(body.error)
      : `API isteği başarısız oldu (${response.status}).`
    throw new Error(message)
  }
  return {
    data: body as T,
    pages: Math.max(1, Number(response.headers.get('x-api-pages')) || 1),
    cache: response.headers.get('x-goalbet-cache'),
  }
}

export const getLeagues = (page = 1) => apiGet<ApiLeague[]>(`/api/leagues?page=${page}`)
export const getFixtures = (date: string, page = 1) =>
  apiGet<ApiFixture[]>(`/api/fixtures?date=${encodeURIComponent(date)}&page=${page}`)
export const getLiveFixtures = (page = 1) =>
  apiGet<ApiFixture[]>(`/api/fixtures?live=all&page=${page}`)
export const getOdds = (date: string, page = 1) =>
  apiGet<ApiOdds[]>(`/api/odds?date=${encodeURIComponent(date)}&page=${page}`)
export const getLiveOdds = (page = 1) => apiGet<ApiOdds[]>(`/api/odds?live=all&page=${page}`)
export const getDailyPicks = (date: string) =>
  apiGet<DailyPicks>(`/api/picks?date=${encodeURIComponent(date)}`)
