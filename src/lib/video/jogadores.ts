// Achar TODOS os jogadores do quadro com um detector treinado.
//
// Por que isto existe, e por que nao existia antes: eu escrevi um
// rastreador na mao (correlacao de pixels, pesos, penalidades) pra
// seguir UM atleta entre onze camisas iguais. Essa e' a versao mais
// dificil do problema e ele errava confiante. A versao facil e' achar
// os 22 com um detector pronto e deixar o analista dizer, com UM
// clique, qual deles e' o atleta.
//
// O premio nao e' so' marcar melhor. Com os 22 em coordenada da' pra
// desenhar sozinho o que hoje o analista desenha na mao — a linha
// defensiva, o bloco, o espaco, o companheiro livre — e da' pra mandar
// GEOMETRIA pra IA em vez de foto: "ele estava 8m atras da ultima
// linha, dois adversarios a menos de 3m".
//
// Roda no navegador (onnxruntime-web), modelo de 9MB buscado uma vez e
// cacheado. Custo por lance: zero. Nao passa por API nenhuma, o que
// tambem quer dizer que o quadro de um menor de idade nao sai da
// maquina pra isto.

import type { InferenceSession, Tensor } from 'onnxruntime-web'

/** YOLOv10 nano (COCO). NMS-free: a saida ja' vem filtrada pelo modelo. */
const MODELO = 'https://huggingface.co/onnx-community/yolov10n/resolve/main/onnx/model.onnx'
const WASM = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
const LADO = 640
const CLASSE_PESSOA = 0

/** Caixa de um jogador, em fracao do quadro (0..1) — sobrevive a qualquer resolucao. */
export type CaixaJogador = {
  x: number
  y: number
  w: number
  h: number
  conf: number
  /** Cor media do tronco, preenchida por medirCores(). */
  cor?: [number, number, number]
}

/** O que a deteccao mediu. E' isto que decide se a filmagem serve. */
export type MedidaDeteccao = {
  jogadores: number
  /** Altura mediana da caixa, em pixels do quadro ORIGINAL do video. */
  alturaMedianaPx: number
  confiancaMediana: number
  ms: number
  ladrilhos: number
}

export type Deteccao = { caixas: CaixaJogador[]; medida: MedidaDeteccao }

type Ret = { x: number; y: number; w: number; h: number }

let carregando: Promise<Detector> | null = null

/**
 * Carrega o modelo uma vez por aba. A segunda chamada devolve o mesmo.
 * Se falhar, zera o cache pra permitir nova tentativa (rede caiu, etc).
 */
export function carregarDetector(aoProgredir?: (texto: string) => void): Promise<Detector> {
  if (!carregando) {
    carregando = montar(aoProgredir).catch(e => {
      carregando = null
      throw e
    })
  }
  return carregando
}

async function montar(aoProgredir?: (t: string) => void): Promise<Detector> {
  aoProgredir?.('Carregando o detector…')
  const ort = await import('onnxruntime-web')
  ort.env.wasm.wasmPaths = WASM
  // Threads exigem cross-origin isolation (COOP/COEP), que a Vercel nao
  // manda por padrao. Pedir mais de uma trava o carregamento.
  ort.env.wasm.numThreads = 1
  ort.env.logLevel = 'error'

  const temGpu = typeof navigator !== 'undefined' && 'gpu' in navigator
  let sessao: InferenceSession
  try {
    sessao = await ort.InferenceSession.create(MODELO, {
      executionProviders: temGpu ? ['webgpu', 'wasm'] : ['wasm'],
    })
  } catch {
    // WebGPU existe mas o adaptador recusou: cai pro WASM, que sempre vai.
    sessao = await ort.InferenceSession.create(MODELO, { executionProviders: ['wasm'] })
  }
  return new Detector(ort, sessao)
}

export class Detector {
  private tela: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private buffer: Float32Array

  constructor(
    private ort: typeof import('onnxruntime-web'),
    private sessao: InferenceSession,
  ) {
    this.tela = document.createElement('canvas')
    this.tela.width = LADO
    this.tela.height = LADO
    const ctx = this.tela.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
    this.ctx = ctx
    this.buffer = new Float32Array(3 * LADO * LADO)
  }

