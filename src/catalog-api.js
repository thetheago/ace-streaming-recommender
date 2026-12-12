// Cliente HTTP da API do catálogo (server/index.js): filmes, usuários, notas e
// recomendações feitas pelo modelo que o job de treino (npm run train) salvou no banco.
const BASE = 'http://localhost:3101'

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.message), { name: data.name, status: res.status })
  return data
}

export const catalogApi = {
  movies: () => request('/movies'),
  users: () => request('/users'),
  model: () => request('/model'),
  recommendations: (userId, limit = 15) => request(`/recommendations/${userId}?limit=${limit}`),
  rate: (userId, movieId, rating) => request('/ratings', { method: 'POST', body: { userId, movieId, rating } }),
  unrate: (userId, movieId) => request(`/ratings/${userId}/${movieId}`, { method: 'DELETE' }),
}
