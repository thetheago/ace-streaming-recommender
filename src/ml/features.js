// =============================================================================
// 🧪 FEATURES: dos dados do streaming aos tensores
// =============================================================================
// ✍️  ESTE ARQUIVO É SEU (ROTEIRO.md, etapas 1 a 4).
//
// Aqui só existe o CONTRATO: o que cada função recebe e o que precisa devolver.
// O "como" é decisão sua. Crie quantas funções auxiliares quiser.
//
// Os dados estão em data/movies.json e data/users.json: abra e observe antes de codar.
// O TensorFlow.js está disponível na variável global `tf`.
// Docs: https://js.tensorflow.org/api/latest/
// =============================================================================

import { todo } from './todo.js'

// ETAPA 1
// Recebe: o catálogo e os usuários.
// Devolve: um objeto com tudo que você vai precisar consultar depois.
//   Obrigatório: `dimensions` (inteiro), quantos números descrevem UM filme.
//   O resto do objeto é projeto seu.
export function buildContext(movies, users) {
  todo('buildContext', 1)
}

// ETAPA 2
// Recebe: um filme e o seu contexto.
// Devolve: tf.Tensor1D com ctx.dimensions posições.
export function encodeMovie(movie, ctx) {
  todo('encodeMovie', 2)
}

// OPCIONAL: nomes das posições do vetor, na ordem em que você as montou (string[]).
// Só serve para o Inspetor de tensores ficar legível.
export function featureNames(ctx) {
  return null
}

// ETAPA 3
// Recebe: um usuário (com histórico cheio OU vazio) e o contexto.
// Devolve: tf.Tensor1D, sempre do mesmo tamanho.
export function encodeUser(user, ctx) {
  todo('encodeUser', 3)
}

// ETAPA 4
// Recebe: o contexto.
// Devolve: { xs, ys, inputDim }
//   xs: tf.Tensor2D, uma linha por exemplo
//   ys: tf.Tensor2D, a resposta certa de cada exemplo
//   inputDim: quantas colunas xs tem
export function createTrainingData(ctx) {
  todo('createTrainingData', 4)
}