  /**
   * Acha os jogadores de um quadro.
   *
   * `ladrilhos` e' a alavanca que importa nesta filmagem: em vez de
   * encolher o quadro inteiro pra 640 (onde um menino de 30px vira 15),
   * divide em NxN pedacos com sobra e roda em cada um. Cada jogador
   * chega ao detector com N vezes mais pixels. E' caro — N*N+1 passadas
   * — e e' a diferenca entre achar 4 dos 22 e achar 20.
   */
  async detectar(
    fonte: CanvasImageSource,
    larguraPx: number,
    alturaPx: number,
    opts: { ladrilhos?: number; limiar?: number; aoProgredir?: (f: number, t: number) => void } = {},
  ): Promise<Deteccao> {
    const n = Math.max(1, Math.min(4, opts.ladrilhos ?? 2))
    // Limiar baixo de proposito: nesta escala o detector hesita, e um
    // falso positivo o analista so' nao clica — um jogador perdido ele
    // nao tem como marcar.
    const limiar = opts.limiar ?? 0.18
    const t0 = performance.now()

    const pedacos = fatiar(larguraPx, alturaPx, n)
    const todas: CaixaJogador[] = []
    for (let i = 0; i < pedacos.length; i++) {
      opts.aoProgredir?.(i, pedacos.length)
      todas.push(...(await this.umPedaco(fonte, pedacos[i], larguraPx, alturaPx, limiar)))
      // Devolve a vez ao navegador: sem isto a tela congela na passada.
      await new Promise(r => setTimeout(r, 0))
    }
    opts.aoProgredir?.(pedacos.length, pedacos.length)

    // 0.68 e nao 0.5: o MESMO jogador visto em dois ladrilhos vizinhos
    // da' sobreposicao alta (>0.8); dois jogadores colados dao media. A
    // 0.5 o colado virava duplicata e sumia — foi assim que o atleta se
    // perdeu no meio do grupo.
    const caixas = suprimir(todas, 0.68).sort((a, b) => b.conf - a.conf)
    const alturas = caixas.map(c => c.h * alturaPx).sort((a, b) => a - b)
    const confs = caixas.map(c => c.conf).sort((a, b) => a - b)
    return {
      caixas,
      medida: {
        jogadores: caixas.length,
        alturaMedianaPx: mediana(alturas),
        confiancaMediana: mediana(confs),
        ms: Math.round(performance.now() - t0),
        ladrilhos: pedacos.length,
      },
    }
  }

  private async umPedaco(
    fonte: CanvasImageSource,
    r: Ret,
    larguraPx: number,
    alturaPx: number,
    limiar: number,
  ): Promise<CaixaJogador[]> {
    // Letterbox no canto superior esquerdo: a inversa e' uma divisao so'.
    const escala = Math.min(LADO / r.w, LADO / r.h)
    const lw = Math.round(r.w * escala)
    const lh = Math.round(r.h * escala)
    this.ctx.fillStyle = '#727272'
    this.ctx.fillRect(0, 0, LADO, LADO)
    this.ctx.imageSmoothingQuality = 'high'
    this.ctx.drawImage(fonte, r.x, r.y, r.w, r.h, 0, 0, lw, lh)

    const px = this.ctx.getImageData(0, 0, LADO, LADO).data
    const plano = LADO * LADO
    const b = this.buffer
    for (let i = 0; i < plano; i++) {
      b[i] = px[i * 4] / 255
      b[plano + i] = px[i * 4 + 1] / 255
      b[2 * plano + i] = px[i * 4 + 2] / 255
    }

    const entrada = new this.ort.Tensor('float32', b, [1, 3, LADO, LADO])
    const saida = await this.sessao.run({ [this.sessao.inputNames[0]]: entrada })
    const t = saida[this.sessao.outputNames[0]] as Tensor
    const cru = lerSaida(t, limiar)

    const fora: CaixaJogador[] = []
    for (const d of cru) {
      // 640 -> pixels do pedaco -> pixels do quadro -> fracao do quadro
      const x = r.x + d.x1 / escala
      const y = r.y + d.y1 / escala
      const w = (d.x2 - d.x1) / escala
      const h = (d.y2 - d.y1) / escala
      if (w <= 1 || h <= 1) continue
      // Jogador e' mais alto que largo. Caixa deitada e' banco, placa,
      // ou duas pessoas coladas viradas uma unica — nao serve pra marcar.
      if (w > h * 1.6) continue
      fora.push({
        x: x / larguraPx,
        y: y / alturaPx,
        w: w / larguraPx,
        h: h / alturaPx,
        conf: d.conf,
      })
    }
    return fora
  }
}

