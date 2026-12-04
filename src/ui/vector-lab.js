import { vectorApi } from '../vector-api.js'
import { escapeHTML, matchPercent } from './helpers.js'

// Seção "Banco de vetores" do Laboratório (ROTEIRO-PARTE-2.md).
const ICON = { ok: '✓', todo: '', error: '!', blocked: '·', pending: '…' }

export function createVectorLab({ store, ml }) {
  const $ = id => document.getElementById(id)

  const userQuery = async limit => {
    const user = store.currentUser()
    if (!user) throw new Error('Escolha um perfil primeiro')
    const { values } = await ml.call('inspect', { kind: 'user', user })
    const found = await vectorApi.search(values, { limit, excludeIds: user.history.map(h => h.movieId) })
    return { user, found }
  }

  async function check() {
    const steps = await ml.call('checkVectors', { users: store.state.users })
    try {
      const { pgvector } = await vectorApi.health()
      $('dbStatus').innerHTML = `conectado · pgvector <b>${escapeHTML(pgvector)}</b>`
      steps.push(...(await vectorApi.check()))
    } catch (err) {
      $('dbStatus').textContent = err.message
      for (const [n, label] of [[9, 'createSchema'], [10, 'saveMovieVectors'], [11, 'searchSimilar']])
        steps.push({ n, label, status: 'blocked', detail: 'Precisa da API e do banco no ar' })
    }
    $('vectorSteps').innerHTML = steps
      .sort((a, b) => a.n - b.n)
      .map(s => `
        <li class="step step--${s.status}">
          <span class="step__icon">${ICON[s.status]}</span>
          <span class="step__text">
            <span class="step__title"><small>Etapa ${s.n}</small> ${s.label}</span>
            <span class="step__detail">${escapeHTML(s.detail ?? '')}</span>
          </span>
        </li>`)
      .join('')
  }

  const list = rows => `<ol class="vec-results">${rows.map(([title, value]) => `<li><span>${escapeHTML(title)}</span><code>${value}</code></li>`).join('')}</ol>`
  const titleOf = id => store.state.moviesById.get(id)?.title ?? `filme ${id}`

  function action(buttonId, fn) {
    $(buttonId).addEventListener('click', async () => {
      $(buttonId).disabled = true
      try {
        $('vectorOut').innerHTML = await fn()
      } catch (err) {
        $('vectorOut').innerHTML = `<p class="vec__empty">${err.name === 'TodoError' ? '⬜' : '⚠️'} ${escapeHTML(err.message)}</p>`
      }
      $(buttonId).disabled = false
    })
  }

  action('saveVectorsBtn', async () => {
    const r = await vectorApi.save(await ml.call('exportVectors', { users: store.state.users }))
    return `<p class="vec__empty">${r.saved} filmes gravados, ${r.dimensions} números cada.</p>`
  })
  action('searchVectorsBtn', async () => {
    const { found } = await userQuery(10)
    return list(found.map(r => [titleOf(r.movieId), `distância ${r.distance.toFixed(3)}`]))
  })
  action('twoStageBtn', async () => {
    const { user, found } = await userQuery(15)
    const ranked = await ml.call('rank', { user, candidateIds: found.map(r => r.movieId) })
    return list(ranked.map(r => [titleOf(r.movieId), `${matchPercent(r.score)}%`]))
  })
  $('recheckVectorsBtn').addEventListener('click', check)
  store.on('user:changed', () => { $('vectorOut').innerHTML = '' })

  return { check }
}
