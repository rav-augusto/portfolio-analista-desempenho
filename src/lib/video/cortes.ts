import {
  desenharForma, desenharEscurecimento, desenharLupas, type Forma,
} from '@/lib/desenho'

// Deteccao de corte e extracao de quadro, tudo no navegador.
//
// Por que aqui e nao no servidor: o video nao sai do aparelho. Um jogo
// inteiro tem centenas de MB e e' imagem de menor de idade — subir isso
// pra processar seria caro e desnecessario. O <video> ja' decodifica
// local, e o canvas ja' le' os pixels.
//
// Por que isso existe: na analise manual do Laranja Mecanica x Danubio,
// um corte em 1:09,74 passou despercebido e eu emendei dois lances
// diferentes numa leitura so'. O corte e' a primeira coisa que o sistema
// precisa saber, antes de qualquer analise.

export type Corte = { t: number; score: number }

export type Segmento = {
  ordem: number
  inicio: number
  fim: number
  duracao: number
}

export type ProgressoCortes = {
  fase: 'amostrando' | 'refinando'
  atual: number
  total: number
}

const LARGURA_AMOSTRA = 64
const ALTURA_AMOSTRA = 36

/** Espera o seek terminar. O evento 'seeked' e' a unica garantia de que
 *  o quadro em currentTime ja' esta' decodificado e pode ir pro canvas. */
function irPara(video: HTMLVideoElement, t: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    // Sem teto de tempo, um seek que nao emite 'seeked' (codec ruim,
    // vídeo com taxa variável) deixa a promise pendurada pra sempre: a
    // varredura trava em "Varrendo o vídeo" e o Cancelar nao resolve,
    // porque o abort so' e' lido entre iteracoes. Aqui ele mata o await.
    let pronto = false
    const limpar = () => {
      pronto = true
      clearTimeout(timer)
      video.removeEventListener('seeked', ok)
      video.removeEventListener('error', erro)
      sinal?.removeEventListener('abort', cancelou)
    }
    const ok = () => { if (!pronto) { limpar(); resolve() } }
    const erro = () => {
      if (!pronto) { limpar(); reject(new Error(`Falha ao posicionar o vídeo em ${t.toFixed(2)}s`)) }
    }
    const cancelou = () => { if (!pronto) { limpar(); reject(new DOMException('Cancelado', 'AbortError')) } }
    const timer = setTimeout(() => {
      if (!pronto) {
        limpar()
        reject(new Error(`O vídeo não respondeu ao buscar ${t.toFixed(2)}s. Tente converter o arquivo para MP4/H.264.`))
      }
    }, 5000)

    if (sinal?.aborted) { cancelou(); return }
    sinal?.addEventListener('abort', cancelou, { once: true })
    video.addEventListener('seeked', ok, { once: true })
    video.addEventListener('error', erro, { once: true })
    video.currentTime = Math.min(t, Math.max(0, video.duration - 0.05))
  })
}

/**
 * Luma (cinza) numa grade pequena, com filtro de verdade na reducao.
 *
 * `imageSmoothingQuality` existe aqui por um bug medido, nao por capricho.
 * O padrao e' 'low': reduzindo 1280x720 pra 64x36 (20x) o filtro barato
 * do Chrome vira amostragem por ponto, e a textura da grama mais o
 * tremor da camera passam a contar como "mudanca". Medido no video do
 * Danubio, no proprio navegador:
 *
 *   padrao ('low')   mediana 0,0193  MAD 0,0122  ->  1 corte
 *   'high'           mediana 0,0030  MAD 0,0016  -> 30 cortes
 *
 * Como o limiar e' mediana + k x MAD, o ruido levantava o limiar junto e
 * enterrava os cortes reais: o jogo do Danubio saiu com 2 lances em vez
 * de uns 20. Reduzir em etapas de 2x tambem foi testado e nao mudou
 * nada, nem num 4K (60x) — 'high' ja' da' conta, entao fica o simples.
 *
 * Resolucao baixa e' de proposito: o que distingue corte de panoramica
 * e' a mudanca global, nao o detalhe.
 *
 * `imageSmoothingQuality` nao existe em todo navegador (o Firefox
 * historicamente ignora). Onde for no-op, a deteccao voltaria calada ao
 * comportamento quebrado — 1 corte, sem aviso nenhum na tela. Por isso
 * a propriedade e' LIDA de volta depois de escrita: se nao pegou, o
 * quadro desce em etapas de 2x, onde o filtro ruim nao tem como errar.
 */
