import { useEffect, useMemo, useState } from 'react'
import './App.css'

type Selection = {
  id: string
  teams: string
  market: string
  odds: number
}

type Match = {
  id: string
  league: string
  time: string
  live?: string
  home: string
  away: string
  homeCode: string
  awayCode: string
  scores?: [number, number]
  odds: [number, number, number]
}

const matches: Match[] = [
  { id: 'm1', league: 'Premier League', time: 'LIVE', live: '68\'', home: 'Manchester City', away: 'Arsenal', homeCode: 'MC', awayCode: 'AR', scores: [2, 1], odds: [1.45, 4.80, 6.20] },
  { id: 'm2', league: 'La Liga', time: '21:00', home: 'Real Madrid', away: 'Barcelona', homeCode: 'RM', awayCode: 'BC', odds: [2.10, 3.40, 3.20] },
  { id: 'm3', league: 'Serie A', time: '21:45', home: 'Inter', away: 'Napoli', homeCode: 'IN', awayCode: 'NA', odds: [1.72, 3.60, 4.90] },
  { id: 'm4', league: 'Champions League', time: '22:00', home: 'Bayern München', away: 'PSG', homeCode: 'BY', awayCode: 'PS', odds: [1.95, 3.75, 3.50] },
  { id: 'm5', league: 'Bundesliga', time: '23:30', home: 'Borussia Dortmund', away: 'Leverkusen', homeCode: 'BD', awayCode: 'LV', odds: [2.25, 3.55, 2.85] },
]

const sports = [
  { name: 'Futbol', icon: '⚽', count: 46 },
  { name: 'Basketbol', icon: '🏀', count: 18 },
  { name: 'Tenis', icon: '🎾', count: 12 },
  { name: 'Voleybol', icon: '🏐', count: 8 },
  { name: 'E-Spor', icon: '🎮', count: 24 },
]

