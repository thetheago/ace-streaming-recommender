// =============================================================================
// 💾 MODELO ↔ POSTGRES (infraestrutura: não precisa mexer)
// =============================================================================
// O seu código em src/ml/ usa a variável global `tf` (no navegador ela vem do CDN).
// No Node, colocamos o pacote @tensorflow/tfjs nessa mesma global ANTES de usar
// as suas funções: assim o MESMO código roda nos dois lugares.
// =============================================================================

import * as tfjs from '@tensorflow/tfjs'
import * as catalog from './catalog-store.js'

globalThis.tf = tfjs
export const tf = tfjs

// O contexto do buildContext tem o catálogo inteiro (users, movies, indexedMovies).
// Isso já está nas tabelas: guardamos só a "régua" (min/max, gêneros, médias).
const CATALOG_KEYS = ['users', 'movies', 'indexedMovies']

export function toNormalization(ctx) {
  return Object.fromEntries(Object.entries(ctx).filter(([k]) => !CATALOG_KEYS.includes(k)))
}

/** Remonta o contexto: régua salva + filmes do banco que a régua conhece. */
export function toContext(normalization, movies) {
  // Filme cadastrado DEPOIS do treino não tem média de idade/nota nessa régua:
  // fica de fora até o próximo treino (senão viraria NaN no vetor).
  const known = movies.filter(m => m.id in normalization.averageAgePerMovie)
  return {
    ...normalization,
    movies: known,
    indexedMovies: Object.fromEntries(known.map(m => [m.id, m])),
  }
}

/** Serializa o modelo (camadas + pesos) sem tocar no disco. */
export async function serializeModel(model) {
  let artifacts
  await model.save(tf.io.withSaveHandler(async a => {
    artifacts = a
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } }
  }))
  const data = Array.isArray(artifacts.weightData)
    ? tf.io.CompositeArrayBuffer.join(artifacts.weightData)
    : artifacts.weightData
  return { topology: artifacts.modelTopology, weightSpecs: artifacts.weightSpecs, weights: Buffer.from(data) }
}

/** Carrega a versão ativa: { id, model, ctx, metrics } ou null se nunca treinou. */
export async function loadActiveModel(db) {
  const id = await catalog.getActiveModelId(db)
  if (id == null) return null
  const row = await catalog.getModelVersion(db, id)
  const buf = row.weights
  const weightData = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const model = await tf.loadLayersModel(tf.io.fromMemory({
    modelTopology: row.topology,
    weightSpecs: row.weight_specs,
    weightData,
  }))
  const ctx = toContext(row.normalization, await catalog.getMovies(db))
  return { id, model, ctx, metrics: row.metrics, createdAt: row.created_at }
}
