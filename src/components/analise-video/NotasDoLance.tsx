'use client'

import { useState } from 'react'
import { DIMS_20 } from '@/lib/stats/benchmark'
import { EscalaDescritor } from '@/components/avaliacao/EscalaDescritor'
import { Badge, Button, Modal } from '@/components/app'
import { Plus, X } from 'lucide-react'

export type NotaAnalista = { dim: string; nota: number }

const rotulo = (k: string) => DIMS_20.find(d => d.key === k)?.label ?? k

const GRUPOS = [
  { g: 'CBF' as const, titulo: 'Dimensões CBF' },
  { g: 'OFE' as const, titulo: 'Princípios Ofensivos' },
  { g: 'DEF' as const, titulo: 'Princípios Defensivos' },
]

/**
 * Nota do analista em UM lance.
 *
 * A ficha pede uma media por dimensao para o jogo inteiro, e tirar essa
 * media de cabeca depois do jogo e' o que fazia tudo cair em 3,0.
 * Julgar uma jogada e' facil. A media sai da soma, nao da memoria.
 *
 * De proposito nao mostra as 20 de uma vez: um lance toca uma ou duas
 * dimensoes, e uma grade de 20 convida a preencher tudo — que e' voltar
 * ao problema por outro caminho.
 */
export function NotasDoLance({
  notas, onNotas, somenteLeitura,
}: {
  notas: NotaAnalista[]
  onNotas: (n: NotaAnalista[]) => void
  somenteLeitura?: boolean
}) {
  const [escolhendoDim, setEscolhendoDim] = useState(false)
  const [dimAberta, setDimAberta] = useState<string | null>(null)

  const definir = (dim: string, nota: number) => {
    onNotas([...notas.filter(n => n.dim !== dim), { dim, nota }])
    setDimAberta(null)
    setEscolhendoDim(false)
  }

  return (
    <div>
      <h4 className="text-sm font-semibold mb-1.5">Nota deste lance</h4>

      {notas.length === 0 ? (
        <p className="text-xs text-muted mb-2">
          Nenhuma ainda. Pontue só o que <strong>este lance</strong> mostrou — uma ou duas dimensões.
          A média do jogo sai da soma dos lances, não de você lembrar tudo no fim.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {notas.map(n => (
            <span key={n.dim} className="inline-flex items-center gap-1.5 text-xs pl-2.5 pr-1.5 py-1 rounded-md bg-surface-2">
              <button
                type="button"
                onClick={() => !somenteLeitura && setDimAberta(n.dim)}
                className="hover:underline"
              >
                {rotulo(n.dim)} <strong className="tabular-nums">{n.nota.toFixed(1)}</strong>
              </button>
              {!somenteLeitura && (
                <button
                  type="button"
                  onClick={() => onNotas(notas.filter(x => x.dim !== n.dim))}
                  aria-label={`Remover nota de ${rotulo(n.dim)}`}
                >
                  <X className="w-3 h-3 text-faint hover:text-red-500" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {!somenteLeitura && (
        <Button variant="ghost" onClick={() => setEscolhendoDim(true)}>
          <Plus className="w-4 h-4" /> Pontuar uma dimensão
        </Button>
      )}

      <Modal
        isOpen={escolhendoDim}
        onClose={() => setEscolhendoDim(false)}
        title="O que este lance mostrou?"
        size="md"
      >
        <p className="text-sm text-muted mb-3">
          Escolha só as dimensões que <strong>este lance</strong> realmente testou.
        </p>
        <div className="space-y-3 max-h-[55vh] overflow-y-auto">
          {GRUPOS.map(({ g, titulo }) => (
            <div key={g}>
              <h5 className="text-xs font-semibold text-faint uppercase tracking-wide mb-1.5">{titulo}</h5>
              <div className="flex flex-wrap gap-1.5">
                {DIMS_20.filter(d => d.grupo === g).map(d => {
                  const ja = notas.find(n => n.dim === d.key)
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => { setEscolhendoDim(false); setDimAberta(d.key) }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                        ja ? 'border-brand bg-brand/10 text-brand' : 'border-line text-soft hover:border-line-strong'
                      }`}
                    >
                      {d.label}{ja ? ` ${ja.nota.toFixed(1)}` : ''}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        isOpen={!!dimAberta}
        onClose={() => setDimAberta(null)}
        title={dimAberta ? rotulo(dimAberta) : ''}
        size="md"
      >
        {dimAberta && (
          <EscalaDescritor
            dimKey={dimAberta}
            valor={String(notas.find(n => n.dim === dimAberta)?.nota ?? 0)}
            onEscolher={n => definir(dimAberta, n)}
          />
        )}
      </Modal>
    </div>
  )
}

/** Resumo compacto para ficar visível enquanto o analista marca. */
export function PainelAoVivo({
  dimensoes,
}: {
  dimensoes: { dim: string; label: string; nota: number; ocorrencias: number; doAnalista: number; benchmark: number; status: string }[]
}) {
  if (dimensoes.length === 0) {
    return (
      <p className="text-xs text-faint">
        As notas aparecem aqui conforme você pontua os lances.
      </p>
    )
  }
  return (
    <div className="space-y-1">
      {dimensoes.map(d => (
        <div key={d.dim} className="flex items-baseline justify-between gap-2 text-xs">
          <span className="truncate">{d.label}</span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="tabular-nums font-semibold">{d.nota.toFixed(1)}</span>
            <span className="text-faint tabular-nums">({d.ocorrencias})</span>
            <Badge
              size="sm"
              variant={d.status === 'acima' ? 'positive' : d.status === 'abaixo' ? 'negative' : 'neutral'}
            >
              {d.benchmark.toFixed(1)}
            </Badge>
          </span>
        </div>
      ))}
    </div>
  )
}
