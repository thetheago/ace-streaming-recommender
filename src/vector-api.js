// Cliente HTTP da API de vetores (server/index.js).
const BASE = 'http://localhost:3101'

async function request(path, body) {
  let res
  try {
    res = await fetch(BASE + path, body && {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw Object.assign(new Error('A API não respondeu. Rode em outro terminal: npm run api'), { name: 'OfflineError' })
  }
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.message), { name: data.name })
  return data
}

export const vectorApi = {
  health: () => request('/health'),
  check: () => request('/check'),
  save: items => request('/vectors', { items }),
  search: (vector, { limit, excludeIds }) => request('/search', { vector, limit, excludeIds }),
}
