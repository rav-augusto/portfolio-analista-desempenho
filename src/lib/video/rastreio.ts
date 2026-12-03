import { irPara } from './cortes'

/** Um ponto do caminho do atleta, em fração do quadro (0..1). */
export type PontoRastro = {
  t: number
  x: number
  y: number
  /** Qualidade do casamento, de -1 a 1. Abaixo de ~0,35 é chute. */
  conf: number
  /** true quando veio de um clique do analista, não do rastreador. */
  ancora: boolean
}

export type ProgressoRastreio = { feitos: number; total: number }

/** Largura em que o rastreio trabalha. Menor = mais rápido e menos ruído. */
const LARGURA = 640
/** Passo padrão entre amostras, em segundos. */
const PASSO = 0.2
/** Abaixo disso o casamento não vale nada e o rastreio para de confiar. */
const CONF_MINIMA = 0.35
/** Acima disso o template é atualizado, pra acompanhar a mudança de postura. */
const CONF_ATUALIZA = 0.7
/**
 * Pula um pixel sim, um não, dentro da caixa: quatro vezes menos conta, e
 * num alvo de ~30px o resultado não muda de forma perceptível. O mesmo
 * salto vale para a estatística do template, senão a correlação sai fora
 * de escala e os limiares acima deixam de significar o que dizem.
 */
const SALTO = 2
/**
 * Peso da diferença de cor média. A correlação normalizada é cega a cor
 * absoluta — compara PADRÃO, não tom — e foi exatamente por isso que a
 * primeira versão fugia para a copa das árvores e para o céu: um vulto
 * escuro e vertical sobre fundo claro tem o mesmo padrão de uma camisa
 * laranja sobre grama. Esta penalidade devolve a cor à conta.
 */
const PESO_COR = 0.6
/** Peso do salto em relação à posição anterior. Jogador não teleporta. */
const PESO_SALTO = 0.25
/** Faixa vertical permitida em torno das âncoras, em fração da altura. */
const FOLGA_ACIMA = 0.10
const FOLGA_ABAIXO = 0.15

type Quadro = { r: Float32Array; g: Float32Array; b: Float32Array; l: number; a: number }
type Template = {
  r: Float32Array; g: Float32Array; b: Float32Array
  mr: number; mg: number; mb: number
  nr: number; ng: number; nb: number
  /** Cor média absoluta, para a penalidade de cor. */
  cor: [number, number, number]
}

/**
 * Rastreamento assistido do atleta ao longo de um lance.
 *
 * Por que existe: o clique do analista dá UMA posição. A IA recebe dez
 * quadros e, do segundo em diante, tem que adivinhar qual dos seis
 * jogadores de laranja é o menino — e ela mesma diz que não consegue.
 * Sem saber onde ele está, não há o que pontuar.
 *
 * Como funciona: casamento de template por correlação cruzada
 * normalizada nos TRÊS canais de cor, com duas correções que a primeira
 * versão não tinha e sem as quais ele saía do campo:
 *
 * - penalidade de cor, porque a correlação normalizada compara padrão e
 *   não tom, e em tom de cinza tronco de árvore é igual a jogador em pé;
 * - penalidade de salto e uma faixa vertical em torno das marcações,
 *   porque numa câmera de linha lateral o jogador anda muito na
 *   horizontal e pouco na vertical — e nunca sobe para o céu.
 *
 * O que ele NÃO resolve, e nenhum ajuste de peso vai resolver: dois
 * companheiros de camisa igual, colados, num atleta de 30 pixels. Aí os
 * dois casam igualmente bem e a escolha é moeda. Por isso é ASSISTIDO:
 * cada marcação do analista é ponto de correção. O rastreio parte da
 * primeira, e ao chegar numa seguinte força a posição e refaz o
 * template. Errou no meio? Marque o atleta ali e rastreie de novo.
 */
