'use client'

import { useState, type RefObject } from 'react'
import { cn } from '@/lib/utils/cn'
import { Textarea } from '@/components/app'
import { Film, Check, Crosshair } from 'lucide-react'
import { temposDoLance, extrairQuadro } from '@/lib/video/cortes'
import { Ditado } from './Ditado'
import { DetectorJogadores } from './DetectorJogadores'
import { SeguirAtleta } from './SeguirAtleta'
import type { Marcacao } from './QuadroMarcavel'

/** Tolerância para dizer que uma marcação pertence a um quadro. */
const PERTO = 0.15

const seg = (s: number) => `${s.toFixed(1)}s`

/**
 * O lance aberto nos quadros exatos que vão para a IA.
 *
 * A ideia é do analista e resolve o problema de raiz. Rastrear
 * automaticamente num atleta de trinta pixels entre onze camisas iguais
 * erra, e erra confiante — o rastro de um lance chegou a narrar o
 * menino se afastando do gol num lance em que ele fez o gol. Dez
 * cliques dele, um por quadro, não erram nunca.
 *
 * E cada quadro ganha uma anotação: "desvinculou da marcação",
 * "dominou", "bateu". Isso é o que nenhuma câmera a quarenta metros
 * entrega, e é o que transforma "não consigo avaliar" em nota.
 *
 * Os quadros mostrados são os MESMOS que a leitura recebe —
 * temposDoLance() é a mesma conta dos dois lados. Se fossem diferentes,
 * "no quadro 3 ele dominou" apontaria para outro instante.
 */
