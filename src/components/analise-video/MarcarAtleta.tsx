'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils/cn'
import { Users, Loader2, AlertTriangle, Check, Wand2 } from 'lucide-react'
import { irPara } from '@/lib/video/cortes'
import {
  carregarDetector, medirCores, seguirPorQuadros, pontoDaCaixa, caixaNoPonto,
  type CaixaJogador,
} from '@/lib/video/jogadores'
import type { Marcacao } from './QuadroMarcavel'

const PERTO = 0.15
/** Lado do recorte de conferencia, em alturas de jogador. */
const ZOOM = 2.4
const LADO = 150

type QuadroDetectado = { t: number; url: string; caixas: CaixaJogador[] }

/**
 * O detector acha os jogadores nos dez quadros de uma vez; o analista
 * aponta qual e' o dele em cada um.
 *
 * Esta e' a ideia dele, e e' melhor que a minha. Eu vinha tentando
 * fazer a maquina adivinhar qual caixa e' o mesmo menino entre quadros
 * separados por quase um segundo, com onze camisas iguais. Isso nao
 * fecha nem com video bom: sempre existe um candidato plausivel errado,
 * e errar aqui e' pior que nao marcar — poe a acao na ficha de outro
 * atleta sem ninguem perceber.
 *
 * O olho dele resolve isso em um segundo por quadro. O que faltava era
 * a ferramenta nao atrapalhar: antes era abrir o quadro, rodar o
 * detector, clicar, voltar, abrir o proximo. Agora a deteccao roda UMA
 * vez nos dez e fica na memoria — clicar e passar pro proximo e'
 * instantaneo, e a tira de recortes mostra os dez closes lado a lado
 * pra ele ver, numa olhada, se ficou certo.
 *
 * A associacao automatica continua existindo, mas como ATALHO que ele
 * aceita ou ignora, nao como caminho principal.
 */
