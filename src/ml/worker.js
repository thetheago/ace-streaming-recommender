// =============================================================================
// ⚙️ WORKER — roda o TensorFlow.js fora da thread da interface
// =============================================================================
// (Infraestrutura — você não precisa mexer aqui, mas vale ler!)
//
// Por que um Web Worker? Treinar uma rede neural é pesado. Se rodasse na thread
// principal, a página travaria durante o treino. O worker roda em paralelo e
// conversa com a UI só por mensagens (postMessage), como um microserviço local.
//
//   UI (main.js)  ──postMessage({ action, payload })──►  worker
//   UI            ◄──postMessage({ reqId, ok, result })──  worker   (resposta)
//   UI            ◄──postMessage({ type: 'trainEpoch' })──  worker   (eventos)
//
// Este arquivo só faz a "cola": chama as funções que VOCÊ escreve em
// features.js e model.js, valida o que elas retornam e reporta para a UI.
// =============================================================================

import 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js'
import * as features from './features.js'
import * as modelLib from './model.js'
import * as vectorsLib from './vectors.js'

let movies = []
let users = []
let ctx = null // contexto usado no último treino
let model = null // modelo treinado (ou null)

const emit = (type, data = {}) => postMessage({ type, ...data })
const emitMemory = () => emit('memory', tf.memory())

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function assertVector(t, size, fnName) {
  assert(t instanceof tf.Tensor, `${fnName} deve retornar um tf.Tensor (recebi: ${t === undefined ? 'undefined — esqueceu o return?' : typeof t})`)
  assert(t.rank === 1, `${fnName} deve retornar um tensor 1D (rank 1), mas veio rank ${t.rank} com shape [${t.shape}]`)
  assert(t.shape[0] === size, `${fnName} retornou ${t.shape[0]} posições, mas eram esperadas ${size}`)
}

async function exportVectors() {
  const items = await vectorsLib.exportMovieVectors(features.buildContext(movies, users))
  assert(Array.isArray(items), 'exportMovieVectors deve devolver um array')
  assert(new Set(items.map(i => i.movieId)).size === movies.length && items.length === movies.length, `esperava 1 item para cada um dos ${movies.length} filmes`)
  const size = items[0].vector?.length
  for (const { vector } of items)
    assert(Array.isArray(vector) && vector.length === size && size > 0 && vector.every(Number.isFinite), 'cada `vector` deve ser um array comum de números, todos do mesmo tamanho')
  return items
}

