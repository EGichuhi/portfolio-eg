import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Activity, Clock3, Globe2, MapPin, RefreshCw, ShieldCheck } from 'lucide-react'
import './DataExperience.css'

const WEATHER_REFRESH_INTERVAL_MS = 15 * 60 * 1000
const CURRENCY_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000
const CURRENCY_CODES = ['CAD', 'EUR', 'GBP', 'JPY'] as const
const DEFAULT_STATION = { name: 'Toronto, ON', latitude: 43.6532, longitude: -79.3832 }

type CurrencyCode = (typeof CURRENCY_CODES)[number]
type DataPoint = { label: string; value: number }
type RequestState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T; fetchedAt: number }

type WeatherData = {
  timezone: string
  timezoneAbbreviation: string
  current: {
    time: string
    temperature: number
    apparentTemperature: number | null
    humidity: number | null
    windSpeed: number | null
    weatherCode: number
  }
  hourly: DataPoint[]
}

type CurrencyData = {
  series: Record<CurrencyCode, DataPoint[]>
}

type Station = { name: string; latitude: number; longitude: number }

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`The data provider returned HTTP ${response.status}.`)
  return response.json()
}

function readPoints(times: unknown, values: unknown[], formatLabel: (value: string) => string): DataPoint[] {
  if (!Array.isArray(times)) return []
  return times.flatMap((time, index) => {
    const value = asNumber(values[index])
    return typeof time === 'string' && value !== null
      ? [{ label: formatLabel(time), value }]
      : []
  })
}

function parseWeather(payload: unknown): WeatherData {
  const root = asRecord(payload)
  const current = asRecord(root?.current)
  const hourly = asRecord(root?.hourly)
  const temperature = asNumber(current?.temperature_2m)
  const weatherCode = asNumber(current?.weather_code)
  const currentTime = asString(current?.time)
  const hourlyPoints = readPoints(hourly?.time, Array.isArray(hourly?.temperature_2m) ? hourly.temperature_2m : [], (time) => time.slice(11, 16))

  if (!current || temperature === null || weatherCode === null || !currentTime || !hourlyPoints.length) {
    throw new Error('The weather provider returned incomplete readings.')
  }

  return {
    timezone: asString(root?.timezone) ?? 'Local time',
    timezoneAbbreviation: asString(root?.timezone_abbreviation) ?? '',
    current: {
      time: currentTime,
      temperature,
      apparentTemperature: asNumber(current.apparent_temperature),
      humidity: asNumber(current.relative_humidity_2m),
      windSpeed: asNumber(current.wind_speed_10m),
      weatherCode,
    },
    hourly: hourlyPoints,
  }
}

function parseCurrencies(payload: unknown, startDate: string, endDate: string): CurrencyData {
  const root = asRecord(payload)
  const rates = asRecord(root?.rates)
  const series: Record<CurrencyCode, DataPoint[]> = { CAD: [], EUR: [], GBP: [], JPY: [] }

  if (!rates) throw new Error('The exchange-rate provider returned an unexpected response.')

  Object.entries(rates).sort(([first], [second]) => first.localeCompare(second)).forEach(([date, rawRates]) => {
    if (date < startDate || date > endDate) return
    const dailyRates = asRecord(rawRates)
    if (!dailyRates) return
    CURRENCY_CODES.forEach((code) => {
      const value = asNumber(dailyRates[code])
      if (value !== null) series[code].push({ label: date, value })
    })
  })

  if (!CURRENCY_CODES.some((code) => series[code].length)) {
    throw new Error('No exchange-rate observations were returned for this period.')
  }
  return { series }
}

