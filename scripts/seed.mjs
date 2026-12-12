// Popula o Postgres com data/movies.json e data/users.json.
// Uso: npm run db:seed   (pode rodar de novo: atualiza em vez de duplicar)
import { readFileSync } from 'node:fs'
import pg from 'pg'
import * as catalog from '../server/catalog-store.js'

const read = f => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)))
const movies = read('movies.json')
const users = read('users.json')

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
try {
  await db.query('BEGIN')
  await catalog.createCatalogSchema(db)
  await catalog.upsertMovies(db, movies)
  await catalog.upsertUsers(db, users)
  await db.query('COMMIT')
  const notas = users.reduce((n, u) => n + u.history.length, 0)
  console.log(`✅ ${movies.length} filmes, ${users.length} usuários e ${notas} notas no banco`)
} catch (err) {
  await db.query('ROLLBACK')
  throw err
} finally {
  await db.end()
}
