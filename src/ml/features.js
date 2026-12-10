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

  // Média de notas por FILME (viés do filme: amado × fraco). Mesmo padrão de
  // soma + contagem por id da idade. Régua 0.5–5: a escala de notas do Kaggle.
  // (A média do USUÁRIO é calculada no encodeUser, direto do histórico dele,
  // porque o histórico pode mudar na interface depois do buildContext.)
  // Limitação conhecida: as médias incluem a nota que depois vira gabarito (leakage
  // pequeno: ~100 notas por filme, então uma nota pesa pouco).
  const movieRatingSums = {}, movieRatingCounts = {}
  let allRatingsSum = 0, allRatingsCount = 0

  users.forEach(user => {
      user.history.forEach(({ movieId, rating }) => {
          movieRatingSums[movieId] = (movieRatingSums[movieId] || 0) + rating
          movieRatingCounts[movieId] = (movieRatingCounts[movieId] || 0) + 1
          allRatingsSum += rating
          allRatingsCount++
      })
  })

  // sem nenhuma nota (cold start / filme nunca avaliado): usa a média geral da plataforma
  const averageRating = normalize(allRatingsSum / (allRatingsCount || 1), 0.5, 5)
  const avgOrDefault = (sums, counts, id) =>
      counts[id] ? normalize(sums[id] / counts[id], 0.5, 5) : averageRating

  const averageRatingPerMovie = Object.fromEntries(
      movies.map(movie => [movie.id, avgOrDefault(movieRatingSums, movieRatingCounts, movie.id)])
  )

  const indexedMovies = Object.fromEntries(movies.map(movie => [movie.id, movie]))

  return {
    indexedMovies,
    users,
    movies,
    maxMovieDuration,
    minMovieDuration,
    genres,
    genresWithIndex,
    maxPopularity,
    minPopularity,
    maxYear,
    minYear,
    maxUserAge,
    minUserAge,
    averageUserAge,
    averageAgePerMovie,
    averageRating,
    averageRatingPerMovie,
    // age + rating + duration + popularity + year + genres
    dimensions: 1 + 1 + 1 + 1 + 1 + genres.length
  }
  
}

