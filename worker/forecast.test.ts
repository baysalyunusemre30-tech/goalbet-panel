import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateForecast, type HistoricalFixture } from './forecast.ts'

function fixtures(teamId: number, results: Array<[number, number]>, start = 0): HistoricalFixture[] {
  return results.map(([homeGoals, awayGoals], index) => {
    const teamIsHome = index % 2 === 0
    return {
      fixture: { date: new Date(Date.UTC(2026, 0, start + index + 1)).toISOString(), status: { short: 'FT' } },
      league: { id: 39 },
      teams: {
        home: { id: teamIsHome ? teamId : teamId + 100 },
        away: { id: teamIsHome ? teamId + 100 : teamId },
      },
      goals: { home: homeGoals, away: awayGoals },
    }
  })
}

test('calculates normalized match and goal probabilities from historical scores', () => {
  const forecast = calculateForecast(
    1,
    2,
    fixtures(1, [[3, 0], [2, 0], [2, 1], [1, 0], [3, 1], [2, 0]]),
    fixtures(2, [[0, 2], [0, 1], [1, 3], [0, 2], [1, 1], [0, 1]]),
  )

  assert.ok(forecast)
  assert.equal(Math.round((forecast.home + forecast.draw + forecast.away) * 10) / 10, 100)
  assert.equal(Math.round((forecast.over25 + forecast.under25) * 10) / 10, 100)
  assert.ok(forecast.home > forecast.away)
  assert.ok(forecast.confidence > 0 && forecast.confidence <= 85)
})

test('returns no forecast when historical sample is insufficient', () => {
  assert.equal(
    calculateForecast(1, 2, fixtures(1, [[1, 0], [2, 0]]), fixtures(2, [[0, 1], [1, 1]])),
    null,
  )
})

test('rejects invalid or identical team IDs', () => {
  assert.equal(calculateForecast(1, 1, [], []), null)
  assert.equal(calculateForecast(Number.NaN, 2, [], []), null)
})
