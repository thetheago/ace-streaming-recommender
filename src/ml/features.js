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

const normalize = (value, min, max) => (value - min) / ((max - min) || 1)

// ETAPA 1
// Recebe: o catálogo e os usuários.
// Devolve: um objeto com tudo que você vai precisar consultar depois.
//   Obrigatório: `dimensions` (inteiro), quantos números descrevem UM filme.
//   O resto do objeto é projeto seu.
export function buildContext(movies, users) {

  // Ta.. quais informacoes vou precisar no contexto


  // Filme
  const maxMovieDuration     = Math.max(...movies.map(m => m.duration))
  const minMovieDuration     = Math.min(...movies.map(m => m.duration))

  const genres = [...new Set(movies.flatMap(m => m.genres))].sort()
  const genresWithIndex = Object.fromEntries(genres.map((genre, index) => [genre, index]))

  const maxPopularity = Math.max(...movies.map(m => m.popularity))
  const minPopularity = Math.min(...movies.map(m => m.popularity))

  const maxYear = Math.max(...movies.map(m => m.year))
  const minYear = Math.min(...movies.map(m => m.year))

  // Usuario
  const maxUserAge = Math.max(...users.map(u => u.age))
  const minUserAge = Math.min(...users.map(u => u.age))
  const averageUserAge = users.reduce((acc, u) => acc + u.age, 0) / users.length

  const ageSums = {}
  const ageCounts = {}

  // Computar a media de idades dos usuarios por filme
  users.forEach(user => {
      user.history.forEach(m => {
          ageSums[m.movieId] = (ageSums[m.movieId] || 0) + user.age
          ageCounts[m.movieId] = (ageCounts[m.movieId] || 0) + 1
      })
  })

  const averageAgePerMovie = Object.fromEntries(
      movies.map(movie => {
          const avg = ageCounts[movie.id] ?
              ageSums[movie.id] / ageCounts[movie.id] :
              averageUserAge

          return [movie.id, normalize(avg, minUserAge, maxUserAge)]
      })
  )

  const moviesWithIndex = Object.fromEntries(movies.map((movie, index) => [movie.id, index]))
  
  return {
    movies,
    users,
    maxMovieDuration,
    minMovieDuration,
    genres,
    genresWithIndex,
    maxPopularity,
    minPopularity,
    maxYear,
    minYear,
    averageAgePerMovie,
    moviesWithIndex,
    // age + duration + popularity + year + genres
    dimensions: 1 + 1 + 1 + 1 + genres.length
  }
  
}

// ETAPA 2
// Recebe: um filme e o seu contexto.
// Devolve: tf.Tensor1D com ctx.dimensions posições.
export function encodeMovie(movie, ctx) {
  

  // Antes: mas mudamos pq criar tensor aloca coisa na GPU e o GB nao coleta sozinho, com o exmeplo abaixo cria um tensor somente

  // const age        = tf.tensor1d([ctx.averageAgePerMovie[movie.id]]);
  // const duration   = tf.tensor1d([normalize(movie.duration, ctx.minMovieDuration, ctx.maxMovieDuration)]);
  // const popularity = tf.tensor1d([normalize(movie.popularity, ctx.minPopularity, ctx.maxPopularity)]);
  // const year       = tf.tensor1d([normalize(movie.year, ctx.minYear, ctx.maxYear)]);
  // const genres     = tf.tensor1d(ctx.genres.map(genre => movie.genres.includes(genre) ? 1 : 0));

  // return tf.concat1d([age, duration, popularity, year, genres]);

  const age = ctx.averageAgePerMovie[movie.id];
  const duration = normalize(movie.duration, ctx.minMovieDuration, ctx.maxMovieDuration);
  const popularity = normalize(movie.popularity, ctx.minPopularity, ctx.maxPopularity);
  const year = normalize(movie.year, ctx.minYear, ctx.maxYear);
  const genres = ctx.genres.map(genre => movie.genres.includes(genre) ? 1 : 0);

  return tf.tensor1d([age, duration, popularity, year, ...genres]);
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
