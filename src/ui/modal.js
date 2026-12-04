import { escapeHTML, formatDuration, matchPercent, posterHTML } from './helpers.js'

// Detalhes do filme: assistir (com nota 1–5) ou remover do histórico.
export function createModal({ store }) {
  const modal = document.getElementById('modal')
  let current = null

  function render() {
    const movie = store.state.moviesById.get(current)
    const score = store.scoreOf(movie.id)
    const rating = store.ratingOf(movie.id)

    const stars = [1, 2, 3, 4, 5]
      .map(n => `<button class="star${rating >= n ? ' star--on' : ''}" data-rate="${n}" aria-label="Nota ${n}">★</button>`)
      .join('')

    modal.innerHTML = `
      <div class="modal__backdrop" data-close></div>
      <article class="modal__dialog" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <button class="modal__close" data-close aria-label="Fechar">✕</button>
        <div class="modal__art">${posterHTML(movie, { large: true })}</div>
        <div class="modal__body">
          <h2 id="modalTitle">${escapeHTML(movie.title)}</h2>
          <p class="modal__meta">
            ${score != null ? `<span class="match">${matchPercent(score)}% match</span>` : ''}
            <span class="maturity maturity--${movie.maturity}">${movie.maturity}</span>
            <span>${movie.year}</span><span>${formatDuration(movie.duration)}</span>
          </p>
          <p>${escapeHTML(movie.synopsis)}</p>
          <p class="chips">${movie.genres.map(g => `<span class="chip">${g}</span>`).join('')}</p>

          <div class="modal__watch">
            <p class="modal__label">${rating ? 'Sua nota:' : 'Já assistiu? Dê uma nota para adicionar ao histórico:'}</p>
            <div class="stars">${stars}</div>
            ${rating ? '<button class="btn btn--ghost btn--sm" data-unwatch>Remover do histórico</button>' : ''}
          </div>

          ${score == null && store.state.modelStatus !== 'trained'
            ? '<p class="modal__hint">💡 Treine o modelo no Laboratório para ver o “% match” deste filme.</p>'
            : ''}
        </div>
      </article>`
  }

  modal.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return close()
    const rate = e.target.closest('[data-rate]')
    if (rate) {
      store.watch(current, Number(rate.dataset.rate))
      return render()
    }
    if (e.target.closest('[data-unwatch]')) {
      store.unwatch(current)
      render()
    }
  })

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.hidden) close()
  })

  function close() {
    modal.hidden = true
    current = null
    document.body.classList.remove('no-scroll')
  }

  // re-renderiza se as recomendações chegarem com o modal aberto
  store.on('recs:changed', () => current && render())

  return {
    open(movieId) {
      current = movieId
      render()
      modal.hidden = false
      document.body.classList.add('no-scroll')
      modal.querySelector('.modal__close').focus()
    },
  }
}