function startOfRecentWindow(): string {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function stationParameters(station: Station): URLSearchParams {
  return new URLSearchParams({
    latitude: String(station.latitude),
    longitude: String(station.longitude),
    timezone: 'auto',
  })
}

async function loadWeatherData(station: Station, signal: AbortSignal): Promise<WeatherData> {
  const parameters = stationParameters(station)
  parameters.set('current', 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m')
  parameters.set('hourly', 'temperature_2m')
  parameters.set('forecast_days', '1')
  return parseWeather(await fetchJson(`https://api.open-meteo.com/v1/forecast?${parameters}`, signal))
}

async function loadCurrencyData(signal: AbortSignal): Promise<CurrencyData> {
  const startDate = startOfRecentWindow()
  const endDate = new Date().toISOString().slice(0, 10)
  const url = `https://api.frankfurter.dev/v1/${startDate}..${endDate}?base=USD&symbols=${CURRENCY_CODES.join(',')}`
  return parseCurrencies(await fetchJson(url, signal), startDate, endDate)
}

function useLiveResource<T>(
  loadData: (signal: AbortSignal) => Promise<T>,
  refreshInterval: number,
): [RequestState<T>, () => void] {
  const [state, setState] = useState<RequestState<T>>({ status: 'loading' })
  const [refreshVersion, setRefreshVersion] = useState(0)
  const refresh = useCallback(() => setRefreshVersion((version) => version + 1), [])

  useEffect(() => {
    let stopped = false
    let controller: AbortController | null = null
    const load = async () => {
      controller?.abort()
      const activeController = new AbortController()
      controller = activeController
      setState({ status: 'loading' })
      try {
        const data = await loadData(activeController.signal)
        if (!stopped) setState({ status: 'ready', data, fetchedAt: Date.now() })
      } catch (error) {
        if (stopped || activeController.signal.aborted) return
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'The live data could not be loaded.',
        })
      }
    }
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }

    void load()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, refreshInterval)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      stopped = true
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      controller?.abort()
    }
  }, [loadData, refreshInterval, refreshVersion])

  return [state, refresh]
}

function weatherDescription(code: number): string {
  const descriptions: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Drizzle',
    55: 'Dense drizzle',
    56: 'Freezing drizzle',
    57: 'Heavy freezing drizzle',
    61: 'Light rain',
    63: 'Rain',
    65: 'Heavy rain',
    66: 'Freezing rain',
    67: 'Heavy freezing rain',
    71: 'Light snow',
    73: 'Snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Light rain showers',
    81: 'Rain showers',
    82: 'Violent rain showers',
    85: 'Snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Thunderstorm with heavy hail',
  }
  return descriptions[code] ?? `Weather code ${code}`
}

function formatRate(value: number, code: CurrencyCode): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: code === 'JPY' ? 2 : 4,
    maximumFractionDigits: code === 'JPY' ? 2 : 4,
  }).format(value)
}

