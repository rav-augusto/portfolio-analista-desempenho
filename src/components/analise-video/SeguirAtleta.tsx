'use client'

import { useState, type RefObject } from 'react'
import { Route, Loader2, AlertTriangle } from 'lucide-react'
import { irPara } from '@/lib/video/cortes'
import {
  carregarDetector, medirCores, seguirPorQuadros, pontoDaCaixa,
  type CaixaJogador,
} from '@/lib/video/jogadores'
import type { Marcacao } from './QuadroMarcavel'

const PERTO = 0.15

/**
 * Um clique marca o atleta nos dez quadros.
 *
 * Sem isto o analista repetia detectar-e-clicar dez vezes por lance, e
 * ele ja' tinha dito que assim dava mais trabalho do que fazer na mao.
 *
 * O detector roda em todos os quadros e a associacao decide qual caixa
 * e' a mesma pessoa — por distancia medida em alturas de jogador, por
 * tamanho e pela cor do tronco (laranja x branco).
 *
 * Quando dois candidatos ficam tecnicamente empatados, ele NAO escolhe:
 * deixa o quadro em branco e diz quantos ficaram. Chutar ali significa
 * marcar o menino errado sem ninguem perceber — e isso estraga a ficha
 * de dois atletas de uma vez.
 */
export function SeguirAtleta({
  videoRef, tempos, marcacoes, onMarcacoes, podeEditar,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  tempos: number[]
  marcacoes: Marcacao[]
  onMarcacoes: (m: Marcacao[], firme?: boolean) => void
  podeEditar: boolean
}) {
  const [etapa, setEtapa] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [saldo, setSaldo] = useState<{ feitos: number; total: number } | null>(null)

  const indiceAncora = tempos.findIndex(t => marcacoes.some(m => Math.abs(m.t - t) <= PERTO))
  const pronto = indiceAncora >= 0 && podeEditar

  const rodar = async () => {
    const v = videoRef.current
    if (!v || indiceAncora < 0) return
    setErro(null)
    setSaldo(null)
    try {
      setEtapa('Carregando o detector…')
      const det = await carregarDetector(setEtapa)
      v.pause()

      const porQuadro: CaixaJogador[][] = []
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
        const r = await det.detectar(tela, w, h, { ladrilhos: 2 })
        porQuadro.push(medirCores(tela, r.caixas))
      }

      setEtapa('Ligando os quadros…')
      const marca = marcacoes.find(m => Math.abs(m.t - tempos[indiceAncora]) <= PERTO)!
      const candidatas = porQuadro[indiceAncora]
      const ancora = candidatas.find(
        c => marca.x >= c.x && marca.x <= c.x + c.w && marca.y >= c.y - c.h * 0.2 && marca.y <= c.y + c.h * 1.1,
      )
      if (!ancora) {
        throw new Error(
          'No quadro que você marcou, o detector não achou nenhum jogador naquele ponto. ' +
          'Marque o atleta clicando DENTRO de uma caixa (botão “Achar os jogadores”) e tente de novo.',
        )
      }

      const elos = seguirPorQuadros(porQuadro, indiceAncora, ancora)

      const nova = [...marcacoes]
      let feitos = 0
      elos.forEach((elo, i) => {
        if (!elo) return
        feitos++
        const t = tempos[i]
        const p = pontoDaCaixa(elo.caixa)
        const k = nova.findIndex(m => Math.abs(m.t - t) <= PERTO)
        if (k >= 0) nova[k] = { ...nova[k], x: p.x, y: p.y }
        else nova.push({ t, x: p.x, y: p.y })
      })
      nova.sort((a, b) => a.t - b.t)
      onMarcacoes(nova, true)
      setSaldo({ feitos, total: tempos.length })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao seguir o atleta.')
    } finally {
      setEtapa(null)
    }
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={rodar}
        disabled={!pronto || !!etapa}
        className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium border border-line bg-app text-soft hover:border-line-strong disabled:opacity-40"
      >
        {etapa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Route className="w-4 h-4" />}
        {etapa ?? 'Seguir o atleta nos outros quadros'}
      </button>

      {erro && (
        <p className="text-xs text-red-500 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
          {erro}
        </p>
      )}

      {saldo && !erro && (
        <p className="text-xs text-soft">
          Marcado em <strong>{saldo.feitos} de {saldo.total}</strong> quadros.
          {saldo.feitos < saldo.total && (
            <> Nos {saldo.total - saldo.feitos} que faltam havia mais de um jogador igualmente provável —
            ele preferiu não chutar. Abra esses quadros e clique no atleta.</>
          )}
        </p>
      )}

      {!pronto && !etapa && (
        <p className="text-xs text-faint">
          Marque o atleta em <strong>um</strong> quadro primeiro. A partir dele o detector segue nos outros.
        </p>
      )}
    </div>
  )
}
