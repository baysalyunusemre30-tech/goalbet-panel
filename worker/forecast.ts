export type HistoricalFixture = {
  fixture?: { id?: number; date?: string; status?: { short?: string } }
  league?: { id?: number }
  teams?: { home?: { id?: number }; away?: { id?: number } }
  goals?: { home?: number | null; away?: number | null }
}

export type Forecast = {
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

type TeamForm = {
  id: number
  homeFor: number[]
  homeAgainst: number[]
  awayFor: number[]
  awayAgainst: number[]
  allFor: number[]
  allAgainst: number[]
}

const mean = (values: number[]) =>
  values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0

const safeMean = (values: number[], fallback: number) => values.length ? mean(values) : fallback
const finishedStatuses = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO'])

function poisson(lambda: number, maxGoals = 9): number[] {
  const probabilities = [Math.exp(-lambda)]
  for (let goals = 1; goals <= maxGoals; goals++) {
    probabilities.push((probabilities[goals - 1] * lambda) / goals)
  }
  const total = probabilities.reduce((sum, probability) => sum + probability, 0)
  return probabilities.map((probability) => probability / total)
}

function teamForm(teamId: number, fixtures: HistoricalFixture[], leagueId?: number): TeamForm {
  const form: TeamForm = {
    id: teamId,
    homeFor: [],
    homeAgainst: [],
    awayFor: [],
    awayAgainst: [],
    allFor: [],
    allAgainst: [],
  }
  const sameLeague = leagueId
    ? fixtures.filter((match) => match.league?.id === leagueId)
    : []
  const source = sameLeague.length >= 3 ? sameLeague : fixtures
  const finished = source
    .filter((match) =>
      Number.isInteger(match.goals?.home)
      && Number.isInteger(match.goals?.away)
      && finishedStatuses.has(match.fixture?.status?.short ?? ''),
    )
    .sort((a, b) => Date.parse(b.fixture?.date ?? '') - Date.parse(a.fixture?.date ?? ''))
    .slice(0, 10)

  for (const match of finished) {
    const homeId = match.teams?.home?.id
    const awayId = match.teams?.away?.id
    const homeGoals = match.goals?.home
    const awayGoals = match.goals?.away
    if (homeGoals == null || awayGoals == null) continue

    if (homeId === teamId) {
      form.homeFor.push(homeGoals)
      form.homeAgainst.push(awayGoals)
      form.allFor.push(homeGoals)
      form.allAgainst.push(awayGoals)
    } else if (awayId === teamId) {
      form.awayFor.push(awayGoals)
      form.awayAgainst.push(homeGoals)
      form.allFor.push(awayGoals)
      form.allAgainst.push(homeGoals)
    }
  }

  return form
}

export function calculateForecast(
  homeTeamId: number,
  awayTeamId: number,
  homeFixtures: HistoricalFixture[],
  awayFixtures: HistoricalFixture[],
  leagueHomeGoals = 1.45,
  leagueAwayGoals = 1.15,
  leagueId?: number,
): Forecast | null {
  if (!Number.isInteger(homeTeamId) || !Number.isInteger(awayTeamId) || homeTeamId === awayTeamId) return null
  const home = teamForm(homeTeamId, homeFixtures, leagueId)
  const away = teamForm(awayTeamId, awayFixtures, leagueId)
  const sampleHome = home.allFor.length
  const sampleAway = away.allFor.length
  if (sampleHome < 3 || sampleAway < 3) return null

  const homeAttack = safeMean(home.homeFor, mean(home.allFor))
  const homeDefense = safeMean(home.homeAgainst, mean(home.allAgainst))
  const awayAttack = safeMean(away.awayFor, mean(away.allFor))
  const awayDefense = safeMean(away.awayAgainst, mean(away.allAgainst))

  const expectedHomeGoals = Math.min(5, Math.max(0.15, (
    (homeAttack / Math.max(0.2, mean(home.allFor))) * leagueHomeGoals
    + (awayDefense / Math.max(0.2, mean(away.allAgainst))) * leagueHomeGoals
  ) / 2))
  const expectedAwayGoals = Math.min(5, Math.max(0.15, (
    (awayAttack / Math.max(0.2, mean(away.allFor))) * leagueAwayGoals
    + (homeDefense / Math.max(0.2, mean(home.allAgainst))) * leagueAwayGoals
  ) / 2))

  const homeGoals = poisson(expectedHomeGoals)
  const awayGoals = poisson(expectedAwayGoals)
  let homeWin = 0
  let draw = 0
  let awayWin = 0
  let over25 = 0
  let bothTeamsScore = 0
  for (let homeScore = 0; homeScore < homeGoals.length; homeScore++) {
    for (let awayScore = 0; awayScore < awayGoals.length; awayScore++) {
      const probability = homeGoals[homeScore] * awayGoals[awayScore]
      if (homeScore > awayScore) homeWin += probability
      else if (homeScore === awayScore) draw += probability
      else awayWin += probability
      if (homeScore + awayScore > 2) over25 += probability
      if (homeScore > 0 && awayScore > 0) bothTeamsScore += probability
    }
  }

  const toPercent = (value: number) => Math.round(value * 1000) / 10
  const normalizePercentages = (values: number[]) => {
    const rounded = values.map(toPercent)
    const largest = values.indexOf(Math.max(...values))
    rounded[largest] = Math.round((rounded[largest] + 100 - rounded.reduce((sum, value) => sum + value, 0)) * 10) / 10
    return rounded
  }
  const [homePercent, drawPercent, awayPercent] = normalizePercentages([homeWin, draw, awayWin])
  const overPercent = toPercent(over25)
  const coverage = Math.min(sampleHome, sampleAway)
  return {
    home: homePercent,
    draw: drawPercent,
    away: awayPercent,
    over25: overPercent,
    under25: Math.round((100 - overPercent) * 10) / 10,
    bothTeamsScore: toPercent(bothTeamsScore),
    expectedHomeGoals: Math.round(expectedHomeGoals * 100) / 100,
    expectedAwayGoals: Math.round(expectedAwayGoals * 100) / 100,
    sampleHome,
    sampleAway,
    confidence: Math.min(85, Math.round((coverage / 10) * 70)),
  }
}