function formatDateLabel(value: string): string {
  const date = new Date(`${value}T12:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
}

function formatSourceTime(value: string, timezoneAbbreviation: string): string {
  return `${value.replace('T', ' ')}${timezoneAbbreviation ? ` ${timezoneAbbreviation}` : ''}`
}

function DataSource({
  href,
  name,
  updated,
}: {
  href: string
  name: string
  updated: string
}) {
  return (
    <p className="data-source">
      <a href={href} target="_blank" rel="noreferrer">{name}</a>
      <span>·</span>
      <time>{updated}</time>
    </p>
  )
}

function LoadingState() {
  return <div className="data-state" role="status"><span className="data-loader" />Fetching live data</div>
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="data-state data-state-error" role="alert">
      <p>{message}</p>
      <button type="button" className="data-retry" onClick={onRetry}>Try again</button>
    </div>
  )
}

function TrendChart({
  points,
  label,
  formatValue,
}: {
  points: DataPoint[]
  label: string
  formatValue: (value: number) => string
}) {
  const gradientId = `trend-${useId().replace(/:/g, '')}`
  const [rangeIndex, setRangeIndex] = useState(Math.max(points.length - 1, 0))
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)

  useEffect(() => {
    setRangeIndex(Math.max(points.length - 1, 0))
    setHoverIndex(null)
  }, [points])

  if (!points.length) return <p className="data-empty">No observations are available for this chart.</p>

  const values = points.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || Math.max(Math.abs(max) * 0.02, 1)
  const lower = min - spread * 0.14
  const upper = max + spread * 0.14
  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? 300 : 24 + index / (points.length - 1) * 552,
    y: 118 - ((point.value - lower) / (upper - lower)) * 92,
  }))
  const line = coordinates.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
  const area = `${line} L ${coordinates[coordinates.length - 1].x} 128 L ${coordinates[0].x} 128 Z`
  const selectedIndex = hoverIndex ?? Math.min(rangeIndex, points.length - 1)
  const selectedPoint = points[selectedIndex]
  const selectedCoordinate = coordinates[selectedIndex]

  return (
    <div className="trend-chart">
      <div className="trend-readout">
        <span>{selectedPoint.label}</span>
        <strong>{formatValue(selectedPoint.value)}</strong>
      </div>
      <svg
        className="trend-chart-svg"
        viewBox="0 0 600 145"
        aria-hidden="true"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          if (!bounds.width || points.length < 2) return
          const fraction = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
          setHoverIndex(Math.round(fraction * (points.length - 1)))
        }}
        onPointerLeave={() => setHoverIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#80d7aa" stopOpacity=".24" />
            <stop offset="100%" stopColor="#80d7aa" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className="trend-area" d={area} fill={`url(#${gradientId})`} />
        <path className="trend-gridline" d="M24 128 H576" />
        <path className="trend-line" d={line} />
        <path className="trend-crosshair" d={`M${selectedCoordinate.x} 16 V128`} />
        <circle className="trend-point" cx={selectedCoordinate.x} cy={selectedCoordinate.y} r="5" />
      </svg>
      <label className="chart-range-label">
        <span className="sr-only">Select a point on {label}</span>
        <input
          type="range"
          min="0"
          max={points.length - 1}
          value={selectedIndex}
          aria-label={`Select an observation on ${label}`}
          onChange={(event) => {
            setHoverIndex(null)
            setRangeIndex(Number(event.currentTarget.value))
          }}
        />
      </label>
      <div className="trend-endpoints"><span>{points[0].label}</span><span>{points[points.length - 1].label}</span></div>
    </div>
  )
}

function VisitorDataPanel() {
  const activityAtRef = useRef(Date.now())
  const visitRecordedRef = useRef(false)
  const [now, setNow] = useState(() => new Date())
  const [screen, setScreen] = useState(() => ({
    width: window.screen.width,
    height: window.screen.height,
    viewport: window.innerWidth,
  }))
  const [lastActivity, setLastActivity] = useState({ label: 'Reading', at: Date.now() })
  const [isVisible, setIsVisible] = useState(document.visibilityState === 'visible')
  const [activeSeconds, setActiveSeconds] = useState(0)
  const [scrollDepth, setScrollDepth] = useState(0)
  const [interactions, setInteractions] = useState(0)
  const [currentSection, setCurrentSection] = useState('Home')
  const [visitedSections, setVisitedSections] = useState<string[]>(['Home'])
  const [journeyDockActive, setJourneyDockActive] = useState(false)
  const [visitCount, setVisitCount] = useState(() => {
    try {
      const count = Number.parseInt(localStorage.getItem('portfolio-visit-count') || '0', 10)
      return Number.isFinite(count) ? count : 0
    } catch {
      return 0
    }
  })
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unavailable'
  const language = navigator.languages?.[0] || navigator.language || 'Unavailable'
  const device = screen.viewport < 768 ? 'Mobile' : screen.viewport < 1100 ? 'Tablet' : 'Desktop'
  const idle = now.getTime() - lastActivity.at > 30_000
  const elapsedSeconds = Math.floor((now.getTime() - (window.performance.timeOrigin || Date.now())) / 1000)

  useEffect(() => {
    if (visitRecordedRef.current) return
    visitRecordedRef.current = true
    try {
      const nextCount = visitCount + 1
      localStorage.setItem('portfolio-visit-count', String(nextCount))
      setVisitCount(nextCount)
    } catch {
      // The panel remains fully functional when browser storage is unavailable.
    }
  }, [])

  useEffect(() => {
    const observeSnapshot = () => {
      const about = document.getElementById('about')?.getBoundingClientRect()
      const dataExperience = document.getElementById('data-experience')?.getBoundingClientRect()
      const contact = document.getElementById('contact')?.getBoundingClientRect()
      const isAfterAbout = Boolean(about && about.top < window.innerHeight * 0.55)
      const isInDataExperience = Boolean(
        dataExperience &&
        dataExperience.top < window.innerHeight * 0.55 &&
        dataExperience.bottom > window.innerHeight * 0.55,
      )
      const isInContact = Boolean(contact && contact.top < window.innerHeight * 0.55)
      setJourneyDockActive(isAfterAbout && !isInDataExperience && !isInContact)
    }
    const timer = window.setInterval(() => {
      const timestamp = Date.now()
      setNow(new Date(timestamp))
      if (document.visibilityState === 'visible' && timestamp - activityAtRef.current <= 30_000) {
        setActiveSeconds((seconds) => seconds + 1)
      }
    }, 1000)
    const updateScreen = () => setScreen({
      width: window.screen.width,
      height: window.screen.height,
      viewport: window.innerWidth,
    })
    let lastRecordedAt = 0
    const recordActivity = (event: Event) => {
      const timestamp = Date.now()
      if (timestamp - lastRecordedAt < 800) return
      lastRecordedAt = timestamp
      activityAtRef.current = timestamp
      const labels: Record<string, string> = {
        pointerdown: 'Click or tap',
        keydown: 'Keyboard',
        scroll: 'Scrolling',
      }
      setLastActivity({ label: labels[event.type] ?? 'Reading', at: timestamp })
      if (event.type === 'pointerdown' || event.type === 'keydown') {
        setInteractions((count) => count + 1)
      }
    }
    const sectionNames: Record<string, string> = {
      home: 'Home',
      about: 'About',
      experience: 'Experience',
      education: 'Education',
      projects: 'Projects',
      skills: 'Skills',
      'data-experience': 'Data Experience',
      contact: 'Contact',
    }
    const updateJourney = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const depth = scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 100
      setScrollDepth(Math.round(depth))
      observeSnapshot()

      let nearest = 'home'
      let nearestDistance = Number.POSITIVE_INFINITY
      Object.keys(sectionNames).forEach((id) => {
        const element = document.getElementById(id)
        if (!element) return
        const distance = Math.abs(element.getBoundingClientRect().top - window.innerHeight * 0.28)
        if (distance < nearestDistance) {
          nearestDistance = distance
          nearest = id
        }
      })
      const name = sectionNames[nearest]
      setCurrentSection(name)
      setVisitedSections((sections) => sections.includes(name) ? sections : [...sections, name])
    }
    const updateVisibility = () => {
      setIsVisible(document.visibilityState === 'visible')
      if (document.visibilityState === 'visible') updateJourney()
    }

    window.addEventListener('resize', updateScreen)
    window.addEventListener('scroll', updateJourney, { passive: true })
    document.addEventListener('pointerdown', recordActivity, { passive: true })
    document.addEventListener('keydown', recordActivity)
    document.addEventListener('scroll', recordActivity, { passive: true })
    document.addEventListener('visibilitychange', updateVisibility)
    updateJourney()
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', updateScreen)
      window.removeEventListener('scroll', updateJourney)
      document.removeEventListener('pointerdown', recordActivity)
      document.removeEventListener('keydown', recordActivity)
      document.removeEventListener('scroll', recordActivity)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [])

  const timeSpent = elapsedSeconds < 60
    ? `${elapsedSeconds}s`
    : `${Math.floor(elapsedSeconds / 60)}m ${elapsedSeconds % 60}s`
  const activity = !isVisible ? 'Tab in background' : idle ? 'Idle' : lastActivity.label
  const activeTime = activeSeconds < 60
    ? `${activeSeconds}s`
    : `${Math.floor(activeSeconds / 60)}m ${activeSeconds % 60}s`
  const journeySteps = [
    ['Home', '01'],
    ['About', '02'],
    ['Experience', '03'],
    ['Education', '04'],
    ['Projects', '05'],
    ['Skills', '06'],
    ['Data Experience', '07'],
    ['Contact', '08'],
  ] as const

  return (
    <section className="visitor-data-panel" aria-labelledby="visitor-data-title">
      <div className="visitor-panel-heading">
        <div>
          <p className="data-eyebrow"><span className="data-live-dot" /> YOUR VISIT, IN DATA</p>
          <h3 id="visitor-data-title">A live snapshot of <em>this session.</em></h3>
        </div>
        <p className="privacy-note"><ShieldCheck size={15} /> Private to this browser. Nothing here is sent to analytics.</p>
      </div>
      <div className="visitor-metrics">
        <article className="visitor-metric">
          <span className="visitor-metric-icon"><Clock3 size={15} /></span>
          <span className="visitor-metric-label">YOUR LOCAL TIME</span>
          <strong>{new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now)}</strong>
          <small>{timeZone}</small>
        </article>
        <article className="visitor-metric">
          <span className="visitor-metric-icon"><Activity size={15} /></span>
          <span className="visitor-metric-label">ACTIVE ENGAGEMENT</span>
          <strong>{activeTime}</strong>
          <small>{interactions} interactions · {activity}</small>
        </article>
        <article className="visitor-metric">
          <span className="visitor-metric-icon"><Activity size={15} /></span>
          <span className="visitor-metric-label">SCROLL DEPTH</span>
          <strong>{scrollDepth}%</strong>
          <small>{scrollDepth >= 90 ? 'Nearly complete journey' : 'Exploring the portfolio'}</small>
        </article>
        <article className="visitor-metric">
          <span className="visitor-metric-icon"><Clock3 size={15} /></span>
          <span className="visitor-metric-label">TIME ON PORTFOLIO</span>
          <strong>{timeSpent}</strong>
          <small>Since this page opened</small>
        </article>
        <article className="visitor-metric">
          <span className="visitor-metric-icon"><Globe2 size={15} /></span>
          <span className="visitor-metric-label">YOUR JOURNEY</span>
          <strong>{currentSection}</strong>
          <small>{visitedSections.length} sections reached</small>
        </article>
        <article className="visitor-metric visitor-activity">
          <span className="visitor-metric-icon"><Activity size={15} /></span>
          <span className="visitor-metric-label">LOCAL VISITS</span>
          <strong><span className={`activity-indicator ${!isVisible || idle ? 'activity-idle' : ''}`} />{visitCount === 1 ? 'First visit' : `Visit ${visitCount}`}</strong>
          <small>{device} · {screen.width} × {screen.height}px</small>
        </article>
      </div>
      <div className="journey-visual" aria-label={`Portfolio journey: ${scrollDepth}% explored`}>
        <div className="journey-heading">
          <div>
            <span>LIVE EXPLORATION MAP</span>
            <strong>{visitedSections.length} / {journeySteps.length} sections reached</strong>
          </div>
          <p>{scrollDepth}% explored</p>
        </div>
        <div className="journey-track">
          <div className="journey-progress" style={{ width: `${scrollDepth}%` }} />
          {journeySteps.map(([name, number]) => {
            const reached = visitedSections.includes(name)
            const current = currentSection === name
            return (
              <div className={`journey-step ${reached ? 'is-reached' : ''} ${current ? 'is-current' : ''}`} key={name}>
                <span>{number}</span>
                <strong>{name}</strong>
              </div>
            )
          })}
        </div>
      </div>
      {journeyDockActive && (
        <aside className="journey-dock" aria-label="Live portfolio journey">
          <span className="journey-dock-dot" />
          <div>
            <small>YOUR JOURNEY</small>
            <strong>{currentSection}</strong>
          </div>
          <div className="journey-dock-count">
            <strong>{visitedSections.length}/{journeySteps.length}</strong>
            <small>sections</small>
          </div>
          <div className="journey-dock-depth">
            <span style={{ width: `${scrollDepth}%` }} />
          </div>
        </aside>
      )}
    </section>
  )
}

