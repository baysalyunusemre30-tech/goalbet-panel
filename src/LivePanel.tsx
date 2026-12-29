import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getDailyPicks,
  getFixtures,
  getLeagues,
  getLiveFixtures,
  getLiveOdds,
  getOdds,
  type ApiFixture,
  type ApiLeague,
  type ApiOdds,
  type DailyPick,
  type OddsMarket,
} from './lib/api'

type Selection = { id: string; teams: string; market: string; odds: number }
const liveStatuses = new Set(['1H', 'HT', '2H', 'ET', 'P', 'LIVE', 'BT', 'INT'])

function todayInIstanbul() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date())
}

function isLive(fixture: ApiFixture) {
  return liveStatuses.has(fixture.fixture.status.short)
}

function outcomeLabel(value: string) {
  const normalized = value.toLowerCase()
  if (['home', '1', 'team 1'].includes(normalized)) return '1'
  if (['draw', 'x', 'tie'].includes(normalized)) return 'X'
  if (['away', '2', 'team 2'].includes(normalized)) return '2'
  return value
}

function fixtureTime(fixture: ApiFixture) {
  if (isLive(fixture)) {
    const elapsed = fixture.fixture.status.elapsed
    return elapsed == null ? 'CANLI' : `${elapsed}'`
  }
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(fixture.fixture.date))
}

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase()
}

