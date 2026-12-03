'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils/cn'
import { Mic, Square } from 'lucide-react'

/**
 * Tipos do reconhecimento de fala do navegador. A lib DOM do TypeScript
 * ainda não traz, e só precisamos deste pedaço.
 */
type ResultadoFala = {
  isFinal: boolean
  0: { transcript: string }
}
type EventoFala = {
  resultIndex: number
  results: { length: number } & Record<number, ResultadoFala>
}
type Reconhecedor = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: EventoFala) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type ComFala = {
  SpeechRecognition?: new () => Reconhecedor
  webkitSpeechRecognition?: new () => Reconhecedor
}

const construtor = (): (new () => Reconhecedor) | null => {
  if (typeof window === 'undefined') return null
  const w = window as unknown as ComFala
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const ERROS: Record<string, string> = {
  'not-allowed': 'O navegador bloqueou o microfone. Libere o acesso e tente de novo.',
  'service-not-allowed': 'O navegador bloqueou o microfone. Libere o acesso e tente de novo.',
  'no-speech': 'Não ouvi nada. Fale mais perto do microfone.',
  'audio-capture': 'Nenhum microfone encontrado.',
  network: 'O reconhecimento de fala precisa de internet e ela caiu no meio.',
}

/**
 * Narrar em vez de digitar.
 *
 * Por que existe: na câmera de linha lateral o atleta tem ~30 linhas de
 * pixel. Qual pé tocou, a qualidade do domínio, se ele pediu a bola —
 * nada disso está na imagem, e nenhuma IA vai tirar de lá. Está na
 * cabeça de quem assistiu. Digitar isso em trinta lances ninguém faz;
 * falar, faz.
 *
 * Usa o reconhecimento do próprio navegador: não custa nada, não precisa
 * de chave nova e o texto já chega escrito. Em troca, só funciona no
 * Chrome e no Edge, e o áudio passa pelo serviço de fala do navegador —
 * por isso vale narrar a jogada, não o nome completo do menino: o
 * sistema já sabe de quem é a ficha.
 */
export function Ditado({
  valor, onTexto, disabled, compacto,
}: {
  valor: string
  onTexto: (t: string) => void
  disabled?: boolean
  /** So o botao: usado quando ja ha texto explicando o campo ao lado. */
  compacto?: boolean
}) {
  const [gravando, setGravando] = useState(false)
  const [parcial, setParcial] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [suportado, setSuportado] = useState(true)
  const rec = useRef<Reconhecedor | null>(null)
  // O valor atual em ref: o onresult do reconhecedor é montado uma vez e
  // enxergaria para sempre o texto do primeiro render.
  const atual = useRef(valor)
  useEffect(() => { atual.current = valor }, [valor])
  const querendo = useRef(false)

  // Em efeito de proposito, e nao no render: o servidor nao tem window,
  // e decidir no render daria divergencia de hidratacao. Comeca supondo
  // que ha' suporte e corrige no cliente.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setSuportado(!!construtor()) }, [])

  const parar = useCallback(() => {
    querendo.current = false
    setGravando(false)
    setParcial('')
    rec.current?.stop()
  }, [])

  // Desmontou a tela com o microfone aberto? Fecha.
  useEffect(() => () => { querendo.current = false; rec.current?.abort() }, [])

  const comecar = () => {
    const C = construtor()
    if (!C) { setSuportado(false); return }
    setErro(null)
    const r = new C()
    r.lang = 'pt-BR'
    r.continuous = true
    r.interimResults = true

    r.onresult = e => {
      let fechado = ''
      let aberto = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) fechado += t
        else aberto += t
      }
      setParcial(aberto)
      if (fechado.trim()) {
        const base = atual.current.trimEnd()
        const junto = base ? `${base} ${fechado.trim()}` : fechado.trim()
        atual.current = junto
        onTexto(junto)
      }
    }
    r.onerror = e => {
      // no-speech é silêncio, não falha: o Chrome dispara sozinho depois
      // de alguns segundos parado e o onend reinicia logo em seguida.
      if (e.error === 'no-speech' || e.error === 'aborted') return
      setErro(ERROS[e.error] ?? `Falha no reconhecimento de fala (${e.error}).`)
      querendo.current = false
      setGravando(false)
    }
    r.onend = () => {
      // O Chrome encerra sozinho a cada pausa longa. Enquanto o analista
      // não apertou Parar, religa — senão a narração morre no meio da
      // frase e ele só descobre depois.
      if (querendo.current) {
        try { r.start() } catch { /* já começou */ }
      } else {
        setGravando(false)
        setParcial('')
      }
    }

    rec.current = r
    querendo.current = true
    try {
      r.start()
      setGravando(true)
    } catch {
      setErro('Não consegui abrir o microfone.')
      querendo.current = false
    }
  }

  if (!suportado) {
    if (compacto) return null
    return (
      <p className="text-xs text-faint">
        Para narrar por voz, abra o sistema no Chrome ou no Edge — é o navegador que faz o reconhecimento.
        Neste aqui, digite no campo acima.
      </p>
    )
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={gravando ? parar : comecar}
          disabled={disabled}
          className={cn(
            'inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium border transition-colors disabled:opacity-40',
            gravando
              ? 'bg-red-500/15 border-red-500 text-red-400'
              : 'bg-app border-line text-soft hover:border-line-strong',
          )}
        >
          {gravando ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
          {gravando ? 'Parar de narrar' : 'Narrar o lance'}
        </button>
        {gravando && (
          <span className="inline-flex items-center gap-1.5 text-xs text-red-400">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            ouvindo — fale o que o atleta fez
          </span>
        )}
      </div>

      {parcial && (
        <p className="text-sm text-muted italic">{parcial}…</p>
      )}

      {erro ? (
        <p className="text-xs text-red-500">{erro}</p>
      ) : (
        !compacto && !gravando && (
          <p className="text-xs text-faint">
            Narre como contaria pro menino: o que ele fez, com que pé, se pediu a bola, o que estava aberto.
            O texto cai no campo acima e você pode corrigir antes de pedir a leitura.
          </p>
        )
      )}
    </div>
  )
}