function WeatherCard({
  state,
  station,
  onRetry,
}: {
  state: RequestState<WeatherData>
  station: string
  onRetry: () => void
}) {
  return (
    <article className="pulse-card weather-card">
      <div className="pulse-card-heading">
        <div><p className="data-eyebrow">01 / ATMOSPHERE</p><h4>{station}</h4></div>
        <span className="pulse-card-code">WEATHER</span>
      </div>
      {state.status === 'loading' && <LoadingState />}
      {state.status === 'error' && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === 'ready' && (
        <>
          <div className="weather-reading">
            <strong>{state.data.current.temperature.toFixed(1)}<span>°C</span></strong>
            <div>
              <span>{weatherDescription(state.data.current.weatherCode)}</span>
              <small>Feels like {state.data.current.apparentTemperature === null ? '—' : `${state.data.current.apparentTemperature.toFixed(1)}°C`}</small>
            </div>
          </div>
          <div className="weather-facts">
            <span>Humidity <strong>{state.data.current.humidity === null ? '—' : `${state.data.current.humidity}%`}</strong></span>
            <span>Wind <strong>{state.data.current.windSpeed === null ? '—' : `${state.data.current.windSpeed.toFixed(0)} km/h`}</strong></span>
          </div>
          <TrendChart
            points={state.data.hourly}
            label="hourly temperature"
            formatValue={(value) => `${value.toFixed(1)}°C`}
          />
          <DataSource
            href="https://open-meteo.com/"
            name="Open-Meteo"
            updated={`Data ${formatSourceTime(state.data.current.time, state.data.timezoneAbbreviation)}`}
          />
        </>
      )}
    </article>
  )
}

