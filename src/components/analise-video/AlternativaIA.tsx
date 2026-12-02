'use client'

import { cn } from '@/lib/utils/cn'
import { Textarea } from '@/components/app'
import { Lightbulb } from 'lucide-react'
import type { CorrecaoIA, Veredito } from '@/lib/stats/ia-video'

const VEREDITOS: { v: Veredito; label: string; ajuda: string }[] = [
  { v: 'certa', label: 'Estava certa', ajuda: 'Era isso mesmo que dava pra fazer' },
  { v: 'parcial', label: 'Em parte', ajuda: 'Viu uma opção real, mas não a melhor — ou descreveu torto' },
  { v: 'errada', label: 'Errada', ajuda: 'Aquela opção não existia no lance' },
]

/**
 * A alternativa que a IA viu, em palavras, e a correcao do analista.
 *
 * A IA descreve; quem desenha e' ele. Duas razoes, e as duas pesam:
 * ele esta' aprendendo a enxergar a alternativa, e desenhar e' o
 * exercicio — se a maquina desenhar, o olho nao treina; e a maquina
 * erraria a coordenada de qualquer jeito, porque o atleta tem ~30
 * pixels de altura na camera de linha lateral.
 *
 * A correcao nao morre aqui: ela volta no prompt dos proximos lances
 * deste trabalho, como exemplo de onde o modelo erra com ESTE analista.
 */
export function AlternativaIA({
  alternativa, correcao, onCorrecao, somenteLeitura,
}: {
  alternativa: string | null
  correcao: CorrecaoIA | null
  onCorrecao: (c: CorrecaoIA | null) => void
  somenteLeitura?: boolean
}) {
  if (!alternativa) return null

  const marcar = (v: Veredito) => {
    if (correcao?.veredito === v) {
      onCorrecao(null)
      return
    }
    onCorrecao({
      veredito: v,
      // Congela o texto corrigido: reler o lance sobrescreve
      // alternativa_ia, e a correção passaria a apontar pra uma frase
      // que nunca foi corrigida — exemplo errado no prompt seguinte.
      alternativa_ia: alternativa,
      correcao: correcao?.correcao ?? '',
      em: new Date().toISOString(),
    })
  }

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-3 space-y-2.5">
      <div className="flex items-center gap-1.5">
        <Lightbulb className="w-4 h-4 text-brand" />
        <h4 className="text-sm font-semibold">O que a IA diz que dava pra fazer</h4>
      </div>

      <p className="text-sm whitespace-pre-wrap">{alternativa}</p>

      {!somenteLeitura && (
        <>
          <p className="text-xs text-faint">
            Ela descreve, você desenha — desenhar é o exercício que treina o olho, e ela erraria a posição num
            atleta de 30 pixels. Diga se acertou: a sua resposta entra no pedido dos próximos lances.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {VEREDITOS.map(v => (
              <button
                key={v.v}
                type="button"
                onClick={() => marcar(v.v)}
                title={v.ajuda}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs border transition-colors',
                  correcao?.veredito === v.v
                    ? 'bg-brand text-app border-brand font-medium'
                    : 'bg-app text-soft border-line hover:border-line-strong',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>

          {correcao && (
            <>
              <Textarea
                rows={2}
                value={correcao.correcao}
                onChange={e => onCorrecao({ ...correcao, correcao: e.target.value })}
                placeholder={
                  correcao.veredito === 'certa'
                    ? 'Opcional: o que ela acertou que você quer que ela repita.'
                    : 'O que de fato dava pra fazer. Ex.: o ponta estava livre nas costas do lateral, não no meio.'
                }
              />
              <p className="text-xs text-faint">
                {correcao.correcao.trim()
                  ? 'Vai junto nos próximos pedidos de leitura deste jogo.'
                  : 'Sem o texto, só o veredito fica guardado — e ele sozinho não ensina nada à IA.'}
              </p>
            </>
          )}
        </>
      )}
    </div>
  )
}