function criarAmostrador(): { ctx: CanvasRenderingContext2D; ler: (v: HTMLVideoElement) => Uint8ClampedArray } {
  const canvas = document.createElement('canvas')
  canvas.width = LARGURA_AMOSTRA
  canvas.height = ALTURA_AMOSTRA
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  const temQualidade = ctx.imageSmoothingQuality === 'high'

  // So' montado quando precisa: no Chrome/Edge/Safari fica vazio e cada
  // quadro custa um `drawImage` so'.
  const etapas: { c: HTMLCanvasElement; x: CanvasRenderingContext2D; w: number; h: number }[] = []

  const desenhar = (v: HTMLVideoElement) => {
    if (temQualidade || !v.videoWidth) {
      ctx.drawImage(v, 0, 0, LARGURA_AMOSTRA, ALTURA_AMOSTRA)
      return
    }
    if (!etapas.length) {
      let w = v.videoWidth
      let h = v.videoHeight
      while (w >= LARGURA_AMOSTRA * 2 && h >= ALTURA_AMOSTRA * 2) {
        w = Math.round(w / 2)
        h = Math.round(h / 2)
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const x = c.getContext('2d')
        if (!x) break
        x.imageSmoothingEnabled = true
        etapas.push({ c, x, w, h })
      }
    }
    let origem: CanvasImageSource = v
    for (const e of etapas) {
      e.x.drawImage(origem, 0, 0, e.w, e.h)
      origem = e.c
    }
    ctx.drawImage(origem, 0, 0, LARGURA_AMOSTRA, ALTURA_AMOSTRA)
  }

  return {
    ctx,
    ler(v) {
      desenhar(v)
      const { data } = ctx.getImageData(0, 0, LARGURA_AMOSTRA, ALTURA_AMOSTRA)
      const saida = new Uint8ClampedArray(LARGURA_AMOSTRA * ALTURA_AMOSTRA)
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        saida[p] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000
      }
      return saida
    },
  }
}

function diferenca(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let soma = 0
  for (let i = 0; i < a.length; i++) soma += Math.abs(a[i] - b[i])
  return soma / (a.length * 255)
}