function CurrencyCard({
  state,
  selected,
  onSelect,
  onRetry,
}: {
  state: RequestState<CurrencyData>
  selected: CurrencyCode
  onSelect: (code: CurrencyCode) => void
  onRetry: () => void
}) {
  const selectedSeries = state.status === 'ready' ? state.data.series[selected] : []
  const latestDate = selectedSeries[selectedSeries.length - 1]?.label

  return (
    <article className="pulse-card currency-card">
      <div className="pulse-card-heading">
        <div><p className="data-eyebrow">03 / EXCHANGE RATES</p><h4>One dollar, <em>in motion.</em></h4></div>
        <span className="pulse-card-code">USD BASE</span>
      </div>
      {state.status === 'loading' && <LoadingState />}
      {state.status === 'error' && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === 'ready' && (
        <>
          <div className="currency-tickers" aria-label="Latest US dollar reference rates">
            {CURRENCY_CODES.map((code) => {
              const series = state.data.series[code]
              const latest = series[series.length - 1]
              return (
                <button
                  type="button"
                  className={`currency-ticker ${selected === code ? 'is-selected' : ''}`}
                  key={code}
                  aria-pressed={selected === code}
                  onClick={() => onSelect(code)}
                >
                  <span>USD / {code}</span>
                  <strong>{latest ? formatRate(latest.value, code) : '—'}</strong>
                </button>
              )
            })}
          </div>
          <TrendChart
            points={selectedSeries.map((point) => ({ ...point, label: formatDateLabel(point.label) }))}
            label={`USD to ${selected} reference rate over the last 30 days`}
            formatValue={(value) => `${formatRate(value, selected)} ${selected}`}
          />
          <DataSource
            href="https://frankfurter.dev/"
            name="Frankfurter · ECB reference data"
            updated={latestDate ? `Latest observation ${latestDate}` : 'No observation available'}
          />
        </>
      )}
      <p className="currency-disclaimer">Reference rates are informational, not transaction quotes.</p>
    </article>
  )
}

