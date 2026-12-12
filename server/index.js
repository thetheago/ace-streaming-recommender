// API local entre o navegador e o Postgres. (Infraestrutura: não precisa mexer.)
// Catálogo, notas e recomendações com o modelo treinado pelo job (npm run train).
// O navegador não fala com o Postgres direto: o protocolo é outro e a senha ficaria exposta.
import Fastify from 'fastify'
import pg from 'pg'
import * as store from './vector-store.js'
import * as catalog from './catalog-store.js'
import * as recommender from './recommender.js'

const { DATABASE_URL, API_PORT = '3101', WEB_ORIGIN = 'http://localhost:3100' } = process.env
const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 4, connectionTimeoutMillis: 3000 })
pool.on('error', err => console.error('[db]', err.message))
const app = Fastify()

app.addHook('onRequest', async (req, reply) => {
  const { origin } = req.headers
  if (origin && origin !== WEB_ORIGIN) return reply.code(403).send({ message: 'origem não permitida' })
  reply.header('Access-Control-Allow-Origin', WEB_ORIGIN).header('Access-Control-Allow-Headers', 'content-type')
    .header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
})
app.options('/*', async (_req, reply) => reply.code(204).send())

app.setErrorHandler((err, _req, reply) => {
  const offline = ['ECONNREFUSED', 'ENOTFOUND'].includes(err.code) || /timeout/i.test(err.message)
  const code = err.validation ? 400 : err.statusCode ?? (err.name === 'TodoError' ? 501 : offline ? 503 : 500)
  if (code === 500) console.error(err)
  reply.code(code).send({
    name: err.name,
    message: offline ? 'O banco não respondeu. Rode: npm run db:up' : err.message,
    todo: err.todo ?? null,
  })
})

// Tudo ou nada: se algo falhar no meio, o banco volta ao estado anterior.
async function transaction(fn, { rollback = false } = {}) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const result = await fn(db)
    await db.query(rollback ? 'ROLLBACK' : 'COMMIT')
    return result
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
}

function assert(ok, message) {
  if (!ok) throw new Error(message)
}

function assertResults(rows, limit) {
  assert(Array.isArray(rows), 'searchSimilar deve devolver um array')
  for (const r of rows)
    assert(Number.isInteger(r.movieId) && Number.isFinite(r.distance), 'cada resultado deve ser { movieId, distance }, com números')
  assert(new Set(rows.map(r => r.movieId)).size === rows.length, 'há filme repetido no resultado: reveja a etapa 10')
  assert(rows.length <= limit, `pedi no máximo ${limit} resultado(s) e vieram ${rows.length}`)
}

const vector = { type: 'array', minItems: 1, maxItems: 2000, items: { type: 'number' } }