export function MarcarAtleta({
  videoRef, tempos, marcacoes, onMarcacoes, onIr, podeEditar,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  tempos: number[]
  marcacoes: Marcacao[]
  onMarcacoes: (m: Marcacao[], firme?: boolean) => void
  onIr: (indice: number) => void
  podeEditar: boolean
}) {
  const [etapa, setEtapa] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [quadros, setQuadros] = useState<QuadroDetectado[] | null>(null)
  const [medida, setMedida] = useState<{ media: number; px: number; ladrilhos: number } | null>(null)
  // 0 = automatico pela resolucao do video.
  const [nivel, setNivel] = useState(0)
  const [idx, setIdx] = useState(0)
  const [recortes, setRecortes] = useState<(string | null)[]>([])
  const imagens = useRef<Map<string, HTMLImageElement>>(new Map())

  const marcaDe = useCallback(
    (t: number) => marcacoes.findIndex(m => Math.abs(m.t - t) <= PERTO),
    [marcacoes],
  )

  // O video acompanha o quadro aberto aqui: a frase que ele dita embaixo
  // pertence ao quadro selecionado la', e as duas coisas tem que ser a
  // mesma ou a anotacao cai no instante errado.
  useEffect(() => { if (quadros) onIr(idx) }, [idx, quadros, onIr])

  const rodar = async () => {
    const v = videoRef.current
    if (!v) return
    setErro(null)
    try {
      setEtapa('Carregando o detector…')
      const det = await carregarDetector(setEtapa)
      v.pause()

      // Quantos pedacos: ESTA e' a alavanca que decide se filmar melhor
      // vale alguma coisa. O modelo so' enxerga 640x640, entao cada
      // pedaco e' reduzido pra caber. Com 2x2 num 1080p o pedaco tem
      // ~1130px de largura e encolhe 0,57x: o atleta de 45px chega ao
      // detector com 25px. Com 3x3 encolhe 0,85x e ele chega com 38px.
      // Subir a camera sem subir o numero de pedacos nao muda nada.
      const n = nivel || (v.videoHeight >= 1000 ? 3 : 2)

      const qs: QuadroDetectado[] = []
      const alturas: number[] = []
      let soma = 0
      for (let i = 0; i < tempos.length; i++) {
        setEtapa(`Procurando jogadores… quadro ${i + 1}/${tempos.length}`)
        await irPara(v, tempos[i])
        const w = v.videoWidth
        const h = v.videoHeight
        const tela = document.createElement('canvas')
        tela.width = w
        tela.height = h
        const ctx = tela.getContext('2d')
        if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
        ctx.drawImage(v, 0, 0, w, h)
        const r = await det.detectar(tela, w, h, {
          ladrilhos: n,
          // Na busca maxima sao 17 passadas por quadro: sem este contador
          // a tela fica parada minutos e parece travada.
          aoProgredir: (f, t) =>
            setEtapa(`Procurando jogadores… quadro ${i + 1}/${tempos.length} (${f}/${t})`),
        })
        soma += r.medida.jogadores
        if (r.medida.alturaMedianaPx) alturas.push(r.medida.alturaMedianaPx)
        // JPEG e nao canvas: dez canvas de 1080p sao 80MB de memoria.
        qs.push({ t: tempos[i], url: tela.toDataURL('image/jpeg', 0.75), caixas: medirCores(tela, r.caixas) })
      }
      alturas.sort((a, b) => a - b)
      setMedida({
        media: Math.round(soma / tempos.length),
        px: Math.round(alturas[Math.floor(alturas.length / 2)] ?? 0),
        ladrilhos: n,
      })
      setQuadros(qs)
      const primeiroSem = tempos.findIndex(t => marcaDe(t) < 0)
      setIdx(primeiroSem < 0 ? 0 : primeiroSem)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao rodar o detector.')
    } finally {
      setEtapa(null)
    }
  }

  /** Grava a marca deste quadro e pula pro proximo que ainda nao tem. */
  const marcar = (x: number, y: number) => {
    if (!quadros || !podeEditar) return
    const t = tempos[idx]
    const c = caixaNoPonto(quadros[idx].caixas, x, y)
    // Sem caixa sob o dedo vale o ponto clicado: o detector perde
    // jogador, e encaixar no vizinho marcaria o menino errado.
    const p = c ? pontoDaCaixa(c) : { x, y }
    // A altura dele vai junto da marca: e' ela que dimensiona o circulo
    // e o recorte que a IA recebe. Sem caixa, vale a altura tipica
    // medida na rodada — melhor que o tamanho fixo de antes.
    const h = c?.h ?? alturaTipica
    const k = marcaDe(t)
    const nova = k >= 0
      ? marcacoes.map((m, j) => (j === k ? { ...m, x: p.x, y: p.y, h } : m))
      : [...marcacoes, { t, x: p.x, y: p.y, h }].sort((a, b) => a.t - b.t)
    onMarcacoes(nova, true)

    const prox = tempos.findIndex((tt, i) => i > idx && marcaDe(tt) < 0)
    if (prox >= 0) setIdx(prox)
    else if (idx + 1 < tempos.length) setIdx(idx + 1)
  }

  /** Atalho: tenta completar os que faltam a partir das marcas que ja' existem. */
  const completar = () => {
    if (!quadros) return
    const iAnc = tempos.findIndex(t => marcaDe(t) >= 0)
    if (iAnc < 0) { setErro('Marque o atleta em um quadro antes de pedir pro programa completar.'); return }
    const m = marcacoes[marcaDe(tempos[iAnc])]
    const ancora = caixaNoPonto(quadros[iAnc].caixas, m.x, m.y)
    if (!ancora) {
      setErro('A marca desse quadro não caiu em cima de nenhum jogador detectado — não dá pra seguir a partir dela.')
      return
    }
    setErro(null)
    const elos = seguirPorQuadros(quadros.map(q => q.caixas), iAnc, ancora)
    const nova = [...marcacoes]
    elos.forEach((elo, i) => {
      if (!elo) return
      const t = tempos[i]
      if (marcaDe(t) >= 0) return // o clique dele manda; o palpite so' preenche vazio
      nova.push({ t, ...pontoDaCaixa(elo.caixa), h: elo.caixa.h })
    })
    nova.sort((a, b) => a.t - b.t)
    onMarcacoes(nova, true)
  }

  // Os closes de conferencia, refeitos quando uma marca muda — sem
  // rodar o detector de novo, porque tudo ja' esta' calculado.
  useEffect(() => {
    let vivo = true
    if (!quadros) { setRecortes([]); return }
    const montar = async () => {
      const saida: (string | null)[] = []
      for (const q of quadros) {
        const k = marcaDe(q.t)
        if (k < 0) { saida.push(null); continue }
        const m = marcacoes[k]
        let img = imagens.current.get(q.url)
        if (!img) {
          img = new Image()
          img.src = q.url
          await img.decode().catch(() => {})
          imagens.current.set(q.url, img)
        }
        const caixa = q.caixas.find(
          c => m.x >= c.x && m.x <= c.x + c.w && m.y >= c.y - c.h * 0.3 && m.y <= c.y + c.h * 1.2,
        )
        const alturaFrac = caixa?.h ?? 0.1
        const lado = Math.max(40, alturaFrac * ZOOM * img.naturalHeight)
        const c = document.createElement('canvas')
        c.width = LADO
        c.height = LADO
        const x = c.getContext('2d')
        if (!x) { saida.push(null); continue }
        x.fillStyle = '#000'
        x.fillRect(0, 0, LADO, LADO)
        x.imageSmoothingQuality = 'high'
        x.drawImage(
          img,
          m.x * img.naturalWidth - lado / 2,
          (m.y - alturaFrac * 0.45) * img.naturalHeight - lado / 2,
          lado, lado, 0, 0, LADO, LADO,
        )
        // Anel no ponto da marca: num close com dois jogadores, sem ele
        // nao da' pra saber qual deles foi marcado.
        x.strokeStyle = '#f59e0b'
        x.lineWidth = 2
        x.beginPath()
        // O recorte e' centrado um pouco acima da marca (pra pegar o
        // corpo, nao so' os pes), entao o anel desce dessa mesma
        // diferenca, convertida pra escala do recorte.
        const descida = (alturaFrac * 0.45 * img.naturalHeight) * (LADO / lado)
        x.arc(LADO / 2, LADO / 2 + descida, 13, 0, Math.PI * 2)
        x.stroke()
        saida.push(c.toDataURL('image/jpeg', 0.8))
      }
      if (vivo) setRecortes(saida)
    }
    void montar()
    return () => { vivo = false }
  }, [quadros, marcacoes, marcaDe])

  // Altura tipica do jogador nesta filmagem, em fracao do quadro. Serve
  // de tamanho pro clique que cai fora de qualquer caixa.
  const alturaTipica =
    medida && videoRef.current?.videoHeight
      ? medida.px / videoRef.current.videoHeight
      : undefined

  const feitos = tempos.filter(t => marcaDe(t) >= 0).length
  const atual = quadros?.[idx]
  const marcaAtual = atual ? marcacoes[marcaDe(atual.t)] : undefined

  /**
   * Palpite de onde ele esta' neste quadro, tirado das marcas DELE nos
   * quadros vizinhos — nao de adivinhacao sobre quem e' quem.
   *
   * O detector perde o atleta em dois ou tres dos dez, e e' nesses que
   * ele gasta tempo: sem caixa nenhuma, tem que achar o menino no meio
   * de vinte e dois no olho. Mas se ele ja' marcou antes e depois, a
   * posicao no meio e' quase certa — jogador nao teleporta em nove
   * decimos de segundo. O palpite so' aponta; quem grava e' o clique.
   */
  const palpite = (() => {
    if (!atual || marcaAtual) return null
    let antes: { t: number; x: number; y: number } | null = null
    let depois: { t: number; x: number; y: number } | null = null
    for (const m of marcacoes) {
      if (m.t < atual.t) antes = m
      else if (m.t > atual.t && !depois) depois = m
    }
    if (!antes || !depois) return null
    const f = (atual.t - antes.t) / (depois.t - antes.t)
    return { x: antes.x + (depois.x - antes.x) * f, y: antes.y + (depois.y - antes.y) * f }
  })()

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={rodar}
          disabled={!podeEditar || !!etapa}
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium bg-brand text-app disabled:opacity-40"
        >
          {etapa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
          {etapa ?? (quadros ? 'Detectar de novo' : `Achar os jogadores nos ${tempos.length} quadros`)}
        </button>
        {!etapa && podeEditar && (
          <select
            value={nivel}
            onChange={e => setNivel(Number(e.target.value))}
            className="h-9 px-2 rounded-lg text-xs border border-line bg-app text-soft"
            title="Em quantos pedacos o quadro e' dividido antes de ir pro detector. Mais pedacos = atleta maior na entrada do modelo = mais chance de achar, e mais tempo."
          >
            <option value={0}>Busca automática</option>
            <option value={2}>Rápida — 5 passadas</option>
            <option value={3}>Fina — 10 passadas</option>
            <option value={4}>Máxima — 17 passadas</option>
          </select>
        )}
        {quadros && !etapa && podeEditar && (
          <button
            type="button"
            onClick={completar}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm border border-line bg-app text-soft hover:border-line-strong"
            title="Tenta preencher os quadros vazios seguindo a sua marca. Não mexe no que você já marcou."
          >
            <Wand2 className="w-4 h-4" /> Tentar completar o resto
          </button>
        )}
        {quadros && !etapa && (
          <span className="text-xs text-faint tabular-nums">
            {feitos}/{tempos.length} marcados
            {medida && (
              <> · ~{medida.media} jogadores por quadro, {medida.px} px de altura, {medida.ladrilhos}×{medida.ladrilhos}</>
            )}
          </span>
        )}
      </div>

      {erro && (
        <p className="text-xs text-red-500 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
          {erro}
        </p>
      )}

      {!quadros && !etapa && (
        <p className="text-xs text-faint">
          Roda o detector uma vez nos {tempos.length} quadros e guarda o resultado. Depois você clica no atleta
          em cada um — sem esperar nada entre um clique e o outro. Se ele achar pouca gente, suba a busca:
          mais passadas entregam o atleta maior pro modelo, ao custo de tempo.
        </p>
      )}

      {atual && (
        <>
          <div
            onClick={e => {
              const r = e.currentTarget.getBoundingClientRect()
              marcar((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
            }}
            className={cn(
              'relative rounded-lg overflow-hidden border border-line',
              podeEditar ? 'cursor-crosshair' : '',
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={atual.url} alt={`Quadro ${idx + 1} com os jogadores detectados`} className="w-full block" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
              {atual.caixas.map((c, i) => (
                <rect
                  key={i}
                  x={c.x * 100} y={c.y * 100} width={c.w * 100} height={c.h * 100}
                  fill="none" stroke="#22d3ee" strokeWidth={1.1}
                  vectorEffect="non-scaling-stroke" opacity={0.5 + c.conf * 0.5}
                />
              ))}
              {palpite && (
                <>
                  <circle cx={palpite.x * 100} cy={palpite.y * 100} r={2.4}
                    fill="none" stroke="#f59e0b" strokeWidth={1.4} strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke" opacity={0.75} />
                  <line x1={palpite.x * 100} y1={palpite.y * 100 - 4.2}
                    x2={palpite.x * 100} y2={palpite.y * 100 - 1.6}
                    stroke="#f59e0b" strokeWidth={1.4} vectorEffect="non-scaling-stroke" opacity={0.75} />
                </>
              )}
              {marcaAtual && (
                <>
                  <circle cx={marcaAtual.x * 100} cy={marcaAtual.y * 100} r={1.6}
                    fill="none" stroke="#f59e0b" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
                  <circle cx={marcaAtual.x * 100} cy={marcaAtual.y * 100} r={0.25} fill="#f59e0b" />
                </>
              )}
            </svg>
          </div>
          <p className="text-xs text-faint">
            Quadro <strong className="text-soft">{idx + 1} de {tempos.length}</strong> · clique no atleta.
            A marca encaixa nos pés dele e já pula pro próximo quadro sem marca.
            {palpite && (
              <> O <strong className="text-soft">círculo tracejado</strong> é só um palpite, tirado das suas
              marcas nos quadros de antes e de depois — confira e clique, ele não grava sozinho.</>
            )}
            {!palpite && !marcaAtual && atual && atual.caixas.length === 0 && (
              <> O detector não achou ninguém aqui: clique nos <strong className="text-soft">pés</strong> dele,
              que é onde a marca cai nos outros quadros.</>
            )}
          </p>
        </>
      )}

      {quadros && (
        <>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {quadros.map((q, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIdx(i)}
                title={`Quadro ${i + 1}`}
                className={cn(
                  'relative shrink-0 rounded-md overflow-hidden border-2',
                  i === idx ? 'border-brand' : recortes[i] ? 'border-green-600/60' : 'border-caution/60',
                )}
                style={{ width: 88 }}
              >
                {recortes[i] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={recortes[i]!} alt={`Atleta no quadro ${i + 1}`} className="w-full block" />
                ) : (
                  <div className="w-full grid place-items-center text-[10px] text-caution" style={{ height: 88 }}>
                    sem marca
                  </div>
                )}
                <span className="absolute top-0.5 left-0.5 px-1 rounded bg-black/70 text-[10px] text-white tabular-nums">
                  {i + 1}
                </span>
                {recortes[i] && (
                  <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 grid place-items-center rounded-full bg-green-600">
                    <Check className="w-2.5 h-2.5 text-white" />
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="text-xs text-faint">
            Cada quadradinho é um close de onde ficou a marca, com o anel no ponto exato.
            <strong className="text-soft"> Confira se é ele nos {tempos.length}</strong> — onde não for, clique
            no quadradinho e marque de novo. Não roda detector nenhum: já está tudo calculado.
          </p>
        </>
      )}
    </div>
  )
}