function DailyInsight({
  state,
  selected,
  onRetry,
}: {
  state: RequestState<CurrencyData>
  selected: CurrencyCode
  onRetry: () => void
}) {
  if (state.status === 'loading') {
    return (
      <section className="daily-insight" aria-labelledby="daily-insight-title">
        <div className="insight-copy">
          <p className="data-eyebrow">DAILY DATA INSIGHT</p>
          <h3 id="daily-insight-title">The observation is taking shape.</h3>
          <LoadingState />
        </div>
      </section>
    )
  }
  if (state.status === 'error') {
    return (
      <section className="daily-insight" aria-labelledby="daily-insight-title">
        <div className="insight-copy">
          <p className="data-eyebrow">DAILY DATA INSIGHT</p>
          <h3 id="daily-insight-title">The rates are temporarily unavailable.</h3>
          <ErrorState message={state.message} onRetry={onRetry} />
        </div>
      </section>
    )
  }

  const observations = state.data.series[selected]
  if (observations.length < 2) {
    return (
      <section className="daily-insight" aria-labelledby="daily-insight-title">
        <div className="insight-copy">
          <p className="data-eyebrow">DAILY DATA INSIGHT</p>
          <h3 id="daily-insight-title">Waiting for enough observations.</h3>
          <p className="data-empty">At least two dated exchange-rate observations are needed to calculate a comparison.</p>
        </div>
      </section>
    )
  }

  const first = observations[0]
  const latest = observations[observations.length - 1]
  const percentChange = ((latest.value - first.value) / first.value) * 100
  const absoluteChange = Math.abs(percentChange)
  const direction = percentChange > 0.005 ? 'rose' : percentChange < -0.005 ? 'fell' : 'was broadly unchanged'
  const changeLabel = percentChange > 0.005 ? 'increase' : percentChange < -0.005 ? 'decrease' : 'change'
  const movementWidth = percentChange === 0 ? 0 : Math.max(3, Math.min(50, absoluteChange / 4 * 50))
  const movementStyle = {
    left: percentChange >= 0 ? '50%' : `calc(50% - ${movementWidth}%)`,
    width: `${movementWidth}%`,
  }

  return (
    <section className="daily-insight" aria-labelledby="daily-insight-title">
      <div className="insight-copy">
        <p className="data-eyebrow"><span className="insight-star">✳</span> DAILY DATA INSIGHT / GENERATED FROM LIVE RATES</p>
        <h3 id="daily-insight-title">A small shift in the dollar.<br /><em>A measurable difference.</em></h3>
        <p className="insight-explanation">
          Across {observations.length} observed trading days, USD/{selected} {direction} by {absoluteChange.toFixed(2)}%.
          {' '}For $100 USD, that is {formatRate(first.value * 100, selected)} {selected} at the start versus {formatRate(latest.value * 100, selected)} {selected} at the latest observation.
        </p>
        <p className="insight-source">Calculated from Frankfurter daily reference rates · {formatDateLabel(first.label)} to {formatDateLabel(latest.label)}.</p>
      </div>
      <div className="insight-visual" role="img" aria-label={`USD to ${selected} ${changeLabel} of ${absoluteChange.toFixed(2)} percent`}>
        <div className="insight-stat">
          <span>USD / {selected} · 30 DAY MOVE</span>
          <strong className={percentChange >= 0 ? 'positive-change' : 'negative-change'}>
            {percentChange > 0 ? '+' : ''}{percentChange.toFixed(2)}%
          </strong>
        </div>
        <div className="delta-chart" aria-hidden="true">
          <span className="delta-center" />
          <span className={`delta-movement ${percentChange < 0 ? 'delta-negative' : ''}`} style={movementStyle} />
        </div>
        <div className="delta-labels"><span>−4%</span><span>NO CHANGE</span><span>+4%</span></div>
        <div className="insight-values">
          <span><small>30-DAY START</small><strong>{formatRate(first.value, selected)} {selected}</strong></span>
          <span><small>LATEST</small><strong>{formatRate(latest.value, selected)} {selected}</strong></span>
        </div>
        <p className="insight-scale">Scale capped at ±4% · observed daily values</p>
      </div>
    </section>
  )
}