export async function rastrearAtleta(
  video: HTMLVideoElement,
  inicio: number,
  fim: number,
  ancoras: { t: number; x: number; y: number }[],
  opts: {
    passo?: number
    sinal?: AbortSignal
    aoProgredir?: (p: ProgressoRastreio) => void
  } = {}
): Promise<PontoRastro[]> {
  if (!ancoras.length) throw new Error('Marque o atleta ao menos uma vez antes de rastrear.')
  if (!video.videoWidth) throw new Error('O vídeo ainda não carregou.')

  const passo = opts.passo ?? PASSO
  const l = LARGURA
  const a = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * l))

  const canvas = document.createElement('canvas')
  canvas.width = l
  canvas.height = a
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')

  const lerQuadro = async (t: number): Promise<Quadro> => {
    await irPara(video, t, opts.sinal)
    ctx.drawImage(video, 0, 0, l, a)
    const d = ctx.getImageData(0, 0, l, a).data
    const n = l * a
    const r = new Float32Array(n)
    const g = new Float32Array(n)
    const b = new Float32Array(n)
    for (let i = 0, j = 0; j < n; i += 4, j++) {
      r[j] = d[i]
      g[j] = d[i + 1]
      b[j] = d[i + 2]
    }
    return { r, g, b, l, a }
  }

  // Caixa do atleta. Num 720p de linha lateral ele tem ~30px de altura;
  // reduzido para 640 de largura, uns 27. Apertada de propósito: caixa
  // folgada enche de grama, e aí o rastreador persegue grama.
  const tw = Math.max(9, Math.round(l * 0.020) | 1)
  const th = Math.max(15, Math.round(a * 0.075) | 1)
  // Teto de deslocamento por passo. Um menino corre ~9 m/s; em 0,2s são
  // 1,8m, que neste enquadramento não chega a 20px. Na vertical anda bem
  // menos, porque é a profundidade que muda, e devagar.
  const raioX = Math.max(10, Math.round(l * 0.035))
  const raioY = Math.max(6, Math.round(raioX * 0.5))

  const ordenadas = [...ancoras].sort((x, y) => x.t - y.t)
  // O jogador não sobe para o céu nem desce para a arquibancada. Sem
  // esta trava o casamento acha a linha das árvores, que tem contraste
  // vertical muito mais forte que um menino de 27 pixels.
  const yMin = Math.max(0, Math.min(...ordenadas.map(m => m.y)) - FOLGA_ACIMA)
  const yMax = Math.min(1, Math.max(...ordenadas.map(m => m.y)) + FOLGA_ABAIXO)

  const tempos: number[] = []
  for (let t = inicio; t <= fim + 1e-6; t += passo) tempos.push(Number(t.toFixed(3)))
  if (tempos[tempos.length - 1] < fim - 1e-6) tempos.push(fim)

  // Os dois sentidos partem da primeira âncora, então o instante dela é
  // lido duas vezes: sem contar isso a barra passa de 100%.
  const total = tempos.length + 1
  let feitos = 0
  const avisar = () => opts.aoProgredir?.({ feitos: ++feitos, total })

  // Qual âncora manda em cada instante: a mais próxima, se cair dentro
  // de meio passo. É o que transforma as marcações do analista em
  // pontos de correção sem ele precisar dizer nada.
  const ancoraDe = (t: number) =>
    ordenadas.find(m => Math.abs(m.t - t) <= passo / 2) ?? null

  const resultado = new Map<number, PontoRastro>()

  const t0 = ordenadas[0].t
  const iPartida = tempos.reduce(
    (melhor, t, i) => (Math.abs(t - t0) < Math.abs(tempos[melhor] - t0) ? i : melhor),
    0
  )

  const passar = async (de: number, ate: number, incremento: number) => {
    let tpl: Template | null = null
    let px = 0
    let py = 0

    for (let i = de; incremento > 0 ? i <= ate : i >= ate; i += incremento) {
      if (opts.sinal?.aborted) throw new DOMException('Cancelado', 'AbortError')
      const t = tempos[i]
      const q = await lerQuadro(t)
      const m = ancoraDe(t)

      if (m) {
        px = Math.round(m.x * l)
        py = Math.round(m.y * a)
        tpl = montarTemplate(q, px, py, tw, th) ?? tpl
        resultado.set(i, { t, x: m.x, y: m.y, conf: 1, ancora: true })
        avisar()
        continue
      }

      if (!tpl) { avisar(); continue }

      const achado = procurar(q, tpl, tw, th, px, py, raioX, raioY, yMin * a, yMax * a)
      px = achado.x
      py = achado.y
      if (achado.conf >= CONF_ATUALIZA) tpl = montarTemplate(q, px, py, tw, th) ?? tpl
      const ja = resultado.get(i)
      // Os dois sentidos se cruzam no ponto de partida; fica o melhor.
      if (!ja || (!ja.ancora && ja.conf < achado.conf)) {
        resultado.set(i, { t, x: px / l, y: py / a, conf: achado.conf, ancora: false })
      }
      avisar()
      // Perdido de vez: insistir só produz um caminho inventado, que é
      // pior que buraco — o analista acreditaria nele.
      if (achado.conf < CONF_MINIMA) break
    }
  }

  await passar(iPartida, tempos.length - 1, 1)
  if (iPartida > 0) await passar(iPartida, 0, -1)

  return [...resultado.entries()]
    .sort((p, q) => p[0] - q[0])
    .map(([, v]) => ({
      ...v,
      x: Number(v.x.toFixed(4)),
      y: Number(v.y.toFixed(4)),
      conf: Number(v.conf.toFixed(3)),
    }))
}

