'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils/cn'
import { Users, Loader2, AlertTriangle } from 'lucide-react'
import { irPara } from '@/lib/video/cortes'
import {
  carregarDetector, caixaNoPonto, pontoDaCaixa,
  type CaixaJogador, type MedidaDeteccao,
} from '@/lib/video/jogadores'

/**
 * "A inteligência marca" — o detector acha os jogadores, o analista
 * diz qual deles é o atleta.
 *
 * Isto substitui mirar num menino de trinta pixels. Ele clica perto, o
 * programa encaixa na caixa certa, e a marcação cai nos pés — que é
 * onde o jogador ESTÁ no campo, não no meio do tronco.
 *
 * E a medida que aparece embaixo não é enfeite: altura mediana da
 * caixa em pixels é o número que decide se esta filmagem serve. Abaixo
 * de ~40px o detector perde gente, e o problema passa a ser a câmera,
 * não o algoritmo.
 *
 * O que NÃO é medida de nada aqui: quantos jogadores apareceram. O
 * analista trabalha em lance cortado, com a câmera fechada na jogada —
 * seis a dez jogadores no quadro é o normal, não é defeito. E não
 * atrapalha: quem decide a jogada são os que estão perto dele, e são
 * justamente esses que o corte mantém. O que ficou fora do quadro
 * ninguém sabe, nem o analista assistindo ao mesmo clipe.
 */
export function DetectorJogadores({
  videoRef, t, onEscolher, podeEditar,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  t: number
  onEscolher: (p: { x: number; y: number }) => void
  podeEditar: boolean
}) {
  const telaRef = useRef<HTMLCanvasElement>(null)
  // O quadro detectado, guardado fora do React: o <canvas> de exibicao
  // so' existe no DOM depois que as caixas entram no estado, entao nao
  // da' pra desenhar nele na mesma funcao que detecta.
  const quadroRef = useRef<HTMLCanvasElement | null>(null)
  const [caixas, setCaixas] = useState<CaixaJogador[] | null>(null)
  const [medida, setMedida] = useState<MedidaDeteccao | null>(null)
  const [etapa, setEtapa] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [fino, setFino] = useState(true)
  const [escolhida, setEscolhida] = useState<number | null>(null)

  // Quadro novo, leitura velha nao vale mais.
  useEffect(() => { setCaixas(null); setMedida(null); setEscolhida(null) }, [t])

  const rodar = useCallback(async () => {
    const v = videoRef.current
    if (!v) return
    setErro(null)
    setEscolhida(null)
    try {
      setEtapa('Carregando o detector…')
      const det = await carregarDetector(setEtapa)

      setEtapa('Preparando o quadro…')
      v.pause()
      await irPara(v, t)
      const w = v.videoWidth
      const h = v.videoHeight
      const tela = document.createElement('canvas')
      tela.width = w
      tela.height = h
      const ctx = tela.getContext('2d')
      if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.')
      ctx.drawImage(v, 0, 0, w, h)

      const r = await det.detectar(tela, w, h, {
        ladrilhos: fino ? 2 : 1,
        aoProgredir: (f, tot) => setEtapa(`Procurando jogadores… ${f}/${tot}`),
      })
      quadroRef.current = tela
      setCaixas(r.caixas)
      setMedida(r.medida)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao rodar o detector.')
    } finally {
      setEtapa(null)
    }
  }, [videoRef, t, fino])

  // Desenha o quadro DEPOIS que o <canvas> existe. Fazer isso junto com
  // a deteccao deixava a tela preta com as caixas boiando no vazio.
  useEffect(() => {
    const alvo = telaRef.current
    const src = quadroRef.current
    if (!alvo || !src || !caixas) return
    alvo.width = src.width
    alvo.height = src.height
    alvo.getContext('2d')?.drawImage(src, 0, 0)
  }, [caixas])

  const clicar = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!caixas?.length || !podeEditar) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    const c = caixaNoPonto(caixas, x, y)
    if (!c) return
    setEscolhida(caixas.indexOf(c))
    onEscolher(pontoDaCaixa(c))
  }

  // O que qualifica a filmagem e' o TAMANHO do jogador, nao a
  // quantidade: lance cortado mostra um pedaco do campo de proposito.
  const ok = medida && medida.alturaMedianaPx >= 40 && medida.jogadores >= 3

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={rodar}
          disabled={!!etapa}
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium bg-brand text-app disabled:opacity-40"
        >
          {etapa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
          {etapa ?? (caixas ? 'Procurar de novo' : 'Achar os jogadores')}
        </button>
        <label className="inline-flex items-center gap-1.5 text-xs text-faint cursor-pointer">
          <input
            type="checkbox"
            checked={fino}
            onChange={e => setFino(e.target.checked)}
            disabled={!!etapa}
            className="accent-[var(--brand)]"
          />
          olhar em pedaços (acha mais, demora 5x)
        </label>
      </div>

      {erro && (
        <p className="text-xs text-red-500 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
          {erro}
        </p>
      )}

      {caixas && (
        <>
          <div
            onClick={clicar}
            className={cn(
              'relative rounded-lg overflow-hidden border border-line',
              podeEditar && caixas.length ? 'cursor-crosshair' : '',
            )}
          >
            <canvas ref={telaRef} className="w-full block" />
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {caixas.map((c, i) => (
                <rect
                  key={i}
                  x={c.x * 100} y={c.y * 100} width={c.w * 100} height={c.h * 100}
                  fill="none"
                  stroke={i === escolhida ? '#f59e0b' : '#22d3ee'}
                  strokeWidth={i === escolhida ? 2.5 : 1.25}
                  vectorEffect="non-scaling-stroke"
                  opacity={i === escolhida ? 1 : 0.55 + c.conf * 0.45}
                />
              ))}
            </svg>
          </div>

          <p className="text-xs text-faint">
            {caixas.length
              ? <>Clique no atleta. O programa encaixa na caixa e põe a marcação nos pés dele.</>
              : <>Nenhum jogador encontrado neste quadro.</>}
          </p>
        </>
      )}

      {medida && (
        <div className={cn(
          'rounded-lg border p-2.5 text-xs space-y-1',
          ok ? 'border-green-600/40 bg-green-600/5' : 'border-caution/40 bg-caution/5',
        )}>
          <p className="tabular-nums text-soft">
            <strong>{medida.jogadores}</strong> jogadores · altura mediana{' '}
            <strong>{medida.alturaMedianaPx.toFixed(0)} px</strong> · confiança{' '}
            {medida.confiancaMediana.toFixed(2)} · {(medida.ms / 1000).toFixed(1)}s
            {medida.ladrilhos > 1 && <> em {medida.ladrilhos} passadas</>}
          </p>
          <p className={ok ? 'text-green-500' : 'text-caution'}>
            {ok
              ? `Serve. Com ${medida.alturaMedianaPx.toFixed(0)} px por jogador dá para marcar no clique e medir a distância entre eles. Num lance cortado é normal não aparecer o elenco todo — quem decide a jogada são os que estão perto dele, e esses o corte manteve.`
              : medida.alturaMedianaPx < 40
                ? `Com ${medida.alturaMedianaPx.toFixed(0)} px de altura o detector perde gente. O limite útil fica perto de 40 px — e quem resolve isso é a câmera (parada, resolução máxima, sem reencode do YouTube), não o algoritmo.`
                : 'Achou quase ninguém. Ou o quadro está fechado em um jogador só, ou vale tentar com “olhar em pedaços” ligado.'}
          </p>
        </div>
      )}
    </div>
  )
}