type Crua = { x1: number; y1: number; x2: number; y2: number; conf: number }

/**
 * Le a saida do modelo sem supor o formato.
 *
 * YOLOv10 e' NMS-free e devolve [1, N, 6] = (x1,y1,x2,y2,score,classe).
 * YOLOv8 devolve [1, 84, 8400] transposto e exige NMS por fora. Checar
 * a dimensao em vez de assumir custa dez linhas e evita o pior tipo de
 * bug aqui: caixa em lugar nenhum, sem erro na tela.
 */
function lerSaida(t: Tensor, limiar: number): Crua[] {
  const d = t.dims
  const v = t.data as Float32Array
  const fora: Crua[] = []

  if (d.length === 3 && d[2] === 6) {
    const n = d[1] as number
    for (let i = 0; i < n; i++) {
      const o = i * 6
      if (v[o + 5] !== CLASSE_PESSOA || v[o + 4] < limiar) continue
      fora.push({ x1: v[o], y1: v[o + 1], x2: v[o + 2], y2: v[o + 3], conf: v[o + 4] })
    }
    return fora
  }

  if (d.length === 3 && (d[1] as number) >= 5 && (d[2] as number) > (d[1] as number)) {
    // [1, 4+classes, caixas] — cx,cy,w,h nas 4 primeiras linhas.
    const linhas = d[1] as number
    const n = d[2] as number
    for (let i = 0; i < n; i++) {
      const conf = v[4 * n + i] // linha 4 = classe 0 = pessoa
      if (conf < limiar) continue
      let melhor = conf
      for (let c = 5; c < linhas; c++) if (v[c * n + i] > melhor) melhor = v[c * n + i]
      if (melhor > conf) continue // outra classe venceu: nao e' pessoa
      const cx = v[i], cy = v[n + i], w = v[2 * n + i], h = v[3 * n + i]
      fora.push({ x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2, conf })
    }
    return suprimirCruas(fora, 0.45)
  }

  throw new Error(`Saída do detector em formato inesperado: [${d.join(', ')}]`)
}

function iou(a: Ret, b: Ret): number {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const inter = x * y
  const uniao = a.w * a.h + b.w * b.h - inter
  return uniao > 0 ? inter / uniao : 0
}

/** Mesmo jogador achado em dois ladrilhos vizinhos vira uma caixa so'. */
function suprimir(cs: CaixaJogador[], limite: number): CaixaJogador[] {
  const ord = [...cs].sort((a, b) => b.conf - a.conf)
  const fica: CaixaJogador[] = []
  for (const c of ord) if (!fica.some(f => iou(c, f) > limite)) fica.push(c)
  return fica
}

function suprimirCruas(cs: Crua[], limite: number): Crua[] {
  const r = (c: Crua): Ret => ({ x: c.x1, y: c.y1, w: c.x2 - c.x1, h: c.y2 - c.y1 })
  const ord = [...cs].sort((a, b) => b.conf - a.conf)
  const fica: Crua[] = []
  for (const c of ord) if (!fica.some(f => iou(r(c), r(f)) > limite)) fica.push(c)
  return fica
}

/** Quadro inteiro + NxN pedacos com sobra, pra pegar quem fica na emenda. */
function fatiar(w: number, h: number, n: number): Ret[] {
  const tudo: Ret[] = [{ x: 0, y: 0, w, h }]
  if (n <= 1) return tudo
  const sobra = 0.18
  const pw = w / n
  const ph = h / n
  for (let iy = 0; iy < n; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const x0 = Math.max(0, pw * ix - pw * sobra)
      const y0 = Math.max(0, ph * iy - ph * sobra)
      const x1 = Math.min(w, pw * (ix + 1) + pw * sobra)
      const y1 = Math.min(h, ph * (iy + 1) + ph * sobra)
      tudo.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
    }
  }
  return tudo
}

