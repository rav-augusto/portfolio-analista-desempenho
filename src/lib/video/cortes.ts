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

/**
 * Resolucao em que os quadros sao comparados.
 *
 * Era 64x36, e isso era o bug: num export de 1080p o jogador tem ~60
 * linhas de pixel, que a 36 de altura viram DOIS. A unica coisa que
 * muda num corte seco entre dois lances do mesmo campo, da mesma
 * camera, e' a posicao dos jogadores — e era exatamente isso que a
 * reducao jogava fora. O corte real do primeiro video pontuava 0,018,
 * abaixo de panoramica, e nao por acaso.
 *
 * A 192x108 o jogador tem ~6 pixels e o corte volta a existir no sinal.
 * Custa nada: o gargalo da varredura sao os seeks, nao a aritmetica.
 */
const LARGURA_AMOSTRA = 192
const ALTURA_AMOSTRA = 108

/** Espera o seek terminar. O evento 'seeked' e' a unica garantia de que
 *  o quadro em currentTime ja' esta' decodificado e pode ir pro canvas.
 *
 *  Tres defesas que nasceram de falha medida, nao de precaucao:
 *
 *  1. Teto de tempo. Um seek que nao emite 'seeked' (codec ruim, taxa
 *     variavel) deixava a promise pendurada pra sempre e o Cancelar nao
 *     resolvia, porque o abort so' e' lido entre iteracoes.
 *  2. O teto nao pode ser curto. Num 1080p de 22 Mbps exportado pelo
 *     Movavi os keyframes sao esparsos: pra mostrar 70,75s o navegador
 *     decodifica desde o keyframe anterior, e isso passa dos 5s que
 *     estavam aqui. O erro aparecia no meio do trabalho dele, com os
 *     dez quadros ja' marcados.
 *  3. Uma repetida antes de desistir. Quando o seek morre no meio, pedir
 *     de novo quase sempre resolve: a parte cara ja' foi decodificada.
 */