const mediana = (v: number[]): number => {
  if (!v.length) return 0
  const s = [...v].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Limiar tirado dos proprios dados, nao chutado.
 *
 * Na analise manual eu errei duas vezes escolhendo limiar na mao: com
 * 0,12 perdi um corte real, com 0,02 marquei panoramica como corte. O
 * que separou de verdade foi olhar a distribuicao — os cortes ficavam
 * numa ordem de grandeza acima do resto.
 *
 * Mediana + k x MAD faz isso sozinho e se adapta a camera de cada video:
 * camera tremida tem mediana alta e exige mais pra ser corte; camera de
 * tripe tem mediana baixa e um corte pequeno ja' se destaca.
 */
/**
 * Quanto k x MAD e piso cada nivel usa.
 *
 * Nao existe limiar unico que acerte: medido no video do Danubio (2:09,
 * 20 e poucos lances), o corte real de 1:09,7 pontua 0,018 — ABAIXO de
 * falsos positivos como o replay de 0:34 (0,030). Qualquer limiar que
 * pegue aquele corte traz lixo junto. Por isso a escolha e' do analista:
 * 'alta' erra pra mais e ele junta o que sobrou; 'baixa' erra pra menos
 * e ele corta o que faltou.
 */
export type Sensibilidade = 'baixa' | 'media' | 'alta'

const NIVEIS: Record<Sensibilidade, { k: number; piso: number }> = {
  baixa: { k: 9, piso: 0.040 },
  media: { k: 7, piso: 0.022 },
  alta:  { k: 5, piso: 0.014 },
}

function limiarAdaptativo(scores: number[], sens: Sensibilidade): number {
  const { k, piso } = NIVEIS[sens]
  const med = mediana(scores)
  const mad = mediana(scores.map(s => Math.abs(s - med)))
  // Piso absoluto: sem ele, um video sem corte nenhum (mediana ~0, MAD ~0)
  // transformaria qualquer ruido de compressao em corte.
  return Math.max(piso, med + k * mad)
}

/**
 * Varre o video e devolve os instantes de corte.
 *
 * `passo` controla a precisao: 0,25s acha o corte dentro de um quarto de
 * segundo, e o refino depois fecha pra ~1 quadro. Passo menor custa
 * tempo linear — um jogo de 2 min em 0,25s da' ~500 seeks.
 */
export async function detectarCortes(
  video: HTMLVideoElement,
  opts: {
    passo?: number
    refinar?: boolean
    sensibilidade?: Sensibilidade
    onProgresso?: (p: ProgressoCortes) => void
    sinal?: AbortSignal
  } = {}
): Promise<Corte[]> {
  const passo = opts.passo ?? 0.25
  const sens = opts.sensibilidade ?? 'media'
  const dur = video.duration
  if (!isFinite(dur) || dur <= 0) throw new Error('Vídeo sem duração conhecida.')

  const { ler } = criarAmostrador()

  const total = Math.floor(dur / passo)
  const scores: { t: number; score: number }[] = []
  let anterior: Uint8ClampedArray | null = null

  for (let i = 0, t = 0; t < dur - passo; i++, t += passo) {
    if (opts.sinal?.aborted) throw new DOMException('Cancelado', 'AbortError')
    await irPara(video, t, opts.sinal)
    const atual = ler(video)
    if (anterior) scores.push({ t, score: diferenca(anterior, atual) })
    anterior = atual
    if (i % 8 === 0) opts.onProgresso?.({ fase: 'amostrando', atual: i, total })
  }

  if (scores.length < 4) return []

  const limiar = limiarAdaptativo(scores.map(s => s.score), sens)
  const acima = scores.filter(s => s.score >= limiar).sort((a, b) => b.score - a.score)

  // Agrupa deteccoes vizinhas. Depois de um corte a camera ainda assenta
  // por alguns quadros e gera uma cauda de diferencas altas; sem agrupar,
  // um corte vira quatro e aparecem "lances" de 0,3s que nao existem.
  const cortes: Corte[] = []
  for (const c of acima) {
    if (!cortes.some(x => Math.abs(x.t - c.t) < 1.2)) cortes.push({ t: c.t, score: c.score })
  }
  cortes.sort((a, b) => a.t - b.t)

  if (!opts.refinar) return cortes

  // Refino: dentro da janela de um passo, acha o instante exato do corte
  // por busca binaria. Serve pra nao cortar o lance com meio segundo de
  // sobra, que atrapalha quem vai assistir o recorte depois.
  for (let i = 0; i < cortes.length; i++) {
    if (opts.sinal?.aborted) throw new DOMException('Cancelado', 'AbortError')
    opts.onProgresso?.({ fase: 'refinando', atual: i, total: cortes.length })
    cortes[i].t = await refinarCorte(
      video, ler, cortes[i].t - passo, cortes[i].t + passo, cortes[i].score, opts.sinal
    )
  }
  return cortes
}

async function refinarCorte(
  video: HTMLVideoElement,
  ler: (v: HTMLVideoElement) => Uint8ClampedArray,
  de: number,
  ate: number,
  score: number,
  sinal?: AbortSignal
): Promise<number> {
  let a = Math.max(0, de)
  let b = ate
  await irPara(video, a, sinal)
  let lumaA = ler(video)

  // Metade da altura do proprio corte, nao um numero fixo.
  //
  // Era 0,02 fixo, calibrado quando o amostrador ainda aliasava e tudo
  // media ~6x mais alto. Depois do conserto, um corte legitimo pontua
  // 0,018 — abaixo de 0,02 — e a busca binaria nunca entrava no ramo
  // "o corte esta antes do meio": `a` subia ate' encostar em `b` e a
  // funcao devolvia `ate`, ou seja, o corte saia ate' meio segundo
  // atrasado. Justamente o que o refino existe pra evitar.
  const limiarRefino = Math.max(0.006, score * 0.5)

  // ~1/30s: parar antes disso so' gasta seek, porque o video nao tem
  // quadro intermediario pra entregar.
  while (b - a > 0.034) {
    const meio = (a + b) / 2
    await irPara(video, meio, sinal)
    const lumaMeio = ler(video)
    if (diferenca(lumaA, lumaMeio) > limiarRefino) {
      b = meio
    } else {
      a = meio
      lumaA = lumaMeio
    }
  }
  return b
}

/** Transforma os cortes em segmentos utilizaveis, descartando lasca. */
export function segmentar(cortes: Corte[], duracao: number, minimo = 1.0): Segmento[] {
  const limites = [0, ...cortes.map(c => c.t).filter(t => t > minimo && t < duracao - 0.3), duracao]
  const segs: Segmento[] = []
  for (let i = 0; i < limites.length - 1; i++) {
    const d = limites[i + 1] - limites[i]
    if (d < minimo) continue
    segs.push({ ordem: segs.length + 1, inicio: limites[i], fim: limites[i + 1], duracao: d })
  }
  return segs
}

/** Um quadro em JPEG, pra mandar pra IA ou desenhar em cima. */
export async function extrairQuadro(
  video: HTMLVideoElement,
  t: number,
  opts: { larguraMax?: number; qualidade?: number } = {}
): Promise<{ dataUrl: string; largura: number; altura: number }> {
  await irPara(video, t)
  const larguraMax = opts.larguraMax ?? 1280
  const escala = Math.min(1, larguraMax / video.videoWidth)
  const largura = Math.round(video.videoWidth * escala)
  const altura = Math.round(video.videoHeight * escala)

  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(video, 0, 0, largura, altura)
  return {
    dataUrl: canvas.toDataURL('image/jpeg', opts.qualidade ?? 0.85),
    largura,
    altura,
  }
}

/**
 * Quadro inteiro com um circulo laranja em cima do atleta.
 *
 * A IA nao consegue achar sozinha um jogador de 30 pixels no meio de 22.
 * O circulo e' a ponte entre o clique do analista e o que o modelo ve' —
 * e e' o que permite a leitura falar "ele" com algum sentido.
 */
export async function extrairQuadroComMarca(
  video: HTMLVideoElement,
  t: number,
  ponto: { x: number; y: number },
  opts: { larguraMax?: number } = {}
): Promise<{ dataUrl: string; largura: number; altura: number }> {
  await irPara(video, t)
  const larguraMax = opts.larguraMax ?? 1280
  const escala = Math.min(1, larguraMax / video.videoWidth)
  const largura = Math.round(video.videoWidth * escala)
  const altura = Math.round(video.videoHeight * escala)

  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(video, 0, 0, largura, altura)

  // Raio proporcional a altura do quadro: num video 4K o circulo de 30px
  // sumiria, e num 480p cobriria meio time.
  const raio = Math.max(14, Math.round(altura * 0.055))
  ctx.beginPath()
  ctx.arc(ponto.x * largura, ponto.y * altura, raio, 0, Math.PI * 2)
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = Math.max(2, Math.round(altura / 240))
  ctx.stroke()

  return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), largura, altura }
}

