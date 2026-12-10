# 🧭 Roteiro: construindo o cérebro do Ace+

Você escreve `src/ml/features.js` (etapas 1 a 4) e `src/ml/model.js` (etapas 5 a 7).
Este roteiro diz **por que** cada etapa existe e **por que ela vem nessa ordem**. Ele não
diz como resolver: essa parte é sua.

**Como usar cada etapa**

1. Leia o porquê e tente explicar com suas palavras.
2. Responda às perguntas no papel, antes de abrir o editor.
3. Implemente e confira no 🧠 Laboratório. Ele confere o **formato** do que você devolve,
   não se a sua ideia é boa.
4. Travou? Peça ao Claude uma pista ou o conceito. Se quiser a resposta, peça com todas as
   letras.

> A pasta `exemplo-01-ecommerce-recomendations-z` do curso tem uma solução parecida. Deixe
> para comparar **depois** de terminar.

```bash
cd modulo01-deep-learning/ace-streaming-recommender
npm start          # http://localhost:3100
```

---

## 🗺️ O mapa

```
 dados brutos      números        exemplos com       rede        rede        notas para
 (json)        →   (tensores)  →  resposta certa  →  vazia   →   treinada →  cada filme
     │                │                │               │           │             │
  etapa 1         etapas 2 e 3      etapa 4         etapa 5     etapa 6       etapa 7
  observar         representar      ensinar o quê   quem aprende  aprender    usar
```

Pense num pipeline: cada etapa consome a saída da anterior. Por isso um erro silencioso
na etapa 2 só costuma aparecer na 7, como recomendação ruim, e não como exceção.

| Se você pulasse... | ...o que quebraria |
|---|---|
| 1. Contexto | cada filme seria traduzido com uma régua diferente |
| 2. Filme em números | não haveria o que entregar à rede |
| 3. Usuário em números | todos receberiam a mesma recomendação |
| 4. Exemplos | a rede não saberia o que é acertar |
| 5. Modelo | não haveria o que ajustar |
| 6. Treino | a rede só chutaria |
| 7. Recomendação | a rede saberia, mas ninguém veria |

---

## Etapa 0: Entender o problema

**Por que existe:** antes de escolher a técnica, é preciso saber qual pergunta a máquina vai
responder. "Recomendar filmes" ainda é vago para uma rede neural.

**Por que é a primeira:** essa resposta decide todo o resto. Se a pergunta mudar, mudam os
exemplos, a saída da rede e a forma de medir o erro.

**Perguntas**
- Abra `data/movies.json` e `data/users.json`. O que temos sobre cada um? O que falta?
- Escreva em uma frase a pergunta que a rede deve responder. Ela recebe o quê e devolve o quê?
- Como você saberia, olhando a tela, que uma recomendação é boa?

**Pronto quando:** você consegue completar "a rede recebe ___ e devolve ___".

---

## Etapa 1: Contexto (`buildContext`)

**Por que existe:** um número isolado não diz nada. Um filme de 120 minutos é longo ou curto?
Depende dos outros. Para traduzir um filme, você precisa antes conhecer o catálogo inteiro.

**Por que vem antes de traduzir:** é como definir o esquema do banco antes do primeiro
`INSERT`. Todos os filmes e usuários precisam usar a mesma régua e a mesma ordem, no treino e
na recomendação.

**Entra:** catálogo e usuários. **Sai:** um objeto com `dimensions` e o que mais você julgar útil.

**Perguntas**
- Quais campos ajudam a prever gosto? Quais atrapalhariam? (o `id` deveria entrar?)
- Quais são quantidades, quais são categorias e quais têm ordem?
- O que você precisa saber do **conjunto** para interpretar um filme **sozinho**?
- Depois disso, quantos números descrevem um filme?

**Estude:** *feature selection*, variáveis numéricas, categóricas e ordinais.

**Pronto quando:** você consegue justificar cada campo incluído e cada um descartado.

---

## Etapa 2: O filme vira tensor (`encodeMovie`)

**Por que existe:** a rede só faz contas. Texto precisa virar número **sem inventar relações
que não existem** e sem perder as que existem.

