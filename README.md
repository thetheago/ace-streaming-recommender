# ace+ — streaming com recomendações por Deep Learning

Uma plataforma de streaming de estudo, com recomendações de filmes geradas por uma
**rede neural treinada no próprio navegador** (TensorFlow.js num Web Worker).

> Módulo 01 — Fundamentos de IA e LLMs · inspirado na sugestão da aula de sistemas de
> recomendação (`exemplo-01-ecommerce-recomendations`), levado para o domínio de
> streaming de vídeo.

## Como rodar

```bash
npm install
npm start   # http://localhost:3100

# só para a parte 2 (banco de vetores)
cp -n .env.example .env   # e troque a senha nos dois lugares
npm run db:up
npm run api               # em outro terminal
```

## Divisão do trabalho

| Parte | Quem | Onde |
|---|---|---|
| Interface (perfis, hero, fileiras, modal, Laboratório) | Claude | `index.html`, `style.css`, `src/ui/` |
| Infra de ML (worker, cliente, validações automáticas) | Claude | `src/ml/worker.js`, `src/ml/client.js` |
| **Features e tensores** | **Thiago** | `src/ml/features.js` |
| **Rede neural, treino e inferência** | **Thiago** | `src/ml/model.js` |
| API local, container do Postgres e validações | Claude | `server/index.js`, `docker-compose.yml` |
| **Banco de vetores e ranking em dois estágios** | **Thiago** | `server/vector-store.js`, `src/ml/vectors.js` |

👉 Comece pelo **[ROTEIRO.md](./ROTEIRO.md)** (etapas 1 a 7) e siga para o
**[ROTEIRO-PARTE-2.md](./ROTEIRO-PARTE-2.md)** (banco de vetores, etapas 8 a 12).

## Arquitetura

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

- **Dados:** `data/movies.json` (42 filmes, 12 gêneros) e `data/users.json` (11 perfis
  com gostos distintos + um perfil vazio para testar *cold start*).
- O histórico que você altera na interface fica no `localStorage` (botão "Restaurar
  históricos originais" no Laboratório).
- As capas são links para a Wikipédia (en), só para estudo local: os direitos são dos
  estúdios. Antes de publicar, troque pela API do TMDB (com a atribuição exigida). Sem
  internet, aparece um pôster gerado por CSS.

## Conceitos praticados

representação de dados · tensores · aprendizado supervisionado · arquitetura, treino e
avaliação de redes neurais · inferência · memória de tensores · Web Workers

## O que aprendi

> _Escreva aqui, com as suas palavras, depois de terminar o ROTEIRO._

-
