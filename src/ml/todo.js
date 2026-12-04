// Marcador de "exercício pendente".
// Quando uma função ainda não foi implementada, ela chama todo(...) e lança um TodoError.
// O worker reconhece esse erro e o Laboratório mostra a etapa como "⬜ pendente"
// (em vez de um erro vermelho), apontando qual etapa do ROTEIRO.md fazer.

export class TodoError extends Error {
  constructor(fn, etapa) {
    super(`${fn}() ainda não foi implementada — veja a Etapa ${etapa} do ${etapa >= 8 ? 'ROTEIRO-PARTE-2.md' : 'ROTEIRO.md'}`)
    this.name = 'TodoError'
    this.todo = { fn, etapa }
  }
}

export function todo(fn, etapa) {
  throw new TodoError(fn, etapa)
}
