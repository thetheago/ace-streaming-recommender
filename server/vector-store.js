// =============================================================================
// 🗄️ BANCO DE VETORES (Postgres + pgvector)
// =============================================================================
// ROTEIRO-PARTE-2.md, etapas 9 a 11.
//
// `db` é um cliente do pacote pg: await db.query(sql, valores).
// Quem abre e fecha a transação é a API: não use BEGIN/COMMIT aqui.
// Docs: https://github.com/pgvector/pgvector
// =============================================================================

// O pgvector recebe vetores como texto no formato '[0.1,0.2,0.3]'.
// JSON.stringify de um array de números já produz exatamente isso.
const toPgVector = vector => JSON.stringify(Array.from(vector, Number))

// ETAPA 9
// Recebe: o cliente e quantos números tem cada vetor.
// Efeito: deixa o banco pronto para guardar os vetores. Pode ser chamada várias vezes.
export async function createSchema(db, dimensions) {
  // dimensions entra no SQL como texto (não dá para usar $1 em tipos),
  // então validamos antes: é a nossa proteção contra SQL injection aqui.
  if (!Number.isInteger(dimensions) || dimensions < 1 || dimensions > 2000)
    throw new Error(`dimensions inválido: ${dimensions}`)

  await db.query('CREATE EXTENSION IF NOT EXISTS vector')

  // Se as features mudaram (outro tamanho de vetor), a tabela antiga não serve mais:
  // os vetores velhos foram feitos com outra "régua". Recriamos do zero.
  const { rows } = await db.query(`
    SELECT format_type(a.atttypid, a.atttypmod) AS type
      FROM pg_attribute a
     WHERE a.attrelid = to_regclass('movie_vectors') AND a.attname = 'embedding'`)
  if (rows[0] && rows[0].type !== `vector(${dimensions})`)
    await db.query('DROP TABLE movie_vectors')

  // Só o id: título, capa etc. já moram na tabela movies. O banco de vetores é um índice.
  await db.query(`
    CREATE TABLE IF NOT EXISTS movie_vectors (
      movie_id   integer PRIMARY KEY,
      embedding  vector(${dimensions}) NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`)
}

// ETAPA 10
// Recebe: o cliente e [{ movieId, vector: number[] }].
// Efeito: depois dela, o banco tem exatamente a versão mais recente de cada filme recebido.
export async function saveMovieVectors(db, items) {
  if (items.length === 0) return
  // Um único INSERT com arrays paralelos ($1 = ids, $2 = vetores em texto).
  // unnest "desenrola" os arrays em linhas. Os valores vão como parâmetros: sem injection.
  // ON CONFLICT ... DO UPDATE = upsert: salvar duas vezes atualiza, não duplica.
  await db.query(
    `INSERT INTO movie_vectors (movie_id, embedding)
     SELECT id, emb::vector FROM unnest($1::int[], $2::text[]) AS t(id, emb)
     ON CONFLICT (movie_id) DO UPDATE
       SET embedding = EXCLUDED.embedding, updated_at = now()`,
    [items.map(i => i.movieId), items.map(i => toPgVector(i.vector))],
  )
}

// ETAPA 11
// Recebe: o cliente, um vetor de consulta, quantos resultados e ids a ignorar.
// Devolve: [{ movieId, distance }] (números), do mais parecido ao menos parecido.
export async function searchSimilar(db, vector, { limit, excludeIds = [] }) {
  // <=> é a distância de cosseno: compara a DIREÇÃO dos vetores, não o tamanho.
  // (<-> seria euclidiana, <#> produto interno negativo.)
  // Os já vistos são filtrados no banco: assim o LIMIT conta só filmes novos.
  const { rows } = await db.query(
    `SELECT movie_id, embedding <=> $1::vector AS distance
       FROM movie_vectors
      WHERE movie_id <> ALL($2::int[])
      ORDER BY distance
      LIMIT $3`,
    [toPgVector(vector), excludeIds, limit],
  )
  return rows.map(r => ({ movieId: r.movie_id, distance: Number(r.distance) }))
}