function mediana(v: number[]): number {
  if (!v.length) return 0
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

/**
 * A caixa sob o clique, ou null.
 *
 * Devolver "a mais perto" quando nao ha' nenhuma era um erro grave: o
 * detector perde jogador (perdeu justamente o atleta no primeiro teste
 * de verdade), e ai o clique certo do analista seria sequestrado pro
 * companheiro do lado. Marcacao no menino errado estraga a ficha de
 * dois atletas e ninguem percebe. Sem caixa, vale o ponto clicado.
 *
 * A folga de 25% existe porque a caixa fica justa no corpo e o dedo
 * cai no pe' ou no ombro.
 */
export function caixaNoPonto(caixas: CaixaJogador[], x: number, y: number): CaixaJogador | null {
  const folgaX = 0.25
  const folgaY = 0.15
  let melhor: CaixaJogador | null = null
  let dist = Infinity
  for (const c of caixas) {
    const fx = c.w * folgaX
    const fy = c.h * folgaY
    if (x < c.x - fx || x > c.x + c.w + fx || y < c.y - fy || y > c.y + c.h + fy) continue
    const d = Math.hypot(x - (c.x + c.w / 2), y - (c.y + c.h / 2))
    if (d < dist) { dist = d; melhor = c }
  }
  return melhor
}

/** O ponto que representa o jogador: centro na horizontal, pes na vertical. */
export function pontoDaCaixa(c: CaixaJogador): { x: number; y: number } {
  return { x: c.x + c.w / 2, y: c.y + c.h * 0.82 }
}

// ---------------------------------------------------------------------
// Seguir o atleta de um quadro ao outro
//
// Com as caixas de todos os quadros na mao, seguir um jogador deixa de
// ser visao computacional e vira associacao: qual caixa do quadro
// seguinte e' a mesma pessoa. Barato e muito mais confiavel que casar
// pixels — que foi o que eu tentei antes e fugiu pras arvores.
//
// A regra que importa aqui NAO e' "pega a mais perto". Entre dois
// quadros separados por quase um segundo, um menino correndo anda tres
// ou quatro vezes a propria altura, e nessa distancia ha' varios
// candidatos. Entao: se o segundo melhor candidato for quase tao bom
// quanto o primeiro, a resposta certa e' NAO ESCOLHER e devolver o
// quadro pro analista. Duvida aqui vira marcacao no menino errado.
// ---------------------------------------------------------------------

/** Cor media do tronco de cada caixa — separa laranja de branco. */
export function medirCores(tela: HTMLCanvasElement, caixas: CaixaJogador[]): CaixaJogador[] {
  const ctx = tela.getContext('2d', { willReadFrequently: true })
  if (!ctx) return caixas
  return caixas.map(c => {
    // Tronco: faixa central, longe da grama embaixo e da cabeca em cima.
    const x = Math.round((c.x + c.w * 0.25) * tela.width)
    const y = Math.round((c.y + c.h * 0.25) * tela.height)
    const w = Math.max(1, Math.round(c.w * 0.5 * tela.width))
    const h = Math.max(1, Math.round(c.h * 0.3 * tela.height))
    try {
      const d = ctx.getImageData(x, y, w, h).data
      let r = 0, g = 0, b = 0
      const n = d.length / 4
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] }
      return { ...c, cor: [r / n, g / n, b / n] as [number, number, number] }
    } catch {
      return c
    }
  })
}

export type EloQuadro = { caixa: CaixaJogador; custo: number } | null

function centro(c: CaixaJogador) {
  return { x: c.x + c.w / 2, y: c.y + c.h / 2 }
}