**Por que vem aqui:** precisa da régua da etapa 1. E vem antes do usuário porque o filme é a
peça mais simples: tem todos os dados nele mesmo.

**Entra:** um filme e o contexto. **Sai:** um `Tensor1D` com `ctx.dimensions` posições.

**Perguntas**
- Se Ação = 1, Drama = 2 e Terror = 3, o que a rede pode concluir de errado?
- Um filme tem vários gêneros. O que muda em relação ao exemplo da aula?
- Ano está na casa dos milhares e popularidade vai até 100. O que isso causa numa soma?
- O que é *shape* e o que é *rank*? Qual é o do seu vetor? Por que não usar um array comum?
- Quem limpa a memória de um tensor que está na GPU?

**Estude:** tensores, *feature scaling*, representação de categorias, memória no TF.js.

**Pronto quando:** no Inspetor, você explica cada número de "Interestelar".

---

## Etapa 3: O usuário vira tensor (`encodeUser`)

**Por que existe:** com só o filme, a rede aprenderia o que é popular e recomendaria o mesmo
para todos. Ela precisa saber **para quem** está recomendando.

**Por que vem depois do filme:** quase tudo o que sabemos de alguém é o que assistiu. O usuário
é descrito a partir de algo que você já sabe traduzir.

**Entra:** um usuário e o contexto. **Sai:** um `Tensor1D`, sempre do mesmo tamanho.

**Perguntas**
- Um usuário viu 5 filmes e outro viu 50. Como descrever os dois com o mesmo tamanho?
- Que informação se perde nessa operação? Você aceita perder?
- O que devolver para quem não viu nada?
- Quem deu nota 1 para um filme gosta dele? Isso importa agora?

**Estude:** *cold start*, agregação de tensores.

**Pronto quando:** os vetores de Ana e Lucas são diferentes e você explica por quê.

---

## Etapa 4: Exemplos de treino (`createTrainingData`)

**Por que existe:** a rede aprende por comparação entre o que respondeu e o que deveria ter
respondido. É aqui que você define o que é "certo". São os testes que o modelo tenta passar.

**Por que vem aqui:** só dá para montar exemplos quando os dois lados já são números. E vem
antes do modelo porque o formato dos exemplos determina a entrada e a saída da rede.

**Entra:** o contexto. **Sai:** `{ xs, ys, inputDim }`.

**Perguntas**
- Volte à frase da etapa 0. O que é um exemplo? Qual é a resposta certa dele?
- "Não assistiu" quer dizer "não gostou"?
- Quantos exemplos você terá? Quantos de cada resposta?
- Um programa que desse **sempre** a resposta mais comum acertaria quanto? Anote.
- Para montar o exemplo, você usou alguma informação que entrega a resposta?

**Estude:** aprendizado supervisionado, desbalanceamento de classes, *data leakage*.

**Pronto quando:** você pega uma linha de `xs` e conta, em português, o que ela representa.

---

## Etapa 5: A rede (`createModel`)

**Por que existe:** é a estrutura que vai guardar o aprendizado. Ela nasce com pesos
aleatórios: sabe calcular, mas não sabe nada.

**Por que vem aqui:** entrada e saída já foram decididas pelos dados. O que resta escolher é o
meio: quanta capacidade a rede tem e como ela mede o próprio erro.

**Entra:** quantos números chegam. **Sai:** um modelo pronto para treinar.

