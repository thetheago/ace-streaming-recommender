# ace+ — streaming com recomendações por Deep Learning

Uma plataforma de streaming de estudo, com recomendações de filmes geradas por uma
**rede neural treinada no próprio navegador** (TensorFlow.js num Web Worker).

> Módulo 01 — Fundamentos de IA e LLMs · inspirado na sugestão da aula de sistemas de
> recomendação (`exemplo-01-ecommerce-recomendations`), levado para o domínio de
> streaming de vídeo.

## Como rodar

**Modo estudo** (só o navegador: lê os JSON e treina no Laboratório):

```bash
npm install
npm start   # http://localhost:3100
```

**Modo servidor** (catálogo e notas no Postgres, modelo treinado offline):

```bash
cp -n .env.example .env   # e troque a senha nos dois lugares
npm run db:up             # Postgres + pgvector no Docker
npm run db:seed           # data/*.json → tabelas (pode repetir)
npm run train             # treina com as notas do banco e ativa uma versão nova (~3 min)
npm run api               # em outro terminal: http://localhost:3101
npm start                 # o front detecta a API e passa a usá-la
```

Com a API no ar, cada nota vai para o banco e as recomendações saem do modelo ativo, na
hora, sem re-treinar. Para o modelo aprender com as notas novas, rode `npm run train` de
novo: a API carrega a versão nova sozinha.

## Divisão do trabalho

| Parte | Quem | Onde |
|---|---|---|
| Interface (perfis, hero, fileiras, modal, Laboratório) | Claude | `index.html`, `style.css`, `src/ui/` |
| Infra de ML (worker, cliente, validações automáticas) | Claude | `src/ml/worker.js`, `src/ml/client.js` |
| **Features e tensores** | **Thiago** | `src/ml/features.js` |
| **Rede neural, treino e inferência** | **Thiago** | `src/ml/model.js` |
| API local, container do Postgres e validações | Claude | `server/index.js`, `docker-compose.yml` |
| Catálogo no banco, versões do modelo, job de treino, rotas de recomendação | Claude | `server/catalog-store.js`, `server/model-io.js`, `server/recommender.js`, `scripts/` |
| **Banco de vetores e ranking em dois estágios** | **Thiago** | `server/vector-store.js`, `src/ml/vectors.js` |

👉 Comece pelo **[ROTEIRO.md](./ROTEIRO.md)** (etapas 1 a 7) e siga para o
**[ROTEIRO-PARTE-2.md](./ROTEIRO-PARTE-2.md)** (banco de vetores, etapas 8 a 12).

## Arquitetura

![Arquitetura do Ace+](docs/arquitetura.png)

Treino **offline** (`npm run train`): lê as notas do Postgres, roda o código de `src/ml/` no
Node e grava uma **versão** em `model_versions` (pesos + a normalização do `buildContext`,
que precisam andar juntos). Recomendação **online** (`GET /recommendations/:id`): enquanto a
Parte 2 é TODO, a rede avalia o catálogo inteiro; com ela pronta, o pgvector escolhe ~50
candidatos e a rede ranqueia só esses. O diagrama é gerado por `docs/build_arquitetura.py`.

Dentro do navegador (modo estudo):

```
┌──────────── thread principal (UI) ────────────┐        ┌─────── Web Worker ───────┐
│ main.js ── state.js (perfis, histórico)       │        │ worker.js (cola + checks)│
│   ├─ ui/catalog.js  (hero + fileiras)         │  post  │   ├─ features.js  ✍️      │
│   ├─ ui/modal.js    (assistir / nota)         │◄──────►│   └─ model.js     ✍️      │
│   ├─ ui/lab.js      (checklist, gráficos,     │Message │        │                 │
│   │                  inspetor de tensores)    │        │   TensorFlow.js (WebGL)  │
│   └─ ml/client.js   (Promises sobre o worker) │        └──────────────────────────┘
└───────────────────────────────────────────────┘
```

- **Dados:** `data/movies.json` (200 filmes, 17 gêneros) e `data/users.json` (301 perfis,
  21 mil notas de 0.5 a 5 + um perfil vazio para testar *cold start*). Vêm de um recorte da
  [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset)
  (notas reais do MovieLens), gerado por `scripts/convert_kaggle.py`. Nomes e idades são
  **fictícios** (a base não tem) e os pôsteres vêm da Wikipédia. Para regerar, baixe a base
  em `data/kaggle/archive/` (ignorada pelo git) e rode `python3 scripts/convert_kaggle.py`.
- A base pequena original (42 filmes, 11 perfis) está em `data/pequena/`.
- No modo estudo, o histórico que você altera na interface fica no `localStorage` (botão
  "Restaurar históricos originais" no Laboratório). No modo servidor, fica na tabela `ratings`.
- As capas são links para a Wikipédia (en), só para estudo local: os direitos são dos
  estúdios. Antes de publicar, troque pela API do TMDB (com a atribuição exigida). Sem
  internet, aparece um pôster gerado por CSS.

## Conceitos praticados

representação de dados · tensores · aprendizado supervisionado · arquitetura, treino e
avaliação de redes neurais · inferência · memória de tensores · Web Workers

## O que aprendi

> _Escreva aqui, com as suas palavras, depois de terminar o ROTEIRO._

-
