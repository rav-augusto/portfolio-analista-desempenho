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
const CONF_MINIMA = 0.3
/** Acima disso o template é atualizado, pra acompanhar a mudança de postura. */
const CONF_ATUALIZA = 0.62
/**
 * Pula um pixel sim, um não, dentro da caixa: quatro vezes menos conta,
 * e num alvo de 30px o resultado não muda de forma perceptível. O mesmo
 * salto vale para a estatística do template, senão a correlação sai
 * fora de escala e os limiares acima deixam de significar o que dizem.
 */
const SALTO = 2

type Cinza = { px: Float32Array; l: number; a: number }

/**
 * Rastreamento assistido do atleta ao longo de um lance.
 *
 * Por que existe: o clique do analista dá UMA posição. A IA recebe dez
 * quadros e, do segundo em diante, tem que adivinhar qual dos seis
 * jogadores de laranja é o menino — e ela mesma diz que não consegue
 * ("não consigo distinguir o atleta entre os vários jogadores de
 * laranja"). Sem saber onde ele está, não há o que pontuar. Rastrear é
 * pré-requisito da nota, não enfeite.
 *
 * Como funciona: casamento de template por correlação cruzada
 * normalizada. Recorta a caixa em volta do clique, procura o pedaço
 * mais parecido numa vizinhança do quadro seguinte, anda. Não é rede
 * neural e não sabe o que é um jogador — só persegue um padrão de
 * pixels.
 *
 * O que isso significa na prática: funciona enquanto o atleta estiver
 * visível e não colado em outro de camisa igual. Em disputa, atrás de
 * um adversário ou saindo do enquadramento, ele erra. Por isso é
 * ASSISTIDO: cada marcação do analista é um ponto de correção. O
 * rastreio parte da primeira, e sempre que a linha do tempo chega numa
 * marcação seguinte, a posição é forçada para lá e o template é
 * refeito. Errou no meio? Marque o atleta naquele instante e rastreie
 * de novo — dali pra frente ele reaprende.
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

  const lerQuadro = async (t: number): Promise<Cinza> => {
    await irPara(video, t, opts.sinal)
    ctx.drawImage(video, 0, 0, l, a)
    const d = ctx.getImageData(0, 0, l, a).data
    const px = new Float32Array(l * a)
    for (let i = 0, j = 0; j < px.length; i += 4, j++) {
      px[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    }
    return { px, l, a }
  }

  // Caixa do atleta. Num 720p de linha lateral ele tem ~30px de altura;
  // reduzido para 640 de largura, uns 27. Um pouco mais alta que larga,
  // porque é gente em pé.
  const tw = Math.max(9, Math.round(l * 0.026) | 1)
  const th = Math.max(15, Math.round(a * 0.085) | 1)
  const raio = Math.max(12, Math.round(l * 0.05))

  const ordenadas = [...ancoras].sort((x, y) => x.t - y.t)
  const tempos: number[] = []
  for (let t = inicio; t <= fim + 1e-6; t += passo) tempos.push(Number(t.toFixed(3)))
  if (tempos[tempos.length - 1] < fim - 1e-6) tempos.push(fim)

  // Os dois sentidos partem da primeira ancora, entao o instante dela
  // e lido duas vezes: sem contar isso a barra passa de 100%.
  const total = tempos.length + 1
  let feitos = 0
  const avisar = () => opts.aoProgredir?.({ feitos: ++feitos, total })

  // Qual âncora manda em cada instante: a mais próxima, se cair dentro
  // de meio passo. É o que transforma as marcações do analista em
  // pontos de correção sem ele precisar dizer nada.
  const ancoraDe = (t: number) =>
    ordenadas.find(m => Math.abs(m.t - t) <= passo / 2) ?? null

  const resultado = new Map<number, PontoRastro>()

  // A primeira âncora é o ponto de partida dos dois sentidos: o trecho
  // antes dela também interessa (é onde a jogada nasce).
  const t0 = ordenadas[0].t
  const iPartida = tempos.reduce(
    (melhor, t, i) => (Math.abs(t - t0) < Math.abs(tempos[melhor] - t0) ? i : melhor),
    0
  )

  const passar = async (de: number, ate: number, incremento: number) => {
    let tpl: Float32Array | null = null
    let tplMedia = 0
    let tplNorma = 0
    let px = 0
    let py = 0

    const refazerTemplate = (q: Cinza, cx: number, cy: number) => {
      const novo = recortar(q, cx, cy, tw, th)
      if (!novo) return
      tpl = novo
      const est = mediaENorma(novo, tw, th)
      tplMedia = est.media
      tplNorma = est.norma
    }

    for (let i = de; incremento > 0 ? i <= ate : i >= ate; i += incremento) {
      if (opts.sinal?.aborted) throw new DOMException('Cancelado', 'AbortError')
      const t = tempos[i]
      const q = await lerQuadro(t)
      const m = ancoraDe(t)

      if (m) {
        px = Math.round(m.x * l)
        py = Math.round(m.y * a)
        refazerTemplate(q, px, py)
        resultado.set(i, { t, x: m.x, y: m.y, conf: 1, ancora: true })
        avisar()
        continue
      }

      if (!tpl) { avisar(); continue }

      const achado = procurar(q, tpl, tplMedia, tplNorma, tw, th, px, py, raio)
      px = achado.x
      py = achado.y
      if (achado.conf >= CONF_ATUALIZA) refazerTemplate(q, px, py)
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
    .map(([, v]) => ({ ...v, x: Number(v.x.toFixed(4)), y: Number(v.y.toFixed(4)), conf: Number(v.conf.toFixed(3)) }))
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

function recortar(q: Cinza, cx: number, cy: number, tw: number, th: number): Float32Array | null {
  const x0 = cx - (tw >> 1)
  const y0 = cy - (th >> 1)
  if (x0 < 0 || y0 < 0 || x0 + tw > q.l || y0 + th > q.a) return null
  const saida = new Float32Array(tw * th)
  for (let y = 0; y < th; y++) {
    const linha = (y0 + y) * q.l + x0
    for (let x = 0; x < tw; x++) saida[y * tw + x] = q.px[linha + x]
  }
  return saida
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

/**
 * Correlação cruzada normalizada do template com a vizinhança.
 *
 * Normalizada de propósito: o sol muda o brilho do gramado entre o
 * começo e o fim de um lance, e uma diferença absoluta de pixels
 * perderia o jogador só por isso.
 */