/** Posição do atleta num instante qualquer, interpolada entre os pontos. */
export function posicaoEm(rastro: PontoRastro[], t: number): PontoRastro | null {
  if (!rastro.length) return null
  if (t <= rastro[0].t) return rastro[0]
  if (t >= rastro[rastro.length - 1].t) return rastro[rastro.length - 1]
  for (let i = 1; i < rastro.length; i++) {
    const b = rastro[i]
    if (b.t < t) continue
    const a = rastro[i - 1]
    const f = (t - a.t) / Math.max(1e-6, b.t - a.t)
    return {
      t,
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      conf: Math.min(a.conf, b.conf),
      ancora: false,
    }
  }
  return rastro[rastro.length - 1]
}

function recortar(canal: Float32Array, l: number, x0: number, y0: number, tw: number, th: number) {
  const saida = new Float32Array(tw * th)
  for (let y = 0; y < th; y++) {
    const linha = (y0 + y) * l + x0
    for (let x = 0; x < tw; x++) saida[y * tw + x] = canal[linha + x]
  }
  return saida
}

function montarTemplate(q: Quadro, cx: number, cy: number, tw: number, th: number): Template | null {
  const x0 = cx - (tw >> 1)
  const y0 = cy - (th >> 1)
  if (x0 < 0 || y0 < 0 || x0 + tw > q.l || y0 + th > q.a) return null
  const r = recortar(q.r, q.l, x0, y0, tw, th)
  const g = recortar(q.g, q.l, x0, y0, tw, th)
  const b = recortar(q.b, q.l, x0, y0, tw, th)
  const er = mediaENorma(r, tw, th)
  const eg = mediaENorma(g, tw, th)
  const eb = mediaENorma(b, tw, th)
  return {
    r, g, b,
    mr: er.media, mg: eg.media, mb: eb.media,
    nr: er.norma, ng: eg.norma, nb: eb.norma,
    cor: [er.media, eg.media, eb.media],
  }
}

/** Média e norma do template sobre o MESMO subconjunto que procurar() lê. */
function mediaENorma(v: Float32Array, tw: number, th: number): { media: number; norma: number } {
  let soma = 0
  let n = 0
  for (let y = 0; y < th; y += SALTO) {
    for (let x = 0; x < tw; x += SALTO) { soma += v[y * tw + x]; n++ }
  }
  const media = soma / Math.max(1, n)
  let sq = 0
  for (let y = 0; y < th; y += SALTO) {
    for (let x = 0; x < tw; x += SALTO) {
      const d = v[y * tw + x] - media
      sq += d * d
    }
  }
  return { media, norma: Math.sqrt(sq) || 1e-6 }
}

