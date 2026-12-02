// Motor de desenho compartilhado entre Anotacoes Taticas (em cima de foto/video),
// Analise de Decisao (quadro do lance) e Prancheta Tatica (campo em branco).
// Coordenadas de formas sao sempre percentuais (0-100) do tamanho do canvas,
// pra funcionar em qualquer resolucao.

/**
 * Camada da forma na analise de decisao.
 *
 * 'feito' e' o que o atleta fez; 'alternativa' e' o que daria pra fazer.
 * A distincao e' visual (traco cheio x tracejado) e nao depende da cor,
 * porque a cor o analista escolhe livre — se a diferenca dependesse dela,
 * um desenho todo vermelho perderia o sentido. Ausente = 'feito', pra
 * nao quebrar os desenhos ja' salvos em Anotacoes e Prancheta.
 */
export type Camada = 'feito' | 'alternativa'

export type Ponto = { x: number; y: number }

type Base = { camada?: Camada }

/**
 * `ach` e' o achatamento da elipse: quanto ela "deita" no gramado. Fica
 * gravado na forma, e nao calculado na hora de desenhar, porque a mesma
 * forma e' reaberta na Prancheta (visao de cima, sem perspectiva) e num
 * quadro de video (camera na lateral) — o desenho tem que voltar igual
 * ao que o analista viu quando desenhou.
 */
type Reta = Base & { x1: number; y1: number; x2: number; y2: number; cor: string }

export type Forma =
  | (Reta & { tipo: 'seta' })
  | (Reta & { tipo: 'linha' })
  | (Reta & { tipo: 'corrida' })
  | (Reta & { tipo: 'conducao' })
  | (Reta & { tipo: 'circulo' })
  | (Reta & { tipo: 'area' })
  | (Reta & { tipo: 'retangulo' })
  | (Reta & { tipo: 'linhacampo' })
  | (Reta & { tipo: 'cone' })
  | (Reta & { tipo: 'lupa' })
  | (Reta & { tipo: 'setacurva'; cx: number; cy: number })
  | (Reta & { tipo: 'elipse'; ach: number })
  | (Reta & { tipo: 'holofote'; ach: number })
  | (Reta & { tipo: 'corredor'; ach: number })
  | (Base & { tipo: 'livre'; pontos: Ponto[]; cor: string })
  | (Base & { tipo: 'poligono'; pontos: Ponto[]; cor: string })
  | (Base & { tipo: 'texto'; x1: number; y1: number; texto: string; cor: string })
  | (Base & { tipo: 'ficha'; x1: number; y1: number; numero: number; cor: string })
  | (Base & { tipo: 'bloqueio'; x1: number; y1: number; cor: string })

export type FerramentaDesenho =
  | 'selecionar'
  | 'seta' | 'setacurva' | 'conducao' | 'corrida' | 'linha'
  | 'holofote' | 'elipse' | 'corredor' | 'cone' | 'circulo' | 'area' | 'retangulo' | 'poligono' | 'linhacampo'
  | 'ficha' | 'texto' | 'livre' | 'lupa' | 'bloqueio'

export const CORES_DESENHO = ['#ef4444', '#eab308', '#3b82f6', '#ffffff', '#22c55e', '#a855f7']

/** Criadas arrastando: ponto inicial -> ponto final. */
export const FERRAMENTAS_ARRASTO = new Set<FerramentaDesenho>([
  'seta', 'setacurva', 'conducao', 'corrida', 'linha',
  'holofote', 'elipse', 'corredor', 'cone', 'circulo', 'area', 'retangulo', 'linhacampo', 'lupa',
])

/** Criadas com o dedo/mouse apertado, gravando o caminho inteiro. */
export const FERRAMENTAS_LIVRES = new Set<FerramentaDesenho>(['livre'])

/** Criadas com varios cliques; fecham no duplo-clique ou perto do 1o ponto. */
export const FERRAMENTAS_MULTIPONTO = new Set<FerramentaDesenho>(['poligono'])