function procurar(
  q: Cinza,
  tpl: Float32Array,
  tplMedia: number,
  tplNorma: number,
  tw: number,
  th: number,
  px: number,
  py: number,
  raio: number
): { x: number; y: number; conf: number } {
  const salto = SALTO
  let melhor = -2
  let mx = px
  let my = py

  for (let dy = -raio; dy <= raio; dy++) {
    const cy = py + dy
    const y0 = cy - (th >> 1)
    if (y0 < 0 || y0 + th > q.a) continue
    for (let dx = -raio; dx <= raio; dx++) {
      const cx = px + dx
      const x0 = cx - (tw >> 1)
      if (x0 < 0 || x0 + tw > q.l) continue

      let soma = 0
      let n = 0
      for (let y = 0; y < th; y += salto) {
        const linha = (y0 + y) * q.l + x0
        for (let x = 0; x < tw; x += salto) {
          soma += q.px[linha + x]
          n++
        }
      }
      const media = soma / n
      let num = 0
      let sq = 0
      for (let y = 0; y < th; y += salto) {
        const linha = (y0 + y) * q.l + x0
        const linhaT = y * tw
        for (let x = 0; x < tw; x += salto) {
          const d = q.px[linha + x] - media
          num += d * (tpl[linhaT + x] - tplMedia)
          sq += d * d
        }
      }
      const conf = num / (Math.sqrt(sq) || 1e-6) / tplNorma
      if (conf > melhor) {
        melhor = conf
        mx = cx
        my = cy
      }
    }
  }
  return { x: mx, y: my, conf: melhor }
}