const handlers = {
  async init(payload) {
    movies = payload.movies
    users = payload.users
    await tf.ready()
    return { tfVersion: tf.version.tfjs, backend: tf.getBackend() }
  },

  // Roda cada função do aluno com dados reais e diz o que está ok / pendente / quebrado.
  async check(payload) {
    if (payload?.users) users = payload.users
    const steps = []
    const add = (id, label, status, detail) => steps.push({ id, label, status, detail })
    const fail = (id, label, err) =>
      add(id, label, err.name === 'TodoError' ? 'todo' : 'error', err.message)

    let c = null
    let inputDim = null
    let outputDim = null
    const watcher = users.find(u => u.history.length) ?? users[0]

    // 1 — buildContext
    try {
      c = features.buildContext(movies, users)
      assert(c && typeof c === 'object', 'buildContext deve retornar um objeto')
      assert(Number.isInteger(c.dimensions) && c.dimensions > 0, 'o contexto precisa de `dimensions` (inteiro > 0)')
      add('context', 'buildContext', 'ok', `${c.dimensions} dimensões por filme`)
    } catch (err) {
      fail('context', 'buildContext', err)
    }

    // 2 — encodeMovie
    if (!c) add('movie', 'encodeMovie', 'blocked', 'Depende da etapa 1')
    else {
      try {
        const t = features.encodeMovie(movies[0], c)
        assertVector(t, c.dimensions, 'encodeMovie')
        const values = await t.data()
        t.dispose()
        assert([...values].every(Number.isFinite), 'o vetor tem NaN/Infinity: alguma conta deu inválida')
        const lo = Math.min(...values).toFixed(2)
        const hi = Math.max(...values).toFixed(2)
        add('movie', 'encodeMovie', 'ok', `shape [${c.dimensions}], valores de ${lo} a ${hi}. Essa faixa faz sentido para você?`)
      } catch (err) {
        fail('movie', 'encodeMovie', err)
        c.broken = true
      }
    }

    // 3 — encodeUser (com histórico e cold start)
    if (!c || c.broken) add('user', 'encodeUser', 'blocked', 'Depende da etapa 2')
    else {
      try {
        const t1 = features.encodeUser(watcher, c)
        assert(t1 instanceof tf.Tensor, 'encodeUser deve retornar um tf.Tensor')
        const size = t1.shape[0]
        assertVector(t1, size, 'encodeUser')
        t1.dispose()
        const t2 = features.encodeUser({ id: -1, name: 'Teste', age: 30, history: [] }, c)
        assertVector(t2, size, 'encodeUser (usuário sem histórico)')
        const cold = await t2.data()
        t2.dispose()
        assert([...cold].every(Number.isFinite), 'usuário sem histórico gerou NaN/Infinity: trate esse caso')
        add('user', 'encodeUser', 'ok', 'funciona com e sem histórico')
      } catch (err) {
        fail('user', 'encodeUser', err)
        c.broken = true
      }
    }

    // 4 — createTrainingData
    if (!c || c.broken) add('data', 'createTrainingData', 'blocked', 'Depende da etapa 3')
    else {
      try {
        const d = features.createTrainingData(c)
        assert(d?.xs instanceof tf.Tensor && d?.ys instanceof tf.Tensor, 'retorne { xs, ys, inputDim } com xs e ys sendo tensores')
        assert(d.xs.rank === 2, `xs deve ser 2D [exemplos, features], veio shape [${d.xs.shape}]`)
        assert(d.xs.shape[1] === d.inputDim, `xs tem ${d.xs.shape[1]} colunas, mas inputDim = ${d.inputDim}`)
        assert(d.ys.rank === 2, `ys deve ser 2D, veio shape [${d.ys.shape}]`)
        outputDim = d.ys.shape[1]
        assert(d.xs.shape[0] === d.ys.shape[0], `xs tem ${d.xs.shape[0]} exemplos e ys tem ${d.ys.shape[0]} — deveriam ser iguais`)
        inputDim = d.inputDim
        add('data', 'createTrainingData', 'ok', `${d.xs.shape[0]} exemplos × ${d.inputDim} números por exemplo`)
        d.xs.dispose()
        d.ys.dispose()
      } catch (err) {
        fail('data', 'createTrainingData', err)
      }
    }

    // 5 — createModel
    if (!inputDim) add('model', 'createModel', 'blocked', 'Depende da etapa 4')
    else {
      try {
        const m = modelLib.createModel(inputDim)
        assert(m && typeof m.predict === 'function', 'createModel deve retornar um modelo do TensorFlow.js')
        assert(m.optimizer, 'o modelo existe, mas ainda não está pronto para treinar')
        const out = m.outputs[0].shape
        assert(out[out.length - 1] === outputDim, `a rede devolve ${out[out.length - 1]} número(s) por exemplo, mas sua resposta certa (ys) tem ${outputDim}`)
        add('model', 'createModel', 'ok', `${m.countParams().toLocaleString('pt-BR')} parâmetros treináveis`)
        m.dispose()
      } catch (err) {
        fail('model', 'createModel', err)
      }
    }

    // 6 e 7 — trainModel / predictScores: só dá pra validar de verdade treinando.
    // Aqui só descobrimos se ainda são TODO (chamando com argumentos inválidos).
    for (const [id, label, call] of [
      ['train', 'trainModel', () => modelLib.trainModel(null, null, () => {})],
      ['predict', 'predictScores', () => modelLib.predictScores(null, c, watcher)],
    ]) {
      const isDone = (id === 'train' && model) || (id === 'predict' && model && ctx?.lastPredictOk)
      if (isDone) {
        add(id, label, 'ok', id === 'train' ? 'modelo treinado' : 'recomendações geradas')
        continue
      }
      try {
        await call()
        add(id, label, 'pending', 'Implementada — treine no Laboratório para validar')
      } catch (err) {
        if (err.name === 'TodoError') add(id, label, 'todo', err.message)
        else add(id, label, 'pending', 'Implementada — treine no Laboratório para validar')
      }
    }

    emitMemory()
    return steps
  },

  async checkVectors(payload) {
    users = payload.users
    const steps = []
    const fail = (n, label, err) => steps.push({ n, label, status: err.name === 'TodoError' ? 'todo' : 'error', detail: err.message })
    try {
      const items = await exportVectors()
      steps.push({ n: 8, label: 'exportMovieVectors', status: 'ok', detail: `${items.length} vetores de ${items[0].vector.length} números` })
    } catch (err) {
      fail(8, 'exportMovieVectors', err)
    }
    try {
      if (!model) {
        await vectorsLib.rankCandidates(null, null, null, []).catch(err => { if (err.name === 'TodoError') throw err })
        steps.push({ n: 12, label: 'rankCandidates', status: 'pending', detail: 'Treine o modelo para validar' })
      } else {
        const ranked = await handlers.rank({ user: users[0], candidateIds: [movies[3].id, movies[0].id] })
        steps.push({ n: 12, label: 'rankCandidates', status: 'ok', detail: `${ranked.length} candidatos avaliados` })
      }
    } catch (err) {
      fail(12, 'rankCandidates', err)
    }
    emitMemory()
    return steps
  },

  async exportVectors(payload) {
    users = payload.users
    return exportVectors()
  },

  async rank({ user, candidateIds }) {
    assert(model, 'O modelo ainda não foi treinado')
    assert(candidateIds.length, 'O banco não trouxe nenhum candidato. Você já salvou os vetores?')
    const scores = await vectorsLib.rankCandidates(model, ctx, user, candidateIds)
    assert(Array.isArray(scores), 'rankCandidates deve devolver um array [{ movieId, score }]')
    const same = scores.length === candidateIds.length && candidateIds.every(id => scores.some(s => s.movieId === id))
    assert(same, 'rankCandidates deve devolver exatamente os candidatos recebidos')
    assert(scores.every(s => s.score >= 0 && s.score <= 1), 'há scores inválidos ou fora de 0 a 1')
    emitMemory()
    return scores.map(({ movieId, score }) => ({ movieId, score: Number(score) })).sort((a, b) => b.score - a.score)
  },

  // Devolve o vetor de um filme ou usuário para o inspetor de tensores.
  async inspect({ kind, movieId, user }) {
    const c = features.buildContext(movies, users)
    const t = kind === 'movie'
      ? features.encodeMovie(movies.find(m => m.id === movieId), c)
      : features.encodeUser(user, c)
    const values = Array.from(await t.data())
    const shape = t.shape
    t.dispose()
    let names = null
    try { names = features.featureNames(c) } catch { names = null }
    emitMemory()
    return { values, shape, names }
  },

  async train(payload) {
    users = payload.users
    model?.dispose()
    model = null

    ctx = features.buildContext(movies, users)
    const data = features.createTrainingData(ctx)
    const m = modelLib.createModel(data.inputDim)
    const { epochs } = modelLib.TRAINING_CONFIG

    emit('trainStart', { epochs, samples: data.xs.shape[0], params: m.countParams() })
    try {
      await modelLib.trainModel(m, data, (epoch, logs = {}) => {
        emit('trainEpoch', {
          epoch: epoch + 1,
          epochs,
          loss: logs.loss,
          valLoss: logs.val_loss,
          // a métrica depende do compile: 'mae' (regressão) ou 'accuracy' (classificação)
          metricName: logs.mae != null ? 'mae' : 'accuracy',
          metric: logs.mae ?? logs.acc ?? logs.accuracy,
          valMetric: logs.val_mae ?? logs.val_acc ?? logs.val_accuracy,
        })
      })
    } catch (err) {
      m.dispose()
      throw err
    } finally {
      data.xs.dispose()
      data.ys.dispose()
    }
    model = m
    emitMemory()
    return { epochs }
  },

  async recommend({ user }) {
    assert(model, 'O modelo ainda não foi treinado')
    const scores = await modelLib.predictScores(model, ctx, user)
    assert(Array.isArray(scores), 'predictScores deve retornar um array [{ movieId, score }]')
    assert(scores.length === movies.length, `predictScores retornou ${scores.length} itens, mas o catálogo tem ${movies.length} filmes`)
    const list = scores
      .map(({ movieId, score }) => ({ movieId, score: Number(score) }))
      .sort((a, b) => b.score - a.score)
    assert(list.every(r => Number.isFinite(r.score)), 'há scores NaN')
    assert(list.every(r => r.score >= 0 && r.score <= 1), 'há scores fora de 0 a 1')
    ctx.lastPredictOk = true
    emitMemory()
    return list
  },
}

self.onmessage = async ({ data }) => {
  const { action, reqId, payload } = data
  try {
    const handler = handlers[action]
    if (!handler) throw new Error(`Ação desconhecida: ${action}`)
    const result = await handler(payload)
    postMessage({ reqId, ok: true, result })
  } catch (err) {
    if (err.name !== 'TodoError') console.error(`[worker:${action}]`, err)
    postMessage({
      reqId,
      ok: false,
      error: { name: err.name, message: err.message, todo: err.todo ?? null },
    })
  }
}
