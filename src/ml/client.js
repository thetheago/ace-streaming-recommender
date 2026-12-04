// Cliente do worker: transforma "mandar mensagem e esperar resposta" em Promises.
//
//   const recs = await ml.call('recommend', { user })   // request/response
//   ml.on('trainEpoch', ({ epoch, loss }) => ...)        // eventos contínuos
//
// Cada chamada leva um reqId; quando o worker responde com o mesmo reqId,
// resolvemos a Promise certa. É o mesmo padrão de um cliente HTTP, só que local.

export class RecommenderClient {
  #worker
  #pending = new Map()
  #listeners = new Map()
  #seq = 0

  constructor() {
    this.#worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })

    this.#worker.onmessage = ({ data }) => {
      if (data.reqId != null && this.#pending.has(data.reqId)) {
        const { resolve, reject } = this.#pending.get(data.reqId)
        this.#pending.delete(data.reqId)
        if (data.ok) resolve(data.result)
        else reject(Object.assign(new Error(data.error.message), data.error))
        return
      }
      this.#listeners.get(data.type)?.forEach(fn => fn(data))
    }

    // Erro ao CARREGAR o worker (ex.: erro de sintaxe em features.js ou model.js).
    this.#worker.onerror = event => {
      event.preventDefault?.()
      const error = new Error(
        'O worker não carregou. Provável erro de sintaxe/import em features.js ou model.js — veja o console do navegador (F12).',
      )
      error.name = 'WorkerLoadError'
      for (const { reject } of this.#pending.values()) reject(error)
      this.#pending.clear()
      this.#listeners.get('fatal')?.forEach(fn => fn(error))
    }
  }

  call(action, payload = {}) {
    const reqId = ++this.#seq
    return new Promise((resolve, reject) => {
      this.#pending.set(reqId, { resolve, reject })
      this.#worker.postMessage({ action, reqId, payload })
    })
  }

  on(type, fn) {
    if (!this.#listeners.has(type)) this.#listeners.set(type, new Set())
    this.#listeners.get(type).add(fn)
    return () => this.#listeners.get(type).delete(fn)
  }
}
