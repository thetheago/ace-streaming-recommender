// Ponto de entrada: carrega os dados, liga a UI ao worker de ML.
import { RecommenderClient } from './ml/client.js'
import { createStore } from './state.js'
import { createCatalog } from './ui/catalog.js'
import { avatarHTML, escapeHTML, toast } from './ui/helpers.js'
import { createLab } from './ui/lab.js'
import { createModal } from './ui/modal.js'
import { createProfiles } from './ui/profiles.js'
import { createVectorLab } from './ui/vector-lab.js'

const [movies, defaultUsers] = await Promise.all([
  fetch('data/movies.json').then(r => r.json()),
  fetch('data/users.json').then(r => r.json()),
])
window.__defaultUsers = defaultUsers

const store = createStore({ movies, users: defaultUsers })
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
  if (store.state.modelStatus === 'trained') {
    recommend()
    toast('Histórico atualizado — recomendações recalculadas com o mesmo modelo (sem re-treinar)')
  }
})

store.on('recs:changed', () => catalog.render())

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
