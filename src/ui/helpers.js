export const escapeHTML = value =>
  String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])

export const formatDuration = min => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min`

export const matchPercent = score => Math.round(score * 100)

// Cores dos "pôsteres" gerados: cada gênero tem um matiz (hue) no círculo de cores.
const GENRE_HUES = {
  'Ficção Científica': 198,
  Ação: 14,
  Aventura: 36,
  Animação: 48,
  Família: 95,
  Comédia: 52,
  Drama: 275,
  Terror: 355,
  Suspense: 228,
  Romance: 330,
  Fantasia: 258,
  Crime: 8,
}

export function posterVars(movie) {
  const h1 = GENRE_HUES[movie.genres[0]] ?? 220
  const h2 = GENRE_HUES[movie.genres[1]] ?? h1 + 40
  const shift = ((movie.id * 37) % 24) - 12
  return `--h1:${h1 + shift};--h2:${h2 - shift}`
}

export function posterHTML(movie, { large = false } = {}) {
  return `
    <div class="poster${large ? ' poster--large' : ''}" style="${posterVars(movie)}" aria-hidden="true">
      <span class="poster__glow"></span>
      ${movie.poster ? `<img class="poster__img" src="${escapeHTML(movie.poster)}" alt="" ${large ? '' : 'loading="lazy"'} />` : ''}
      <span class="poster__year">${movie.year}</span>
      <span class="poster__title">${escapeHTML(movie.title)}</span>
    </div>`
}

export function avatarHTML(user, size = '') {
  const hue = (user.id * 67) % 360
  const initials = user.name.replace(/\(.*\)/, '').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2)
  return `<span class="avatar ${size}" style="--hue:${hue}">${escapeHTML(initials)}</span>`
}

export function toast(message, kind = 'info') {
  const host = document.getElementById('toasts')
  const el = document.createElement('div')
  el.className = `toast toast--${kind}`
  el.textContent = message
  host.append(el)
  setTimeout(() => el.classList.add('toast--out'), 3600)
  setTimeout(() => el.remove(), 4000)
}

// Se a capa não carregar (offline, link quebrado), removemos a <img> e aparece o
// pôster gerado por CSS. "error" não borbulha, por isso o `true` (fase de captura).
document.addEventListener(
  'error',
  e => {
    if (e.target instanceof HTMLImageElement && e.target.classList.contains('poster__img')) e.target.remove()
  },
  true,
)