/**
 * Monta uma folha unica com os quadros do lance, pra levar a leitura pra
 * fora do sistema.
 *
 * Por que existe: a leitura por IA e' a UNICA parte desta feature que
 * custa dinheiro — corte, marcacao e extracao rodam aqui de graca. Pra
 * quem analisa um atleta so', faz sentido usar o sistema pro trabalho
 * pesado e levar os quadros pra onde a conversa ja' esta' paga. Esta
 * funcao entrega um PNG unico, que e' mais facil de arrastar pra um chat
 * do que oito arquivos soltos.
 */
export async function montarFolhaDoLance(
  video: HTMLVideoElement,
  opts: {
    marcacoes: { t: number; x: number; y: number }[]
    inicio: number
    fim: number
    titulo: string
    subtitulo?: string
    larguraQuadro?: number
  }
): Promise<Blob> {
  const larguraQuadro = opts.larguraQuadro ?? 1100
  const marcas = opts.marcacoes.slice(0, 6)
  // Sem marcacao, distribui quadros pelo lance: serve pra ver a jogada
  // mesmo antes de apontar o atleta.
  const instantes = marcas.length
    ? marcas
    : Array.from({ length: 4 }, (_, i) => ({
        t: opts.inicio + ((opts.fim - opts.inicio) * (i + 0.5)) / 4,
        x: -1,
        y: -1,
      }))

  const escala = Math.min(1, larguraQuadro / video.videoWidth)
  const lq = Math.round(video.videoWidth * escala)
  const aq = Math.round(video.videoHeight * escala)
  const ESPACO = 8
  const CABECALHO = 64
  const RODAPE = 26

  const canvas = document.createElement('canvas')
  canvas.width = lq + ESPACO * 2
  canvas.height = CABECALHO + instantes.length * (aq + RODAPE + ESPACO) + ESPACO
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = '#fb923c'
  ctx.font = 'bold 24px system-ui, sans-serif'
  ctx.fillText(opts.titulo, ESPACO, 30)
  if (opts.subtitulo) {
    ctx.fillStyle = '#94a3b8'
    ctx.font = '15px system-ui, sans-serif'
    ctx.fillText(opts.subtitulo, ESPACO, 52)
  }

  let y = CABECALHO
  for (const m of instantes) {
    await irPara(video, m.t)
    ctx.drawImage(video, ESPACO, y, lq, aq)

    if (m.x >= 0) {
      const raio = Math.max(14, Math.round(aq * 0.055))
      ctx.beginPath()
      ctx.arc(ESPACO + m.x * lq, y + m.y * aq, raio, 0, Math.PI * 2)
      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = Math.max(2, Math.round(aq / 240))
      ctx.stroke()
    }

    ctx.fillStyle = m.x >= 0 ? '#f59e0b' : '#94a3b8'
    ctx.font = 'bold 17px system-ui, sans-serif'
    const seg = `${Math.floor(m.t / 60)}:${(m.t % 60).toFixed(1).padStart(4, '0')}`
    ctx.fillText(m.x >= 0 ? `${seg}  ← atleta no círculo` : seg, ESPACO, y + aq + 19)
    y += aq + RODAPE + ESPACO
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem.'))), 'image/png')
  })
}


