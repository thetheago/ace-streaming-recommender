// =============================================================================
// 🔎 VETORES: da GPU para o banco, e do banco de volta para a rede
// =============================================================================
// ✍️  ESTE ARQUIVO É SEU (ROTEIRO-PARTE-2.md, etapas 8 e 12). Só existe o CONTRATO.
// =============================================================================

import { todo } from './todo.js'

// ETAPA 8
// Recebe: o contexto.
// Devolve: [{ movieId, vector: number[] }], um item por filme do catálogo.
export async function exportMovieVectors(ctx) {
  todo('exportMovieVectors', 8)
}

// ETAPA 12
// Recebe: modelo treinado, contexto, usuário e os ids que o banco trouxe.
// Devolve: [{ movieId, score }] só para esses ids (score de 0 a 1).
export async function rankCandidates(model, ctx, user, candidateIds) {
  todo('rankCandidates', 12)
}
