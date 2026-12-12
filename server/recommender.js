// =============================================================================
// 🎯 RECOMENDADOR DO SERVIDOR (infraestrutura: não precisa mexer)
// =============================================================================
// Usa a versão ATIVA do modelo (carregada do banco) e o SEU código de src/ml/.
//
// Dois modos, escolhidos sozinhos:
//  - "dois-estagios": pgvector escolhe ~50 candidatos e a rede ranqueia só eles
//    (precisa da Parte 2: etapas 8 a 12).
//  - "catalogo-inteiro": enquanto a Parte 2 é TODO, a rede avalia todos os filmes
//    (o predictScores da etapa 7). Com 200 filmes, tudo bem; com milhões, não.
// =============================================================================

import { tf, loadActiveModel } from './model-io.js'
import * as catalog from './catalog-store.js'
import * as store from './vector-store.js'
import * as features from '../src/ml/features.js'
import * as modelLib from '../src/ml/model.js'
import * as vectorsLib from '../src/ml/vectors.js'

const CANDIDATES = 50
let active = null // { id, model, ctx, metrics, createdAt }

/** Recarrega se o job de treino ativou uma versão nova desde a última chamada. */
async function current(db) {
  const id = await catalog.getActiveModelId(db)
  if (id == null) return null
  if (active?.id !== id) {
    const next = await loadActiveModel(db)
    active?.model.dispose()
    active = next
    console.log(`[modelo] versão ${id} carregada`)
  }
  return active
}

export async function modelInfo(db) {
  const m = await current(db)
  return m ? { version: m.id, createdAt: m.createdAt, metrics: m.metrics } : null
}

export async function recommend(db, userId, limit) {
  const m = await current(db)
  if (!m) throw Object.assign(new Error('Nenhum modelo treinado ainda. Rode: npm run train'), { statusCode: 409 })
  const [user] = await catalog.getUsers(db, { userId })
  if (!user) throw Object.assign(new Error(`usuário ${userId} não existe`), { statusCode: 404 })

  // só o histórico que a régua dessa versão conhece
  user.history = user.history.filter(h => h.movieId in m.ctx.indexedMovies)
  const watched = user.history.map(h => h.movieId)

  let mode = 'dois-estagios'
  let scores
  try {
    scores = await twoStage(db, m, user, watched)
  } catch (err) {
    const notReady = err.name === 'TodoError' || err.code === '42P01' // 42P01: tabela não existe
    if (!notReady) throw err
    mode = 'catalogo-inteiro'
    scores = await modelLib.predictScores(m.model, m.ctx, user)
  }

  const seen = new Set(watched)
  const items = scores
    .filter(s => !seen.has(s.movieId))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
  return { modelVersion: m.id, mode, items }
}

async function twoStage(db, m, user, watched) {
  // estágio 1 (retrieval): o vetor do usuário procura os filmes mais próximos
  const t = features.encodeUser(user, m.ctx)
  const query = Array.from(t.dataSync())
  t.dispose()
  await db.query('SAVEPOINT search')
  let found
  try {
    found = await store.searchSimilar(db, query, { limit: CANDIDATES, excludeIds: watched })
  } catch (err) {
    await db.query('ROLLBACK TO SAVEPOINT search')
    throw err
  }
  // estágio 2 (ranking): a rede neural dá a nota só para os candidatos
  return vectorsLib.rankCandidates(m.model, m.ctx, user, found.map(r => r.movieId))
}

export { tf }
