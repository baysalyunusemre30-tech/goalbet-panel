import assert from 'node:assert/strict'
import test from 'node:test'
import worker from './index.ts'

function installWorkerGlobals(upstream: typeof fetch) {
  const savedFetch = globalThis.fetch
  const savedCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches')
  const cacheEntries = new Map<string, Response>()
  const pending: Promise<unknown>[] = []
  const cache = {
    async match(request: Request) {
      return cacheEntries.get(request.url)?.clone()
    },
    async put(request: Request, response: Response) {
      cacheEntries.set(request.url, response.clone())
    },
  }
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: { default: cache },
  })
  globalThis.fetch = upstream
  const context = { waitUntil: (promise: Promise<unknown>) => pending.push(promise) }
  return {
    context,
    async flush() { await Promise.all(pending.splice(0)) },
    restore() {
      globalThis.fetch = savedFetch
      if (savedCaches) Object.defineProperty(globalThis, 'caches', savedCaches)
      else Reflect.deleteProperty(globalThis, 'caches')
    },
  }
}

test('rejects invalid fixture queries before contacting the provider', async () => {
  let upstreamCalls = 0
  const globals = installWorkerGlobals(async () => {
    upstreamCalls++
    return new Response('{}')
  })
  try {
    const response = await worker.fetch(
      new Request('https://goalbet-api.test/api/fixtures?date=2026-02-31'),
      { API_FOOTBALL_KEY: 'test-only' },
      globals.context,
    )
    assert.equal(response.status, 400)
    assert.equal(upstreamCalls, 0)
  } finally {
    globals.restore()
  }
})

test('keeps API key in the upstream header and serves repeated fixture requests from cache', async () => {
  let upstreamCalls = 0
  let receivedKey = ''
  const globals = installWorkerGlobals(async (_input, init) => {
    upstreamCalls++
    receivedKey = new Headers(init?.headers).get('x-apisports-key') ?? ''
    return new Response(JSON.stringify({
      errors: {},
      response: [{ fixture: { id: 21 } }],
      paging: { current: 1, total: 3 },
    }), { headers: { 'content-type': 'application/json' } })
  })
  try {
    const request = () => new Request('https://goalbet-api.test/api/fixtures?date=2026-12-29&page=1', {
      headers: { origin: 'https://baysalyunusemre30-tech.github.io' },
    })
    const first = await worker.fetch(request(), { API_FOOTBALL_KEY: 'test-only-secret' }, globals.context)
    const firstData = await first.json() as Array<{ fixture: { id: number } }>
    await globals.flush()
    const second = await worker.fetch(request(), { API_FOOTBALL_KEY: 'test-only-secret' }, globals.context)
    const secondData = await second.json() as Array<{ fixture: { id: number } }>

    assert.equal(first.status, 200)
    assert.equal(first.headers.get('access-control-allow-origin'), 'https://baysalyunusemre30-tech.github.io')
    assert.equal(first.headers.get('x-api-pages'), '3')
    assert.equal(second.status, 200)
    assert.deepEqual(firstData, secondData)
    assert.equal(upstreamCalls, 1)
    assert.equal(receivedKey, 'test-only-secret')
    assert.equal(JSON.stringify(secondData).includes('test-only-secret'), false)
  } finally {
    globals.restore()
  }
})

test('does not allow browser origins outside the configured list', async () => {
  const globals = installWorkerGlobals(async () => new Response('{}'))
  try {
    const response = await worker.fetch(
      new Request('https://goalbet-api.test/health', { headers: { origin: 'https://untrusted.example' } }),
      {},
      globals.context,
    )
    assert.equal(response.status, 403)
  } finally {
    globals.restore()
  }
})