/** So' fazem sentido em imagem com perspectiva (foto/quadro de video). */
export const FERRAMENTAS_PERSPECTIVA = new Set<FerramentaDesenho>(['holofote', 'elipse', 'corredor', 'lupa'])

/**
 * Quanto a elipse deita no chao, pela altura dela no quadro. Em cima do
 * quadro esta' o fundo do campo (longe da camera), onde um circulo
 * pintado no gramado aparece quase como um risco; embaixo, perto da
 * camera, ele abre. Sem isso o "destaque" vira uma bola flutuando na
 * frente do menino em vez de uma marca pintada no gramado — que e'
 * exatamente o que separa a imagem de analise do rabisco no WhatsApp.
 */
export function achatamentoPorAltura(yPct: number): number {
  const t = Math.min(1, Math.max(0, yPct / 100))
  return 0.18 + 0.30 * t
}

export const GRUPOS_FERRAMENTAS: {
  titulo: string
  itens: { id: FerramentaDesenho; label: string; ajuda: string }[]
}[] = [
  {
    titulo: 'Editar',
    itens: [
      { id: 'selecionar', label: 'Selecionar', ajuda: 'Clique numa forma pra mover ou apagar ela' },
    ],
  },
  {
    titulo: 'Movimento',
    itens: [
      { id: 'seta', label: 'Passe', ajuda: 'Bola saindo de um pé e chegando no outro' },
      { id: 'setacurva', label: 'Passe curvo', ajuda: 'Passe que contorna o marcador — arraste fazendo a curva' },
      { id: 'conducao', label: 'Condução', ajuda: 'Jogador levando a bola no pé' },
      { id: 'corrida', label: 'Corrida', ajuda: 'Jogador correndo sem a bola' },
      { id: 'linha', label: 'Linha', ajuda: 'Liga dois pontos, sem direção' },
    ],
  },
  {
    titulo: 'Espaço',
    itens: [
      { id: 'holofote', label: 'Holofote', ajuda: 'Acende o jogador e escurece o resto do quadro' },
      { id: 'elipse', label: 'Destaque no chão', ajuda: 'Marca deitada no gramado, embaixo do jogador' },
      { id: 'corredor', label: 'Corredor', ajuda: 'A faixa de grama por onde a bola podia passar' },
      { id: 'cone', label: 'Campo de visão', ajuda: 'O que ele enxergava — e o que ficou nas costas' },
      { id: 'linhacampo', label: 'Linha de campo', ajuda: 'Última linha / impedimento: atravessa o quadro inteiro' },
      { id: 'poligono', label: 'Bloco', ajuda: 'Liga vários jogadores: o triângulo, a linha de 4, o bloco' },
      { id: 'retangulo', label: 'Retângulo', ajuda: 'Zona reta' },
      { id: 'circulo', label: 'Círculo', ajuda: 'Círculo reto, sem perspectiva — bom pra bola no alto' },
      { id: 'area', label: 'Área cheia', ajuda: 'Mancha preenchida' },
    ],
  },
  {
    titulo: 'Marcas',
    itens: [
      { id: 'ficha', label: 'Jogador', ajuda: 'Ficha redonda com o número' },
      { id: 'texto', label: 'Texto', ajuda: 'Escreve por cima' },
      { id: 'livre', label: 'Livre', ajuda: 'Caneta: rabisca à mão' },
      { id: 'lupa', label: 'Lupa', ajuda: 'Aproxima um pedaço do quadro, pra enxergar no celular' },
      { id: 'bloqueio', label: 'Fechado', ajuda: 'X: essa opção estava fechada' },
    ],
  },
]

