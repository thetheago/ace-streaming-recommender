// =============================================================================
// 🏋️ JOB DE TREINO OFFLINE  ·  npm run train
// =============================================================================
// Lê as notas do banco, roda o SEU código das etapas 1 a 6 (src/ml/) e grava uma
// nova versão: pesos + normalização em model_versions e, se a Parte 2 já estiver
// pronta, os vetores dos filmes no pgvector. No fim, ativa a versão nova.
// Numa aplicação real, isto rodaria agendado (ex.: toda madrugada).
// =============================================================================
import pg from 'pg'
import { tf, serializeModel, toNormalization } from '../server/model-io.js'
import * as catalog from '../server/catalog-store.js'
import * as store from '../server/vector-store.js'
import * as features from '../src/ml/features.js'
import * as modelLib from '../src/ml/model.js'
import * as vectorsLib from '../src/ml/vectors.js'

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()

try {
  const movies = await catalog.getMovies(db)
  const users = await catalog.getUsers(db)
  if (!movies.length) throw new Error('O banco está vazio. Rode antes: npm run db:seed')

  const ctx = features.buildContext(movies, users)
  const data = features.createTrainingData(ctx)
  const model = modelLib.createModel(data.inputDim)
  const { epochs } = modelLib.TRAINING_CONFIG
  console.log(`📚 ${data.xs.shape[0]} exemplos · ${model.countParams().toLocaleString('pt-BR')} parâmetros · ${epochs} épocas`)

  // baseline: chutar sempre a média do gabarito. O modelo precisa ganhar disso.
  const ys = data.ys.dataSync()
  const mean = ys.reduce((a, b) => a + b, 0) / ys.length
  const baselineMae = ys.reduce((a, v) => a + Math.abs(v - mean), 0) / ys.length

  let last = {}
  const started = Date.now()
  await modelLib.trainModel(model, data, (epoch, logs = {}) => {
    last = logs
    const val = logs.val_mae != null ? ` · val_mae ${logs.val_mae.toFixed(4)}` : ''
    console.log(`  época ${String(epoch + 1).padStart(3)}/${epochs} · loss ${logs.loss?.toFixed(4)}${val}`)
  })
  data.xs.dispose()
  data.ys.dispose()

  const metrics = {
    examples: ys.length,
    epochs,
    seconds: Math.round((Date.now() - started) / 1000),
    loss: last.loss, valLoss: last.val_loss, mae: last.mae, valMae: last.val_mae,
    baselineMae,
  }

  // Vetores dos filmes (Parte 2, etapas 8–10). Enquanto não estiverem prontos,
  // a recomendação usa só a rede, avaliando o catálogo inteiro.
  let vectors = null
  try {
    vectors = await vectorsLib.exportMovieVectors(ctx)
  } catch (err) {
    if (err.name !== 'TodoError') throw err
    console.log('⬜ exportMovieVectors ainda é TODO (Parte 2): versão salva sem vetores')
  }

  const saved = await serializeModel(model)
  await db.query('BEGIN')
  try {
    const id = await catalog.saveModelVersion(db, { ...saved, normalization: toNormalization(ctx), metrics })
    if (vectors?.length) {
      // SAVEPOINT: se as etapas 9/10 ainda forem TODO, desfaz só a parte dos vetores
      await db.query('SAVEPOINT vectors')
      try {
        await store.createSchema(db, vectors[0].vector.length)
        await store.saveMovieVectors(db, vectors)
      } catch (err) {
        if (err.name !== 'TodoError') throw err
        await db.query('ROLLBACK TO SAVEPOINT vectors')
        console.log(`⬜ ${err.message} · versão salva sem vetores`)
        vectors = null
      }
    }
    await catalog.activateModelVersion(db, id)
    await db.query('COMMIT')
    const stars = v => (v * 4.5).toFixed(2)
    console.log(`✅ versão ${id} ativa · val_mae ${metrics.valMae?.toFixed(4)} (~${stars(metrics.valMae ?? NaN)}⭐)` +
      ` × baseline ${baselineMae.toFixed(4)} (~${stars(baselineMae)}⭐) · ${metrics.seconds}s` +
      (vectors?.length ? ` · ${vectors.length} vetores no pgvector` : ''))
  } catch (err) {
    await db.query('ROLLBACK')
    throw err
  }
  model.dispose()
} finally {
  await db.end()
}
