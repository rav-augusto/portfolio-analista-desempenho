'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils/cn'
import { Play, Pause, Rewind, FastForward, Crosshair, X, Eraser } from 'lucide-react'
import { posicaoEm, type PontoRastro } from '@/lib/video/rastreio'

/**
 * `h` e' a altura do atleta naquele quadro, em fracao da altura do
 * quadro, quando o clique caiu em cima de uma caixa do detector.
 *
 * Sem ela o circulo da devolutiva era um tamanho fixo (5,5% da altura),
 * desenhado nos PES da marca. Num 1080p de camera de linha lateral o
 * atleta tem ~30px na imagem enviada e o circulo saia com 80px de
 * diametro: duas vezes e meia o menino, centrado abaixo dele. A IA leu
 * exatamente isso de volta — "o circulo esta' na grama vazia ou em
 * defensores de azul". Nao era leitura ruim, era a imagem que estava
 * errada.
 */
export type Marcacao = { t: number; x: number; y: number; h?: number; nota?: string }

/** Distância em pixels dentro da qual o toque pega uma marca já existente. */
const RAIO_PEGADA = 26
/** Lado da lupa, em pixels de tela. */
const LADO_LUPA = 140
/** Aumento da lupa. Num atleta de ~30px isso dá ~120px pra mirar. */
const ZOOM = 4

