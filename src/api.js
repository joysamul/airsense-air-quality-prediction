const API_BASE = import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000')

async function staticGet(path) {
  const [pathname, query = ''] = path.split('?')
  let file

  if (pathname === '/api/health') {
    file = 'health.json'
  } else if (pathname === '/api/cities') {
    file = 'cities.json'
  } else if (pathname === '/api/compare') {
    const citiesFile = await fetch(`${import.meta.env.BASE_URL}api-data/cities.json`)
    const cities = await citiesFile.json()
    const names = new URLSearchParams(query).get('cities')?.split(',') ?? []
    return cities.filter((city) => names.includes(city.city))
  } else {
    const historyMatch = pathname.match(/^\/api\/cities\/([^/]+)\/history$/)
    const forecastMatch = pathname.match(/^\/api\/forecast\/([^/]+)$/)
    if (historyMatch) {
      file = `cities/${historyMatch[1]}/history.json`
    } else if (forecastMatch) {
      const horizon = new URLSearchParams(query).get('horizon') ?? '3'
      file = `forecasts/${forecastMatch[1]}/${horizon}.json`
    } else {
      throw new Error('This feature requires the FastAPI backend and is unavailable on GitHub Pages.')
    }
  }

  const response = await fetch(`${import.meta.env.BASE_URL}api-data/${file}`)
  if (!response.ok) throw new Error(`Static historical data unavailable (${response.status})`)
  return response.json()
}

export async function apiGet(path) {
  if (import.meta.env.VITE_STATIC_DATA === 'true') return staticGet(path)

  const response = await fetch(`${API_BASE}${path}`)
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.detail ?? `API request failed (${response.status})`)
  }
  return response.json()
}
