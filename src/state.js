// Estado da aplicação + um emissor de eventos simples.
// Com a API no ar, o histórico vem do banco e cada nota é gravada lá (persist: false).
// Sem a API (modo estudo, só os JSON), ele fica no localStorage do navegador para
// você poder "assistir" filmes, recarregar a página e continuar de onde parou.

const STORAGE_KEY = 'ace:users:v1'

function loadUsers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveUsers(users) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(users))
  } catch {
    /* storage indisponível: segue só em memória */
  }
}

export function createStore({ movies, users, persist = true }) {
  const listeners = new Map()
  const emit = (event, payload) => listeners.get(event)?.forEach(fn => fn(payload))

  const state = {
    movies,
    moviesById: new Map(movies.map(m => [m.id, m])),
    users: (persist && loadUsers()) || structuredClone(users),
    currentUserId: null,
    recommendations: [], // [{ movieId, score }] ordenado por score
    modelStatus: 'untrained', // 'untrained' | 'training' | 'trained'
  }

  const currentUser = () => state.users.find(u => u.id === state.currentUserId) ?? null

  function updateHistory(mutator) {
    const user = currentUser()
    if (!user) return
    mutator(user)
    if (persist) saveUsers(state.users)
    emit('history:changed', user)
  }

  return {
    state,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(fn)
    },
    currentUser,
    scoreOf(movieId) {
      return state.recommendations.find(r => r.movieId === movieId)?.score ?? null
    },
    ratingOf(movieId) {
      return currentUser()?.history.find(h => h.movieId === movieId)?.rating ?? null
    },
    setCurrentUser(id) {
      state.currentUserId = id
      state.recommendations = []
      emit('user:changed', currentUser())
    },
    watch(movieId, rating) {
      updateHistory(user => {
        const entry = user.history.find(h => h.movieId === movieId)
        if (entry) entry.rating = rating
        else user.history.push({ movieId, rating })
      })
      emit('rating:saved', { userId: state.currentUserId, movieId, rating })
    },
    unwatch(movieId) {
      updateHistory(user => {
        user.history = user.history.filter(h => h.movieId !== movieId)
      })
      emit('rating:removed', { userId: state.currentUserId, movieId })
    },
    resetUsers(defaultUsers) {
      state.users = structuredClone(defaultUsers)
      if (persist) saveUsers(state.users)
      emit('history:changed', currentUser())
    },
    setRecommendations(list) {
      state.recommendations = list
      emit('recs:changed', list)
    },
    setModelStatus(status) {
      state.modelStatus = status
      emit('model:changed', status)
    },
  }
}
