"""
Converte a "The Movies Dataset" (Kaggle, rounakbanik) para o formato do Ace:
data/movies.json e data/users.json.

Uso (na raiz do projeto):
    python3 scripts/convert_kaggle.py

Espera os CSVs em data/kaggle/archive/ (pasta ignorada pelo git).

Escolhas:
- Notas: ratings_small.csv (~100 mil notas de ~670 usuários reais, vindas do MovieLens).
  As notas vão de 0.5 a 5 (meias estrelas) e ficam como estão.
- Filmes: os N com mais notas que tenham duração, ano, gêneros e pôster no metadata.
  Recorte pequeno de propósito: tudo roda no navegador.
- Usuários: os mais ativos nesse recorte. Só as notas desses filmes entram no histórico.
- Idade: a base NÃO tem idade. Geramos uma idade SINTÉTICA (aleatória, semente fixa).
  Ela não carrega sinal nenhum: é só para o contrato do código continuar valendo.
- Classificação indicativa: a base não tem. Fica null (o catálogo esconde o selo).
- Nomes: a base só tem ids. Geramos nomes fictícios (semente fixa).
- Pôsteres: os do TMDB na base estão quebrados (404). Vêm da Wikipédia (ver fetch_posters).
"""
import ast
import csv
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

N_MOVIES = 200          # quantos filmes entram no catálogo
MAX_USERS = 300         # quantos usuários (os mais ativos)
MIN_RATINGS = 10        # usuário precisa ter pelo menos isso de notas no recorte
SEED = 42

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "kaggle" / "archive"
OUT = ROOT / "data"

# Gêneros do TMDB em pt-BR, no mesmo estilo do catálogo original.
GENRES_PT = {
    "Action": "Ação", "Adventure": "Aventura", "Animation": "Animação", "Comedy": "Comédia",
    "Crime": "Crime", "Documentary": "Documentário", "Drama": "Drama", "Family": "Família",
    "Fantasy": "Fantasia", "History": "História", "Horror": "Terror", "Music": "Música",
    "Mystery": "Mistério", "Romance": "Romance", "Science Fiction": "Ficção Científica",
    "TV Movie": "Filme de TV", "Thriller": "Suspense", "War": "Guerra", "Western": "Faroeste",
}

csv.field_size_limit(10**9)
random.seed(SEED)

# 1) notas e contagem por filme (ids do MovieLens)
ratings = list(csv.DictReader(open(SRC / "ratings_small.csv", encoding="utf-8")))
count_by_movie = Counter(r["movieId"] for r in ratings)

# 2) MovieLens id -> TMDB id (é a chave do movies_metadata.csv)
tmdb_by_ml = {
    r["movieId"]: r["tmdbId"]
    for r in csv.DictReader(open(SRC / "links_small.csv", encoding="utf-8"))
    if r["tmdbId"]
}

# 3) metadados por TMDB id
meta = {}
for r in csv.DictReader(open(SRC / "movies_metadata.csv", encoding="utf-8")):
    meta[r["id"]] = r


def to_movie(ml_id, m):
    """Devolve o filme no formato do Ace, ou None se faltar algum campo essencial."""
    try:
        runtime = float(m["runtime"] or 0)
        year = int(m["release_date"][:4])
        popularity = round(float(m["popularity"]), 2)
        genres = [GENRES_PT.get(g["name"], g["name"]) for g in ast.literal_eval(m["genres"])]
    except (ValueError, SyntaxError, TypeError):
        return None
    if runtime <= 0 or not genres or not m["poster_path"]:
        return None
    return {
        "id": int(ml_id),
        "title": m["title"],
        "year": year,
        "genres": genres,
        "duration": int(runtime),
        "maturity": "18" if m["adult"] == "True" else None,
        "popularity": popularity,
        "synopsis": m["overview"],
        "poster": None,  # preenchido depois, pela Wikipédia (ver fetch_posters)
        "_imdb": m["imdb_id"],
    }