app.get('/health', async () => {
  await pool.query('CREATE EXTENSION IF NOT EXISTS vector')
  const { rows } = await pool.query("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
  return { pgvector: rows[0].extversion }
})

// Testa as funções num schema descartável, desfeito no final: nada fica gravado.
app.get('/check', async () => {
  await pool.query('CREATE EXTENSION IF NOT EXISTS vector')
  return transaction(
    async db => {
      await db.query('CREATE SCHEMA ace_check')
      await db.query('SET LOCAL search_path TO ace_check, public')
      const steps = []
      let blocked = null
      const step = async (id, n, label, fn) => {
        if (blocked) return steps.push({ id, n, label, status: 'blocked', detail: `Depende da etapa ${blocked}` })
        try {
          steps.push({ id, n, label, status: 'ok', detail: await fn() })
        } catch (err) {
          blocked = n
          steps.push({ id, n, label, status: err.name === 'TodoError' ? 'todo' : 'error', detail: err.message })
        }
      }
      await step('schema', 9, 'createSchema', async () => {
        await store.createSchema(db, 3)
        await store.createSchema(db, 3)
        return 'pode ser chamada mais de uma vez'
      })
      await step('save', 10, 'saveMovieVectors', async () => {
        await store.saveMovieVectors(db, [{ movieId: 1, vector: [1, 0, 0] }, { movieId: 2, vector: [1, 0, 0] }])
        await store.saveMovieVectors(db, [{ movieId: 2, vector: [0, 1, 0] }, { movieId: 3, vector: [0.9, 0.1, 0] }])
        return 'gravou sem erro (o conteúdo é conferido na etapa 11)'
      })
      await step('search', 11, 'searchSimilar', async () => {
        const all = await store.searchSimilar(db, [1, 0, 0], { limit: 10, excludeIds: [] })
        assertResults(all, 10)
        const ids = all.map(r => r.movieId).join(', ')
        assert(all.length === 3, `gravei 3 filmes e a busca trouxe ${all.length}`)
        assert(ids === '1, 3, 2', `a ordem esperada era 1, 3, 2 e veio ${ids}`)
        const some = await store.searchSimilar(db, [1, 0, 0], { limit: 1, excludeIds: [1] })
        assertResults(some, 1)
        assert(some[0]?.movieId === 3, 'ignorando o filme 1, o mais parecido deveria ser o 3')
        return 'ordem, limite e exclusão corretos'
      })
      return steps
    },
    { rollback: true },
  )
})

app.post('/vectors', {
  schema: {
    body: {
      type: 'object',
      required: ['items'],
      properties: {
        items: {
          type: 'array', minItems: 1, maxItems: 5000,
          items: { type: 'object', required: ['movieId', 'vector'], properties: { movieId: { type: 'integer' }, vector } },
        },
      },
    },
  },
}, async req => {
  const { items } = req.body
  const dimensions = items[0].vector.length
  assert(items.every(i => i.vector.length === dimensions), 'os vetores têm tamanhos diferentes entre si')
  await transaction(async db => {
    await store.createSchema(db, dimensions)
    await store.saveMovieVectors(db, items)
  })
  return { saved: items.length, dimensions }
})

app.post('/search', {
  schema: {
    body: {
      type: 'object',
      required: ['vector'],
      properties: {
        vector,
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 10 },
        excludeIds: { type: 'array', items: { type: 'integer' }, default: [] },
      },
    },
  },
}, async req => {
  const { vector: query, limit, excludeIds } = req.body
  return transaction(async db => {
    const rows = await store.searchSimilar(db, query, { limit, excludeIds })
    assertResults(rows, limit)
    return rows
  })
})

// ---------- catálogo, notas e recomendações (arquitetura em docs/arquitetura.png) ----------

app.get('/movies', async () => catalog.getMovies(pool))
app.get('/users', async () => catalog.getUsers(pool))

const ids = { type: 'object', required: ['userId', 'movieId'], properties: { userId: { type: 'integer' }, movieId: { type: 'integer' } } }

app.post('/ratings', {
  schema: { body: { ...ids, required: [...ids.required, 'rating'], properties: { ...ids.properties, rating: { type: 'number', minimum: 0.5, maximum: 5 } } } },
}, async req => {
  const { userId, movieId, rating } = req.body
  await catalog.upsertRating(pool, userId, movieId, rating)
  return { ok: true }
})

app.delete('/ratings/:userId/:movieId', { schema: { params: ids } }, async req => {
  await catalog.deleteRating(pool, req.params.userId, req.params.movieId)
  return { ok: true }
})

// versão ativa do modelo e as métricas do treino (null se nunca treinou)
app.get('/model', async () => recommender.modelInfo(pool))

app.get('/recommendations/:userId', {
  schema: {
    params: { type: 'object', properties: { userId: { type: 'integer' } } },
    querystring: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 } } },
  },
}, async req => transaction(db => recommender.recommend(db, req.params.userId, req.query.limit)))

await app.listen({ port: Number(API_PORT), host: '127.0.0.1' })
console.log(`API do Ace+ em http://localhost:${API_PORT}`)
