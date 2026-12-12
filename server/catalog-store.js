// =============================================================================
// 🎬 CATÁLOGO E MODELO NO BANCO (infraestrutura: não precisa mexer)
// =============================================================================
// Tabelas do catálogo (filmes, usuários, notas) e das versões do modelo treinado.
// Os VETORES ficam no vector-store.js (Parte 2 do roteiro: esse é seu).
//
// Por que o modelo guarda a "normalização" (o contexto do buildContext) junto
// com os pesos: a rede só entende números na régua em que treinou (min/max,
// ordem dos gêneros, médias). Pesos de uma versão + régua de outra = lixo.
// =============================================================================

export async function createCatalogSchema(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS movies (
      id          integer PRIMARY KEY,
      title       text    NOT NULL,
      year        integer NOT NULL,
      genres      text[]  NOT NULL,
      duration    integer NOT NULL,
      popularity  real    NOT NULL,
      maturity    text,
      synopsis    text,
      poster      text
    );
    CREATE TABLE IF NOT EXISTS users (
      id    integer PRIMARY KEY,
      name  text    NOT NULL,
      age   integer NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ratings (
      user_id     integer     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      movie_id    integer     NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
      rating      real        NOT NULL CHECK (rating BETWEEN 0.5 AND 5),
      created_at  timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, movie_id)
    );
    CREATE TABLE IF NOT EXISTS model_versions (
      id             serial      PRIMARY KEY,
      created_at     timestamptz NOT NULL DEFAULT now(),
      topology       jsonb       NOT NULL,  -- as camadas (model.json)
      weight_specs   jsonb       NOT NULL,  -- nome/forma/tipo de cada tensor de pesos
      weights        bytea       NOT NULL,  -- os números dos pesos (weights.bin)
      normalization  jsonb       NOT NULL,  -- o contexto do buildContext, sem o catálogo
      metrics        jsonb       NOT NULL DEFAULT '{}',
      active         boolean     NOT NULL DEFAULT false
    );
    -- no máximo UMA versão ativa por vez
    CREATE UNIQUE INDEX IF NOT EXISTS model_versions_one_active ON model_versions (active) WHERE active;
  `)
}

// ---------- catálogo ----------

export async function upsertMovies(db, movies) {
  for (const m of movies) {
    await db.query(
      `INSERT INTO movies (id, title, year, genres, duration, popularity, maturity, synopsis, poster)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE SET title = $2, year = $3, genres = $4, duration = $5,
         popularity = $6, maturity = $7, synopsis = $8, poster = $9`,
      [m.id, m.title, m.year, m.genres, m.duration, m.popularity, m.maturity, m.synopsis, m.poster],
    )
  }
}

export async function upsertUsers(db, users) {
  for (const u of users) {
    await db.query(
      `INSERT INTO users (id, name, age) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET name = $2, age = $3`,
      [u.id, u.name, u.age],
    )
    for (const h of u.history) await upsertRating(db, u.id, h.movieId, h.rating)
  }
}

export async function upsertRating(db, userId, movieId, rating) {
  await db.query(
    `INSERT INTO ratings (user_id, movie_id, rating) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, movie_id) DO UPDATE SET rating = $3, created_at = now()`,
    [userId, movieId, rating],
  )
}

export async function deleteRating(db, userId, movieId) {
  await db.query('DELETE FROM ratings WHERE user_id = $1 AND movie_id = $2', [userId, movieId])
}

export async function getMovies(db) {
  const { rows } = await db.query('SELECT * FROM movies ORDER BY id')
  return rows
}

/** Usuários no mesmo formato do users.json: { id, name, age, history: [{ movieId, rating }] }. */
export async function getUsers(db, { userId } = {}) {
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.age,
            COALESCE(json_agg(json_build_object('movieId', r.movie_id, 'rating', r.rating)
                     ORDER BY r.created_at) FILTER (WHERE r.movie_id IS NOT NULL), '[]') AS history
       FROM users u LEFT JOIN ratings r ON r.user_id = u.id
      WHERE $1::int IS NULL OR u.id = $1
      GROUP BY u.id ORDER BY u.id`,
    [userId ?? null],
  )
  return rows
}

// ---------- versões do modelo ----------

export async function saveModelVersion(db, { topology, weightSpecs, weights, normalization, metrics }) {
  const { rows } = await db.query(
    `INSERT INTO model_versions (topology, weight_specs, weights, normalization, metrics)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [topology, JSON.stringify(weightSpecs), weights, normalization, metrics],
  )
  return rows[0].id
}

export async function activateModelVersion(db, id) {
  await db.query('UPDATE model_versions SET active = false WHERE active')
  await db.query('UPDATE model_versions SET active = true WHERE id = $1', [id])
}

export async function getActiveModelId(db) {
  const { rows } = await db.query('SELECT id FROM model_versions WHERE active')
  return rows[0]?.id ?? null
}

export async function getModelVersion(db, id) {
  const { rows } = await db.query('SELECT * FROM model_versions WHERE id = $1', [id])
  return rows[0] ?? null
}
