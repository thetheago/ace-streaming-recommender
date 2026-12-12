# Gera docs/arquitetura.html (ícones em docs/icons, do Simple Icons, CC0).
# PNG: firefox --headless --window-size=1600,900 --screenshot docs/arquitetura.png file://$PWD/docs/arquitetura.html
import re, pathlib
ICONS = pathlib.Path(__file__).parent / 'icons'
def glyph(name, size=30, fill='#fff'):
    path = re.search(r'<path d="([^"]+)"', (ICONS/f'{name}.svg').read_text()).group(1)
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24"><path fill="{fill}" d="{path}"/></svg>'

def node(id_, x, y, icon, bg, label, sub='', num=None):
    n = f'<i class="num">{num}</i>' if num else ''
    s = f'<small>{sub}</small>' if sub else ''
    return (f'<div class="node" id="{id_}" style="left:{x}px;top:{y}px">{n}'
            f'<div class="tile" style="background:{bg}">{glyph(icon)}</div><b>{label}</b>{s}</div>')

nodes = ''.join([
    node('web', 175, 290, 'googlechrome', '#4285F4', 'Navegador', 'catálogo · notas · “Para você”', 1),
    node('routes', 535, 290, 'fastify', '#111111', 'Rotas Fastify', 'GET /movies · /users<br>POST /ratings<br>GET /recommendations/:id', 2),
    node('rec', 795, 290, 'nodedotjs', '#5FA04E', 'Recomendador', 'vetor do usuário<br>(mesma normalização do treino)', 3),
    node('mdl', 795, 500, 'tensorflow', '#FF6F00', 'Modelo ativo', 'em memória · ranqueia<br>os candidatos → top 10', 5),
    node('vec', 1140, 290, 'postgresql', '#2f4fa8', 'movie_vectors', 'vector · índice HNSW', 4),
    node('cat', 1370, 290, 'postgresql', '#4169E1', 'movies · users<br>ratings', '', None),
    node('mv', 1140, 500, 'postgresql', '#4169E1', 'model_versions', 'pesos + normalização', 7),
    node('job', 560, 745, 'tensorflow', '#FF6F00', 'Job de treino', '', 6),
])

