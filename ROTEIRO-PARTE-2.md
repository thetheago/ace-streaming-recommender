# 🗄️ Roteiro, parte 2: banco de vetores

Faça depois da etapa 7. Você escreve `src/ml/vectors.js` (etapas 8 e 12) e
`server/vector-store.js` (etapas 9 a 11). As regras são as mesmas: porquês e perguntas, sem
respostas.

## Antes de tudo: o que vai para o banco?

O treino continua **em memória, no navegador**, como na aula. Há duas coisas diferentes que
alguém poderia querer guardar, e é comum confundir:

| | O que é | Analogia | Onde costuma ficar |
|---|---|---|---|
| **Pesos do modelo** | o que a rede aprendeu | o programa compilado | arquivo ou IndexedDB |
| **Vetores dos filmes** | cada filme descrito em números | o índice de busca | **banco de vetores** |

O banco de vetores **não treina e não guarda a rede**. Ele responde rápido a uma pergunta:
"quais itens estão mais perto deste ponto?".

Repare também: os vetores do Ace+ foram montados por você, campo a campo. Um *embedding* é
um vetor **aprendido** por um modelo. O banco trata os dois do mesmo jeito, mas o que
significa "perto" muda.

## 🗺️ O mapa

```
 treino (parte 1)                       a cada recomendação
 ─────────────────                      ──────────────────────────────────────────
 filmes → vetores ──► banco             usuário → vetor ──► banco: poucos candidatos
   etapa 8        etapas 9 e 10                             etapa 11
                                                               │
                                                               ▼
                                                  rede neural avalia só esses
                                                            etapa 12
```

Na etapa 7 a rede avalia **todos** os filmes. Com 42, tudo bem. Com 10 milhões, não. Esse
desenho em dois estágios (*retrieval* e *ranking*) aparece num comentário do Erick no código
da aula e é comum em sistemas grandes.

```bash
npm run db:up      # Postgres + pgvector no Docker
npm run api        # em outro terminal: ponte entre o navegador e o banco
npm start
npm run db:psql    # para olhar o banco por dentro
```

---

## Etapa 8: Tirar os vetores da GPU (`exportMovieVectors`)

**Por que existe:** um tensor vive na memória da GPU do navegador. O banco fica em outro
processo e recebe dados comuns pela rede.

**Por que vem primeiro:** você só desenha um lugar para guardar algo depois de saber o que é.

**Entra:** o contexto. **Sai:** `[{ movieId, vector: number[] }]`.

**Perguntas**
- Ler os dados da GPU pode ser síncrono ou assíncrono. O que muda para quem espera?
- Você lê 42 vezes ou uma vez só? Quem libera os tensores?

**Pronto quando:** o contador de tensores fica estável ao verificar várias vezes.

## Etapa 9: Preparar o banco (`createSchema`)

**Por que existe:** o banco precisa saber que aquela coluna não é texto nem lista, e sim um
ponto no espaço com um número fixo de coordenadas.

**Por que vem aqui:** o tamanho do vetor, decidido na etapa 1, agora vira estrutura.

**Entra:** cliente e dimensões. **Efeito:** banco pronto, mesmo se chamada de novo.

**Perguntas**
- O que identifica uma linha? O banco precisa do título e da capa ou só do id?
- Se amanhã você incluir uma feature nova, o que acontece com a tabela que já existe?
- `dimensions` vira parte do SQL. Por que isso pede cuidado?

**Pronto quando:** você vê a estrutura pelo `npm run db:psql`.

## Etapa 10: Gravar (`saveMovieVectors`)

**Por que existe:** sem isso, os vetores somem ao fechar a aba.

**Por que vem aqui:** há o que gravar (8) e onde gravar (9).

**Entra:** cliente e itens. **Efeito:** a versão mais recente de cada filme fica no banco.

**Perguntas**
- O que deve acontecer ao clicar duas vezes em "Salvar vetores"?
- Como um array do JavaScript chega ao Postgres no formato que o pgvector entende?
- Como passar valores sem abrir brecha para SQL injection?
- Os vetores dependem do contexto. Se o catálogo mudar, os antigos ainda valem?

**Pronto quando:** salvar duas vezes não muda a quantidade de linhas.

## Etapa 11: Buscar vizinhos (`searchSimilar`)

**Por que existe:** é o motivo de o banco existir. Em vez de "igual a", você pergunta
"parecido com".

**Por que vem aqui:** só dá para procurar perto de algo quando os pontos já estão lá.

**Entra:** vetor, limite e ids a ignorar. **Sai:** `[{ movieId, distance }]`.

**Perguntas**
- Que medidas de distância o pgvector oferece? O que cada uma considera "perto"?
- O vetor do usuário pode ser comparado com o de um filme? O que garante isso no seu projeto?
- Onde filtrar os já vistos: no banco ou depois? Com limite 10, faz diferença?
- Para o "Perfil Novo", o que a distância significa? Alguma medida quebra?
- Um índice aproximado erra de propósito. Vale a pena com 42 filmes? E com 10 milhões?

**Estude:** distância euclidiana, cosseno, produto interno, busca exata e aproximada (HNSW).

**Pronto quando:** você explica por que o primeiro resultado da Ana está em primeiro.

## Etapa 12: Candidatos + rede (`rankCandidates`)

**Por que existe:** proximidade encontra parecidos, mas não aprendeu com o comportamento de
ninguém. A rede aprendeu, mas custa mais. Juntas, uma filtra e a outra decide.

**Por que é a última:** precisa do modelo treinado (6) e dos candidatos do banco (11).

**Entra:** modelo, contexto, usuário e ids. **Sai:** `[{ movieId, score }]` só desses ids.

**Perguntas**
- O que dá para reaproveitar da etapa 7 sem copiar código?
- O que acontece com um filme ótimo que a busca deixou de fora?
- Quantos candidatos pedir? O que se ganha e se perde com mais?

**Pronto quando:** você compara "Buscar parecidos", "Buscar + rede neural" e a fileira da
página e explica as diferenças.

---

## 🧪 Experimentos

1. Troque a medida de distância. O que muda para o Lucas (Kids)?
2. Crie um índice e use `EXPLAIN ANALYZE` antes e depois. Com 42 linhas ele é usado?
3. Gere 100 mil vetores aleatórios numa tabela à parte e repita o experimento 2.
4. Guarde também os **pesos** da rede, para não treinar a cada recarregamento. Onde?
5. Avançado: faça a própria rede aprender os vetores e compare os vizinhos.
