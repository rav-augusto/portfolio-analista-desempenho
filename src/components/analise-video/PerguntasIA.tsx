'use client'

import { useMemo, useState } from 'react'
import { Textarea } from '@/components/app'
import { HelpCircle, CornerDownLeft } from 'lucide-react'
import { Ditado } from './Ditado'

const CABECALHO = 'Perguntas pra você:'

/**
 * As perguntas saem do texto da leitura em vez de virem em coluna
 * própria: montarTextoLeitura() as escreve sempre no mesmo formato, e
 * uma coluna nova custaria outra migration pra guardar o que já está
 * guardado.
 */
export function extrairPerguntas(leitura: string | null | undefined): string[] {
  if (!leitura) return []
  const i = leitura.indexOf(CABECALHO)
  if (i < 0) return []
  return leitura
    .slice(i + CABECALHO.length)
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.startsWith('•'))
    .map(l => l.replace(/^•\s*/, '').trim())
    .filter(Boolean)
}

/**
 * Responder as perguntas da IA sem perder nada.
 *
 * Era o buraco do ciclo: ela perguntava "o domínio foi com marcador
 * encostado?", "qual é o pé dominante?" — perguntas que mudam a nota —
 * e as perguntas morriam na tela. Responder significava reescrever o
 * relato inteiro na mão.
 *
 * Aqui cada resposta (ditada ou digitada) é ANEXADA ao relato, em
 * formato de pergunta e resposta. Nada do que o analista escreveu antes
 * é tocado: ao pedir a leitura de novo, o que a IA substitui é só o
 * texto dela mesma — o relato, as notas do analista e o desenho ficam.
 */
export function PerguntasIA({
  leitura, relato, onRelato, disabled,
}: {
  leitura: string | null
  relato: string
  onRelato: (t: string) => void
  disabled?: boolean
}) {
  const perguntas = useMemo(() => extrairPerguntas(leitura), [leitura])
  const [respostas, setRespostas] = useState<Record<number, string>>({})

  if (!perguntas.length) return null

  const respondidas = perguntas
    .map((p, i) => ({ p, r: (respostas[i] ?? '').trim() }))
    .filter(x => x.r)

  const anexar = () => {
    if (!respondidas.length) return
    const bloco = respondidas
      .map(x => `Pergunta: ${x.p}\nResposta: ${x.r}`)
      .join('\n')
    const base = relato.trimEnd()
    onRelato(base ? `${base}\n\n${bloco}` : bloco)
    setRespostas({})
  }

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-3 space-y-3">
      <div className="flex items-center gap-1.5">
        <HelpCircle className="w-4 h-4 text-brand" />
        <h4 className="text-sm font-semibold">Responder as perguntas dela</h4>
      </div>

      <p className="text-xs text-faint">
        Cada uma destas muda uma nota. Responda as que você sabe — por voz ou digitando — e elas entram no seu
        relato. <strong className="text-soft">Nada do que você escreveu se perde:</strong> quando você pedir a
        leitura de novo, o que é substituído é só o texto dela.
      </p>

      {perguntas.map((p, i) => (
        <div key={i} className="space-y-1.5">
          <p className="text-sm text-soft">{p}</p>
          <Textarea
            rows={2}
            value={respostas[i] ?? ''}
            onChange={e => setRespostas(r => ({ ...r, [i]: e.target.value }))}
            placeholder="Se você não sabe, deixe em branco — campo vazio continua sendo informação."
            disabled={disabled}
          />
          {!disabled && (
            <Ditado
              compacto
              valor={respostas[i] ?? ''}
              onTexto={t => setRespostas(r => ({ ...r, [i]: t }))}
            />
          )}
        </div>
      ))}

      <button
        type="button"
        onClick={anexar}
        disabled={disabled || !respondidas.length}
        className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium bg-brand text-app disabled:opacity-40"
      >
        <CornerDownLeft className="w-4 h-4" />
        {respondidas.length
          ? `Juntar ${respondidas.length} resposta${respondidas.length > 1 ? 's' : ''} ao relato`
          : 'Responda ao menos uma'}
      </button>
      <p className="text-xs text-faint">
        Depois de juntar, clique em <strong className="text-soft">Ler de novo</strong>: ela refaz a leitura já
        sabendo o que você respondeu, e os “sem base” que dependiam disso caem.
      </p>
    </div>
  )
}
