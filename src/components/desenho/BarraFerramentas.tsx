'use client'

import { cn } from '@/lib/utils/cn'
import {
  ArrowUpRight, Spline, Waves, Footprints, Minus,
  Lightbulb, Disc, Route, Eye, Slash, Hexagon, Square, Circle, Target,
  UserRound, Type, Pencil, Search, X,
  Undo2, Trash2, MousePointer2,
} from 'lucide-react'
import {
  CORES_DESENHO, GRUPOS_FERRAMENTAS, FERRAMENTAS_PERSPECTIVA,
  type FerramentaDesenho,
} from '@/lib/desenho'

const ICONES: Record<FerramentaDesenho, React.ComponentType<{ className?: string }>> = {
  selecionar: MousePointer2,
  seta: ArrowUpRight,
  setacurva: Spline,
  conducao: Waves,
  corrida: Footprints,
  linha: Minus,
  holofote: Lightbulb,
  elipse: Disc,
  corredor: Route,
  cone: Eye,
  linhacampo: Slash,
  poligono: Hexagon,
  retangulo: Square,
  circulo: Circle,
  area: Target,
  ficha: UserRound,
  texto: Type,
  livre: Pencil,
  lupa: Search,
  bloqueio: X,
}

interface BarraFerramentasProps {
  ferramenta: FerramentaDesenho
  onFerramenta: (f: FerramentaDesenho) => void
  cor: string
  onCor: (c: string) => void
  podeDesfazer: boolean
  onDesfazer: () => void
  onLimpar: () => void
  /** false esconde as ferramentas de chão: a Prancheta é vista de cima. */
  perspectiva?: boolean
  extra?: React.ReactNode
}

export function BarraFerramentas({
  ferramenta, onFerramenta, cor, onCor, podeDesfazer, onDesfazer, onLimpar,
  perspectiva = true, extra,
}: BarraFerramentasProps) {
  const grupos = GRUPOS_FERRAMENTAS
    .map(g => ({
      ...g,
      itens: g.itens.filter(i => perspectiva || !FERRAMENTAS_PERSPECTIVA.has(i.id)),
    }))
    .filter(g => g.itens.length > 0)

  const atual = grupos.flatMap(g => g.itens).find(i => i.id === ferramenta)

  return (
    <div className="space-y-2 mb-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        {grupos.map(g => (
          <div key={g.titulo}>
            <p className="text-[10px] uppercase tracking-wide text-faint mb-1">{g.titulo}</p>
            <div className="flex flex-wrap items-center gap-1">
              {g.itens.map(f => {
                const Icone = ICONES[f.id]
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onFerramenta(f.id)}
                    title={`${f.label} — ${f.ajuda}`}
                    aria-label={f.label}
                    aria-pressed={ferramenta === f.id}
                    className={cn(
                      'inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors',
                      ferramenta === f.id
                        ? 'bg-brand text-app border-brand'
                        : 'bg-app text-soft border-line hover:border-line-strong',
                    )}
                  >
                    <Icone className="w-4 h-4" />
                  </button>
                )
              })}
            </div>
          </div>
        ))}

        <div>
          <p className="text-[10px] uppercase tracking-wide text-faint mb-1">Cor</p>
          <div className="flex flex-wrap items-center gap-1">
            {CORES_DESENHO.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => onCor(c)}
                aria-label={`Cor ${c}`}
                aria-pressed={cor === c}
                className={cn('w-6 h-6 rounded-full border-2', cor === c ? 'border-brand' : 'border-line')}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-wide text-faint mb-1">&nbsp;</p>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={onDesfazer}
              disabled={!podeDesfazer}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium border border-line text-soft hover:border-line-strong disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" /> Desfazer
            </button>
            <button
              type="button"
              onClick={onLimpar}
              disabled={!podeDesfazer}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium border border-line text-negative hover:border-negative/40 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> Limpar
            </button>
            {extra}
          </div>
        </div>
      </div>

      {/* Com 19 ferramentas em ícone, a legenda do que está selecionado
          deixa de ser enfeite: é o que evita desenhar a forma errada. */}
      {atual && (
        <p className="text-xs text-muted">
          <strong className="text-soft">{atual.label}</strong> — {atual.ajuda}
        </p>
      )}
    </div>
  )
}