function VisitorDataExperience() {
  const [station, setStation] = useState<Station>(DEFAULT_STATION)
  const [locationMessage, setLocationMessage] = useState('')
  const [locationPending, setLocationPending] = useState(false)
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>('CAD')
  const loadWeather = useCallback((signal: AbortSignal) => loadWeatherData(station, signal), [station])
  const [weather, refreshWeather] = useLiveResource(loadWeather, WEATHER_REFRESH_INTERVAL_MS)
  const [currencies, refreshCurrencies] = useLiveResource(loadCurrencyData, CURRENCY_REFRESH_INTERVAL_MS)

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage(`Location is not available in this browser. The ${station.name} station remains selected.`)
      return
    }
    setLocationPending(true)
    setLocationMessage('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setStation({
          name: 'Nearby station',
          latitude: Math.round(coords.latitude * 100) / 100,
          longitude: Math.round(coords.longitude * 100) / 100,
        })
        setLocationPending(false)
        setLocationMessage('Approximate coordinates were sent to Open-Meteo for weather lookups only. This site does not store them.')
      },
      (error) => {
        setLocationPending(false)
        const message = error.code === error.PERMISSION_DENIED
          ? `Location permission was not granted. The ${station.name} station remains selected.`
          : error.code === error.TIMEOUT
            ? `The location request timed out. The ${station.name} station remains selected.`
            : `Your location could not be determined. The ${station.name} station remains selected.`
        setLocationMessage(message)
      },
      { enableHighAccuracy: false, maximumAge: 10 * 60 * 1000, timeout: 10_000 },
    )
  }

  const refreshAll = () => {
    refreshWeather()
    refreshCurrencies()
  }
  const isRefreshing = weather.status === 'loading' || currencies.status === 'loading'

  return (
    <section className="data-experience" id="data-experience" aria-labelledby="data-experience-title">
      <div className="data-experience-inner">
        <div className="data-experience-topline"><span>06 / PORTFOLIO INSTRUMENT</span><span>CLIENT-SIDE / LIVE API FEEDS</span></div>
        <div className="data-experience-heading">
          <div>
            <p className="data-eyebrow"><span className="data-live-dot" /> A FIELD GUIDE TO SIGNAL</p>
            <h2 id="data-experience-title">THE DATA <em>EXPERIENCE</em></h2>
          </div>
          <p>One visit. A few live signals. A closer look at how data becomes a useful point of view.</p>
        </div>

        <VisitorDataPanel />

        <section className="global-pulse" aria-labelledby="global-pulse-title">
          <div className="global-pulse-heading">
            <div>
              <p className="data-eyebrow">GLOBAL DATA PULSE / 03 FEEDS</p>
              <h3 id="global-pulse-title">The world, <em>in motion.</em></h3>
              <p>Live public feeds. Weather refreshes every 15 min and exchange rates every 6 hours while this tab is open.</p>
            </div>
            <button type="button" className="pulse-refresh" onClick={refreshAll} disabled={isRefreshing}>
              <RefreshCw size={14} className={isRefreshing ? 'refresh-spinning' : ''} />
              {isRefreshing ? 'Updating feeds' : 'Refresh data'}
            </button>
          </div>
          <div className="pulse-grid">
            <WeatherCard state={weather} station={station.name} onRetry={refreshWeather} />
            <CurrencyCard
              state={currencies}
              selected={selectedCurrency}
              onSelect={setSelectedCurrency}
              onRetry={refreshCurrencies}
            />
          </div>
          <div className="location-tools">
            <button type="button" className="location-button" onClick={requestLocation} disabled={locationPending}>
              <MapPin size={14} />
              {locationPending ? 'Waiting for permission…' : station.name === DEFAULT_STATION.name ? 'Use my location' : 'Update my location'}
            </button>
            <span>Opt in to share rounded coordinates with Open-Meteo for weather; this site does not store them.</span>
            {locationMessage && <p role="status">{locationMessage}</p>}
          </div>
          <p className="pulse-privacy"><Globe2 size={13} /> Weather defaults to Toronto. No location is requested unless you opt in.</p>

          <DailyInsight state={currencies} selected={selectedCurrency} onRetry={refreshCurrencies} />
        </section>
      </div>
    </section>
  )
}

export default VisitorDataExperience
