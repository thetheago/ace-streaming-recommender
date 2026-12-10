// Mini gráfico de linha em <canvas> (sem bibliotecas) para as curvas por época.
// `compare` (opcional) é uma segunda série desenhada tracejada: usamos para a validação.
export function drawLineChart(canvas, values, { color, min, max, totalPoints, compare = [] }) {
  const dpr = window.devicePixelRatio || 1
  const { width, height } = canvas.getBoundingClientRect()
  if (!width) return
  canvas.width = width * dpr
  canvas.height = height * dpr
  const g = canvas.getContext('2d')
  g.scale(dpr, dpr)
  g.clearRect(0, 0, width, height)

  const pad = 6
  const lo = min ?? Math.min(...values, ...compare, 0)
  const hi = max ?? Math.max(...values, ...compare, 1e-6)
  const n = Math.max(totalPoints ?? values.length, 2)
  const x = i => pad + (i / (n - 1)) * (width - pad * 2)
  const y = v => height - pad - ((v - lo) / (hi - lo || 1)) * (height - pad * 2)

  // grade
  g.strokeStyle = 'rgba(255,255,255,0.07)'
  g.lineWidth = 1
  for (let i = 0; i <= 3; i++) {
    const gy = pad + (i / 3) * (height - pad * 2)
    g.beginPath()
    g.moveTo(pad, gy)
    g.lineTo(width - pad, gy)
    g.stroke()
  }
  if (!values.length) return

  // validação: mesma cor, tracejada e sem preenchimento, para comparar com o treino
  if (compare.length) {
    g.beginPath()
    compare.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))))
    g.strokeStyle = color + 'bb'
    g.lineWidth = 1.5
    g.setLineDash([4, 4])
    g.stroke()
    g.setLineDash([])
  }

  // área + linha
  const grad = g.createLinearGradient(0, 0, 0, height)
  grad.addColorStop(0, color + '55')
  grad.addColorStop(1, color + '00')
  g.beginPath()
  values.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))))
  g.lineTo(x(values.length - 1), height - pad)
  g.lineTo(x(0), height - pad)
  g.closePath()
  g.fillStyle = grad
  g.fill()

  g.beginPath()
  values.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))))
  g.strokeStyle = color
  g.lineWidth = 2
  g.lineJoin = 'round'
  g.stroke()

  const last = values.length - 1
  g.beginPath()
  g.arc(x(last), y(values[last]), 3, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
}