/**
 * Cartao da decisao: o quadro em que o analista desenhou, com o desenho
 * por cima, o veredito e a observacao dele.
 *
 * E' a imagem que vai pro atleta e pro pai. A folha de quadros crus
 * serve pra conferir o que a IA vai enxergar; ela nao explica nada
 * sozinha. Quem explica e' o traco cheio ao lado do tracejado — "isso
 * voce fez, isso estava aberto" —, e e' isso que um menino de 14 anos
 * consegue olhar e entender sem ninguem narrar em cima.
 */
export async function montarCartaoDaDecisao(
  video: HTMLVideoElement,
  opts: {
    t: number
    formas: Forma[]
    titulo: string
    subtitulo?: string
    decisao?: string | null
    nota?: string | null
    larguraQuadro?: number
  }
): Promise<Blob> {
  const larguraQuadro = opts.larguraQuadro ?? 1280
  const escala = Math.min(1, larguraQuadro / video.videoWidth)
  const lq = Math.round(video.videoWidth * escala)
  const aq = Math.round(video.videoHeight * escala)
  const ESPACO = 16
  const CABECALHO = 74

  const temFeito = opts.formas.some(f => (f.camada ?? 'feito') === 'feito')
  const temAlt = opts.formas.some(f => f.camada === 'alternativa')
  const alturaLegenda = temFeito || temAlt ? 34 : 0

  // Quebra a observacao antes de saber a altura final: o cartao cresce
  // conforme o texto, senao a ultima linha sai cortada na borda.
  const medidor = document.createElement('canvas').getContext('2d')
  if (!medidor) throw new Error('Canvas 2D indisponível neste navegador.')
  medidor.font = '17px system-ui, sans-serif'
  const linhas: string[] = []
  if (opts.nota?.trim()) {
    let atual = ''
    for (const palavra of opts.nota.trim().split(/\s+/)) {
      const tentativa = atual ? atual + ' ' + palavra : palavra
      if (medidor.measureText(tentativa).width > lq - 24 && atual) {
        linhas.push(atual)
        atual = palavra
      } else {
        atual = tentativa
      }
      if (linhas.length === 6) break
    }
    if (atual && linhas.length < 6) linhas.push(atual)
  }
  const alturaNota = linhas.length ? 14 + linhas.length * 24 : 0
  const alturaDecisao = opts.decisao ? 40 : 0

  const canvas = document.createElement('canvas')
  canvas.width = lq + ESPACO * 2
  canvas.height = CABECALHO + aq + alturaLegenda + alturaDecisao + alturaNota + ESPACO
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = '#fb923c'
  ctx.font = 'bold 26px system-ui, sans-serif'
  ctx.fillText(opts.titulo, ESPACO, 34)
  if (opts.subtitulo) {
    ctx.fillStyle = '#94a3b8'
    ctx.font = '16px system-ui, sans-serif'
    ctx.fillText(opts.subtitulo, ESPACO, 58)
  }

  await irPara(video, opts.t)

  // O desenho e' feito em coordenadas percentuais do quadro, entao um
  // canvas proprio do tamanho do quadro e' o que faz holofote e lupa
  // cairem no lugar certo; depois ele entra colado no cartao.
  const quadro = document.createElement('canvas')
  quadro.width = lq
  quadro.height = aq
  const qtx = quadro.getContext('2d')
  if (!qtx) throw new Error('Canvas 2D indisponível neste navegador.')
  qtx.imageSmoothingEnabled = true
  qtx.imageSmoothingQuality = 'high'
  qtx.drawImage(video, 0, 0, lq, aq)
  desenharLupas(qtx, opts.formas, lq, aq)
  desenharEscurecimento(qtx, opts.formas, lq, aq)
  const ordem = [
    ...opts.formas.filter(f => f.camada === 'alternativa'),
    ...opts.formas.filter(f => f.camada !== 'alternativa'),
  ]
  for (const f of ordem) desenharForma(qtx, f, lq, aq)
  ctx.drawImage(quadro, ESPACO, CABECALHO)

  let y = CABECALHO + aq

  if (alturaLegenda) {
    y += 23
    let x = ESPACO
    const chave = (tracejado: boolean, rotulo: string) => {
      ctx.strokeStyle = '#e2e8f0'
      ctx.lineWidth = 3
      ctx.setLineDash(tracejado ? [9, 7] : [])
      ctx.beginPath()
      ctx.moveTo(x, y - 5)
      ctx.lineTo(x + 38, y - 5)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#cbd5e1'
      ctx.font = '16px system-ui, sans-serif'
      ctx.fillText(rotulo, x + 46, y)
      x += 46 + ctx.measureText(rotulo).width + 28
    }
    if (temFeito) chave(false, 'O que ele fez')
    if (temAlt) chave(true, 'O que daria pra fazer')
    y += 11
  }

  if (opts.decisao) {
    y += 28
    ctx.fillStyle = '#94a3b8'
    ctx.font = '16px system-ui, sans-serif'
    ctx.fillText('A escolha dele neste lance:', ESPACO, y)
    const desloc = ctx.measureText('A escolha dele neste lance:').width + 10
    ctx.fillStyle = '#f59e0b'
    ctx.font = 'bold 18px system-ui, sans-serif'
    ctx.fillText(opts.decisao, ESPACO + desloc, y)
    y += 12
  }

  if (linhas.length) {
    y += 26
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '17px system-ui, sans-serif'
    for (const linha of linhas) {
      ctx.fillText(linha, ESPACO, y)
      y += 24
    }
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem.'))), 'image/png')
  })
}