html = r'''<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Ace+ · Arquitetura</title>
<style>
*{box-sizing:border-box;margin:0}
body{width:1600px;height:900px;background:#fff;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;color:#16191f;position:relative;overflow:hidden}
h1{position:absolute;left:70px;top:46px;font-size:28px;font-weight:700}
h1 span{color:#e50914}
.sub{position:absolute;left:70px;top:86px;font-size:15px;font-weight:700}
.group{position:absolute;border:1.5px solid #ed7100}
.group>.gl{position:absolute;top:8px;left:0;right:0;text-align:center;font-size:12px;color:#ed7100}
.inner{position:absolute;border:1.2px dashed #5a6b86}
.inner>.gl{position:absolute;top:7px;left:0;right:0;text-align:center;font-size:12px;color:#16191f}
.blue{border-color:#5a6b86}
.blue>.gl{color:#16191f}
.node{position:absolute;width:170px;margin-left:-85px;text-align:center}
.tile{width:52px;height:52px;border-radius:6px;margin:0 auto 7px;display:grid;place-items:center}
.node b{display:block;font-size:13px;font-weight:400;line-height:1.3}
.node small{display:block;font-size:11.5px;color:#545b64;line-height:1.45;margin-top:3px}
.num{position:absolute;left:22px;top:-12px;width:22px;height:22px;border-radius:50%;background:#16191f;color:#fff;font-style:normal;font-size:12px;font-weight:700;display:grid;place-items:center}
.wnum{position:absolute;width:22px;height:22px;border-radius:50%;background:#16191f;color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center;margin:-11px 0 0 -11px}
.pipe{position:absolute;left:700px;top:788px;font-size:12.5px;color:#545b64;line-height:1.7}
.pipe code{font-family:Menlo,"Ubuntu Mono",monospace;font-size:12px;color:#16191f}
.legend{position:absolute;left:70px;top:690px;width:330px;font-size:12.5px;color:#16191f;line-height:1.75}
.legend p{display:flex;gap:9px;align-items:center}
.legend i{flex:none;width:18px;height:18px;border-radius:50%;background:#16191f;color:#fff;font-style:normal;font-size:10.5px;font-weight:700;display:grid;place-items:center}
.foot{position:absolute;right:70px;top:94px;font-size:11.5px;color:#879196}
svg#w{position:absolute;left:0;top:0}
</style></head><body>
<h1>Ace<span>+</span> · arquitetura do recomendador</h1>
<div class="sub">Treino offline e recomendação em dois estágios: busca vetorial + rede neural.</div>

<div class="group" style="left:70px;top:160px;width:300px;height:480px"><div class="gl">cliente</div></div>
<div class="inner" style="left:90px;top:190px;width:260px;height:430px"><div class="gl">navegador</div></div>

<div class="group" style="left:430px;top:160px;width:520px;height:480px"><div class="gl">backend</div></div>
<div class="inner" style="left:450px;top:190px;width:480px;height:430px"><div class="gl">API · Node.js + Fastify</div></div>

<div class="group" style="left:1010px;top:160px;width:520px;height:480px"><div class="gl">dados</div></div>
<div class="inner" style="left:1030px;top:190px;width:480px;height:430px"><div class="gl">Postgres 17 + pgvector · Docker</div></div>

<div class="group blue" style="left:430px;top:690px;width:1100px;height:170px"><div class="gl">treino offline · npm run train</div></div>

NODES

<div class="pipe">
 lê as notas do banco e roda a pipeline do modelo:<br>
 <code>buildContext → createTrainingData → createModel → fit (validação 20%)</code><br>
 grava uma <b>versão</b>: pesos + normalização em <code>model_versions</code>, vetores em <code>movie_vectors</code>
</div>

<div class="legend">
 <p><i>1</i>o navegador pede as recomendações (HTTP · JSON)</p>
 <p><i>2</i>a API recebe em <b>&nbsp;/recommendations/:id</b></p>
 <p><i>3</i>monta o vetor do usuário com a normalização do treino</p>
 <p><i>4</i>pgvector devolve ~50 candidatos (vizinhos)</p>
 <p><i>5</i>a rede neural ranqueia e devolve o top 10</p>
 <p><i>6</i>de tempos em tempos, o job treina com as notas</p>
 <p><i>7</i>e salva a nova versão do modelo e dos vetores</p>
</div>
<div class="foot">TensorFlow.js · Node.js · Fastify · PostgreSQL + pgvector · Docker</div>

<svg id="w" width="1600" height="900"><defs>
 <marker id="h" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#16191f"/></marker>
</defs></svg>
<script>
const W = document.getElementById('w')
const tile = id => document.querySelector('#' + id + ' .tile').getBoundingClientRect()
const c = id => { const r = tile(id); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom } }
function path(pts, both) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', 'M' + pts.map(q => q.join(',')).join(' L'))
  p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#16191f'); p.setAttribute('stroke-width', '1.3')
  p.setAttribute('marker-end', 'url(#h)'); if (both) p.setAttribute('marker-start', 'url(#h)')
  W.appendChild(p)
}
const g = 8, web = c('web'), routes = c('routes'), rec = c('rec'), mdl = c('mdl'), vec = c('vec'), cat = c('cat'), mv = c('mv'), job = c('job')
path([[web.r + g, web.y], [routes.l - g, routes.y]], true)               // 1: navegador ↔ API
path([[routes.r + g, routes.y], [rec.l - g, rec.y]])                     // rotas → recomendador
path([[rec.r + g, rec.y], [vec.l - g, vec.y]], true)                     // 4: candidatos
path([[mdl.x, mdl.t - g], [rec.x, rec.b + 64]])                          // modelo ranqueia
path([[mv.l - g, mv.y], [mdl.r + g, mdl.y]])                             // API carrega o modelo
path([[cat.x, cat.b + 44], [cat.x, job.y], [job.r + g, job.y]])        // 6: job lê as notas
path([[job.x, job.t - g], [job.x, 665], [mv.x, 665], [mv.x, mv.b + 46]])  // 7: grava a versão do modelo
path([[mv.x, 665], [1250, 665], [1250, vec.y], [vec.r + g, vec.y]])       // 7: grava os vetores
</script></body></html>'''
html = html.replace('NODES', nodes)
(pathlib.Path(__file__).parent / 'arquitetura.html').write_text(html, encoding='utf-8')
