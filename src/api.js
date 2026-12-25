const API_BASE = import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000')

export async function apiGet(path) {
  const response = await fetch(`${API_BASE}${path}`)
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.detail ?? `API request failed (${response.status})`)
  }
  return response.json()
}