function App() {
  const [tab, setTab] = useState('Keşfet')
  const [view, setView] = useState<'all' | 'live'>('all')
  const [selectedSport, setSelectedSport] = useState('Futbol')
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
    const timeout = window.setTimeout(() => setToast(''), 2200)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const totalOdds = useMemo(() => coupon.reduce((total, item) => total * item.odds, 1), [coupon])
  const visibleMatches = view === 'live' ? matches.filter((match) => match.live) : matches

  const toggleSelection = (match: Match, label: string, odds: number) => {
    const id = `${match.id}-${label}`
    setCoupon((current) => {
      const exists = current.some((item) => item.id === id)
      return exists
        ? current.filter((item) => item.id !== id)
        : [...current, { id, teams: `${match.home} - ${match.away}`, market: label, odds }]
    })
  }

  const placeCoupon = () => {
    if (!coupon.length) {
      setToast('Kuponuna maç ekle')
      return
    }
    setToast('Kupon başarıyla kaydedildi')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" aria-label="Ana sayfa" onClick={() => setTab('Keşfet')}>
          <span className="brand-mark">G</span>
          <span>GOAL<span>BET</span></span>
        </button>

        <nav className="primary-nav" aria-label="Ana menü">
          {[
            ['Keşfet', '⌂'], ['Canlı', '●'], ['Kuponum', '▤'], ['Favoriler', '♡'], ['Sonuçlar', '◷']
          ].map(([label, icon]) => (
            <button
              key={label}
              className={tab === label ? 'active' : ''}
              onClick={() => setTab(label)}
            >
              <span className="nav-icon">{icon}</span>
              <span>{label}</span>
              {label === 'Canlı' && <b>12</b>}
            </button>
          ))}
        </nav>

        <div className="sport-menu">
          <p>SPORLAR</p>
          {sports.map((sport) => (
            <button
              key={sport.name}
              className={selectedSport === sport.name ? 'active' : ''}
              onClick={() => setSelectedSport(sport.name)}
            >
              <span>{sport.icon}</span>
              <span>{sport.name}</span>
              <small>{sport.count}</small>
            </button>
          ))}
        </div>

        <button className="profile-mini" onClick={() => setTab('Profil')}>
          <span className="avatar">AE</span>
          <span><b>Emre A.</b><small>VIP Üye</small></span>
          <span className="chevron">›</span>
        </button>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button className="mobile-brand" aria-label="Ana sayfa" onClick={() => setTab('Keşfet')}>
            <span className="brand-mark">G</span>
            <strong>GOAL<span>BET</span></strong>
          </button>
          <div className="search">
            <span>⌕</span>
            <input aria-label="Maç veya lig ara" placeholder="Takım, lig veya maç ara" />
            <kbd>⌘ K</kbd>
          </div>
          <div className="top-actions">
            <button className="icon-button" aria-label="Bildirimler">♢<span /></button>
            <button className="wallet">
              <span>Bakiye</span>
              <b>₺12.840,50</b>
              <em>+</em>
            </button>
          </div>
        </header>

        <div className="content">
          <section className="feed">
            <div className="feed-heading">
              <div>
                <p className="eyebrow">HAFTANIN ÖNE ÇIKANLARI</p>
                <h1>Günün maçları</h1>
              </div>
              <div className="segmented">
                <button className={view === 'all' ? 'active' : ''} onClick={() => setView('all')}>Tümü</button>
                <button className={view === 'live' ? 'active' : ''} onClick={() => setView('live')}>
                  <i /> Canlı
                </button>
              </div>
            </div>

            <div className="league-strip">
              {['Tümü', 'Premier League', 'La Liga', 'Serie A', 'Bundesliga'].map((league, index) => (
                <button className={index === 0 ? 'active' : ''} key={league}>
                  {league === 'Tümü' ? 'Tüm Ligler' : league}
                </button>
              ))}
            </div>

            <div className="match-list">
              {visibleMatches.map((match) => (
                <article className={match.live ? 'match-card live' : 'match-card'} key={match.id}>
                  <div className="match-meta">
                    <span className="league-dot" />
                    <span>{match.league}</span>
                    {match.live ? (
                      <><b className="live-dot" /> <strong>{match.live}</strong></>
                    ) : <time>{match.time}</time>}
                  </div>
                  <div className="match-body">
                    <div className="teams">
                      <div className="team">
                        <span className={`team-badge badge-${match.homeCode.toLowerCase()}`}>{match.homeCode}</span>
                        <b>{match.home}</b>
                      </div>
                      {match.scores ? <span className="score">{match.scores[0]}</span> : null}
                      <div className="team">
                        <span className={`team-badge badge-${match.awayCode.toLowerCase()}`}>{match.awayCode}</span>
                        <b>{match.away}</b>
                      </div>
                      {match.scores ? <span className="score">{match.scores[1]}</span> : null}
                    </div>
                    <div className="odds">
                      {[
                        ['1', match.odds[0]],
                        ['X', match.odds[1]],
                        ['2', match.odds[2]],
                      ].map(([label, odds]) => {
                        const market = label === '1' ? 'Maç Sonucu 1' : label === 'X' ? 'Maç Sonucu Beraberlik' : 'Maç Sonucu 2'
                        const id = `${match.id}-${label}`
                        const active = coupon.some((item) => item.id === id)
                        return (
                          <button
                            key={label}
                            className={active ? 'selected' : ''}
                            onClick={() => toggleSelection(match, market, Number(odds))}
                          >
                            <small>{label}</small>
                            <b>{Number(odds).toFixed(2)}</b>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <aside className="coupon">
            <div className="coupon-head">
              <div>
                <h2>Kuponum</h2>
                <span>{coupon.length} seçim</span>
              </div>
              {coupon.length > 0 && <button onClick={() => setCoupon([])}>Temizle</button>}
            </div>

            {coupon.length === 0 ? (
              <div className="empty-coupon">
                <div className="ticket-icon">▤</div>
                <h3>Kuponun boş</h3>
                <p>Oranlara dokunarak kuponunu oluştur.</p>
              </div>
            ) : (
              <div className="coupon-items">
                {coupon.map((item) => (
                  <div className="coupon-item" key={item.id}>
                    <button aria-label="Seçimi kaldır" onClick={() => setCoupon((current) => current.filter((entry) => entry.id !== item.id))}>×</button>
                    <div>
                      <b>{item.teams}</b>
                      <span>{item.market}</span>
                    </div>
                    <strong>{item.odds.toFixed(2)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="coupon-footer">
              <div className="stake-row">
                <label htmlFor="stake">Bahis Tutarı</label>
                <div className="stake-input">
                  <button onClick={() => setStake((value) => Math.max(10, value - 10))}>−</button>
                  <input
                    id="stake"
                    type="number"
                    value={stake}
                    min="10"
                    onChange={(event) => setStake(Math.max(10, Number(event.target.value) || 10))}
                  />
                  <button onClick={() => setStake((value) => value + 10)}>+</button>
                </div>
              </div>
              <div className="quick-stakes">
                {[50, 100, 250, 500].map((amount) => (
                  <button className={stake === amount ? 'active' : ''} key={amount} onClick={() => setStake(amount)}>₺{amount}</button>
                ))}
              </div>
              <div className="summary">
                <span>Toplam Oran <b>{totalOdds.toFixed(2)}</b></span>
                <span>Olası Kazanç <strong>₺{(stake * totalOdds).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</strong></span>
              </div>
              <button className="place-bet" onClick={placeCoupon}>
                <span>Kuponu Kaydet</span>
                <b>₺{(stake * totalOdds).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</b>
              </button>
            </div>
          </aside>
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Mobil menü">
        {[
          ['Keşfet', '⌂'], ['Canlı', '●'], ['Kuponum', '▤'], ['Profil', '◯']
        ].map(([label, icon]) => (
          <button key={label} className={tab === label ? 'active' : ''} onClick={() => setTab(label)}>
            <span>{icon}</span>
            <small>{label}</small>
            {label === 'Kuponum' && coupon.length > 0 && <b>{coupon.length}</b>}
          </button>
        ))}
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

export default App
