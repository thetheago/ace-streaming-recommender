// =============================================================================
// 🔎 VETORES: da GPU para o banco, e do banco de volta para a rede
// =============================================================================
// ROTEIRO-PARTE-2.md, etapas 8 e 12.
// =============================================================================

import { encodeMovie } from './features.js'
import { predictScores } from './model.js'

// ETAPA 8
// Recebe: o contexto.
// Devolve: [{ movieId, vector: number[] }], um item por filme do catálogo.
export async function exportMovieVectors(ctx) {
  // tf.tidy libera todos os tensores intermediários (um por filme) ao sair.
  // Só o tensor devolvido sobrevive, e esse nós liberamos à mão logo abaixo.
  const matrix = tf.tidy(() => tf.stack(ctx.movies.map(movie => encodeMovie(movie, ctx))))

  // Uma leitura só da GPU para a matriz inteira (ler 200 vezes custaria 200 viagens).
  // array() é assíncrono: não trava a thread enquanto a GPU entrega os dados.
  const rows = await matrix.array()
  matrix.dispose()

  return ctx.movies.map((movie, i) => ({ movieId: movie.id, vector: rows[i] }))
}

// ETAPA 12
// Recebe: modelo treinado, contexto, usuário e os ids que o banco trouxe.
// Devolve: [{ movieId, score }] só para esses ids (score de 0 a 1).
export async function rankCandidates(model, ctx, user, candidateIds) {
  // Reaproveita a etapa 7 sem copiar código: predictScores avalia "todos os filmes
  // de ctx.movies". Basta entregar um contexto em que o catálogo são só os candidatos.
  const wanted = new Set(candidateIds)
  const candidates = ctx.movies.filter(movie => wanted.has(movie.id))
  if (candidates.length === 0) return []
  return predictScores(model, { ...ctx, movies: candidates }, user)
}
