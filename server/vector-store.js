// =============================================================================
// 🗄️ BANCO DE VETORES (Postgres + pgvector)
// =============================================================================
// ✍️  ESTE ARQUIVO É SEU (ROTEIRO-PARTE-2.md, etapas 9 a 11).
//
// Aqui só existe o CONTRATO. `db` é um cliente do pacote pg: await db.query(sql, valores).
// Quem abre e fecha a transação é a API: não use BEGIN/COMMIT aqui.
// Docs: https://github.com/pgvector/pgvector
// =============================================================================

import { todo } from '../src/ml/todo.js'

// ETAPA 9
// Recebe: o cliente e quantos números tem cada vetor.
// Efeito: deixa o banco pronto para guardar os vetores. Pode ser chamada várias vezes.
export async function createSchema(db, dimensions) {
  todo('createSchema', 9)
}

// ETAPA 10
// Recebe: o cliente e [{ movieId, vector: number[] }].
// Efeito: depois dela, o banco tem exatamente a versão mais recente de cada filme recebido.
export async function saveMovieVectors(db, items) {
  todo('saveMovieVectors', 10)
}

// ETAPA 11
// Recebe: o cliente, um vetor de consulta, quantos resultados e ids a ignorar.
// Devolve: [{ movieId, distance }] (números), do mais parecido ao menos parecido.
export async function searchSimilar(db, vector, { limit, excludeIds }) {
  todo('searchSimilar', 11)
}