function desenharSeta(ctx: CanvasRenderingContext2D, x2: number, y2: number, angulo: number, tamanho: number) {
  ctx.beginPath()
  ctx.moveTo(x2, y2)
  ctx.lineTo(x2 - tamanho * Math.cos(angulo - Math.PI / 6), y2 - tamanho * Math.sin(angulo - Math.PI / 6))
  ctx.lineTo(x2 - tamanho * Math.cos(angulo + Math.PI / 6), y2 - tamanho * Math.sin(angulo + Math.PI / 6))
  ctx.closePath()
  ctx.fill()
}

function desenharLinhaOndulada(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, amplitude: number) {
  const dx = x2 - x1
  const dy = y2 - y1
  const dist = Math.hypot(dx, dy) || 1
  const segmentos = Math.max(8, Math.floor(dist / 10))
  const nx = -dy / dist
  const ny = dx / dist
  ctx.beginPath()
  for (let i = 0; i <= segmentos; i++) {
    const t = i / segmentos
    const offset = Math.sin(t * Math.PI * 5) * amplitude
    const px = x1 + dx * t + nx * offset
    const py = y1 + dy * t + ny * offset
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.stroke()
}

/**
 * Escurece tudo que estiver fora dos holofotes, num passe so'. Tem que
 * ser uma camada unica: dois holofotes desenhados um de cada vez
 * pintariam sombra por cima do outro, e o segundo jogador acabaria no
 * escuro. Chamar logo depois da imagem de fundo, antes das formas.
 */
export function desenharEscurecimento(ctx: CanvasRenderingContext2D, formas: Forma[], w: number, h: number) {
  const focos = formas.filter((f): f is Extract<Forma, { tipo: 'holofote' }> => f.tipo === 'holofote')
  if (!focos.length) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  for (const f of focos) {
    const cx = (f.x1 / 100) * w
    const cy = (f.y1 / 100) * h
    const rx = Math.hypot(((f.x2 - f.x1) / 100) * w, ((f.y2 - f.y1) / 100) * h) || 1
    // sentido anti-horario = buraco na camada, pela regra nonzero
    ctx.ellipse(cx, cy, rx, rx * (f.ach || 0.33), 0, 0, Math.PI * 2, true)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.62)'
  ctx.fill()
  ctx.restore()
}

/**
 * Redesenha pedacos ampliados do quadro. Separado das outras formas e
 * chamado antes delas porque le' de volta o proprio canvas: se rodasse
 * no meio do laco, a lupa ampliaria as setas ja' desenhadas junto com o
 * gramado.
 */
export function desenharLupas(ctx: CanvasRenderingContext2D, formas: Forma[], w: number, h: number) {
  const lupas = formas.filter((f): f is Extract<Forma, { tipo: 'lupa' }> => f.tipo === 'lupa')
  if (!lupas.length) return
  const AUMENTO = 2.3
  for (const f of lupas) {
    const cx = (f.x1 / 100) * w
    const cy = (f.y1 / 100) * h
    const r = Math.hypot(((f.x2 - f.x1) / 100) * w, ((f.y2 - f.y1) / 100) * h)
    if (r < 6) continue
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.clip()
    const lado = (r * 2) / AUMENTO
    ctx.drawImage(ctx.canvas, cx - lado / 2, cy - lado / 2, lado, lado, cx - r, cy - r, r * 2, r * 2)
    ctx.restore()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.lineWidth = Math.max(3, w * 0.005)
    ctx.strokeStyle = f.cor
    ctx.setLineDash([])
    ctx.stroke()
  }
}

export function desenharForma(ctx: CanvasRenderingContext2D, f: Forma, w: number, h: number) {
  // Ja' desenhada em passe proprio, antes de todas as outras.
  if (f.tipo === 'lupa') return

  // A alternativa e' o que NAO aconteceu, entao o traco e' aberto. Vale
  // para toda forma, inclusive circulo e area — e' o que deixa claro,
  // sem legenda, que aquele companheiro estava livre mas nao recebeu.
  const alt = f.camada === 'alternativa'
  const tracoAlt = [Math.max(9, w * 0.014), Math.max(7, w * 0.011)]
  const grosso = Math.max(3, w * 0.005)
  ctx.lineWidth = grosso
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash(alt ? tracoAlt : [])
  ctx.strokeStyle = f.cor
  ctx.fillStyle = f.cor
  ctx.globalAlpha = 1

  if (f.tipo === 'livre' || f.tipo === 'poligono') {
    if (f.pontos.length < 2) return
    ctx.beginPath()
    f.pontos.forEach((p, i) => {
      const px = (p.x / 100) * w
      const py = (p.y / 100) * h
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    })
    if (f.tipo === 'poligono') {
      ctx.closePath()
      ctx.globalAlpha = 0.18
      ctx.fill()
      ctx.globalAlpha = 1
    }
    ctx.stroke()
    return
  }

  const x1 = (f.x1 / 100) * w
  const y1 = (f.y1 / 100) * h

  if (f.tipo === 'texto') {
    const tamanhoFonte = Math.max(18, w * 0.028)
    ctx.font = `bold ${tamanhoFonte}px system-ui, sans-serif`
    ctx.textBaseline = 'top'
    const largura = ctx.measureText(f.texto).width
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillRect(x1 - 5, y1 - 3, largura + 10, tamanhoFonte + 8)
    ctx.fillStyle = f.cor
    ctx.fillText(f.texto, x1, y1)
    return
  }

  if (f.tipo === 'ficha') {
    const raio = Math.max(16, w * 0.032)
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(x1, y1, raio, 0, Math.PI * 2)
    ctx.fillStyle = f.cor
    ctx.fill()
    ctx.lineWidth = Math.max(2, w * 0.003)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.fillStyle = corContrastante(f.cor)
    ctx.font = `bold ${raio}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(f.numero), x1, y1 + 1)
    ctx.textAlign = 'start'
    ctx.textBaseline = 'alphabetic'
    return
  }

  if (f.tipo === 'bloqueio') {
    const r = Math.max(14, w * 0.024)
    ctx.setLineDash([])
    ctx.lineWidth = Math.max(4, w * 0.007)
    ctx.beginPath()
    ctx.moveTo(x1 - r, y1 - r)
    ctx.lineTo(x1 + r, y1 + r)
    ctx.moveTo(x1 + r, y1 - r)
    ctx.lineTo(x1 - r, y1 + r)
    ctx.stroke()
    return
  }

  const x2 = (f.x2 / 100) * w
  const y2 = (f.y2 / 100) * h

  if (f.tipo === 'elipse' || f.tipo === 'holofote') {
    const rx = Math.hypot(x2 - x1, y2 - y1)
    // Sombra escura por baixo: sem ela a elipse clara some no gramado
    // batido de sol, que e' quando os jogos de base acontecem.
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.75)'
    ctx.shadowBlur = grosso * 2
    ctx.beginPath()
    ctx.ellipse(x1, y1, rx, rx * (f.ach || 0.33), 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    return
  }

  if (f.tipo === 'corredor') {
    const dx = x2 - x1
    const dy = y2 - y1
    const comprimento = Math.hypot(dx, dy) || 1
    const nx = -dy / comprimento
    const ny = dx / comprimento
    // A faixa abre na direcao da camera: cada ponta tem meia-largura
    // proporcional a' perspectiva da altura em que ela esta'.
    const base = comprimento * 0.17
    const ha = base * (0.45 + 1.1 * (f.ach || 0.33))
    const hb = base * (0.45 + 1.1 * achatamentoPorAltura(f.y2))
    ctx.beginPath()
    ctx.moveTo(x1 + nx * ha, y1 + ny * ha)
    ctx.lineTo(x2 + nx * hb, y2 + ny * hb)
    ctx.lineTo(x2 - nx * hb, y2 - ny * hb)
    ctx.lineTo(x1 - nx * ha, y1 - ny * ha)
    ctx.closePath()
    ctx.globalAlpha = 0.22
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.stroke()
    return
  }

  if (f.tipo === 'cone') {
    const ang = Math.atan2(y2 - y1, x2 - x1)
    const raio = Math.hypot(x2 - x1, y2 - y1)
    const abertura = Math.PI / 5.2
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.arc(x1, y1, raio, ang - abertura, ang + abertura)
    ctx.closePath()
    ctx.globalAlpha = 0.2
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.stroke()
    return
  }

  if (f.tipo === 'retangulo') {
    ctx.beginPath()
    ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
    ctx.stroke()
    return
  }

  if (f.tipo === 'linhacampo') {
    // Atravessa o quadro inteiro: a linha de impedimento nao comeca nem
    // acaba onde o analista soltou o dedo.
    const dx = x2 - x1
    const dy = y2 - y1
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.75)'
    ctx.shadowBlur = grosso * 2
    ctx.beginPath()
    if (Math.abs(dx) >= Math.abs(dy)) {
      const m = dy / (dx || 1e-6)
      ctx.moveTo(0, y1 - x1 * m)
      ctx.lineTo(w, y1 + (w - x1) * m)
    } else {
      const m = dx / (dy || 1e-6)
      ctx.moveTo(x1 - y1 * m, 0)
      ctx.lineTo(x1 + (h - y1) * m, h)
    }
    ctx.stroke()
    ctx.restore()
    return
  }

  if (f.tipo === 'circulo') {
    const raio = Math.hypot(x2 - x1, y2 - y1)
    ctx.beginPath()
    ctx.arc(x1, y1, raio, 0, Math.PI * 2)
    ctx.stroke()
    return
  }

  if (f.tipo === 'area') {
    const raio = Math.hypot(x2 - x1, y2 - y1)
    ctx.globalAlpha = 0.28
    ctx.beginPath()
    ctx.arc(x1, y1, raio, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.arc(x1, y1, raio, 0, Math.PI * 2)
    ctx.stroke()
    return
  }

  const tamSeta = Math.max(16, w * 0.022)

  if (f.tipo === 'setacurva') {
    const cx = (f.cx / 100) * w
    const cy = (f.cy / 100) * h
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.quadraticCurveTo(cx, cy, x2, y2)
    ctx.stroke()
    // Angulo da ponta = tangente da curva no fim, nao a reta de A a B,
    // senao a seta de um passe que contorna o marcador aponta pra fora.
    ctx.setLineDash([])
    desenharSeta(ctx, x2, y2, Math.atan2(y2 - cy, x2 - cx), tamSeta)
    return
  }

  const angulo = Math.atan2(y2 - y1, x2 - x1)

  if (f.tipo === 'corrida') {
    ctx.setLineDash([Math.max(10, w * 0.016), Math.max(8, w * 0.012)])
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    ctx.setLineDash([])
    desenharSeta(ctx, x2, y2, angulo, tamSeta)
    return
  }

  if (f.tipo === 'conducao') {
    desenharLinhaOndulada(ctx, x1, y1, x2, y2, Math.max(6, w * 0.01))
    ctx.setLineDash([])
    desenharSeta(ctx, x2, y2, angulo, tamSeta)
    return
  }

  // linha / seta
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  if (f.tipo === 'seta') {
    ctx.setLineDash([])
    desenharSeta(ctx, x2, y2, angulo, tamSeta)
  }
}

/** Pontos editaveis da forma, em % — os que o arrasto move. */
export function pontosDaForma(f: Forma): Ponto[] {
  if (f.tipo === 'livre' || f.tipo === 'poligono') return f.pontos
  if (f.tipo === 'texto' || f.tipo === 'ficha' || f.tipo === 'bloqueio') return [{ x: f.x1, y: f.y1 }]
  if (f.tipo === 'setacurva') return [{ x: f.x1, y: f.y1 }, { x: f.cx, y: f.cy }, { x: f.x2, y: f.y2 }]
  return [{ x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }]
}

/** Distancia em PIXEIS de um ponto ao segmento — % puro mentiria, porque
 *  1% na horizontal e 1% na vertical nao medem o mesmo tanto de tela. */
function distSegmento(p: Ponto, a: Ponto, b: Ponto, w: number, h: number): number {
  const px = (p.x / 100) * w, py = (p.y / 100) * h
  const ax = (a.x / 100) * w, ay = (a.y / 100) * h
  const bx = (b.x / 100) * w, by = (b.y / 100) * h
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy
  if (!len2) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/**
 * O clique pegou esta forma?
 *
 * Generoso de proposito: no celular o dedo cobre uns 40px, e errar a
 * forma por 3px faz o analista achar que selecionar nao funciona. Quem
 * desempata e' a ordem — acharForma() varre de tras pra frente, entao a
 * ultima desenhada (a que esta' por cima) ganha.
 */
export function acertouForma(f: Forma, p: Ponto, w: number, h: number): boolean {
  const folga = Math.max(14, w * 0.014)
  const pts = pontosDaForma(f)
  const centro = pts[0]

  if (f.tipo === 'texto' || f.tipo === 'ficha' || f.tipo === 'bloqueio') {
    const raio = f.tipo === 'ficha' ? Math.max(16, w * 0.032) : folga * 1.6
    return Math.hypot(((p.x - centro.x) / 100) * w, ((p.y - centro.y) / 100) * h) <= raio + folga
  }

  if (f.tipo === 'livre' || f.tipo === 'poligono') {
    for (let i = 1; i < pts.length; i++) {
      if (distSegmento(p, pts[i - 1], pts[i], w, h) <= folga) return true
    }
    if (f.tipo === 'poligono' && pts.length > 2) {
      if (distSegmento(p, pts[pts.length - 1], pts[0], w, h) <= folga) return true
      // O bloco e' preenchido, entao clicar no meio dele tem que pegar:
      // exigir a borda faria o analista achar que nao da' pra selecionar.
      let dentro = false
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const cruza = (pts[i].y > p.y) !== (pts[j].y > p.y)
          && p.x < ((pts[j].x - pts[i].x) * (p.y - pts[i].y)) / (pts[j].y - pts[i].y) + pts[i].x
        if (cruza) dentro = !dentro
      }
      return dentro
    }
    return false
  }

  if (f.tipo === 'circulo' || f.tipo === 'area' || f.tipo === 'lupa' || f.tipo === 'elipse' || f.tipo === 'holofote') {
    const rx = Math.hypot(((f.x2 - f.x1) / 100) * w, ((f.y2 - f.y1) / 100) * h)
    const ry = (f.tipo === 'elipse' || f.tipo === 'holofote') ? rx * ((f.ach as number) || 0.33) : rx
    const dx = ((p.x - f.x1) / 100) * w
    const dy = ((p.y - f.y1) / 100) * h
    // Normaliza pela elipse: <=1 e' dentro. A folga vira um anel em volta.
    const dentro = (dx * dx) / ((rx + folga) ** 2) + (dy * dy) / ((ry + folga) ** 2)
    return dentro <= 1
  }

  if (f.tipo === 'retangulo') {
    const x = (p.x / 100) * w, y = (p.y / 100) * h
    const ax = (f.x1 / 100) * w, bx = (f.x2 / 100) * w
    const ay = (f.y1 / 100) * h, by = (f.y2 / 100) * h
    return x >= Math.min(ax, bx) - folga && x <= Math.max(ax, bx) + folga
      && y >= Math.min(ay, by) - folga && y <= Math.max(ay, by) + folga
  }

  if (f.tipo === 'setacurva') {
    // Amostra a curva: a corda reta passaria longe do traco desenhado.
    let ant = pts[0]
    for (let i = 1; i <= 12; i++) {
      const t = i / 12
      const u = 1 - t
      const q = {
        x: u * u * f.x1 + 2 * u * t * f.cx + t * t * f.x2,
        y: u * u * f.y1 + 2 * u * t * f.cy + t * t * f.y2,
      }
      if (distSegmento(p, ant, q, w, h) <= folga) return true
      ant = q
    }
    return false
  }

  // seta, linha, corrida, conducao, cone, corredor
  return distSegmento(p, { x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }, w, h) <= folga
}

/** Indice da forma clicada, da de cima pra de baixo. -1 se nenhuma. */
export function acharForma(formas: Forma[], p: Ponto, w: number, h: number): number {
  for (let i = formas.length - 1; i >= 0; i--) {
    if (acertouForma(formas[i], p, w, h)) return i
  }
  return -1
}

/** Desloca a forma inteira em pontos percentuais. */
export function moverForma(f: Forma, dx: number, dy: number): Forma {
  if (f.tipo === 'livre' || f.tipo === 'poligono') {
    return { ...f, pontos: f.pontos.map(q => ({ x: q.x + dx, y: q.y + dy })) }
  }
  if (f.tipo === 'texto' || f.tipo === 'ficha' || f.tipo === 'bloqueio') {
    return { ...f, x1: f.x1 + dx, y1: f.y1 + dy }
  }
  if (f.tipo === 'setacurva') {
    return { ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy, cx: f.cx + dx, cy: f.cy + dy }
  }
  return { ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy }
}

/** Alças brancas nos pontos da forma selecionada. */
export function desenharSelecao(ctx: CanvasRenderingContext2D, f: Forma, w: number, h: number) {
  const r = Math.max(5, w * 0.006)
  ctx.save()
  ctx.setLineDash([])
  for (const q of pontosDaForma(f)) {
    ctx.beginPath()
    ctx.arc((q.x / 100) * w, (q.y / 100) * h, r, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = Math.max(2, w * 0.002)
    ctx.strokeStyle = '#0f172a'
    ctx.stroke()
  }
  ctx.restore()
}

function corContrastante(hex: string): string {
  const c = hex.replace('#', '')
  const r = parseInt(c.substring(0, 2), 16)
  const g = parseInt(c.substring(2, 4), 16)
  const b = parseInt(c.substring(4, 6), 16)
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminancia > 0.6 ? '#111111' : '#ffffff'
}

// Desenha o campo (gramado listrado + marcacoes) direto no canvas, em pixels,
// a partir das mesmas coordenadas (viewBox 68x100) usadas no SVG da escalacao.
export function desenharCampo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sx = w / 68
  const sy = h / 100

  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1c6b3a' : '#195f33'
    ctx.fillRect(0, i * 12.5 * sy, w, 12.5 * sy)
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.lineWidth = Math.max(1, w * 0.004)

  const retangulo = (x: number, y: number, largura: number, altura: number) => {
    ctx.strokeRect(x * sx, y * sy, largura * sx, altura * sy)
  }

  retangulo(1, 1, 66, 98)
  ctx.beginPath(); ctx.moveTo(1 * sx, 50 * sy); ctx.lineTo(67 * sx, 50 * sy); ctx.stroke()
  ctx.beginPath(); ctx.arc(34 * sx, 50 * sy, 9 * sx, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.arc(34 * sx, 50 * sy, 0.6 * sx, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill()
  retangulo(14, 1, 40, 16)
  retangulo(24, 1, 20, 6)
  retangulo(14, 83, 40, 16)
  retangulo(24, 93, 20, 6)
  ctx.beginPath(); ctx.arc(34 * sx, 17 * sy, 9 * sx, 0, Math.PI, false); ctx.stroke()
  ctx.beginPath(); ctx.arc(34 * sx, 83 * sy, 9 * sx, Math.PI, 0, false); ctx.stroke()
}
