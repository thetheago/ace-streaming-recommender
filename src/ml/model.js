// =============================================================================
// 🧠 MODELO: arquitetura, treino e recomendação
// =============================================================================
// ✍️  ESTE ARQUIVO É SEU (ROTEIRO.md, etapas 5 a 7).
// Aqui só existe o CONTRATO. O TensorFlow.js está na variável global `tf`.
// Docs: https://js.tensorflow.org/api/latest/
// =============================================================================

import { todo } from './todo.js'

// Hiperparâmetros: valores que VOCÊ escolhe (a rede não os aprende).
// `epochs` é obrigatório porque o Laboratório o usa na barra de progresso.
// O valor abaixo é só um marcador. Escolha o seu e adicione outros que precisar.
export const TRAINING_CONFIG = {
  epochs: 100,
}

// ETAPA 5
// Recebe: quantos números entram na rede.
// Devolve: um modelo do TensorFlow.js pronto para ser treinado.
export function createModel(inputDim) {
  
  const model = tf.sequential();

  model.add(tf.layers.dense({ inputShape: [inputDim], units: 32, activation: 'relu' }));
  model.add(tf.layers.dense({ units: 1, activation: 'sigmoid' }));

  model.compile({
    optimizer: tf.train.adam(0.01),
    loss: 'meanSquaredError',
    metrics: ['mae']
  })

  return model
}

// ETAPA 6
// Recebe: o modelo, o objeto da etapa 4 e um callback.
// Efeito: o modelo termina treinado (esta função é assíncrona).
// Ao fim de cada época chame onEpochEnd(indiceDaEpoca, logs): é o que desenha os gráficos.
export async function trainModel(model, data, onEpochEnd) {


  return await model.fit(data.xs, data.ys, {
        epochs: TRAINING_CONFIG.epochs,
        batchSize: 32,
        shuffle: true,
        validationSplit: 0.2,
        callbacks: { onEpochEnd }
    })
}

// ETAPA 7
// Recebe: o modelo treinado, o contexto e um usuário.
// Devolve: [{ movieId, score }], um item para CADA filme do catálogo.
//   score é um número de 0 a 1. A ordem não importa (a interface ordena).
export async function predictScores(model, ctx, user) {
  todo('predictScores', 7)
}