export default function LivePanel() {
  const [tab, setTab] = useState('Keşfet')
  const [view, setView] = useState<'all' | 'live'>('all')
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState('')
  const [leagueId, setLeagueId] = useState('')
  const [leagues, setLeagues] = useState<ApiLeague[]>([])
  const [leaguePage, setLeaguePage] = useState(1)
  const [leaguePages, setLeaguePages] = useState(1)
  const [fixtures, setFixtures] = useState<ApiFixture[]>([])
  const [liveFixtures, setLiveFixtures] = useState<ApiFixture[]>([])
  const [odds, setOdds] = useState<ApiOdds[]>([])
  const [picks, setPicks] = useState<DailyPick[]>([])
  const [pickStatus, setPickStatus] = useState<{ scanned: number; total: number; modeled: number; pages: number } | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedOdds, setExpandedOdds] = useState<number[]>([])
  const [fixturePage, setFixturePage] = useState(1)
  const [fixturePages, setFixturePages] = useState(1)
  const [oddsPage, setOddsPage] = useState(1)
  const [oddsPages, setOddsPages] = useState(1)
  const [coupon, setCoupon] = useState<Selection[]>(() => {
    try { return JSON.parse(localStorage.getItem('goalbet-coupon') || '[]') } catch { return [] }
  })
  const [stake, setStake] = useState(100)
  const [toast, setToast] = useState('')

  useEffect(() => {
    localStorage.setItem('goalbet-coupon', JSON.stringify(coupon))
  }, [coupon])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(''), 2400)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const refreshLive = useCallback(async () => {
    const results = await Promise.allSettled([getLiveFixtures(), getLiveOdds()])
    const newErrors: string[] = []
    const fixtureResult = results[0]
    const oddsResult = results[1]
    if (fixtureResult.status === 'fulfilled') {
      setLiveFixtures(fixtureResult.value.data)
      const liveIds = new Set(fixtureResult.value.data.map((fixture) => fixture.fixture.id))
      if (oddsResult.status === 'fulfilled') {
        setOdds((current) => [
          ...current.filter((entry) => !liveIds.has(entry.fixture.id)),
          ...oddsResult.value.data,
        ])
      } else {
        newErrors.push(oddsResult.reason instanceof Error ? oddsResult.reason.message : 'Canlı oran alınamadı.')
      }
    } else {
      newErrors.push(fixtureResult.reason instanceof Error ? fixtureResult.reason.message : 'Canlı skor alınamadı.')
      if (oddsResult.status === 'fulfilled') {
        const incomingIds = new Set(oddsResult.value.data.map((entry) => entry.fixture.id))
        setOdds((current) => [
          ...current.filter((entry) => !incomingIds.has(entry.fixture.id)),
          ...oddsResult.value.data,
        ])
      } else {
        newErrors.push(oddsResult.reason instanceof Error ? oddsResult.reason.message : 'Canlı oran alınamadı.')
      }
    }
    if (newErrors.length) setErrors((current) => [...new Set([...current, ...newErrors])])
  }, [])

  const refreshAll = useCallback(async () => {
    const date = todayInIstanbul()
    const results = await Promise.allSettled([
      getLeagues(),
      getFixtures(date),
      getLiveFixtures(),
      getOdds(date),
      getLiveOdds(),
      getDailyPicks(date),
    ])
    const newErrors: string[] = []
    const [leagueResult, fixtureResult, liveResult, oddsResult, liveOddsResult, pickResult] = results
    if (leagueResult.status === 'fulfilled') {
      setLeagues(leagueResult.value.data)
      setLeaguePages(leagueResult.value.pages)
      setLeaguePage(1)
    }
    else newErrors.push(leagueResult.reason instanceof Error ? leagueResult.reason.message : 'Lig listesi alınamadı.')
    if (fixtureResult.status === 'fulfilled') {
      setFixtures(fixtureResult.value.data)
      setFixturePages(fixtureResult.value.pages)
      setFixturePage(1)
    } else newErrors.push(fixtureResult.reason instanceof Error ? fixtureResult.reason.message : 'Fikstür alınamadı.')
    if (liveResult.status === 'fulfilled') setLiveFixtures(liveResult.value.data)
    else newErrors.push(liveResult.reason instanceof Error ? liveResult.reason.message : 'Canlı maçlar alınamadı.')
    if (oddsResult.status === 'fulfilled') {
      setOdds(oddsResult.value.data)
      setOddsPages(oddsResult.value.pages)
      setOddsPage(1)
    } else newErrors.push(oddsResult.reason instanceof Error ? oddsResult.reason.message : 'Günün oranları alınamadı.')
    if (liveOddsResult.status === 'fulfilled') {
      setOdds((current) => {
        const todayOnly = oddsResult.status === 'fulfilled' ? oddsResult.value.data : current
        const liveIds = new Set(liveResult.status === 'fulfilled' ? liveResult.value.data.map((item) => item.fixture.id) : [])
        return [
          ...todayOnly.filter((entry) => !liveIds.has(entry.fixture.id)),
          ...liveOddsResult.value.data,
        ]
      })
    } else newErrors.push(liveOddsResult.reason instanceof Error ? liveOddsResult.reason.message : 'Canlı oranlar alınamadı.')
    if (pickResult.status === 'fulfilled') {
      const data = pickResult.value.data
      setPicks(data.picks ?? [])
      setPickStatus({
        scanned: data.scanned ?? 0,
        total: data.total ?? 0,
        modeled: data.modeled ?? 0,
        pages: data.fixturePages ?? 1,
      })
    } else newErrors.push(pickResult.reason instanceof Error ? pickResult.reason.message : 'Günün analizleri alınamadı.')
    setErrors([...new Set(newErrors)])
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(refreshAll)
    const liveTimer = window.setInterval(() => void refreshLive(), 30_000)
    const dataTimer = window.setInterval(() => void refreshAll(), 5 * 60_000)
    return () => {
      window.clearInterval(liveTimer)
      window.clearInterval(dataTimer)
    }
  }, [refreshAll, refreshLive])

  const allFixtures = useMemo(() => {
    const byId = new Map<number, ApiFixture>()
    for (const fixture of [...fixtures, ...liveFixtures]) byId.set(fixture.fixture.id, fixture)
    return [...byId.values()]
  }, [fixtures, liveFixtures])
  const availableCountries = useMemo(
    () => [...new Set(leagues.map((entry) => entry.country.name).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b)),
    [leagues],
  )
  const availableLeagues = useMemo(
    () => leagues.filter((entry) => !country || entry.country.name === country)
      .sort((a, b) => a.league.name.localeCompare(b.league.name)),
    [country, leagues],
  )
  const filteredMatches = useMemo(() => allFixtures.filter((fixture) => {
    if (view === 'live' && !isLive(fixture)) return false
    if (country && fixture.league.country !== country) return false
    if (leagueId && String(fixture.league.id) !== leagueId) return false
    const phrase = search.trim().toLocaleLowerCase('tr-TR')
    return !phrase || `${fixture.teams.home.name} ${fixture.teams.away.name} ${fixture.league.name} ${fixture.league.country}`
      .toLocaleLowerCase('tr-TR').includes(phrase)
  }), [allFixtures, country, leagueId, search, view])
  const oddsByFixture = useMemo(() => {
    const map = new Map<number, ApiOdds>()
    for (const event of odds) {
      const existing = map.get(event.fixture.id)
      if (existing) existing.bookmakers.push(...event.bookmakers)
      else map.set(event.fixture.id, { ...event, bookmakers: [...event.bookmakers] })
    }
    return map
  }, [odds])
  const totalOdds = useMemo(() => coupon.reduce((total, item) => total * item.odds, 1), [coupon])

  const toggleSelection = (fixture: ApiFixture, bookmaker: string, market: string, outcome: string, odd: string) => {
    const price = Number(odd)
    if (!Number.isFinite(price) || price <= 1) return
    const id = `${fixture.fixture.id}-${bookmaker}-${market}-${outcome}`
    setCoupon((current) => current.some((item) => item.id === id)
      ? current.filter((item) => item.id !== id)
      : [...current, {
        id,
        teams: `${fixture.teams.home.name} - ${fixture.teams.away.name}`,
        market: `${market} · ${outcome}`,
        odds: price,
      }])
  }

  const loadMoreFixtures = async () => {
    const nextPage = fixturePage + 1
    try {
      const result = await getFixtures(todayInIstanbul(), nextPage)
      setFixtures((current) => {
        const byId = new Map(current.map((fixture) => [fixture.fixture.id, fixture]))
        for (const fixture of result.data) byId.set(fixture.fixture.id, fixture)
        return [...byId.values()]
      })
      setFixturePage(nextPage)
      setFixturePages(result.pages)
    } catch (error) {
      setErrors((current) => [...new Set([...current, error instanceof Error ? error.message : 'Ek fikstür sayfası alınamadı.'])])
    }
  }

  const loadMoreOdds = async () => {
    const nextPage = oddsPage + 1
    try {
      const result = await getOdds(todayInIstanbul(), nextPage)
      setOdds((current) => [...current, ...result.data])
      setOddsPage(nextPage)
      setOddsPages(result.pages)
    } catch (error) {
      setErrors((current) => [...new Set([...current, error instanceof Error ? error.message : 'Ek oran sayfası alınamadı.'])])
    }
  }

  const loadMoreLeagues = async () => {
    const nextPage = leaguePage + 1
    try {
      const result = await getLeagues(nextPage)
      setLeagues((current) => [...current, ...result.data])
      setLeaguePage(nextPage)
      setLeaguePages(result.pages)
    } catch (error) {
      setErrors((current) => [...new Set([...current, error instanceof Error ? error.message : 'Ek lig sayfası alınamadı.'])])
    }
  }

  const placeCoupon = () => {
    if (!coupon.length) {
      setToast('Kuponuna oran ekle')
      return
    }
    setToast('Demo: Kuponun bu cihazda kaydedildi')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" aria-label="Ana sayfa" onClick={() => setTab('Keşfet')}>
          <span className="brand-mark">G</span><span>GOAL<span>BET</span></span>
        </button>
        <nav className="primary-nav" aria-label="Ana menü">
          {[
            ['Keşfet', '⌂'], ['Canlı', '●'], ['Kuponum', '▤'], ['Favoriler', '♡'], ['Sonuçlar', '◷'],
          ].map(([label, icon]) => (
            <button key={label} className={tab === label ? 'active' : ''} onClick={() => {
              setTab(label)
              if (label === 'Canlı') setView('live')
              if (label === 'Keşfet') setView('all')
            }}>
              <span className="nav-icon">{icon}</span><span>{label}</span>
              {label === 'Canlı' && <b>{liveFixtures.length}</b>}
            </button>
          ))}
        </nav>
        <div className="sport-menu">
          <p>VERİ KAYNAĞI</p>
          <div className="source-status"><span /> API-Football v3</div>
          <small className="source-note">Lig ve odds kapsamı API planına bağlıdır.</small>
        </div>
        <button className="profile-mini" onClick={() => setTab('Profil')}>
          <span className="avatar">GB</span><span><b>GoalBet</b><small>İstatistik paneli</small></span><span className="chevron">›</span>
        </button>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button className="mobile-brand" aria-label="Ana sayfa" onClick={() => setTab('Keşfet')}>
            <span className="brand-mark">G</span><strong>GOAL<span>BET</span></strong>
          </button>
          <div className="search">
            <span>⌕</span>
            <input aria-label="Maç veya lig ara" placeholder="Takım, lig veya ülke ara" value={search} onChange={(event) => setSearch(event.target.value)} />
            <kbd>⌘ K</kbd>
          </div>
          <div className="top-actions">
            <button className="icon-button" aria-label="Yenile" onClick={() => { setLoading(true); void refreshAll() }}>↻</button>
            <div className="data-status"><i /> {loading ? 'Güncelleniyor' : errors.length ? 'API gerekli' : 'Canlı veri'}</div>
          </div>
        </header>

        <div className="content">
          <section className="feed">
            <div className="feed-heading">
              <div><p className="eyebrow">API-FOOTBALL · {todayInIstanbul()}</p><h1>Günün maçları</h1></div>
              <div className="segmented">
                <button className={view === 'all' ? 'active' : ''} onClick={() => { setView('all'); setTab('Keşfet') }}>Tümü</button>
                <button className={view === 'live' ? 'active' : ''} onClick={() => { setView('live'); setTab('Canlı') }}><i /> Canlı <span>{liveFixtures.length}</span></button>
              </div>
            </div>

            <div className="filter-row">
              <label><span>ÜLKE</span><select value={country} onChange={(event) => { setCountry(event.target.value); setLeagueId('') }}>
                <option value="">Tüm ülkeler</option>
                {availableCountries.map((name) => <option key={name} value={name}>{name}</option>)}
              </select></label>
              <label><span>LİG</span><select value={leagueId} onChange={(event) => setLeagueId(event.target.value)}>
                <option value="">Tüm ligler</option>
                {availableLeagues.map((entry) => <option key={entry.league.id} value={entry.league.id}>{entry.league.name}</option>)}
              </select></label>
              <small>{filteredMatches.length} maç · {leagues.length} lig</small>
            </div>
            {leaguePage < leaguePages && <button className="load-more league-more" onClick={() => void loadMoreLeagues()}>Lig filtrelerinde daha fazla yükle · {leaguePage + 1}/{leaguePages}</button>}

            <section className="pro-picks" aria-labelledby="pro-picks-heading">
              <div className="pro-picks-heading">
                <div><p className="eyebrow">FORM + HÜCUM/SAVUNMA İSTATİSTİKLERİ</p><h2 id="pro-picks-heading">Günün Pro 5 Analizi</h2></div>
                <span className="model-badge">POISSON MODELİ</span>
              </div>
              <p className="model-disclaimer">Oranlardan bağımsız istatistiksel tahmin · garanti/kesin sonuç değildir.</p>
              {pickStatus && <p className="coverage-note">
                {pickStatus.modeled} maç için tahmin · {pickStatus.scanned}/{pickStatus.total} aday tarandı
                {pickStatus.pages > 1 ? ` · fikstürün ${pickStatus.pages} sayfasından ilk sayfa` : ''}
              </p>}
              {picks.length > 0
                ? <div className="pick-list">{picks.map((pick, index) => <PickCard key={pick.fixtureId} pick={pick} index={index} />)}</div>
                : <div className="pick-empty">{loading ? 'İstatistikler analiz ediliyor…' : 'Yeterli geçmiş maç verisi bulunan tahmin yok.'}</div>}
            </section>

            {errors.length > 0 && <div className="api-error" role="status">
              <b>Veri uyarısı</b>{errors.map((error) => <p key={error}>{error}</p>)}
              <small>API-Football planı lig, odds ve günlük istek kapsamını belirler.</small>
            </div>}

            <div className="match-list">
              {filteredMatches.map((fixture) => <MatchCard
                key={fixture.fixture.id}
                fixture={fixture}
                eventOdds={oddsByFixture.get(fixture.fixture.id)}
                expanded={expandedOdds.includes(fixture.fixture.id)}
                onToggleOdds={() => setExpandedOdds((current) => current.includes(fixture.fixture.id)
                  ? current.filter((id) => id !== fixture.fixture.id)
                  : [...current, fixture.fixture.id])}
                coupon={coupon}
                onSelect={toggleSelection}
              />)}
              {loading && filteredMatches.length === 0 && <div className="match-empty">Fikstür yükleniyor…</div>}
              {!loading && filteredMatches.length === 0 && <div className="match-empty">{view === 'live' ? 'Şu an canlı maç bulunamadı.' : 'Bu filtrelerle maç bulunamadı.'}</div>}
              {view === 'all' && fixturePage < fixturePages && <button className="load-more" onClick={() => void loadMoreFixtures()}>Daha fazla maç yükle · Sayfa {fixturePage + 1}/{fixturePages}</button>}
              {oddsPage < oddsPages && <button className="load-more" onClick={() => void loadMoreOdds()}>Diğer oran sayfasını yükle · {oddsPage + 1}/{oddsPages}</button>}
            </div>
          </section>

          <aside className="coupon">
            <div className="coupon-head"><div><h2>Kuponum</h2><span>{coupon.length} seçim</span></div>{coupon.length > 0 && <button onClick={() => setCoupon([])}>Temizle</button>}</div>
            {coupon.length === 0 ? <div className="empty-coupon"><div className="ticket-icon">▤</div><h3>Kuponun boş</h3><p>API'den gelen oranlara dokunarak seçim ekle.</p></div> : (
              <div className="coupon-items">{coupon.map((item) => <div className="coupon-item" key={item.id}>
                <button aria-label="Seçimi kaldır" onClick={() => setCoupon((current) => current.filter((entry) => entry.id !== item.id))}>×</button>
                <div><b>{item.teams}</b><span>{item.market}</span></div><strong>{item.odds.toFixed(2)}</strong>
              </div>)}</div>
            )}
            <div className="coupon-footer">
              <div className="stake-row"><label htmlFor="stake">Demo tutar</label><div className="stake-input">
                <button onClick={() => setStake((value) => Math.max(10, value - 10))}>−</button>
                <input id="stake" type="number" value={stake} min="10" onChange={(event) => setStake(Math.max(10, Number(event.target.value) || 10))} />
                <button onClick={() => setStake((value) => value + 10)}>+</button>
              </div></div>
              <div className="quick-stakes">{[50, 100, 250, 500].map((amount) => <button className={stake === amount ? 'active' : ''} key={amount} onClick={() => setStake(amount)}>₺{amount}</button>)}</div>
              <div className="summary"><span>Toplam oran <b>{totalOdds.toFixed(2)}</b></span><span>Teorik tutar <strong>₺{(stake * totalOdds).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</strong></span></div>
              <button className="place-bet" onClick={placeCoupon}><span>Demo kuponu kaydet</span><b>₺{(stake * totalOdds).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</b></button>
              <small className="demo-note">Gerçek bahis veya para işlemi yapılmaz.</small>
            </div>
          </aside>
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Mobil menü">
        {[
          ['Keşfet', '⌂'], ['Canlı', '●'], ['Kuponum', '▤'], ['Analiz', '◉'],
        ].map(([label, icon]) => <button key={label} className={tab === label ? 'active' : ''} onClick={() => {
          setTab(label)
          if (label === 'Canlı') setView('live')
          if (label === 'Keşfet') setView('all')
          if (label === 'Analiz') document.querySelector('.pro-picks')?.scrollIntoView({ behavior: 'smooth' })
        }}><span>{icon}</span><small>{label}</small>{label === 'Kuponum' && coupon.length > 0 && <b>{coupon.length}</b>}</button>)}
      </nav>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function PickCard({ pick, index }: { pick: DailyPick; index: number }) {
  return <article className="pick-card">
    <span className="pick-rank">{String(index + 1).padStart(2, '0')}</span>
    <div className="pick-info">
      <b>{pick.home} <span>vs</span> {pick.away}</b>
      <small>{pick.country} · {pick.league}</small>
      <div className="pick-meter"><i style={{ width: `${pick.probability}%` }} /></div>
      <small>Örneklem: ev {pick.forecast.sampleHome} · dep {pick.forecast.sampleAway} maç · veri güveni {pick.forecast.confidence}%</small>
    </div>
    <div className="pick-probability"><b>{pick.probability.toFixed(1)}%</b><small>{pick.pick}</small></div>
  </article>
}

function MatchCard({
  fixture, eventOdds, expanded, onToggleOdds, coupon, onSelect,
}: {
  fixture: ApiFixture
  eventOdds?: ApiOdds
  expanded: boolean
  onToggleOdds: () => void
  coupon: Selection[]
  onSelect: (fixture: ApiFixture, bookmaker: string, market: string, outcome: string, odd: string) => void
}) {
  const flattened = eventOdds?.bookmakers.flatMap((bookmaker) =>
    bookmaker.bets.map((market) => ({ bookmaker, market })),
  ) ?? []
  const primaryMarket = flattened.find(({ market }) =>
    /match winner|1x2|fulltime result|match result/i.test(market.name),
  ) ?? flattened[0]

  const renderOutcome = (bookmaker: string, market: OddsMarket, outcome: string, odd: string) => {
    const id = `${fixture.fixture.id}-${bookmaker}-${market.name}-${outcome}`
    const active = coupon.some((entry) => entry.id === id)
    return <button className={active ? 'selected' : ''} key={`${bookmaker}-${market.id}-${outcome}`} onClick={() => onSelect(fixture, bookmaker, market.name, outcome, odd)}>
      <small>{outcomeLabel(outcome)}</small><b>{Number(odd).toFixed(2)}</b>
    </button>
  }

  return <article className={isLive(fixture) ? 'match-card live' : 'match-card'}>
    <div className="match-meta"><span className="league-dot" /><span>{fixture.league.country} · {fixture.league.name}</span>
      {isLive(fixture) ? <><b className="live-dot" /><strong>{fixtureTime(fixture)}</strong></> : <time>{fixtureTime(fixture)}</time>}
    </div>
    <div className="match-body">
      <div className="teams">
        <div className="team">{fixture.teams.home.logo ? <img className="team-logo" src={fixture.teams.home.logo} alt="" /> : <span className="team-badge">{initials(fixture.teams.home.name)}</span>}<b>{fixture.teams.home.name}</b></div>
        {fixture.goals.home != null && <span className="score">{fixture.goals.home}</span>}
        <div className="team">{fixture.teams.away.logo ? <img className="team-logo" src={fixture.teams.away.logo} alt="" /> : <span className="team-badge">{initials(fixture.teams.away.name)}</span>}<b>{fixture.teams.away.name}</b></div>
        {fixture.goals.away != null && <span className="score">{fixture.goals.away}</span>}
      </div>
      {primaryMarket ? <div className="odds">
        {primaryMarket.market.values.map((selection) => renderOutcome(primaryMarket.bookmaker.name, primaryMarket.market, selection.value, selection.odd))}
      </div> : <div className="no-odds">{isLive(fixture) ? 'Canlı oran yok' : 'Sağlayıcıda oran yok'}</div>}
    </div>
    {eventOdds && <button className="show-odds" onClick={onToggleOdds}>
      {expanded ? 'Tüm oranları gizle' : `Tüm oranları gör · ${flattened.length} pazar`}<span>{expanded ? '⌃' : '⌄'}</span>
    </button>}
    {expanded && eventOdds && <div className="all-odds">
      {eventOdds.bookmakers.map((bookmaker) => <section className="bookmaker" key={`${fixture.fixture.id}-${bookmaker.id}`}>
        <h3>{bookmaker.name}</h3>
        {bookmaker.bets.map((market) => <div className="odds-market" key={`${bookmaker.id}-${market.id}`}>
          <b>{market.name}</b><div className="odds">{market.values.map((selection) => renderOutcome(bookmaker.name, market, selection.value, selection.odd))}</div>
        </div>)}
      </section>)}
    </div>}
  </article>
}