def fetch_posters(movies):
    """
    Os caminhos de pôster do TMDB nessa base são de 2017 e hoje dão 404.
    Buscamos a imagem do artigo do filme na Wikipédia em inglês:
      IMDb id --(Wikidata)--> artigo --(API da Wikipédia)--> imagem principal.
    Sem chave de API. O resultado fica em cache para não repetir as requisições.
    """
    import urllib.parse
    import urllib.request

    cache_file = SRC.parent / "posters_cache.json"
    cache = json.loads(cache_file.read_text()) if cache_file.exists() else {}
    headers = {"User-Agent": "ace-streaming-recommender-study/1.0"}

    def get_json(url):
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
            return json.load(r)

    missing = [m["_imdb"] for m in movies if m["_imdb"] and m["_imdb"] not in cache]
    if missing:
        # 1) Wikidata: IMDb id -> título do artigo na Wikipédia em inglês
        values = " ".join(f'"{i}"' for i in missing)
        query = f"""SELECT ?imdb ?article WHERE {{
          VALUES ?imdb {{ {values} }}
          ?film wdt:P345 ?imdb .
          ?article schema:about ?film ; schema:isPartOf <https://en.wikipedia.org/> .
        }}"""
        url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(query)
        title_by_imdb = {}
        for b in get_json(url)["results"]["bindings"]:
            title = urllib.parse.unquote(b["article"]["value"].rsplit("/", 1)[1]).replace("_", " ")
            title_by_imdb[b["imdb"]["value"]] = title

        # 2) Wikipédia: imagem principal de cada artigo (até 50 títulos por chamada)
        titles = list(title_by_imdb.values())
        image_by_title = {}
        for i in range(0, len(titles), 50):
            params = urllib.parse.urlencode({
                "action": "query", "format": "json", "prop": "pageimages",
                "piprop": "thumbnail", "pithumbsize": 342, "redirects": 1,
                "pilicense": "any",  # pôster de filme quase nunca é imagem livre
                "titles": "|".join(titles[i:i + 50]),
            })
            data = get_json("https://en.wikipedia.org/w/api.php?" + params)["query"]
            rename = {r["from"]: r["to"] for r in data.get("normalized", []) + data.get("redirects", [])}
            for page in data["pages"].values():
                if "thumbnail" in page:
                    image_by_title[page["title"]] = page["thumbnail"]["source"]
            for src, dst in rename.items():
                if dst in image_by_title:
                    image_by_title[src] = image_by_title[dst]

        for imdb in missing:
            cache[imdb] = image_by_title.get(title_by_imdb.get(imdb))
        cache_file.write_text(json.dumps(cache, indent=1))

    for m in movies:
        m["poster"] = cache.get(m.pop("_imdb"))


# Nomes fictícios para os perfis (a base só tem ids numéricos).
FIRST_NAMES = """Ana Bruno Carla Diego Eduarda Felipe Gabriela Heitor Isabela João Larissa Lucas
Mariana Matheus Natália Otávio Paula Rafael Sofia Thiago Valentina Vinícius Beatriz Caio
Daniela Enzo Fernanda Gustavo Helena Igor Júlia Leonardo Lívia Marcelo Nicole Pedro Renata
Samuel Tatiana Vitor Yasmin André Camila Davi Elisa Fábio Giovanna Hugo Laura Miguel""".split()
LAST_NAMES = """Silva Santos Oliveira Souza Lima Pereira Costa Ferreira Rodrigues Almeida Carvalho
Gomes Martins Araújo Ribeiro Barbosa Rocha Dias Moreira Nunes Mendes Freitas Cardoso Teixeira""".split()


# 4) os N filmes mais avaliados que têm metadados completos
movies = []
for ml_id, _ in count_by_movie.most_common():
    m = meta.get(tmdb_by_ml.get(ml_id, ""))
    movie = m and to_movie(ml_id, m)
    if movie:
        movies.append(movie)
    if len(movies) == N_MOVIES:
        break
movie_ids = {m["id"] for m in movies}
fetch_posters(movies)

# 5) histórico de cada usuário, só com os filmes do recorte
history = defaultdict(list)
for r in ratings:
    mid = int(r["movieId"])
    if mid in movie_ids:
        history[int(r["userId"])].append({"movieId": mid, "rating": float(r["rating"])})

active = sorted(
    (uid for uid, h in history.items() if len(h) >= MIN_RATINGS),
    key=lambda uid: -len(history[uid]),
)[:MAX_USERS]

name_pool = [f"{f} {l}" for f in FIRST_NAMES for l in LAST_NAMES]
random.shuffle(name_pool)  # semente fixa: os nomes saem iguais a cada execução

users = [
    {
        "id": uid,
        "name": name_pool[i],
        "age": random.randint(16, 65),  # SINTÉTICA: a base não tem idade
        "history": history[uid],
    }
    for i, uid in enumerate(sorted(active))
]
# um perfil sem histórico, para testar o cold start
users.append({"id": 99999, "name": "Novo por aqui", "age": 30, "history": []})

(OUT / "movies.json").write_text(json.dumps(movies, ensure_ascii=False, indent=1), encoding="utf-8")
(OUT / "users.json").write_text(json.dumps(users, ensure_ascii=False, indent=1), encoding="utf-8")

n_ratings = sum(len(u["history"]) for u in users)
print(f"{len(movies)} filmes · {len(users)} usuários · {n_ratings} notas")
print("notas:", dict(sorted(Counter(h["rating"] for u in users for h in u["history"]).items())))