**Perguntas**
- Quantas saídas sua pergunta pede? Em que faixa? Como garantir essa faixa?
R: 1 saida, faixa de 0 a 1, ja ta garantida no createTrainingData
R2: o createTrainingData garante o GABARITO. O chute do modelo (x·w + bias) pode dar qualquer
número, porque pesos e bias podem ser negativos. Quem garante 0–1 no chute é a ativação
sigmoid na última camada.
- Se todas as camadas só multiplicam e somam, o que se ganha empilhando várias?
R: que?
R2: sem ativação, camadas empilhadas colapsam numa conta reta só (3·(2x+1)+4 = 6x+7), que
só expressa "quanto mais, melhor". Com ReLU entre as camadas, cada uma "dobra" a conta e a
rede consegue aprender gostos tipo morro (Ana gosta de ~2h, nem curto nem longo).
- Como medir o erro desse tipo de resposta? Quem decide como corrigir os pesos?
R: nao sei, oq sao pesos aq?
R2: mede o erro a loss MSE: (chute − gabarito)², média de todos. A nota tem ordem e distância,
então errar por pouco (4 em vez de 5) deve custar menos que errar feio (1). Quem corrige os pesos
é o otimizador (Adam): usa o gradiente para descer a loss; a learning rate é o tamanho do passo.
- Quantos parâmetros terá? Compare com o número de exemplos. Isso preocupa?
R: como assim parametros
R2: parâmetro = cada número que o treino ajusta (pesos + bias). Um neurônio com 32 entradas
tem 32 pesos + 1 bias = 33. Muitos parâmetros para poucos exemplos (54) preocupa: o modelo
DECORA em vez de aprender (overfitting) e erra em filme novo. Com poucos dados, rede pequena.

**Estude:** camadas, funções de ativação, função de perda, otimizador.

**Pronto quando:** você calculou os parâmetros à mão e bateu com o Laboratório.

---

## Etapa 6: O treino (`trainModel`)

**Por que existe:** é onde acontece o aprendizado: prever, medir o erro, corrigir, repetir.

**Por que vem aqui:** é a primeira vez que os dados (4) e a rede (5) se encontram. Se a curva
ficar estranha, o problema costuma estar numa etapa anterior.

**Entra:** modelo, exemplos e callback. **Sai:** o mesmo modelo, com outros pesos.

**Perguntas**
- Por que ver os mesmos exemplos mais de uma vez? Quando isso passa a atrapalhar?
- Por que não corrigir os pesos só no fim, nem a cada exemplo? A ordem importa?
- Que curva você espera? Desenhe antes de clicar em Treinar.
- Compare a accuracy com o número que você anotou na etapa 4. O modelo aprendeu algo?
- Como saber se ele aprendeu ou decorou?

**Estude:** época, *batch*, *learning rate*, *overfitting*, conjunto de validação.

**Pronto quando:** você explica a forma das duas curvas.

---

## Etapa 7: A recomendação (`predictScores`)

**Por que existe:** até aqui nada mudou para quem usa o site. Esta etapa transforma o que a
rede aprendeu em produto.

**Por que é a última:** usa todas as anteriores. E usa **do mesmo jeito**: se traduzir diferente
do treino, a rede recebe uma língua que não aprendeu.

**Entra:** modelo, contexto e usuário. **Sai:** `[{ movieId, score }]` para todos os filmes.

**Perguntas**
- O que a rede espera receber? Que forma isso tem para 42 filmes de uma vez?
R: A rede espera receber xs e ys que sao vetores casados de filme e usuario e um vetor e rating para tentar prever
- Por que dar uma nova nota a um filme muda as recomendações **sem** treinar de novo?
R : Boa pergunta, eu nao tinha parado pra pensar nisso, faz sentido por que o modelo ja esta treinado/compilado, entao dando um input diferente ele vai tentar prever com base nesse novo input
- O contador de tensores cresce a cada recomendação? O que isso indica?
R: Sim, se a um novo filme teria um novo par filme + usuario para cada usuario, isso indica que o modelo deve ser treinado novamente
- Com 10 milhões de filmes, o que ficaria lento aqui? (essa é a porta para a Parte 2)
R: O treinamento

**Estude:** inferência, predição em lote.

**Pronto quando:** o "Perfil Novo" dá 5 estrelas a 3 filmes de terror e a fileira reage. Se não
reagir como você esperava, investigue: pode ser o modelo, e não um bug.

---

## 🧪 Experimentos

Escreva o que você **espera** antes de rodar.

1. Mude um hiperparâmetro por vez, para cima e para baixo.
2. Deixe uma rede minúscula e depois uma enorme.
3. Desfaça de propósito uma decisão da etapa 2 e observe a curva.
4. Faça a nota do usuário (1 a 5) influenciar o resultado.
5. Recomende sem rede neural nenhuma e compare. Valeu a pena treinar?

Ao terminar, preencha "O que aprendi" no `README.md`.
