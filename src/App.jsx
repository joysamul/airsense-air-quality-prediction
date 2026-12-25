import { lazy, Suspense, useEffect, useState } from 'react'
import { motion } from 'motion/react'
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  ChartNoAxesCombined,
  Check,
  CircleHelp,
  CloudSun,
  Download,
  ExternalLink,
  Gauge,
  HeartPulse,
  LocateFixed,
  MapPinned,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Wind,
  X,
} from 'lucide-react'
import { apiGet } from './api'
import DeferredChart from './components/DeferredChart'
import { Button, Eyebrow, Panel, StatusTag } from './components/ui'
import './App.css'

const MapView = lazy(() => import('./components/MapView'))

const navigation = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'map', label: 'Pollution map', icon: MapPinned },
  { id: 'analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { id: 'health', label: 'Health planner', icon: HeartPulse },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'about', label: 'About', icon: BookOpen },
]

const activities = ['Morning walk', 'Running', 'Cycling', 'Outdoor sports', 'Traveling', 'Gardening']
const sensitivities = ['No added sensitivity', 'Asthma or respiratory sensitivity', 'Heart or lung condition', 'Older adult', 'Child']
const compareColors = ['#328261', '#d59640', '#66869a', '#b56550', '#8671a3', '#809248']

function categoryFor(aqi) {
  if (aqi == null) return 'Unavailable'
  if (aqi <= 50) return 'Good'
  if (aqi <= 100) return 'Satisfactory'
  if (aqi <= 200) return 'Moderate'
  if (aqi <= 300) return 'Poor'
  if (aqi <= 400) return 'Very Poor'
  return 'Severe'
}

function categoryTone(aqi) {
  if (aqi == null) return 'neutral'
  if (aqi <= 50) return 'good'
  if (aqi <= 100) return 'fair'
  if (aqi <= 200) return 'moderate'
  if (aqi <= 300) return 'poor'
  if (aqi <= 400) return 'very-poor'
  return 'severe'
}

function formatDate(value, options = {}) {
  if (!value) return 'No reading'
  const date = new Date(value)
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: options.year ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(date)
}

function createTrendData(history, forecast) {
  const observations = history?.records ?? []
  const rows = observations.filter((row) => row.AQI != null).map((row) => ({
    date: formatDate(row.Date),
    actual: Number(row.AQI),
    estimate: null,
  }))
  if (!rows.length) return []
  const predictions = forecast?.predictions ?? []
  rows[rows.length - 1].estimate = rows[rows.length - 1].actual
  for (const point of predictions) {
    rows.push({
      date: formatDate(point.date),
      actual: null,
      estimate: point.aqi,
      lower: point.lower,
      upper: point.upper,
    })
  }
  return rows
}

function makeAdvice(aqi, sensitivity, activity) {
  if (aqi == null) return 'There is not enough historical AQI data to make a recommendation for this city.'
  if (aqi > 200) return `The historical model outlook is elevated. Consider moving ${activity.toLowerCase()} indoors or postponing it; this is not a time-specific safety forecast.`
  if (aqi > 100 && sensitivity !== sensitivities[0]) return `With your selected sensitivity, consider reducing strenuous ${activity.toLowerCase()} and watch for symptoms. The dataset does not include hourly conditions.`
  if (aqi > 100) return `Consider reducing prolonged or strenuous ${activity.toLowerCase()}. No hourly low-pollution window can be verified from these daily records.`
  return `The model outlook is lower for the selected days. Check current local conditions before ${activity.toLowerCase()}, especially if you have symptoms.`
}