const mmss = (s: number) => {
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

/**
 * O quadro do vídeo com as marcações do atleta por cima.
 *
 * Três coisas que a versão anterior errava, e que num atleta de 30
 * pixels numa câmera de linha lateral não são detalhe:
 *
 * 1. Os controles nativos do <video> ficam DENTRO do quadro, então a
 *    camada de clique tinha que parar 48px acima do fim — e o rodapé do
 *    campo, onde metade dos lances acontece, era uma faixa morta. Aqui o
 *    <video> vai sem `controls` e a barra fica embaixo, fora do quadro.
 * 2. Não dava para corrigir: errou o clique, apagava e clicava de novo.
 *    Agora a marca nasce já presa ao dedo — clica e desliza até o
 *    jogador certo — e qualquer marca antiga se arrasta depois.
 * 3. Não dava para mirar: o dedo/cursor cobre justamente o jogador. A
 *    lupa mostra a região ampliada 4x enquanto você posiciona.
 */
export function QuadroMarcavel({
  videoRef, src, dims, marcacoes, rastro, podeEditar, onMarcacoes, onLimparRastro,
  onLoadedMetadata, onTempo, children,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  src: string
  dims: { w: number; h: number } | null
  marcacoes: Marcacao[]
  /** Caminho do atleta no lance, quando já rastreado. */
  rastro?: PontoRastro[] | null
  podeEditar: boolean
  /**
   * A lista inteira. `firme` separa o que e' passagem (cada pixel de um
   * arrasto) do que e' resultado (soltou, apagou) — so' o segundo merece
   * ir pro banco.
   */
  onMarcacoes: (m: Marcacao[], firme?: boolean) => void
  onLimparRastro?: () => void
  onLoadedMetadata: () => void
  /** Chamado em timeupdate e seeked, com o próprio <video>. */
  onTempo: (v: HTMLVideoElement) => void
  /** Régua de cortes ou qualquer coisa que vá logo abaixo da barra. */
  children?: React.ReactNode
}) {
  const camadaRef = useRef<HTMLDivElement>(null)
  const lupaRef = useRef<HTMLCanvasElement>(null)
  const arrastando = useRef<number | null>(null)
  // Espelho da lista em ref. Criar a marca e ja' sair arrastando sao o
  // mesmo gesto: se um pointermove chegar antes do React recometer o
  // estado, ler a prop devolveria a lista SEM a marca recem-criada e o
  // proprio arrasto a apagaria.
  // (em efeito, nao no corpo do render: ler/escrever ref durante o
  // render e' erro de lint e gera aviso no React estrito. O efeito roda
  // no commit, antes de qualquer evento de ponteiro do proximo quadro.)
  const lista = useRef(marcacoes)
  useEffect(() => { lista.current = marcacoes }, [marcacoes])
  const [mira, setMira] = useState<{ x: number; y: number } | null>(null)
  const [tocando, setTocando] = useState(false)
  const [tempo, setTempo] = useState(0)
  const [duracao, setDuracao] = useState(0)

  /** Posição do ponteiro em fração do quadro (0..1), presa às bordas. */
  const pontoDoEvento = (ev: React.PointerEvent): { x: number; y: number } | null => {
    const el = camadaRef.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return null
    return {
      x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)),
    }
  }

  const desenharLupa = useCallback((p: { x: number; y: number }) => {
    const cv = lupaRef.current
    const v = videoRef.current
    if (!cv || !v || !v.videoWidth) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    // Quanto do vídeo cabe na lupa: lado da lupa dividido pelo aumento,
    // convertido de pixels de tela para pixels do vídeo.
    const el = camadaRef.current
    const escalaTela = el ? v.videoWidth / el.getBoundingClientRect().width : 1
    const lado = (LADO_LUPA / ZOOM) * escalaTela
    const sx = p.x * v.videoWidth - lado / 2
    const sy = p.y * v.videoHeight - lado / 2
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, LADO_LUPA, LADO_LUPA)
    try {
      ctx.drawImage(v, sx, sy, lado, lado, 0, 0, LADO_LUPA, LADO_LUPA)
    } catch {
      // Vídeo de outro domínio sem CORS: a lupa some, o resto funciona.
      return
    }
    // Mira no centro: sem ela a lupa mostra a região, mas não o ponto
    // exato onde a marca vai cair.
    const meio = LADO_LUPA / 2
    ctx.strokeStyle = '#f59e0b'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(meio, 0); ctx.lineTo(meio, meio - 8)
    ctx.moveTo(meio, meio + 8); ctx.lineTo(meio, LADO_LUPA)
    ctx.moveTo(0, meio); ctx.lineTo(meio - 8, meio)
    ctx.moveTo(meio + 8, meio); ctx.lineTo(LADO_LUPA, meio)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(meio, meio, 3, 0, Math.PI * 2)
    ctx.stroke()
  }, [videoRef])

  useEffect(() => {
    if (mira) desenharLupa(mira)
  }, [mira, desenharLupa])

  const aoApertar = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!podeEditar) return
    const v = videoRef.current
    const el = camadaRef.current
    const p = pontoDoEvento(ev)
    if (!v || !el || !p) return
    const r = el.getBoundingClientRect()

    // Pegou uma marca que já existe? Então é correção, não marca nova.
    let alvo = -1
    let menor = RAIO_PEGADA
    lista.current.forEach((m, i) => {
      const d = Math.hypot(m.x * r.width - (ev.clientX - r.left), m.y * r.height - (ev.clientY - r.top))
      if (d < menor) { menor = d; alvo = i }
    })

    if (alvo >= 0) {
      arrastando.current = alvo
    } else {
      // A marca nasce já presa ao dedo: clica, confere na lupa e desliza
      // até o jogador certo antes de soltar. O erro de mira deixa de
      // custar "apaga e clica de novo".
      const nova: Marcacao = {
        t: Number(v.currentTime.toFixed(2)),
        x: Number(p.x.toFixed(4)),
        y: Number(p.y.toFixed(4)),
      }
      const nova_lista = [...lista.current, nova]
      arrastando.current = nova_lista.length - 1
      lista.current = nova_lista
      onMarcacoes(nova_lista)
    }
    el.setPointerCapture(ev.pointerId)
    setMira(p)
  }

  const aoMover = (ev: React.PointerEvent<HTMLDivElement>) => {
    const p = pontoDoEvento(ev)
    if (!p) return
    const i = arrastando.current
    if (i === null) {
      // Sem arrasto a lupa só acompanha o cursor: ajuda a escolher onde
      // clicar antes de criar a marca.
      if (podeEditar) setMira(p)
      return
    }
    setMira(p)
    const movida = lista.current.map((m, k) =>
      k === i ? { ...m, x: Number(p.x.toFixed(4)), y: Number(p.y.toFixed(4)) } : m
    )
    lista.current = movida
    onMarcacoes(movida)
  }

  const aoSoltar = () => {
    if (arrastando.current === null) return
    arrastando.current = null
    // Ordena só ao soltar: reordenar durante o arrasto trocaria o índice
    // debaixo do dedo e a marca pularia para outra.
    const ordenada = [...lista.current].sort((a, b) => a.t - b.t)
    lista.current = ordenada
    onMarcacoes(ordenada, true)
  }

  const apagar = (i: number) => {
    const sem = lista.current.filter((_, k) => k !== i)
    lista.current = sem
    onMarcacoes(sem, true)
  }

  const pular = (d: number) => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = Math.min(v.duration || 0, Math.max(0, v.currentTime + d))
  }

  const alternar = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) void v.play()
    else v.pause()
  }

  // Posição rastreada no instante em que o vídeo está parado.
  const aqui = rastro?.length ? posicaoEm(rastro, tempo) : null

  // A lupa foge do ponteiro: parada num canto só, metade dos lances
  // ficaria escondida atrás dela.
  const lupaNaDireita = (mira?.x ?? 0) < 0.5

  return (
    <div>
      <div
        className="relative w-full bg-black rounded-lg overflow-hidden"
        style={dims ? { aspectRatio: `${dims.w} / ${dims.h}` } : undefined}
      >
        <video
          ref={videoRef}
          src={src}
          playsInline
          preload="auto"
          className="w-full h-full"
          onLoadedMetadata={e => {
            setDuracao(e.currentTarget.duration || 0)
            onLoadedMetadata()
          }}
          onPlay={() => setTocando(true)}
          onPause={() => setTocando(false)}
          onTimeUpdate={e => { setTempo(e.currentTarget.currentTime); onTempo(e.currentTarget) }}
          onSeeked={e => { setTempo(e.currentTarget.currentTime); onTempo(e.currentTarget) }}
        />

        {/* O caminho fica ABAIXO da camada de clique e das marcas: e'
            referencia, nao alvo. Vermelho onde o rastreador duvidou —
            e' ali que o analista precisa corrigir. */}
        {!!rastro?.length && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {rastro.slice(1).map((b, i) => {
              const a = rastro[i]
              const firme = Math.min(a.conf, b.conf) >= 0.45
              return (
                <line
                  key={i}
                  x1={a.x * 100} y1={a.y * 100} x2={b.x * 100} y2={b.y * 100}
                  stroke={firme ? '#f59e0b' : '#ef4444'}
                  strokeWidth={firme ? 2 : 2.5}
                  strokeDasharray={firme ? undefined : '4 3'}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={0.9}
                />
              )
            })}
          </svg>
        )}

        {/* Onde o rastreador diz que ele esta' no instante atual. Seguir
            isso com a barra de tempo e' o jeito de conferir o rastro
            sem exportar nada. */}
        {aqui && (
          <div
            className="absolute pointer-events-none"
            style={{ left: `${aqui.x * 100}%`, top: `${aqui.y * 100}%` }}
          >
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-dashed"
              style={{ borderColor: aqui.conf >= 0.45 ? '#fbbf24' : '#ef4444' }}
            />
          </div>
        )}

        <div
          ref={camadaRef}
          className={cn('absolute inset-0 touch-none', podeEditar && 'cursor-crosshair')}
          onPointerDown={aoApertar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          onPointerLeave={() => { if (arrastando.current === null) setMira(null) }}
        >
          {marcacoes.map((m, i) => {
            // Marca de OUTRO instante vira um pontinho. Com o atleta
            // seguido nos dez quadros, desenhar todas por cima do video
            // empilhava dez aneis e dez botoes de apagar no mesmo canto —
            // e ai nao dava pra conferir se a deste quadro esta' no
            // menino certo, que e' justamente o que precisa ser conferido.
            const desta = Math.abs(m.t - tempo) <= 0.4
            return (
              <div
                key={i}
                className="absolute pointer-events-none"
                style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
              >
                {desta ? (
                  <>
                    {/* Anel vazado com ponto no centro: o anel acha a marca de
                        longe, o ponto diz o pixel exato. Um disco cheio de 36px
                        cobria o jogador que ele está tentando mirar. */}
                    <div className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-amber-400 shadow-[0_0_0_1px_rgba(0,0,0,0.7)]" />
                    <div className="absolute -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-amber-400" />
                    <span className="absolute -translate-x-1/2 -translate-y-[22px] text-[10px] font-bold text-amber-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                      {i + 1}
                    </span>
                    {podeEditar && (
                      /* Apagar onde a marca esta, nao num painel do outro lado da
                         tela. O stopPropagation e obrigatorio: sem ele o
                         pointerdown desce pra camada e vira arrasto. */
                      <button
                        type="button"
                        onPointerDown={e => { e.stopPropagation(); e.preventDefault() }}
                        onClick={e => { e.stopPropagation(); apagar(i) }}
                        aria-label={`Apagar a marca ${i + 1}`}
                        title="Apagar esta marca"
                        className="absolute left-2.5 -top-3.5 pointer-events-auto w-5 h-5 grid place-items-center rounded-full bg-app/90 border border-line text-faint hover:text-red-500 hover:border-red-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </>
                ) : (
                  <div className="absolute -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-amber-400/35 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]" />
                )}
              </div>
            )
          })}
        </div>

        {podeEditar && mira && (
          <canvas
            ref={lupaRef}
            width={LADO_LUPA}
            height={LADO_LUPA}
            className={cn(
              'absolute top-2 rounded-lg border-2 border-amber-400/70 pointer-events-none shadow-xl',
              lupaNaDireita ? 'right-2' : 'left-2',
            )}
          />
        )}
      </div>

      {/* Barra própria, fora do quadro. Os controles nativos ficam por
          cima do vídeo e comiam os 48px de baixo — justamente onde cai
          metade dos lances numa câmera de linha lateral. */}
      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        <button
          type="button"
          onClick={alternar}
          aria-label={tocando ? 'Pausar' : 'Tocar'}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-brand text-app"
        >
          {tocando ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        {[
          { d: -1, rot: 'Rewind', label: '−1s' },
          { d: -0.1, rot: 'Rewind', label: '−0,1s' },
          { d: 0.1, rot: 'FastForward', label: '+0,1s' },
          { d: 1, rot: 'FastForward', label: '+1s' },
        ].map(b => (
          <button
            key={b.label}
            type="button"
            onClick={() => pular(b.d)}
            title={`${b.label} — passo fino pra achar o instante certo`}
            className="inline-flex items-center gap-1 px-2 h-9 rounded-lg border border-line text-xs text-soft hover:border-line-strong"
          >
            {b.d < 0 ? <Rewind className="w-3.5 h-3.5" /> : <FastForward className="w-3.5 h-3.5" />}
            {b.label}
          </button>
        ))}
        <span className="text-xs text-muted tabular-nums px-1">
          {mmss(tempo)} / {mmss(duracao)}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0.1, duracao)}
          step={0.05}
          value={tempo}
          onChange={e => {
            const v = videoRef.current
            if (v) v.currentTime = Number(e.target.value)
          }}
          aria-label="Posição no vídeo"
          className="flex-1 min-w-[10rem] accent-amber-400"
        />
      </div>

      {podeEditar && (
        <p className="text-xs text-faint mt-1.5 flex items-start gap-1.5">
          <Crosshair className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            Clique em cima do atleta e <strong className="text-soft">segure arrastando</strong> até ele ficar no
            centro da mira — a lupa mostra ampliado. Marca já feita também se arrasta, e o <strong className="text-soft">×</strong>{' '}
            em cima dela apaga. Use os passos de 0,1s pra achar o instante antes de marcar.
            {!!rastro?.length && onLimparRastro && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={onLimparRastro}
                  className="inline-flex items-center gap-1 text-red-400 hover:underline align-baseline"
                >
                  <Eraser className="w-3 h-3" /> Apagar o rastro que está desenhado
                </button>
              </>
            )}
          </span>
        </p>
      )}

      {children}
    </div>
  )
}