// ETAPA 2
// Recebe: um filme e o seu contexto.
// Devolve: tf.Tensor1D com ctx.dimensions posições.
export function encodeMovie(movie, ctx) {
  

  // Antes: mas mudamos pq criar tensor aloca coisa na GPU e o GB nao coleta sozinho, com o exmeplo abaixo cria um tensor somente

  // const duration   = tf.tensor1d([normalize(movie.duration, ctx.minMovieDuration, ctx.maxMovieDuration)]);
  // const popularity = tf.tensor1d([normalize(movie.popularity, ctx.minPopularity, ctx.maxPopularity)]);
  // const year       = tf.tensor1d([normalize(movie.year, ctx.minYear, ctx.maxYear)]);
  // const genres     = tf.tensor1d(ctx.genres.map(genre => movie.genres.includes(genre) ? 1 : 0));

  // return tf.concat1d([age, duration, popularity, year, genres]);

  const age = ctx.averageAgePerMovie[movie.id];
  const rating = ctx.averageRatingPerMovie[movie.id] ?? ctx.averageRating; // o quanto o filme costuma receber
  const duration = normalize(movie.duration, ctx.minMovieDuration, ctx.maxMovieDuration);
  const popularity = normalize(movie.popularity, ctx.minPopularity, ctx.maxPopularity);
  const year = normalize(movie.year, ctx.minYear, ctx.maxYear);
  const genres = ctx.genres.map(genre => movie.genres.includes(genre) ? 1 : 0);

  return tf.tensor1d([age, rating, duration, popularity, year, ...genres]);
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
  
  const age = normalize(user.age, ctx.minUserAge, ctx.maxUserAge);

  if (user.history.length === 0) {
    // age + rating + duration + popularity + year + genres
    // sem histórico não há "jeito de dar nota": assume a média geral da plataforma
    const rating     = ctx.averageRating;

    const duration   = normalize((ctx.maxMovieDuration + ctx.minMovieDuration) / 2, ctx.minMovieDuration, ctx.maxMovieDuration);
    const popularity = normalize((ctx.maxPopularity + ctx.minPopularity) / 2, ctx.minPopularity, ctx.maxPopularity);
    const year       = normalize((ctx.maxYear + ctx.minYear) / 2, ctx.minYear, ctx.maxYear);
    const genres     = ctx.genres.map(() => 0);

    return tf.tensor1d([age, rating, duration, popularity, year, ...genres]);
  }

  // Média PONDERADA pela nota: cada filme conta proporcionalmente ao quanto o
  // usuário gostou dele. Um filme com nota 1 quase não puxa o perfil; um com
  // nota 5 puxa bastante. (Média simples trataria o filme odiado igual aos outros.)
  //
  // Fazemos a conta com arrays comuns (e não com tensores) pelo mesmo motivo do
  // encodeMovie: o garbage collector cuida dos arrays, e no final criamos UM
  // único tensor, o que devolvemos.
  const weightedSums = new Array(ctx.dimensions).fill(0) // soma de (valor × nota), por coluna
  let ratingSum = 0                                     // soma das notas (o "peso total")

  for (const { movieId, rating } of user.history) {
    const movieTensor = encodeMovie(ctx.indexedMovies[movieId], ctx)
    const values = movieTensor.dataSync() // copia os números do tensor para um array comum
    movieTensor.dispose()                 // recebemos o tensor do encodeMovie, então somos nós que liberamos

    values.forEach((value, column) => {
      weightedSums[column] += value * rating
    })
    ratingSum += rating
  }

  // Divide pela SOMA das notas (não pela quantidade de filmes): assim o resultado
  // continua na escala 0–1, como se as notas fossem "quantas vezes" o filme conta.
  const profile = weightedSums.map(sum => sum / ratingSum)

  // f0 do filme é a idade do PÚBLICO; no usuário, trocamos pela idade DELE,
  // na mesma régua (min/max de usuários), para as posições significarem o mesmo.
  profile[0] = age

  // f1 do filme é o quanto ele costuma RECEBER; no usuário, o quanto ele costuma DAR
  // (viés do usuário: generoso × exigente). Mesma régua 0.5–5.
  // Limitação conhecida: inclui a nota que vira gabarito (~70 notas por usuário, pesa pouco).
  const userAverage = user.history.reduce((acc, h) => acc + h.rating, 0) / user.history.length
  profile[1] = normalize(userAverage, 0.5, 5)

  // limitação conhecida: o perfil usa TODOS os filmes do histórico, inclusive o
  // que depois vira gabarito no treino (etapa 4). Versão "de livro": separar o histórico.
  return tf.tensor1d(profile)
}

// ETAPA 4
// Recebe: o contexto.
// Devolve: { xs, ys, inputDim }
//   xs: tf.Tensor2D, uma linha por exemplo
//   ys: tf.Tensor2D, a resposta certa de cada exemplo
//   inputDim: quantas colunas xs tem
export function createTrainingData(ctx) {
  const inputs  = []
  const results = []

  ctx.users
    .filter(user => user.history.length > 0)
    .forEach(user => {
      let userVector = encodeUser(user, ctx)
      let userProfile = userVector.dataSync()
      userVector.dispose()


      // Percorre o HISTÓRICO (e não o catálogo): cada item já traz o filme e a
      // nota, então não precisamos procurar nada. O lookup no indexedMovies é
      // direto pela chave, em vez de varrer a lista inteira (filter/some/find).
      user.history.forEach(({ movieId, rating }) => {
        const movieVector = encodeMovie(ctx.indexedMovies[movieId], ctx)
        const movieProfile = movieVector.dataSync()
        movieVector.dispose()

        inputs.push([...userProfile, ...movieProfile])
        // notas da base do Kaggle vão de 0.5 a 5 (meias estrelas)
        results.push(normalize(rating, 0.5, 5))
      })
    })

  return {
      xs: tf.tensor2d(inputs),
      ys: tf.tensor2d(results, [results.length, 1]),
      inputDim: ctx.dimensions * 2
      // tamanho = userVector + movieVector
  }


}
