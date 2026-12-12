// Ponto de entrada: carrega os dados, liga a UI ao worker de ML.
import { catalogApi } from './catalog-api.js'
import { RecommenderClient } from './ml/client.js'
import { createStore } from './state.js'
import { createCatalog } from './ui/catalog.js'
import { avatarHTML, escapeHTML, toast } from './ui/helpers.js'
import { createLab } from './ui/lab.js'
import { createModal } from './ui/modal.js'
import { createProfiles } from './ui/profiles.js'
import { createVectorLab } from './ui/vector-lab.js'

// Com a API no ar (npm run api), o catálogo e as notas vêm do Postgres e as
// recomendações saem do modelo treinado no servidor (npm run train).
// Sem a API, cai no modo estudo: lê os JSON e treina no navegador (Laboratório).
let server = null // { model } quando a API respondeu
let movies, defaultUsers
try {
  ;[movies, defaultUsers] = await Promise.all([catalogApi.movies(), catalogApi.users()])
  server = { model: await catalogApi.model() }
} catch {
  ;[movies, defaultUsers] = await Promise.all([
    fetch('data/movies.json').then(r => r.json()),
    fetch('data/users.json').then(r => r.json()),
  ])
}
window.__defaultUsers = defaultUsers

const store = createStore({ movies, users: defaultUsers, persist: !server })
if (server?.model) store.setModelStatus('trained')
const ml = new RecommenderClient()

const modal = createModal({ store })
const catalog = createCatalog({
  store,
  onOpenMovie: id => modal.open(id),
  onOpenLab: () => lab.open(),
})
const lab = createLab({ store, ml, onTrain: train })
createVectorLab({ store, ml })
const profiles = createProfiles({
  store,
  onSelect: id => {
    store.setCurrentUser(id)
    profiles.hide()
    document.getElementById('app').hidden = false
  },
})

// ---------- ações de ML ----------

async function train() {
  store.setModelStatus('training')
  catalog.render()
  try {
    await ml.call('train', { users: store.state.users })
    store.setModelStatus('trained')
    toast('Modelo treinado! Gerando recomendações…', 'success')
    await recommend()
  } catch (err) {
    store.setModelStatus('untrained')
    toast(err.message, err.name === 'TodoError' ? 'info' : 'error')
  }
  catalog.render()
  lab.check()
}

// Inferência: usa o modelo JÁ treinado com o histórico ATUAL do usuário.
// (Não re-treina — por isso é instantâneo. Re-treinar é outra coisa: ajustar os pesos.)
async function recommend() {
  const user = store.currentUser()
  if (!user || store.state.modelStatus !== 'trained') return
  try {
    if (server?.model) {
      // o servidor já lê o histórico do banco: a nota que acabou de ser gravada conta
      const { items } = await catalogApi.recommendations(user.id)
      store.setRecommendations(items)
      return
    }
    store.setRecommendations(await ml.call('recommend', { user }))
  } catch (err) {
    toast(err.message, err.name === 'TodoError' ? 'info' : 'error')
  }
}

// ---------- eventos ----------

store.on('user:changed', user => {
  document.getElementById('currentProfile').innerHTML =
    `${avatarHTML(user, 'avatar--sm')}<span>${escapeHTML(user.name)}</span>`
  catalog.render()
  lab.refreshVectors()
  recommend()
})

store.on('history:changed', () => {
  catalog.render()
  lab.refreshVectors()
  // com a API, quem recomenda é o sync(), DEPOIS que a nota chegou no banco
  if (store.state.modelStatus === 'trained' && !server?.model) {
    recommend()
    toast('Histórico atualizado — recomendações recalculadas com o mesmo modelo (sem re-treinar)')
  }
})

store.on('recs:changed', () => catalog.render())

// com a API no ar, cada nota vai para o banco (é de lá que o treino lê)
async function sync(request) {
  try {
    await request()
    if (server.model) {
      await recommend()
      toast('Nota salva no banco: recomendações recalculadas com o mesmo modelo (sem re-treinar)')
    }
  } catch (err) {
    toast(`Não salvou no banco: ${err.message}`, 'error')
  }
}
store.on('rating:saved', ({ userId, movieId, rating }) => server && sync(() => catalogApi.rate(userId, movieId, rating)))
store.on('rating:removed', ({ userId, movieId }) => server && sync(() => catalogApi.unrate(userId, movieId)))

document.getElementById('labToggle').addEventListener('click', () => lab.toggle())
document.getElementById('currentProfile').addEventListener('click', () => {
  document.getElementById('app').hidden = true
  profiles.show()
})

// ---------- start ----------
profiles.show()
try {
  lab.setEnv(await ml.call('init', { movies, users: store.state.users }))
  await lab.check()
} catch (err) {
  toast(err.message, 'error')
}