function App() {
  const [activeView, setActiveView] = useState('overview')
  const [cities, setCities] = useState([])
  const [serviceStatus, setServiceStatus] = useState(null)
  const [city, setCity] = useState('Kolkata')
  const [citySearch, setCitySearch] = useState('')
  const [citySearchOpen, setCitySearchOpen] = useState(false)
  const [activeCityIndex, setActiveCityIndex] = useState(-1)
  const [horizon, setHorizon] = useState(3)
  const [history, setHistory] = useState(null)
  const [forecast, setForecast] = useState(null)
  const [compareCities, setCompareCities] = useState(['Kolkata', 'Delhi', 'Mumbai'])
  const [comparison, setComparison] = useState([])
  const [hourly, setHourly] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadedDetailKey, setLoadedDetailKey] = useState('')
  const [hourlyLoading, setHourlyLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [activity, setActivity] = useState(activities[0])
  const [sensitivity, setSensitivity] = useState(sensitivities[0])
  const [threshold, setThreshold] = useState(() => Number(localStorage.getItem('cleanair-alert-threshold') ?? 150))
  const [theme, setTheme] = useState(() => localStorage.getItem('cleanair-theme') ?? 'light')

  useEffect(() => {
    let active = true
    Promise.all([apiGet('/api/health'), apiGet('/api/cities')])
      .then(([status, cityRows]) => {
        if (!active) return
        setServiceStatus(status)
        setCities(cityRows)
        setCity((current) => cityRows.some((item) => item.city === current) ? current : cityRows[0]?.city ?? '')
      })
      .catch((cause) => {
        if (active) setError(`Could not connect to the data API. ${cause.message}`)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!city || !cities.length) return undefined
    let active = true
    Promise.all([
      apiGet(`/api/cities/${encodeURIComponent(city)}/history?days=90`),
      apiGet(`/api/forecast/${encodeURIComponent(city)}?horizon=${horizon}`),
    ])
      .then(([historyResult, forecastResult]) => {
        if (!active) return
        setHistory(historyResult)
        setForecast(forecastResult)
        setHourly([])
        setLoadedDetailKey(`${city}:${horizon}`)
      })
      .catch((cause) => { if (active) setError(cause.message) })
    return () => { active = false }
  }, [city, horizon, cities.length])

  useEffect(() => {
    if (compareCities.length < 2) return undefined
    let active = true
    const query = encodeURIComponent(compareCities.join(','))
    apiGet(`/api/compare?cities=${query}`)
      .then((rows) => { if (active) setComparison(rows) })
      .catch((cause) => { if (active) setError(cause.message) })
    return () => { active = false }
  }, [compareCities])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('cleanair-theme', theme)
  }, [theme])

  const selected = cities.find((item) => item.city === city)
  const detailKey = `${city}:${horizon}`
  const isCurrentDetail = loadedDetailKey === detailKey
  const isCurrentCityHistory = loadedDetailKey.startsWith(`${city}:`)
  const currentForecast = isCurrentDetail ? forecast : null
  const currentHistory = isCurrentCityHistory ? history : null
  const forecastValues = currentForecast?.predictions ?? []
  const detailLoading = !isCurrentDetail
  const trendData = createTrendData(currentHistory, currentForecast)
  const cityMatches = cities
    .filter((item) => item.city.toLowerCase().includes(citySearch.trim().toLowerCase()))
    .slice(0, 8)
  const alertCrossing = forecastValues.find((item) => item.aqi >= threshold)
  const topPollutants = [
    { key: 'PM2.5', label: 'Fine particles', unit: 'µg/m³', color: 'var(--pollutant-pm)' },
    { key: 'PM10', label: 'Coarse particles', unit: 'µg/m³', color: 'var(--pollutant-pm10)' },
    { key: 'NO2', label: 'Nitrogen dioxide', unit: 'µg/m³', color: 'var(--pollutant-no2)' },
    { key: 'CO', label: 'Carbon monoxide', unit: 'mg/m³', color: 'var(--pollutant-co)' },
    { key: 'SO2', label: 'Sulphur dioxide', unit: 'µg/m³', color: 'var(--pollutant-so2)' },
    { key: 'O3', label: 'Ozone', unit: 'µg/m³', color: 'var(--pollutant-o3)' },
  ]

  function chooseCity(nextCity) {
    if (!cities.some((item) => item.city.toLowerCase() === nextCity.toLowerCase())) return
    const match = cities.find((item) => item.city.toLowerCase() === nextCity.toLowerCase())
    setCity(match.city)
    setCitySearch('')
    setCitySearchOpen(false)
    setActiveCityIndex(-1)
  }

  function locateNearestCity() {
    if (!navigator.geolocation) {
      setNotice('Location detection is not supported by this browser.')
      return
    }
    setNotice('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nearest = cities.reduce((best, item) => {
          if (item.latitude == null || item.longitude == null) return best
          const distance = Math.hypot(item.latitude - coords.latitude, item.longitude - coords.longitude)
          return !best || distance < best.distance ? { city: item.city, distance } : best
        }, null)
        if (nearest) {
          chooseCity(nearest.city)
          setNotice(`Showing the nearest city in the historical dataset: ${nearest.city}.`)
        }
      },
      () => setNotice('Location permission was not available. Choose a city from the search instead.'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    )
  }

  function toggleCompare(name) {
    setCompareCities((current) => {
      if (current.includes(name)) return current.length > 2 ? current.filter((value) => value !== name) : current
      return current.length < 6 ? [...current, name] : current
    })
  }

  async function loadHourly() {
    setHourlyLoading(true)
    setNotice('The hourly archive is large; loading its historical slice can take a moment.')
    try {
      const result = await apiGet(`/api/cities/${encodeURIComponent(city)}/hourly?limit=24`)
      setHourly(result.records)
      setNotice(`Loaded ${result.records.length} historical hourly observations for ${city}.`)
    } catch (cause) {
      setNotice(cause.message)
    } finally {
      setHourlyLoading(false)
    }
  }

  function saveThreshold() {
    localStorage.setItem('cleanair-alert-threshold', String(threshold))
    setNotice(alertCrossing
      ? `Historical model estimate reaches your AQI threshold on ${formatDate(alertCrossing.date)}. This is not a live alert.`
      : 'Threshold saved on this device. No forecast estimate currently crosses it.')
  }

  async function enableNotifications() {
    if (!('Notification' in window)) {
      setNotice('Browser notifications are not supported here.')
      return
    }
    const permission = await Notification.requestPermission()
    setNotice(permission === 'granted'
      ? 'Browser permission is on. This prototype does not run background or live notifications.'
      : 'Notification permission was not granted.')
  }

  function downloadReport() {
    const report = {
      generatedAt: new Date().toISOString(),
      mode: 'historical_dataset_model',
      city: selected,
      forecast,
      historicalReadings: history?.records ?? [],
    }
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `cleanair-${city.toLowerCase()}-report.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  const title = navigation.find((item) => item.id === activeView)?.label ?? 'Overview'

  return (
    <div className={`app-shell theme-${theme}`} style={{ '--city-tone': `var(--tone-${categoryTone(selected?.aqi)})` }}>
      <aside className="sidebar">
        <a className="brand" href="#overview" onClick={() => setActiveView('overview')} aria-label="Clearair overview">
          <span className="brand-mark"><Wind size={17} /></span>
          <span>airsense<span className="brand-period">.</span></span>
        </a>
        <p className="side-caption">INDIA AIR OBSERVATORY</p>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }, index) => (
            <button key={id} type="button" className={`nav-link ${activeView === id ? 'active' : ''}`} onClick={() => setActiveView(id)}>
              <span className="nav-index">0{index + 1}</span><Icon size={16} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="data-mode"><span className="status-dot" /> HISTORICAL MODE</div>
          <p>India · {serviceStatus?.first_observation?.slice(0, 4) ?? '2015'}–{serviceStatus?.last_observation?.slice(0, 4) ?? '2020'}<br />Daily city observations</p>
          <div className="integration-list">
            <span><i className="integration-off" /> OpenAQ live</span>
            <span><i className="integration-off" /> Weather</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">AIR QUALITY <span>/</span> {title.toUpperCase()}</div>
          <div className="topbar-actions">
            <div className="city-search-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                aria-label="Search cities"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={citySearchOpen}
                aria-controls="city-suggestions"
                aria-activedescendant={citySearchOpen && cityMatches[activeCityIndex] ? `city-option-${cityMatches[activeCityIndex].city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined}
                value={citySearchOpen ? citySearch : city}
                onChange={(event) => {
                  setCitySearch(event.target.value)
                  setActiveCityIndex(-1)
                  setCitySearchOpen(true)
                }}
                onFocus={() => { setCitySearch(''); setActiveCityIndex(-1); setCitySearchOpen(true) }}
                onBlur={() => { setCitySearchOpen(false); setCitySearch('') }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' && cityMatches.length) {
                    event.preventDefault()
                    setActiveCityIndex((index) => Math.min(index + 1, cityMatches.length - 1))
                  }
                  if (event.key === 'ArrowUp' && cityMatches.length) {
                    event.preventDefault()
                    setActiveCityIndex((index) => index <= 0 ? cityMatches.length - 1 : index - 1)
                  }
                  if (event.key === 'Enter' && (cityMatches[activeCityIndex] ?? cityMatches[0])) {
                    event.preventDefault()
                    chooseCity((cityMatches[activeCityIndex] ?? cityMatches[0]).city)
                  }
                  if (event.key === 'Escape') {
                    setCitySearchOpen(false)
                    setCitySearch('')
                    setActiveCityIndex(-1)
                  }
                }}
                placeholder="Search a city"
                disabled={!cities.length}
              />
              {citySearchOpen && citySearch && (
                <button className="city-search-clear" type="button" aria-label="Clear city search" onMouseDown={(event) => event.preventDefault()} onClick={() => { setCitySearch(''); setActiveCityIndex(-1) }}>
                  <X size={13} />
                </button>
              )}
              {citySearchOpen && (
                <div className="city-suggestions" id="city-suggestions" role="listbox" aria-label="Matching cities">
                  {cityMatches.length ? cityMatches.map((item, index) => (
                    <button
                      id={`city-option-${item.city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                      className={`city-suggestion ${activeCityIndex === index ? 'active' : ''}`}
                      key={item.city}
                      type="button"
                      role="option"
                      aria-selected={activeCityIndex === index}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActiveCityIndex(index)}
                      onClick={() => chooseCity(item.city)}
                    >
                      <span>{item.city}</span>
                      <small>{item.aqi == null ? 'No AQI' : `AQI ${Math.round(item.aqi)} · ${item.category}`}</small>
                    </button>
                  )) : <p className="city-no-results">No matching city in the uploaded dataset.</p>}
                </div>
              )}
            </div>
            <Button variant="ghost" icon={LocateFixed} className="icon-button location-button" title="Use my location to find the nearest city with historical data" aria-label="Use my location" onClick={locateNearestCity} />
            <Button variant="ghost" icon={theme === 'light' ? Moon : Sun} className="icon-button theme-button" title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
          </div>
        </header>

        <div className="page-content">
          {error && <div className="error-banner" role="alert"><AlertTriangle size={17} /> {error}</div>}
          {notice && <div className="notice-banner" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
          {loading && <div className="loading-state"><span className="loading-ring" /> Connecting to the historical air-quality API…</div>}
          {!loading && !error && (
            <>
              <div className="page-heading">
                <div>
                  <Eyebrow>INDIA AIR OBSERVATORY <StatusTag tone="history">HISTORICAL DATA</StatusTag></Eyebrow>
                  <h1>{activeView === 'overview' ? 'Air, in perspective.' : title}</h1>
                  <p>{activeView === 'overview' ? `A data-led view of ${city}, grounded in published observations.` : pageDescription(activeView, city)}</p>
                </div>
                <div className="heading-meta">
                  <span>LATEST AVAILABLE READING</span>
                  <strong>{formatDate(selected?.date, { year: true })}</strong>
                  <small>Historical dataset · not live</small>
                </div>
              </div>

              {activeView === 'overview' && (
                <OverviewView
                  city={city}
                  selected={selected}
                  forecast={currentForecast}
                  history={currentHistory}
                  horizon={horizon}
                  setHorizon={setHorizon}
                  trendData={trendData}
                  pollutants={topPollutants}
                  loading={detailLoading}
                  onExplore={() => setActiveView('map')}
                  onDownload={downloadReport}
                />
              )}
              {activeView === 'map' && <MapPage cities={cities} selectedCity={city} onSelect={chooseCity} />}
              {activeView === 'analytics' && (
                <AnalyticsView
                  city={city}
                  cities={cities}
                  comparison={comparison}
                  compareCities={compareCities}
                  onToggleCity={toggleCompare}
                  trendData={trendData}
                  forecast={currentForecast}
                  history={currentHistory}
                  hourly={hourly}
                  hourlyLoading={hourlyLoading}
                  onLoadHourly={loadHourly}
                  onDownload={downloadReport}
                />
              )}
              {activeView === 'health' && (
                <HealthView
                  city={city}
                  forecast={currentForecast}
                  activity={activity}
                  setActivity={setActivity}
                  sensitivity={sensitivity}
                  setSensitivity={setSensitivity}
                />
              )}
              {activeView === 'alerts' && (
                <AlertsView
                  city={city}
                  threshold={threshold}
                  setThreshold={setThreshold}
                  crossing={alertCrossing}
                  forecast={currentForecast}
                  onSave={saveThreshold}
                  onEnableNotifications={enableNotifications}
                />
              )}
              {activeView === 'about' && <AboutView serviceStatus={serviceStatus} forecast={currentForecast} />}

              <footer className="page-footer">
                <span>AIRSENSE · HISTORICAL DATA THROUGH {serviceStatus?.last_observation?.slice(0, 4) ?? '2020'}</span>
                <span>Made by Joy Samul · &copy; 2026 Joy Samul</span>
                <span><CircleHelp size={13} /> Estimates are not live readings or medical advice.</span>
              </footer>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function pageDescription(view, city) {
  const descriptions = {
    map: 'Explore city-level AQI observations at their recorded dates.',
    analytics: 'Compare historical pollution levels and review model evaluation.',
    health: `Use the historical outlook for cautious, personalized activity guidance in ${city}.`,
    alerts: 'Set a local threshold for model estimates on this device.',
    about: 'Project scope, dataset coverage, model method, and current integration status.',
  }
  return descriptions[view]
}

function SectionTitle({ eyebrow, title, action }) {
  return (
    <div className="section-title">
      <div><Eyebrow>{eyebrow}</Eyebrow><h2>{title}</h2></div>
      {action}
    </div>
  )
}

function AqiHero({ selected }) {
  const aqi = selected?.aqi
  const tone = categoryTone(aqi)
  const progress = aqi == null ? 0 : Math.min(100, (aqi / 500) * 100)
  return (
    <Panel className={`aqi-hero aqi-${tone}`}>
      <div className="aqi-hero-top"><span>DAILY AIR QUALITY INDEX</span><Activity size={18} /></div>
      <div className="aqi-main-value">{aqi == null ? '—' : Math.round(aqi)}</div>
      <div className="aqi-status-line"><StatusTag tone={tone}>{selected?.category ?? 'Unavailable'}</StatusTag><span>{selected?.date ? `Recorded ${formatDate(selected.date)}` : 'No date available'}</span></div>
      <div className="aqi-meter-labels"><span>Good</span><span>Moderate</span><span>Severe</span></div>
      <div className="aqi-meter"><i style={{ width: `${progress}%` }} /></div>
      <div className="aqi-record-note">Historical observation, not a live reading</div>
    </Panel>
  )
}

function MetricCard({ item, value }) {
  return (
    <article className="metric-card">
      <span className="metric-marker" style={{ background: item.color }} />
      <span className="metric-label">{item.label}</span>
      <strong>{value == null ? '—' : Number(value).toFixed(1)}</strong>
      <small>{item.unit}</small>
    </article>
  )
}

function OverviewView({ city, selected, forecast, history, horizon, setHorizon, trendData, pollutants, loading, onExplore, onDownload }) {
  const evaluations = forecast?.model?.evaluation ?? {}
  const modelMetrics = evaluations[forecast?.model?.selected_model]
  return (
    <motion.div className="view-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <div className="overview-grid">
        <AqiHero selected={selected} />
        <Panel className="forecast-panel">
          <div className="panel-heading-row">
            <div><Eyebrow>MODEL-BASED OUTLOOK</Eyebrow><h2>Next {horizon} {horizon === 1 ? 'day' : 'days'}</h2></div>
            <select className="compact-select" aria-label="Forecast horizon" value={horizon} onChange={(event) => setHorizon(Number(event.target.value))}>
              {[1, 3, 7].map((days) => <option key={days} value={days}>{days} {days === 1 ? 'day' : 'days'}</option>)}
            </select>
          </div>
          <div className="forecast-value-row">
            <strong>{loading ? '…' : forecast?.predictions?.at(-1)?.aqi ?? '—'}</strong>
            <div><StatusTag tone={categoryTone(forecast?.predictions?.at(-1)?.aqi)}>{categoryFor(forecast?.predictions?.at(-1)?.aqi)}</StatusTag><small>{forecast?.model?.selected_model ?? 'Model loading'}</small></div>
          </div>
          <p className="forecast-disclaimer">Latest measured pollutant levels are held constant beyond the observation date. Estimates are historical-model outputs.</p>
          {modelMetrics && <div className="model-stat-line"><span>Holdout MAE <b>{modelMetrics.mae}</b></span><span>RMSE <b>{modelMetrics.rmse}</b></span><span>R² <b>{modelMetrics.r2}</b></span></div>}
        </Panel>
      </div>

      <section className="section-block">
        <SectionTitle eyebrow="MEASURED COMPONENTS" title={`Pollutants · ${city}`} action={<span className="section-meta">{formatDate(selected?.date)}</span>} />
        <div className="metrics-grid">{pollutants.map((item) => <MetricCard key={item.key} item={item} value={selected?.pollutants?.[item.key]} />)}</div>
        <p className="data-footnote">This dataset does not contain temperature, humidity, rainfall, or wind observations.</p>
      </section>

      <section className="section-block">
        <SectionTitle
          eyebrow="RECENT OBSERVATIONS + ESTIMATE"
          title="AQI trend"
          action={<Button variant="subtle" icon={Download} onClick={onDownload}>Export report</Button>}
        />
        <Panel className="trend-panel">
          <div className="chart-key"><span><i className="key-history" /> Historical AQI</span><span><i className="key-forecast" /> Forecast estimate</span></div>
          <DeferredChart data={trendData} />
          <p className="chart-note">{history?.records?.length ?? 0} daily records · source archive through {history?.records?.at(-1)?.Date?.slice(0, 10) ?? '—'} · no live weather inputs</p>
        </Panel>
      </section>

      <section className="feature-strip">
        <div className="feature-strip-icon"><MapPinned size={18} /></div>
        <div><Eyebrow>EXPLORE INDIA</Eyebrow><strong>See how cities compare</strong><p>Markers show the latest available historical AQI per city.</p></div>
        <Button variant="subtle" icon={ExternalLink} onClick={onExplore}>Open pollution map</Button>
      </section>
    </motion.div>
  )
}

function MapPage({ cities, selectedCity, onSelect }) {
  const selected = cities.find((item) => item.city === selectedCity)
  return (
    <motion.div className="view-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <Panel className="map-panel">
        <div className="map-toolbar">
          <div><Eyebrow>CITY-CENTER MARKERS · HISTORICAL</Eyebrow><strong>{selectedCity}: {selected?.aqi == null ? 'No AQI' : `${Math.round(selected.aqi)} · ${selected.category}`}</strong><span>Reading date {formatDate(selected?.date, { year: true })}</span></div>
          <StatusTag tone="history">NOT LIVE</StatusTag>
        </div>
        <Suspense fallback={<div className="map-loading"><span className="loading-ring" /> Loading map…</div>}>
          <MapView cities={cities} selectedCity={selectedCity} onSelect={onSelect} />
        </Suspense>
        <div className="map-bottomline">
          <div className="map-legend"><span><i className="legend-good" /> Good</span><span><i className="legend-satisfactory" /> Satisfactory</span><span><i className="legend-moderate" /> Moderate</span><span><i className="legend-poor" /> Poor+</span></div>
          <p>Markers use city-center coordinates; they are not station locations. Select a marker to change the dashboard city.</p>
        </div>
      </Panel>
      <div className="map-aside-grid">
        <Panel className="plain-panel">
          <Eyebrow>DATA COVERAGE</Eyebrow><strong>{cities.length} Indian cities</strong><p>City-level daily observations in the uploaded archive. Dates vary by location.</p>
        </Panel>
        <Panel className="plain-panel integration-panel">
          <Eyebrow>LIVE SOURCES</Eyebrow><strong>Not connected</strong><p>OpenAQ and weather credentials are not configured. This map never labels archived readings as current.</p>
        </Panel>
      </div>
    </motion.div>
  )
}

function AnalyticsView({ city, cities, comparison, compareCities, onToggleCity, trendData, forecast, history, hourly, hourlyLoading, onLoadHourly, onDownload }) {
  const selectedDays = comparison.map((item) => ({ ...item, shortDate: formatDate(item.date) }))
  const models = Object.entries(forecast?.model?.evaluation ?? {})
  const explanatory = forecast?.explanation?.factors ?? []
  const availableCities = cities.filter((item) => item.aqi != null)
  return (
    <motion.div className="view-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <section className="section-block">
        <SectionTitle eyebrow="CITY COMPARISON" title="Compare recorded AQI" action={<span className="section-meta">{compareCities.length} of 6 selected</span>} />
        <div className="city-chip-grid">
          {availableCities.map((item) => (
            <label key={item.city} className={`city-check ${compareCities.includes(item.city) ? 'checked' : ''}`}>
              <input type="checkbox" checked={compareCities.includes(item.city)} onChange={() => onToggleCity(item.city)} disabled={!compareCities.includes(item.city) && compareCities.length >= 6} />
              <span className="check-indicator">{compareCities.includes(item.city) && <Check size={12} />}</span>
              {item.city}
            </label>
          ))}
        </div>
        <Panel className="trend-panel comparison-panel">
          <DeferredChart type="comparison" data={selectedDays} colors={compareColors} />
        </Panel>
        <p className="data-footnote">Each bar uses that city’s latest available date; dates may differ. This is not a same-day live comparison.</p>
      </section>

      <section className="section-block">
        <SectionTitle eyebrow={`${city.toUpperCase()} · HISTORICAL`} title="Observed and forecast trend" action={<Button variant="subtle" icon={Download} onClick={onDownload}>Export report</Button>} />
        <Panel className="trend-panel analytics-chart"><DeferredChart data={trendData} /><p className="chart-note">Last {history?.records?.length ?? 0} available daily records plus a model estimate.</p></Panel>
      </section>

      <div className="analytics-lower-grid">
        <Panel className="plain-panel metrics-table-panel">
          <SectionTitle eyebrow="CHRONOLOGICAL HOLDOUT" title="Model evaluation" />
          <div className="model-table">
            <div className="model-row model-header"><span>Algorithm</span><span>MAE</span><span>RMSE</span><span>R²</span></div>
            {models.map(([name, metric]) => (
              <div className={`model-row ${name === forecast?.model?.selected_model ? 'model-selected' : ''}`} key={name}>
                <span>{name}{name === forecast?.model?.selected_model && <b> selected</b>}</span><span>{metric.mae}</span><span>{metric.rmse}</span><span>{metric.r2}</span>
              </div>
            ))}
          </div>
          <p className="data-footnote">Selection is based on lowest holdout MAE. Split: {forecast?.model?.split ?? '—'}.</p>
        </Panel>
        <Panel className="plain-panel explain-panel">
          <SectionTitle eyebrow={forecast?.explanation?.method ?? 'EXPLAINABLE MODEL'} title="Factors behind estimate" />
          <div className="factor-list">
            {explanatory.map((item) => (
              <div className="factor-row" key={item.feature}>
                <span>{item.feature.replace('numeric__', '').replace('city__', '')}</span>
                <b>{item.impact == null ? Number(item.importance).toFixed(3) : `${item.impact > 0 ? '+' : ''}${Number(item.impact).toFixed(2)}`}</b>
              </div>
            ))}
            {!explanatory.length && <p className="data-footnote">Model explanation is loading or unavailable.</p>}
          </div>
          <p className="data-footnote">SHAP values are local model attributions, not proof of causal pollutant effects.</p>
        </Panel>
      </div>

      <section className="section-block hourly-block">
        <SectionTitle eyebrow="OPTIONAL ARCHIVE QUERY" title="Historical hourly profile" action={<Button variant="subtle" icon={Activity} onClick={onLoadHourly} disabled={hourlyLoading}>{hourlyLoading ? 'Reading large archive…' : 'Load latest 24 hours'}</Button>} />
        {hourly.length > 0 ? (
          <Panel className="trend-panel hourly-chart">
            <DeferredChart type="hourly" data={hourly} />
          </Panel>
        ) : <p className="data-footnote">The hourly CSV is read only after you request it to avoid downloading the 65 MB archive with the main dashboard.</p>}
      </section>
    </motion.div>
  )
}

function HealthView({ city, forecast, activity, setActivity, sensitivity, setSensitivity }) {
  const next = forecast?.predictions ?? []
  const targetAqi = next.at(0)?.aqi ?? null
  const tone = categoryTone(targetAqi)
  return (
    <motion.div className="view-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <div className="health-layout">
        <Panel className="planner-panel">
          <Eyebrow>ACTIVITY PLANNER</Eyebrow>
          <h2>Plan with the information available.</h2>
          <p className="panel-intro">Choose an activity and sensitivity profile. Guidance uses daily historical model estimates only.</p>
          <label className="field-label">OUTDOOR ACTIVITY
            <select value={activity} onChange={(event) => setActivity(event.target.value)}>{activities.map((item) => <option key={item}>{item}</option>)}</select>
          </label>
          <label className="field-label">SENSITIVITY PROFILE
            <select value={sensitivity} onChange={(event) => setSensitivity(event.target.value)}>{sensitivities.map((item) => <option key={item}>{item}</option>)}</select>
          </label>
          <div className={`planner-result result-${tone}`}>
            <span>NEXT DAILY MODEL ESTIMATE · {city}</span>
            <strong>{targetAqi == null ? '—' : Math.round(targetAqi)} <small>{categoryFor(targetAqi)}</small></strong>
            <p>{makeAdvice(targetAqi, sensitivity, activity)}</p>
          </div>
        </Panel>
        <Panel className="plain-panel planner-guardrail">
          <div className="guardrail-mark"><ShieldCheck size={19} /></div>
          <Eyebrow>NO UNSUPPORTED SAFE-TIME CLAIMS</Eyebrow>
          <h2>Daily data can’t pick an hour.</h2>
          <p>The historical model estimates a daily AQI and does not include forecast weather or hourly conditions. It cannot verify a lower-pollution time window for your activity.</p>
          <div className="data-availability"><span><Check size={14} /> Daily AQI history</span><span><AlertTriangle size={14} /> Live weather unavailable</span><span><AlertTriangle size={14} /> Hourly forecast unavailable</span></div>
        </Panel>
      </div>
      <section className="section-block">
        <SectionTitle eyebrow="UPCOMING MODEL ESTIMATES" title="Daily outlook" />
        <div className="day-outlook-grid">
          {next.map((item, index) => (
            <Panel key={item.date} className="day-outlook">
              <span>DAY {index + 1} · {formatDate(item.date)}</span><strong>{Math.round(item.aqi)}</strong><StatusTag tone={categoryTone(item.aqi)}>{item.category}</StatusTag>
            </Panel>
          ))}
        </div>
      </section>
      <p className="medical-note"><HeartPulse size={15} /> General information only. Follow local health authority guidance and consult a clinician for personal medical advice.</p>
    </motion.div>
  )
}

function AlertsView({ city, threshold, setThreshold, crossing, forecast, onSave, onEnableNotifications }) {
  return (
    <motion.div className="view-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <div className="alerts-grid">
        <Panel className="alert-config-panel">
          <div className="alert-icon"><Bell size={20} /></div>
          <Eyebrow>LOCAL THRESHOLD</Eyebrow>
          <h2>Choose an AQI level to watch.</h2>
          <p>Threshold is stored in this browser. The current prototype checks model estimates only while the app is open.</p>
          <label className="field-label">ALERT WHEN FORECAST AQI IS AT LEAST
            <div className="threshold-control"><input type="range" min="50" max="400" step="10" value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} /><output>{threshold}</output></div>
          </label>
          <div className="threshold-ticks"><span>50</span><span>150</span><span>250</span><span>400</span></div>
          <div className="alert-actions"><Button icon={Check} onClick={onSave}>Save threshold</Button><Button variant="subtle" icon={Bell} onClick={onEnableNotifications}>Browser permission</Button></div>
        </Panel>
        <Panel className="plain-panel alert-result-panel">
          <Eyebrow>FORECAST CHECK · {city.toUpperCase()}</Eyebrow>
          {crossing ? (
            <div className="alert-result alert-hit"><ArrowUpRight size={20} /><div><strong>Threshold crossed in estimate</strong><p>Model AQI {Math.round(crossing.aqi)} on {formatDate(crossing.date)} reaches your threshold of {threshold}.</p></div></div>
          ) : (
            <div className="alert-result alert-clear"><ArrowDownRight size={20} /><div><strong>No crossing in current outlook</strong><p>The {forecast?.horizon_days ?? 0}-day model estimate stays below {threshold} AQI.</p></div></div>
          )}
          <p className="alert-caveat">This is a historical-data model estimate, not a live pollution alert. Background notifications and push delivery are not configured.</p>
        </Panel>
      </div>
      <Panel className="plain-panel alert-setup-note">
        <div className="setup-note-icon"><CloudSun size={18} /></div>
        <div><Eyebrow>INTEGRATION STATUS</Eyebrow><strong>Live AQI source not connected</strong><p>Configure OpenAQ and weather credentials on the backend before enabling live monitoring or persistent alerts.</p></div>
        <StatusTag tone="neutral">SETUP REQUIRED</StatusTag>
      </Panel>
    </motion.div>
  )
}

function AboutView({ serviceStatus, forecast }) {
  return (
    <motion.div className="view-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <Panel className="about-intro">
        <Eyebrow>PROJECT BRIEF</Eyebrow>
        <h2>Air-quality information, with its limits in view.</h2>
        <p>AirSense combines the uploaded Indian air-quality archive with a locally served prediction API. Historic measurements, model outputs, and unavailable live sources are explicitly distinguished.</p>
      </Panel>
      <div className="about-grid">
        <Panel className="about-block">
          <div className="about-number">01</div><Eyebrow>DATA</Eyebrow>
          <h3>Uploaded observations</h3>
          <p>Daily city and station records cover {serviceStatus?.city_count ?? '—'} cities from {serviceStatus?.first_observation ?? '—'} through {serviceStatus?.last_observation ?? '—'}. Hourly archives are read on demand.</p>
        </Panel>
        <Panel className="about-block">
          <div className="about-number">02</div><Eyebrow>MODELING</Eyebrow>
          <h3>Chronological evaluation</h3>
          <p>Linear Regression, Random Forest, and XGBoost are compared on a date-ordered holdout. Inputs use prior-day AQI and pollutants; the selected model is refit on available history.</p>
        </Panel>
        <Panel className="about-block">
          <div className="about-number">03</div><Eyebrow>EXPLANATIONS</Eyebrow>
          <h3>Model attribution</h3>
          <p>{forecast?.explanation?.method ?? 'SHAP'} explains model features for the forecast. Attributions describe model behavior; they do not prove that a pollutant caused a change.</p>
        </Panel>
      </div>
      <Panel className="integration-status-panel">
        <SectionTitle eyebrow="CURRENT INTEGRATION STATUS" title="What is connected" />
        <div className="integration-status-grid">
          <span><Check size={14} /> Historical CSV data</span>
          <span><Check size={14} /> FastAPI prediction service</span>
          <span><Check size={14} /> AQI model evaluation</span>
          <span><Check size={14} /> SHAP attribution</span>
          <span><AlertTriangle size={14} /> OpenAQ live feed not configured</span>
          <span><AlertTriangle size={14} /> Weather API not configured</span>
          <span><AlertTriangle size={14} /> PostgreSQL and Supabase not connected</span>
        </div>
        <p className="data-footnote">This project does not use archived data as a current reading. Configure provider credentials and database settings before enabling live services or accounts.</p>
      </Panel>
    </motion.div>
  )
}

export default App