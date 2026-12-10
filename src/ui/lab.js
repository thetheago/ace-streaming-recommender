import { drawLineChart } from './chart.js'
import { escapeHTML, toast } from './helpers.js'

// Laboratório: painel lateral para ver o "lado de dentro" do modelo.
//  - checklist das etapas do ROTEIRO (validado automaticamente pelo worker)
//  - treino com gráficos de loss e da métrica (mae ou accuracy) por época, treino × validação
//  - inspetor de tensores (o vetor de um filme e do perfil atual)
const STEP_NUMBER = { context: 1, movie: 2, user: 3, data: 4, model: 5, train: 6, predict: 7 }
const STATUS_ICON = { ok: '✓', todo: '', error: '!', blocked: '·', pending: '…' }

export function createLab({ store, ml, onTrain }) {
  const panel = document.getElementById('lab')
  const $ = sel => panel.querySelector(sel)
  const els = {
    env: $('#labEnv'),
    memory: $('#labMemory'),
    steps: $('#labSteps'),
    fatal: $('#labFatal'),
    train: $('#trainBtn'),
    progress: $('#trainProgress'),
    stats: $('#trainStats'),
    loss: $('#lossChart'),
    acc: $('#accChart'),
    accCaption: $('#accCaption'),
    movieSelect: $('#inspectMovie'),
    movieVector: $('#movieVector'),
    userVector: $('#userVector'),
    userLabel: $('#userVectorLabel'),
  }
  const run = { losses: [], valLosses: [], accs: [], valAccs: [], metricName: null, epochs: 0 }

  // ---------- abrir / fechar ----------
  const setOpen = open => {
    panel.classList.toggle('lab--open', open)
    panel.setAttribute('aria-hidden', String(!open))
    document.getElementById('labToggle').setAttribute('aria-expanded', String(open))
    if (open) {
      refreshVectors()
      redrawCharts()
    }
  }
  $('#labClose').addEventListener('click', () => setOpen(false))

  // ---------- ambiente ----------
  function setEnv({ tfVersion, backend }) {
    els.env.innerHTML = `TF.js <b>${tfVersion}</b> · backend <b>${backend}</b>`
  }
  ml.on('memory', ({ numTensors, numBytes }) => {
    els.memory.innerHTML = `<b>${numTensors}</b> tensores em memória · ${(numBytes / 1024).toFixed(1)} KB`
  })
  ml.on('fatal', err => {
    els.fatal.hidden = false
    els.fatal.textContent = err.message
  })

  // ---------- checklist ----------
  async function check() {
    try {
      const steps = await ml.call('check', { users: store.state.users })
      els.steps.innerHTML = steps
        .map(
          s => `
          <li class="step step--${s.status}">
            <span class="step__icon">${STATUS_ICON[s.status]}</span>
            <span class="step__text">
              <span class="step__title"><small>Etapa ${STEP_NUMBER[s.id]}</small> ${s.label}</span>
              <span class="step__detail">${escapeHTML(s.detail ?? '')}</span>
            </span>
          </li>`,
        )
        .join('')
      return steps
    } catch (err) {
      els.steps.innerHTML = `<li class="step step--error"><span class="step__icon">!</span><span class="step__text">${escapeHTML(err.message)}</span></li>`
      return []
    }
  }
  $('#recheckBtn').addEventListener('click', check)

  // ---------- treino ----------
  els.train.addEventListener('click', () => onTrain())

  ml.on('trainStart', ({ epochs, samples, params }) => {
    run.losses = []
    run.valLosses = []
    run.accs = []
    run.valAccs = []
    run.metricName = null
    run.epochs = epochs
    els.stats.innerHTML = `${samples} exemplos · ${params.toLocaleString('pt-BR')} parâmetros · época 0/${epochs}`
    els.progress.style.setProperty('--p', 0)
    redrawCharts()
  })

  ml.on('trainEpoch', ({ epoch, epochs, loss, valLoss, metricName, metric, valMetric }) => {
    if (loss != null) run.losses.push(loss)
    if (valLoss != null) run.valLosses.push(valLoss)
    if (metric != null) run.accs.push(metric)
    if (valMetric != null) run.valAccs.push(valMetric)
    if (metricName !== run.metricName) {
      run.metricName = metricName
      els.accCaption.innerHTML = metricName === 'mae'
        ? 'MAE <small>(erro médio do chute · menor = melhor)</small>'
        : 'Accuracy <small>(0–100%)</small>'
    }
    const fmt = v => (metricName === 'mae' ? v.toFixed(3) : `${(v * 100).toFixed(1)}%`)
    els.progress.style.setProperty('--p', epoch / epochs)
    els.stats.innerHTML = `
      época <b>${epoch}/${epochs}</b> ·
      loss <b class="c-loss">${loss != null ? loss.toFixed(4) : '—'}</b>
      ${valLoss != null ? `(val ${valLoss.toFixed(4)})` : ''}
      ${metric != null ? `· ${metricName} <b class="c-acc">${fmt(metric)}</b>` : ''}
      ${valMetric != null ? `(val ${fmt(valMetric)})` : ''}`
    redrawCharts()
  })

  function redrawCharts() {
    drawLineChart(els.loss, run.losses, { color: '#ff7a90', totalPoints: run.epochs, compare: run.valLosses })
    const range = run.metricName === 'mae' ? { min: 0 } : { min: 0, max: 1 }
    drawLineChart(els.acc, run.accs, { color: '#4fe3b0', ...range, totalPoints: run.epochs, compare: run.valAccs })
  }

  store.on('model:changed', status => {
    els.train.disabled = status === 'training'
    els.train.textContent = status === 'training' ? 'Treinando…' : status === 'trained' ? 'Treinar de novo' : 'Treinar modelo'
  })

  // ---------- inspetor de tensores ----------
  els.movieSelect.innerHTML = store.state.movies
    .map(m => `<option value="${m.id}">${escapeHTML(m.title)}</option>`)
    .join('')
  els.movieSelect.addEventListener('change', refreshVectors)

  function vectorHTML({ values, shape, names }) {
    const rows = values
      .map((v, i) => {
        const label = names?.[i] ?? `f${i}`
        const width = Math.max(0, Math.min(1, Math.abs(v))) * 100
        return `
          <div class="vec__row${v === 0 ? ' vec__row--zero' : ''}">
            <span class="vec__name" title="${escapeHTML(label)}">${escapeHTML(label)}</span>
            <span class="vec__bar"><i style="width:${width}%"></i></span>
            <code>${v.toFixed(3)}</code>
          </div>`
      })
      .join('')
    return `<p class="vec__shape">Tensor1D · shape [${shape}]</p><div class="vec">${rows}</div>`
  }

  async function renderVector(target, request) {
    try {
      target.innerHTML = vectorHTML(await ml.call('inspect', request))
    } catch (err) {
      target.innerHTML = `<p class="vec__empty">${err.name === 'TodoError' ? '⬜ ' : '⚠️ '}${escapeHTML(err.message)}</p>`
    }
  }

  function refreshVectors() {
    if (!panel.classList.contains('lab--open')) return
    renderVector(els.movieVector, { kind: 'movie', movieId: Number(els.movieSelect.value) })
    const user = store.currentUser()
    if (user) {
      els.userLabel.textContent = user.name
      renderVector(els.userVector, { kind: 'user', user })
    }
  }

  // ---------- dados ----------
  $('#resetBtn').addEventListener('click', () => {
    store.resetUsers(window.__defaultUsers)
    toast('Históricos restaurados para o data/users.json original')
  })

  window.addEventListener('resize', redrawCharts)

  return {
    setEnv,
    check,
    refreshVectors,
    toggle: () => setOpen(!panel.classList.contains('lab--open')),
    open: () => setOpen(true),
  }
}
