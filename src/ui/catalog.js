import { escapeHTML, formatDuration, matchPercent, posterHTML, posterVars } from './helpers.js'

// Home do streaming: banner (hero) + fileiras horizontais de filmes.
export function createCatalog({ store, onOpenMovie, onOpenLab }) {
  const hero = document.getElementById('hero')
  const rows = document.getElementById('rows')
  const { state } = store

  const watchedIds = () => new Set(store.currentUser()?.history.map(h => h.movieId) ?? [])

  function cardHTML(movie, { showScore = false, showRating = false } = {}) {
    const score = store.scoreOf(movie.id)
    const rating = store.ratingOf(movie.id)
    return `
      <button class="card" data-movie-id="${movie.id}" title="${escapeHTML(movie.title)}">
        ${posterHTML(movie)}
        ${showScore && score != null ? `<span class="badge badge--match">${matchPercent(score)}%</span>` : ''}
        ${showRating && rating ? `<span class="badge badge--rating">${'★'.repeat(rating)}</span>` : ''}
        <span class="card__info">
          <strong>${escapeHTML(movie.title)}</strong>
          <small>${movie.genres.slice(0, 2).join(' · ')}</small>
        </span>
      </button>`
  }

  function rowHTML(title, items, { subtitle = '', ...cardOpts } = {}, extra = '') {
    if (!items.length && !extra) return ''
    return `
      <section class="row">
        <header class="row__head">
          <h2>${title}</h2>
          ${subtitle ? `<p>${subtitle}</p>` : ''}
        </header>
        <div class="row__viewport">
          <button class="row__arrow row__arrow--left" data-scroll="-1" aria-label="Rolar para a esquerda">‹</button>
          <div class="row__track">${extra}${items.map(m => cardHTML(m, cardOpts)).join('')}</div>
          <button class="row__arrow row__arrow--right" data-scroll="1" aria-label="Rolar para a direita">›</button>
        </div>
      </section>`
  }

  function recommendedRow() {
    const watched = watchedIds()
    if (state.modelStatus === 'trained' && state.recommendations.length) {
      const items = state.recommendations
        .filter(r => !watched.has(r.movieId))
        .slice(0, 15)
        .map(r => state.moviesById.get(r.movieId))
      return rowHTML('Recomendado para você', items, {
        subtitle: 'Ordenado pelo score da sua rede neural',
        showScore: true,
      })
    }
    const message = state.modelStatus === 'training'
      ? '<strong>Treinando o modelo…</strong><span>Acompanhe as épocas no Laboratório.</span>'
      : '<strong>Seu modelo ainda não foi treinado</strong><span>Implemente as etapas do ROTEIRO e treine no Laboratório para ver recomendações aqui.</span>'
    const placeholder = `
      <button class="card card--placeholder" data-action="open-lab">
        <span class="card__placeholder-icon">🧠</span>
        ${message}
      </button>`
    return rowHTML('Recomendado para você', [], { subtitle: 'Gerado pela rede neural que você vai construir' }, placeholder)
  }

  function renderHero() {
    const watched = watchedIds()
    const topRec = state.modelStatus === 'trained'
      ? state.recommendations.find(r => !watched.has(r.movieId))
      : null
    const movie = topRec
      ? state.moviesById.get(topRec.movieId)
      : [...state.movies].filter(m => !watched.has(m.id)).sort((a, b) => b.popularity - a.popularity)[0] ?? state.movies[0]
    const eyebrow = topRec
      ? `<span class="hero__eyebrow hero__eyebrow--ai">✦ Top 1 do seu modelo · ${matchPercent(topRec.score)}% match</span>`
      : '<span class="hero__eyebrow">🔥 Em alta no Ace+</span>'

    hero.style.cssText = posterVars(movie)
    hero.innerHTML = `
      <div class="hero__art">${posterHTML(movie, { large: true })}</div>
      <div class="hero__shade"></div>
      <div class="hero__cover">${posterHTML(movie, { large: true })}</div>
      <div class="hero__content">
        ${eyebrow}
        <h1 class="hero__title">${escapeHTML(movie.title)}</h1>
        <p class="hero__meta">
          ${movie.maturity ? `<span class="maturity maturity--${movie.maturity}">${movie.maturity}</span>` : ''}
          <span>${movie.year}</span><span>${formatDuration(movie.duration)}</span>
          <span>${movie.genres.join(' · ')}</span>
        </p>
        <p class="hero__synopsis">${escapeHTML(movie.synopsis)}</p>
        <div class="hero__actions">
          <button class="btn btn--primary" data-movie-id="${movie.id}">▶ Assistir</button>
          <button class="btn btn--ghost" data-movie-id="${movie.id}">ⓘ Mais informações</button>
        </div>
      </div>`
  }

  function renderRows() {
    const user = store.currentUser()
    const history = (user?.history ?? []).map(h => state.moviesById.get(h.movieId)).reverse()
    const trending = [...state.movies].sort((a, b) => b.popularity - a.popularity).slice(0, 15)
    const genres = ['Ficção Científica', 'Ação', 'Animação', 'Terror', 'Crime', 'Romance', 'Comédia', 'Fantasia']

    rows.innerHTML = [
      recommendedRow(),
      rowHTML('Assistidos por você', history, { subtitle: 'O que o modelo usa para entender seu gosto', showRating: true }),
      rowHTML('Em alta no Ace+', trending),
      ...genres.map(g => rowHTML(g, state.movies.filter(m => m.genres.includes(g)))),
    ].join('')
  }

  function onClick(e) {
    const arrow = e.target.closest('[data-scroll]')
    if (arrow) {
      const track = arrow.parentElement.querySelector('.row__track')
      track.scrollBy({ left: Number(arrow.dataset.scroll) * track.clientWidth * 0.85, behavior: 'smooth' })
      return
    }
    if (e.target.closest('[data-action="open-lab"]')) return onOpenLab()
    const card = e.target.closest('[data-movie-id]')
    if (card) onOpenMovie(Number(card.dataset.movieId))
  }

  hero.addEventListener('click', onClick)
  rows.addEventListener('click', onClick)

  return {
    render() {
      renderHero()
      renderRows()
    },
  }
}
