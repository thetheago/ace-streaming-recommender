// Só para o editor: o worker carrega o TensorFlow.js pela CDN (worker.js),
// que cria a variável global `tf` em tempo de execução. O editor não lê URLs,
// então aqui dizemos a ele: "existe uma global `tf` com os tipos deste pacote".
// O pacote @tensorflow/tfjs é devDependency apenas para fornecer esses tipos.
import * as tfjs from '@tensorflow/tfjs'

declare global {
  const tf: typeof tfjs
}
