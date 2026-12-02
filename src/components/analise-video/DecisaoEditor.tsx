'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useDesenho } from '@/hooks/useDesenho'
import { cn } from '@/lib/utils/cn'
import { BarraFerramentas } from '@/components/desenho/BarraFerramentas'
import {
  desenharForma, desenharEscurecimento, desenharLupas, desenharSelecao,
  type Forma, type FerramentaDesenho, type Camada,
} from '@/lib/desenho'
import { Badge } from '@/components/app'

export type Decisao = 'boa' | 'razoavel' | 'ruim' | 'sem_decisao'

export const DECISOES: { v: Decisao; label: string; ajuda: string }[] = [
  { v: 'boa', label: 'Boa', ajuda: 'Escolheu a melhor opção disponível, ou perto disso' },
  { v: 'razoavel', label: 'Razoável', ajuda: 'Não foi errado, mas havia opção claramente melhor' },
  { v: 'ruim', label: 'Ruim', ajuda: 'Escolha que atrapalhou a jogada, com opção melhor evidente' },
  { v: 'sem_decisao', label: 'Não houve escolha', ajuda: 'Lance sem decisão a tomar — fica fora da conta' },
]

/**
 * Desenho de "o que ele fez" x "o que daria pra fazer" em cima de um
 * quadro do lance.
 *
 * O desenho e' a devolutiva para o atleta E a unidade contavel da
 * decisao: os descritores de Inteligencia estao escritos em frequencia
 * ("as vezes erra", "na maioria acerta"), e sem contar situacoes nao ha'
 * como sair do 3.
 */
export function DecisaoEditor({
  quadro, formas, onFormas, decisao, onDecisao, somenteLeitura,
}: {
  quadro: string
  formas: Forma[]
  onFormas: (f: Forma[]) => void
  decisao: Decisao | null
  onDecisao: (d: Decisao | null) => void
  somenteLeitura?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const [pronto, setPronto] = useState(false)
  const [camada, setCamada] = useState<Camada>('feito')
  const [ferramenta, setFerramenta] = useState<FerramentaDesenho>('seta')
  const [cor, setCor] = useState('#ef4444')

  const { previa, previaParcial, parcial, selecionada, apagarSelecionada, cancelarParcial, handlers } = useDesenho({
    formas, onFormas, ferramenta, cor, camada, somenteLeitura,
  })

  useEffect(() => {
    const img = new Image()
    img.onload = () => { imgRef.current = img; setPronto(true) }
    img.src = quadro
    return () => { imgRef.current = null; setPronto(false) }
  }, [quadro])

  const redesenhar = useCallback(() => {
    const canvas = canvasRef.current
    const img = imgRef.current
    if (!canvas || !img) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    ctx.drawImage(img, 0, 0)
    const todas = [...formas, ...(previa ? [previa] : [])]
    // Lupa antes de tudo: ela le' de volta o canvas, e tem que pegar o
    // gramado limpo, nao as setas por cima. Holofote logo depois, pra
    // escurecer o fundo mas nao as marcacoes.
    desenharLupas(ctx, todas, canvas.width, canvas.height)
    desenharEscurecimento(ctx, todas, canvas.width, canvas.height)
    // A alternativa vai primeiro: assim o que ele REALMENTE fez fica por
    // cima e continua legivel mesmo quando os tracos se cruzam.
    const ordem = [...todas.filter(f => f.camada === 'alternativa'), ...todas.filter(f => f.camada !== 'alternativa')]
    for (const f of ordem) desenharForma(ctx, f, canvas.width, canvas.height)
    if (previaParcial) desenharForma(ctx, previaParcial, canvas.width, canvas.height)
    if (selecionada !== null && formas[selecionada]) {
      desenharSelecao(ctx, formas[selecionada], canvas.width, canvas.height)
    }
  }, [formas, previa, previaParcial, selecionada])

  useEffect(() => { if (pronto) redesenhar() }, [pronto, redesenhar])

  const naCamada = (c: Camada) => formas.filter(f => (f.camada ?? 'feito') === c).length

  return (
    <div className="space-y-3">
      {!somenteLeitura && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(['feito', 'alternativa'] as Camada[]).map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setCamada(c)}
                className={cn(
                  'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors',
                  camada === c ? 'bg-brand text-app border-brand' : 'bg-app text-soft border-line hover:border-line-strong'
                )}
              >
                <span
                  className="w-8 h-0 border-t-2"
                  style={{ borderStyle: c === 'alternativa' ? 'dashed' : 'solid', borderColor: 'currentColor' }}
                />
                {c === 'feito' ? 'O que ele fez' : 'O que daria pra fazer'}
                <Badge size="sm">{naCamada(c)}</Badge>
              </button>
            ))}
          </div>
          <p className="text-xs text-faint -mt-1">
            O traço cheio é o que aconteceu; o tracejado é a opção que existia. Desenhar as duas lado a lado é o que
            transforma &quot;ele errou&quot; em algo que o menino consegue ver.
          </p>
          <BarraFerramentas
            ferramenta={ferramenta}
            onFerramenta={setFerramenta}
            cor={cor}
            onCor={setCor}
            podeDesfazer={formas.length > 0}
            onDesfazer={() => onFormas(formas.slice(0, -1))}
            onLimpar={() => onFormas([])}
          />
{selecionada !== null && (
            <p className="text-xs text-brand -mt-1 mb-2">
              Forma selecionada — arraste pra mover, ou{' '}
              <button type="button" onClick={apagarSelecionada} className="underline hover:text-strong">
                apague
              </button>{' '}
              (tecla Delete).
            </p>
          )}
          {parcial.length > 0 && (
            <p className="text-xs text-caution -mt-1">
              Bloco com {parcial.length} ponto{parcial.length > 1 ? 's' : ''} — clique nos outros jogadores e feche
              no primeiro ponto (ou dê dois cliques).{' '}
              <button type="button" onClick={cancelarParcial} className="underline hover:text-strong">
                cancelar
              </button>
            </p>
          )}
        </>
      )}

      <canvas
        ref={canvasRef}
        {...handlers}
        className={cn('w-full rounded-lg border border-line touch-none', !somenteLeitura && 'cursor-crosshair')}
      />

      {!somenteLeitura && (
        <div>
          <h4 className="text-sm font-semibold mb-1.5">A escolha dele neste lance</h4>
          <div className="flex flex-wrap gap-2">
            {DECISOES.map(d => (
              <button
                key={d.v}
                type="button"
                onClick={() => onDecisao(decisao === d.v ? null : d.v)}
                title={d.ajuda}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-sm border transition-colors',
                  decisao === d.v ? 'bg-brand text-app border-brand' : 'bg-app text-soft border-line hover:border-line-strong'
                )}
              >
                {d.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-faint mt-1.5">
            {DECISOES.find(d => d.v === decisao)?.ajuda ??
              'Só os lances que tinham escolha a fazer entram na conta de Inteligência — por isso existe "não houve escolha".'}
          </p>
        </div>
      )}
    </div>
  )
}