/**
 * Recorte ampliado em volta de um ponto normalizado (0..1).
 *
 * Existe por um motivo medido: na camera de linha lateral o atleta ocupa
 * ~30 pixels de altura num quadro de 720p. Mandar o quadro inteiro pra IA
 * gasta token e entrega o atleta ilegivel. O recorte em volta do clique
 * entrega o mesmo atleta com 4 a 8 vezes mais pixels, pelo mesmo custo.
 */
export async function extrairRecorte(
  video: HTMLVideoElement,
  t: number,
  ponto: { x: number; y: number },
  opts: { larguraRel?: number; alturaRel?: number; larguraSaida?: number } = {}
): Promise<{ dataUrl: string; largura: number; altura: number }> {
  await irPara(video, t)
  const lr = opts.larguraRel ?? 0.28
  const ar = opts.alturaRel ?? 0.22
  const vw = video.videoWidth
  const vh = video.videoHeight

  const cw = Math.round(vw * lr)
  const ch = Math.round(vh * ar)
  // Prende o recorte dentro do quadro: um clique perto da borda geraria
  // origem negativa e o canvas devolveria faixa preta.
  const cx = Math.round(Math.min(Math.max(ponto.x * vw - cw / 2, 0), Math.max(0, vw - cw)))
  const cy = Math.round(Math.min(Math.max(ponto.y * vh - ch / 2, 0), Math.max(0, vh - ch)))

  const larguraSaida = opts.larguraSaida ?? 900
  const escala = larguraSaida / cw
  const canvas = document.createElement('canvas')
  canvas.width = larguraSaida
  canvas.height = Math.round(ch * escala)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(video, cx, cy, cw, ch, 0, 0, canvas.width, canvas.height)
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.88), largura: canvas.width, altura: canvas.height }
}