export function irPara(video: HTMLVideoElement, t: number, sinal?: AbortSignal): Promise<void> {
  const ESPERA = 12000
  const alvo = Math.min(t, Math.max(0, video.duration - 0.05))

  // Ja' estamos nele: pedir o mesmo currentTime nao gera 'seeked' em
  // todo navegador, e a espera cairia no teto a' toa.
  if (!video.seeking && Math.abs(video.currentTime - alvo) < 0.001) return Promise.resolve()

  return new Promise((resolve, reject) => {
    let pronto = false
    let repetiu = false
    let timer: ReturnType<typeof setTimeout>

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

    const estourou = () => {
      if (pronto) return
      if (!repetiu) {
        repetiu = true
        timer = setTimeout(estourou, ESPERA)
        // Um décimo de quadro de diferenca: o navegador trata como
        // pedido novo em vez de ignorar por ja' estar no alvo.
        video.currentTime = Math.max(0, alvo - 0.003)
        return
      }
      limpar()
      reject(new Error(
        `O vídeo não respondeu ao buscar ${t.toFixed(2)}s. ` +
        'Pode ser um arquivo com poucos keyframes — converter para MP4/H.264 resolve.',
      ))
    }

    if (sinal?.aborted) { cancelou(); return }
    sinal?.addEventListener('abort', cancelou, { once: true })
    video.addEventListener('seeked', ok)
    video.addEventListener('error', erro, { once: true })
    timer = setTimeout(estourou, ESPERA)
    video.currentTime = alvo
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
 * Corte e' pico LOCAL, nao numero absoluto.
 *
 * O limiar global de antes (mediana + k x MAD de todo o video) tem um
 * defeito que so' aparece em arquivo bom: num video limpo a mediana e o
 * MAD desabam, o piso absoluto passa a mandar sozinho, e um corte entre
 * dois lances do MESMO campo — que nunca gera diferenca grande — fica
 * embaixo dele. Foi assim que um export de 1080p inteiro virou 2 lances.
 *
 * Agora cada amostra e' comparada com a vizinhanca dela (uns 3s de cada
 * lado). Um corte se destaca do que estava acontecendo ALI, e isso vale
 * tanto no trecho parado quanto no meio de uma panoramica — onde o
 * limiar global marcava a panoramica inteira.
 *
 * A escolha continua do analista: 'alta' erra pra mais e ele junta o que
 * sobrou; 'baixa' erra pra menos e ele corta o que faltou.
 */
export type Sensibilidade = 'baixa' | 'media' | 'alta'

const NIVEIS: Record<Sensibilidade, { razao: number; piso: number }> = {
  baixa: { razao: 4.5, piso: 0.020 },
  media: { razao: 3.0, piso: 0.012 },
  alta:  { razao: 2.0, piso: 0.006 },
}

/** Quantas amostras de cada lado formam a vizinhanca (~3s a 0,25s). */
const JANELA = 12

export type Amostra = { t: number; score: number; razao: number }

/** Quantas vezes cada amostra esta' acima do normal da vizinhanca dela. */
function razoesLocais(scores: { t: number; score: number }[]): Amostra[] {
  return scores.map((s, i) => {
    const a = Math.max(0, i - JANELA)
    const b = Math.min(scores.length, i + JANELA + 1)
    const viz: number[] = []
    for (let j = a; j < b; j++) if (j !== i) viz.push(scores[j].score)
    const med = mediana(viz)
    return { t: s.t, score: s.score, razao: s.score / Math.max(med, 1e-6) }
  })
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
    /** As 25 amostras mais destacadas, pra tela poder mostrar os numeros. */
    aoMedir?: (amostras: Amostra[]) => void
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

  const { razao, piso } = NIVEIS[sens]
  const amostras = razoesLocais(scores)
  // Pros numeros irem pra tela: sem eles, calibrar virava chute — e ja'
  // chutei limiar duas vezes aqui.
  opts.aoMedir?.([...amostras].sort((a, b) => b.razao - a.razao).slice(0, 25))
  const acima = amostras
    .filter(s => s.score >= piso && s.razao >= razao)
    .sort((a, b) => b.razao - a.razao)

  // Agrupa deteccoes vizinhas. Depois de um corte a camera ainda assenta
  // por alguns quadros e gera uma cauda de diferencas altas; sem agrupar,
  // um corte vira quatro e aparecem "lances" de 0,3s que nao existem.
  const cortes: Corte[] = []
  for (const c of acima) {
    if (!cortes.some(x => Math.abs(x.t - c.t) < 1.2)) cortes.push({ t: c.t, score: c.razao })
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
  ponto: { x: number; y: number; h?: number },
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

  // O circulo tem que caber NO ATLETA, nao no quadro. Quando a marca
  // sabe a altura dele, o raio sai dela e o centro sobe pro tronco — a
  // marca e' gravada nos pes. Sem isso o circulo ficava fixo em 5,5% da
  // altura do quadro, o que num atleta de 30px vira um laco de 80px
  // apoiado na grama embaixo dele, pegando o vizinho junto.
  const cy = ponto.h ? (ponto.y - ponto.h * 0.45) * altura : ponto.y * altura
  // O 0,026 do caminho de baixo nao e' chute: e' o raio que o calculo
  // de cima daria pra um atleta de camera de linha lateral (~4,2% da
  // altura do quadro), que e' a filmagem real deste sistema. Vale pras
  // marcas antigas, salvas antes de `h` existir. Errar pra MENOS aqui e'
  // de proposito: circulo pequeno aponta, circulo grande mente.
  const raio = ponto.h
    ? Math.max(10, Math.round(ponto.h * altura * 0.62))
    : Math.max(10, Math.round(altura * 0.026))
  ctx.beginPath()
  ctx.arc(ponto.x * largura, cy, raio, 0, Math.PI * 2)
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = Math.max(2, Math.round(altura / 240))
  ctx.stroke()

  return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), largura, altura }
}

/**
 * Cartao da decisao: o quadro em que o analista desenhou, com o desenho
 * por cima, o veredito e a observacao dele.
 *
 * E' a imagem que vai pro atleta e pro pai, e a unica que sai daqui:
 * a folha de quadros crus que existia antes foi removida porque um
 * quadro parado de um lance de nove segundos nao explica nada sozinho.
 * Quem explica e' o traco cheio ao lado do tracejado — "isso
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
  ponto: { x: number; y: number; h?: number },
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
  // Mesma correcao do circulo: a marca esta' nos pes, entao centrar nela
  // joga o atleta pra metade de cima e enche metade do recorte de grama.
  const alvoY = ponto.h ? (ponto.y - ponto.h * 0.45) * vh : ponto.y * vh
  const cx = Math.round(Math.min(Math.max(ponto.x * vw - cw / 2, 0), Math.max(0, vw - cw)))
  const cy = Math.round(Math.min(Math.max(alvoY - ch / 2, 0), Math.max(0, vh - ch)))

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


/**
 * Quantos instantes marcados ganham TAMBEM um recorte ampliado.
 *
 * Exportado porque a tela precisa dizer o mesmo numero. Estava escrito
 * "4" la' e 3 aqui, e a tela riscava uma marca que na verdade ia junto.
 */
export const MAX_RECORTES = 3

export type QuadroAmostrado = {
  dataUrl: string
  /** Segundo do video em que o quadro foi tirado. */
  t: number
  /** O analista clicou neste instante: o quadro tem o circulo laranja. */
  marcado: boolean
  /** E' o recorte ampliado de uma marcacao, nao o quadro inteiro. */
  recorte: boolean
  /** O circulo veio do rastreador, nao de um clique do analista. */
  auto?: boolean
  /** Confianca do rastreador neste instante, de -1 a 1. */
  conf?: number
  /** O que o analista anotou sobre ESTE instante. */
  nota?: string
  /**
   * Este quadro saiu BYTE A BYTE igual ao quadro aberto anterior.
   *
   * Existe porque a IA reclamou disso antes de nos: "os quadros abertos
   * parecem ser a mesma imagem repetida, com os jogadores imoveis do
   * inicio ao fim". Se o seek nao andar, o canvas copia o mesmo quadro
   * dez vezes e a leitura vira ficcao — e a gente paga por ela. Dois
   * JPEGs vindos de buffers identicos dao a MESMA string, entao a
   * comparacao nao da alarme falso: so' acusa repeticao de verdade.
   */
  repetido?: boolean
}

/**
 * O lance INTEIRO em quadros, nao so' onde o analista clicou.
 *
 * Por que existe: mandar so' os instantes marcados dava a' IA duas fotos
 * de uma jogada de nove segundos. Ela respondia a verdade — "uma posicao
 * congelada nao mede movimentacao" — e a leitura nao servia pra nada. O
 * clique do analista e' pra dizer QUEM e' o atleta; quem decide o que a
 * IA ve' do lance e' esta amostragem.
 *
 * Nao vira video: a API recebe imagem. Vira um flipbook de ~1 em 1
 * segundo, que mostra a jogada se desenvolvendo mas pode perder o toque
 * exato na bola. E' o teto honesto desta abordagem.
 */
export async function amostrarLance(
  video: HTMLVideoElement,
  inicio: number,
  fim: number,
  marcacoes: { t: number; x: number; y: number; h?: number; nota?: string }[],
  opts: {
    alvo?: number
    intervaloMin?: number
    /** Quantos instantes marcados ganham tambem o recorte ampliado. */
    maxRecortes?: number
    /**
     * Onde o atleta esta' num instante qualquer, segundo o rastreador.
     * Entra como funcao, e nao como lista, pra esta camada nao precisar
     * conhecer o rastreio — que ja' importa irPara daqui, e um import
     * circular so' traria dor de cabeca.
     */
    posicaoEm?: (t: number) => { x: number; y: number; conf: number } | null
    aoProgredir?: (feitos: number, total: number) => void
  } = {}
): Promise<QuadroAmostrado[]> {
  const tempos = temposDoLance(inicio, fim, opts.alvo, opts.intervaloMin)

  // Cada marcacao toma o lugar do quadro amostrado mais proximo dela:
  // duas imagens do mesmo instante nao acrescentam nada, e o lugar dela
  // na linha do tempo e' exatamente onde o analista olhou.
  //
  // TODAS as marcacoes entram, nao so' as quatro primeiras: quando o
  // analista percorre o lance quadro a quadro, sao dez cliques exatos —
  // e posicao exata em todo quadro e' o que o rastreador nunca vai dar.
  const doAnalista = new Map<number, { x: number; y: number; h?: number; nota?: string }>()
  for (const m of marcacoes) {
    let melhor = -1
    for (let i = 0; i < tempos.length; i++) {
      if (doAnalista.has(i)) continue
      if (melhor < 0 || Math.abs(tempos[i] - m.t) < Math.abs(tempos[melhor] - m.t)) melhor = i
    }
    if (melhor < 0) break
    tempos[melhor] = m.t
    doAnalista.set(melhor, { x: m.x, y: m.y, h: m.h, nota: m.nota })
  }

  // O recorte ampliado custa um quadro a mais cada um, entao nao
  // acompanha todas as marcacoes: so' as primeiras.
  const comRecorte = new Set(
    [...doAnalista.keys()].sort((i, j) => i - j).slice(0, opts.maxRecortes ?? MAX_RECORTES)
  )

  const saida: QuadroAmostrado[] = []
  let anterior: string | null = null
  const marcarRepetido = (q: QuadroAmostrado) => {
    if (q.recorte) return q
    if (anterior !== null && q.dataUrl === anterior) q.repetido = true
    anterior = q.dataUrl
    return q
  }
  for (let i = 0; i < tempos.length; i++) {
    const t = tempos[i]
    const marca = doAnalista.get(i)
    if (marca) {
      const inteiro = await extrairQuadroComMarca(video, t, marca)
      saida.push(marcarRepetido({ dataUrl: inteiro.dataUrl, t, marcado: true, recorte: false, nota: marca.nota }))
      if (comRecorte.has(i)) {
        const zoom = await extrairRecorte(video, t, marca)
        saida.push({ dataUrl: zoom.dataUrl, t, marcado: true, recorte: true, nota: marca.nota })
      }
    } else {
      // Sem clique neste instante, mas com rastro: o circulo sai do
      // rastreador. E' isso que faz a IA parar de perder o jogador entre
      // um quadro e o seguinte.
      const seguido = opts.posicaoEm?.(t) ?? null
      if (seguido && seguido.conf >= 0.3) {
        const q = await extrairQuadroComMarca(video, t, seguido)
        saida.push(marcarRepetido({ dataUrl: q.dataUrl, t, marcado: true, recorte: false, auto: true, conf: seguido.conf }))
      } else {
        // Qualidade menor que a do quadro marcado: sao dez deles, e o
        // detalhe fino do atleta vem do recorte, nao daqui.
        const q = await extrairQuadro(video, t, { larguraMax: 1280, qualidade: 0.78 })
        saida.push(marcarRepetido({ dataUrl: q.dataUrl, t, marcado: false, recorte: false }))
      }
    }
    opts.aoProgredir?.(i + 1, tempos.length)
  }
  return saida
}

/**
 * Os instantes em que o lance e' amostrado.
 *
 * Exportada porque a tira de quadros precisa mostrar na tela exatamente
 * os mesmos quadros que vao para a IA: se o analista anota "no quadro 3
 * ele dominou" e o quadro 3 dele nao for o quadro 3 dela, a anotacao
 * aponta para o instante errado.
 */
export function temposDoLance(inicio: number, fim: number, alvo = 10, intervaloMin = 0.5): number[] {
  const dur = Math.max(0, fim - inicio)
  const n = Math.max(2, Math.min(alvo, Math.floor(dur / intervaloMin) + 1))
  // Encolhe as pontas: o primeiro e o ultimo quadro de um corte pegam
  // com frequencia o fim da jogada anterior ou o comeco da seguinte.
  const margem = Math.min(0.15, dur * 0.04)
  const a = inicio + margem
  const b = Math.max(a, fim - margem)
  const tempos: number[] = []
  for (let i = 0; i < n; i++) tempos.push(Number((a + ((b - a) * i) / (n - 1)).toFixed(3)))
  return tempos
}