/** Correlação de um canal e, de brinde, a média absoluta do trecho. */
function correlacaoCanal(
  canal: Float32Array, l: number, x0: number, y0: number,
  tpl: Float32Array, tplMedia: number, tplNorma: number,
  tw: number, th: number
): { ncc: number; media: number } {
  let soma = 0
  let n = 0
  for (let y = 0; y < th; y += SALTO) {
    const linha = (y0 + y) * l + x0
    for (let x = 0; x < tw; x += SALTO) { soma += canal[linha + x]; n++ }
  }
  const media = soma / Math.max(1, n)
  let num = 0
  let sq = 0
  for (let y = 0; y < th; y += SALTO) {
    const linha = (y0 + y) * l + x0
    const linhaT = y * tw
    for (let x = 0; x < tw; x += SALTO) {
      const d = canal[linha + x] - media
      num += d * (tpl[linhaT + x] - tplMedia)
      sq += d * d
    }
  }
  return { ncc: num / (Math.sqrt(sq) || 1e-6) / tplNorma, media }
}

/**
 * Procura o atleta na vizinhança.
 *
 * A nota de cada candidato tem três partes, e as duas últimas existem
 * porque sem elas o rastreador saía do campo:
 *
 *   correlação  — o padrão bate? (média dos três canais, -1 a 1)
 *   − cor       — é da mesma cor? (a correlação normalizada não sabe)
 *   − salto     — está perto de onde estava? (ninguém teleporta)
 *
 * A confiança devolvida é correlação menos cor, SEM o termo de salto: o
 * salto ajuda a escolher entre candidatos, mas penalizar o menino por
 * ter corrido rápido faria o rastreio parecer perdido quando não está.
 */
function procurar(
  q: Quadro,
  tpl: Template,
  tw: number,
  th: number,
  px: number,
  py: number,
  raioX: number,
  raioY: number,
  yMinPx: number,
  yMaxPx: number
): { x: number; y: number; conf: number } {
  let melhorNota = -Infinity
  let melhorConf = -1
  let mx = px
  let my = py

  for (let dy = -raioY; dy <= raioY; dy++) {
    const cy = py + dy
    if (cy < yMinPx || cy > yMaxPx) continue
    const y0 = cy - (th >> 1)
    if (y0 < 0 || y0 + th > q.a) continue
    for (let dx = -raioX; dx <= raioX; dx++) {
      const cx = px + dx
      const x0 = cx - (tw >> 1)
      if (x0 < 0 || x0 + tw > q.l) continue

      const cr = correlacaoCanal(q.r, q.l, x0, y0, tpl.r, tpl.mr, tpl.nr, tw, th)
      const cg = correlacaoCanal(q.g, q.l, x0, y0, tpl.g, tpl.mg, tpl.ng, tw, th)
      const cb = correlacaoCanal(q.b, q.l, x0, y0, tpl.b, tpl.mb, tpl.nb, tw, th)
      const ncc = (cr.ncc + cg.ncc + cb.ncc) / 3

      // Distância de cor média, normalizada por um limite generoso: a
      // soma dos três canais passando de 210 já é "outra coisa" — grama
      // contra camisa, céu contra gente.
      const dcor = Math.min(1, (
        Math.abs(cr.media - tpl.cor[0]) +
        Math.abs(cg.media - tpl.cor[1]) +
        Math.abs(cb.media - tpl.cor[2])
      ) / 210)

      const salto = Math.hypot(dx / raioX, dy / raioY)
      const nota = ncc - PESO_COR * dcor - PESO_SALTO * salto * salto
      if (nota > melhorNota) {
        melhorNota = nota
        melhorConf = ncc - PESO_COR * dcor
        mx = cx
        my = cy
      }
    }
  }
  return { x: mx, y: my, conf: melhorConf }
}