function custoEntre(
  a: CaixaJogador,
  b: CaixaJogador,
  passos: number,
  previsto: { x: number; y: number },
): number {
  const cb = centro(b)
  // Distancia medida em ALTURAS DE JOGADOR: vale igual perto e longe da
  // camera, onde a mesma distancia no campo da' pixels diferentes. E
  // medida a partir de ONDE ELE DEVERIA ESTAR, nao de onde estava: num
  // lance em que o atleta arranca, o grupo que ele deixou pra tras fica
  // mais perto da posicao antiga do que ele proprio.
  const d = Math.hypot(cb.x - previsto.x, cb.y - previsto.y) / Math.max(a.h, 1e-6) / Math.max(1, passos)
  const ds = Math.abs(b.h - a.h) / Math.max(a.h, 1e-6)
  let dc = 0
  if (a.cor && b.cor) {
    dc = (Math.abs(a.cor[0] - b.cor[0]) + Math.abs(a.cor[1] - b.cor[1]) + Math.abs(a.cor[2] - b.cor[2])) / 200
  }
  return d * 0.5 + ds * 1.2 + dc * 1.3
}

const CUSTO_MAXIMO = 2.2
/** Melhor vs. segundo melhor. Empate tecnico = devolve o quadro pro analista. */
const MARGEM = 1.3
/**
 * Distancia de cor acima da qual o candidato e' descartado, ponto.
 *
 * Soma das diferencas de R, G e B do tronco, 0 a 765. Camisa laranja
 * contra branca passa de 150 com folga; o mesmo menino em dois quadros
 * fica bem abaixo. Serve pra que a previsao de movimento nao empurre a
 * marca pra cima de um adversario que por acaso estava no lugar certo.
 *
 * Comparado sempre com a ANCORA, nunca com o quadro anterior: encadear
 * a referencia deixa a cor derivar de um atleta pro outro sem nenhum
 * passo parecer errado.
 */
const COR_MAXIMA = 110

/**
 * Segue o atleta pelos quadros a partir de UM quadro em que ele foi
 * identificado. Devolve, para cada quadro, a caixa dele ou null.
 */
export function seguirPorQuadros(
  porQuadro: CaixaJogador[][],
  ancoraIdx: number,
  ancora: CaixaJogador,
): EloQuadro[] {
  const saida: EloQuadro[] = porQuadro.map(() => null)
  saida[ancoraIdx] = { caixa: ancora, custo: 0 }

  const corDe = (c: CaixaJogador) => c.cor
  const longeDaAncora = (c: CaixaJogador) => {
    const a = corDe(ancora)
    const b = corDe(c)
    if (!a || !b) return false
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > COR_MAXIMA
  }

  const andar = (de: number, passo: number) => {
    let ref = ancora
    let desde = 0
    // Velocidade por quadro, em fracao de tela. Comeca em zero e so'
    // aparece depois do segundo ponto aceito.
    let vx = 0
    let vy = 0
    for (let i = de; i >= 0 && i < porQuadro.length; i += passo) {
      desde++
      const cands = porQuadro[i].filter(c => !longeDaAncora(c))
      if (!cands.length) continue
      const ca = centro(ref)
      const previsto = { x: ca.x + vx * desde, y: ca.y + vy * desde }
      const custos = cands
        .map(c => ({ c, v: custoEntre(ref, c, desde, previsto) }))
        .sort((a, b) => a.v - b.v)
      const melhor = custos[0]
      const segundo = custos[1]
      if (melhor.v > CUSTO_MAXIMO) continue
      if (segundo && segundo.v < melhor.v * MARGEM) continue // empate: nao chuta
      saida[i] = { caixa: melhor.c, custo: melhor.v }
      const cm = centro(melhor.c)
      // Suaviza: um salto de deteccao nao pode virar velocidade pro
      // resto do lance, mas uma arrancada real precisa aparecer rapido.
      const nvx = (cm.x - ca.x) / desde
      const nvy = (cm.y - ca.y) / desde
      vx = nvx * 0.7 + vx * 0.3
      vy = nvy * 0.7 + vy * 0.3
      ref = melhor.c
      desde = 0
    }
  }
  andar(ancoraIdx + 1, 1)
  andar(ancoraIdx - 1, -1)
  return saida
}