export function TiraDeQuadros({
  videoRef, inicio, fim, marcacoes, onMarcacoes, podeEditar,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  inicio: number
  fim: number
  marcacoes: Marcacao[]
  onMarcacoes: (m: Marcacao[], firme?: boolean) => void
  podeEditar: boolean
}) {
  const [quadros, setQuadros] = useState<{ t: number; url: string }[]>([])
  const [montando, setMontando] = useState<string | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const montar = async () => {
    const v = videoRef.current
    if (!v) return
    setErro(null)
    const tempos = temposDoLance(inicio, fim)
    const onde = v.currentTime
    v.pause()
    setMontando(`0/${tempos.length}`)
    const feitos: { t: number; url: string }[] = []
    try {
      for (const t of tempos) {
        const q = await extrairQuadro(v, t, { larguraMax: 320, qualidade: 0.72 })
        feitos.push({ t, url: q.dataUrl })
        setMontando(`${feitos.length}/${tempos.length}`)
      }
      setQuadros(feitos)
      setSel(0)
      v.currentTime = tempos[0]
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao abrir o lance em quadros.')
      v.currentTime = onde
    } finally {
      setMontando(null)
    }
  }

  const marcaDe = (t: number) => marcacoes.findIndex(m => Math.abs(m.t - t) <= PERTO)

  const irPro = (i: number) => {
    setSel(i)
    const v = videoRef.current
    if (v) v.currentTime = quadros[i].t
  }

  const anotar = (texto: string) => {
    if (sel === null) return
    const k = marcaDe(quadros[sel].t)
    if (k < 0) return
    onMarcacoes(marcacoes.map((m, j) => (j === k ? { ...m, nota: texto } : m)), true)
  }

  /**
   * O detector achou os jogadores e o analista clicou num: vira
   * marcacao deste quadro. Se ja' havia uma, substitui a posicao e
   * preserva a frase — corrigir onde ele esta' nao pode apagar o que
   * ele fez.
   */
  const marcarAqui = (p: { x: number; y: number }) => {
    if (sel === null || !podeEditar) return
    const t = quadros[sel].t
    const k = marcaDe(t)
    const nova: Marcacao = { t, x: p.x, y: p.y, nota: k >= 0 ? marcacoes[k].nota : undefined }
    const lista = k >= 0
      ? marcacoes.map((m, j) => (j === k ? nova : m))
      : [...marcacoes, nova].sort((a, b) => a.t - b.t)
    onMarcacoes(lista, true)
  }

  const anotados = quadros.filter(q => marcacoes[marcaDe(q.t)]?.nota?.trim()).length

  if (!quadros.length) {
    return (
      <div className="rounded-lg border border-line bg-surface-2 p-3">
        <button
          type="button"
          onClick={montar}
          disabled={!!montando}
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium bg-brand text-app disabled:opacity-40"
        >
          <Film className="w-4 h-4" />
          {montando ? `Abrindo os quadros… ${montando}` : 'Abrir o lance em quadros'}
        </button>
        {erro && <p className="text-xs text-red-500 mt-1.5">{erro}</p>}
        <p className="text-xs text-faint mt-1.5">
          Quebra o lance nos mesmos quadros que a IA vai receber. Em cada um você clica no atleta e diz o que
          ele fez ali — “desvinculou da marcação”, “dominou”, “bateu”. É o caminho mais certeiro que existe
          aqui: dez cliques seus não erram, e o rastreador automático erra.
        </p>
      </div>
    )
  }

  const atual = sel !== null ? quadros[sel] : null
  const kAtual = atual ? marcaDe(atual.t) : -1
  const marcaAtual = kAtual >= 0 ? marcacoes[kAtual] : null

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Film className="w-4 h-4 text-brand" />
          <h4 className="text-sm font-semibold">O lance quadro a quadro</h4>
        </div>
        <span className="text-xs text-faint">
          {anotados} de {quadros.length} anotados
          {podeEditar && <> · <button type="button" onClick={montar} className="hover:underline">refazer</button></>}
        </span>
      </div>

      <SeguirAtleta
        videoRef={videoRef}
        tempos={quadros.map(q => q.t)}
        marcacoes={marcacoes}
        onMarcacoes={onMarcacoes}
        podeEditar={podeEditar}
      />

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {quadros.map((q, i) => {
          const k = marcaDe(q.t)
          const tem = k >= 0
          const temNota = !!marcacoes[k]?.nota?.trim()
          return (
            <button
              key={i}
              type="button"
              onClick={() => irPro(i)}
              title={`${seg(q.t - inicio)}${temNota ? ` — ${marcacoes[k].nota}` : ''}`}
              className={cn(
                'relative shrink-0 w-28 rounded-md overflow-hidden border-2 transition-colors',
                sel === i ? 'border-brand' : 'border-transparent hover:border-line-strong',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={q.url} alt={`Quadro ${i + 1} do lance`} className="w-full block" />
              <span className="absolute top-0.5 left-0.5 px-1 rounded bg-black/70 text-[10px] text-white tabular-nums">
                {i + 1} · {seg(q.t - inicio)}
              </span>
              {temNota ? (
                <span className="absolute bottom-0.5 right-0.5 w-4 h-4 grid place-items-center rounded-full bg-green-600">
                  <Check className="w-3 h-3 text-white" />
                </span>
              ) : tem ? (
                <span className="absolute bottom-0.5 right-0.5 w-4 h-4 grid place-items-center rounded-full bg-amber-500">
                  <Crosshair className="w-3 h-3 text-black" />
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {atual && (
        <div className="space-y-1.5">
          <p className="text-xs text-faint">
            Quadro <strong className="text-soft">{(sel ?? 0) + 1}</strong> · {seg(atual.t - inicio)} do lance —
            o vídeo acima está parado nele.
          </p>

          <DetectorJogadores
            videoRef={videoRef}
            t={atual.t}
            onEscolher={marcarAqui}
            podeEditar={podeEditar}
          />

          {marcaAtual ? (
            <>
              <Textarea
                rows={2}
                value={marcaAtual.nota ?? ''}
                onChange={e => anotar(e.target.value)}
                placeholder="O que ele fez neste instante. Ex.: desvinculou do marcador e atacou o espaço."
                disabled={!podeEditar}
              />
              {podeEditar && (
                <Ditado compacto valor={marcaAtual.nota ?? ''} onTexto={anotar} />
              )}
            </>
          ) : (
            <p className="text-xs text-caution">
              Marque o atleta para poder anotar este quadro — pelo detector acima, ou clicando nele no vídeo.
              A anotação mora na marcação: sem saber onde ele está, a frase não teria a quem se referir.
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-faint">
        Com o atleta marcado em todos os quadros, a IA para de adivinhar quem é ele — e com a sua frase em cada
        instante, ela monta a sequência e pontua em vez de devolver “sem base”.
      </p>
    </div>
  )
}
