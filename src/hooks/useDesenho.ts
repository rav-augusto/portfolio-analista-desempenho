'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FERRAMENTAS_ARRASTO, FERRAMENTAS_LIVRES, FERRAMENTAS_MULTIPONTO, achatamentoPorAltura,
  acharForma, moverForma,
  type Forma, type FerramentaDesenho, type Camada, type Ponto,
} from '@/lib/desenho'

/**
 * Interacao de desenho compartilhada pelos tres editores (Anotacoes,
 * Prancheta e Analise de Decisao). Ficava copiada nos tres, e por isso
 * cada ferramenta nova so' nascia num deles.
 *
 * Quatro jeitos de criar uma forma:
 *   arrasto     — aperta, arrasta, solta (setas, elipses, zonas)
 *   livre       — grava o caminho inteiro do dedo (caneta)
 *   multiponto  — varios cliques, fecha no duplo-clique (bloco)
 *   clique      — um toque so' (ficha, texto, X)
 */
export function useDesenho({
  formas, onFormas, ferramenta, cor, camada, somenteLeitura, perspectiva = true, proximoNumero,
}: {
  formas: Forma[]
  onFormas: (f: Forma[]) => void
  ferramenta: FerramentaDesenho
  cor: string
  camada?: Camada
  somenteLeitura?: boolean
  /** false na Prancheta: visao de cima nao tem chao fugindo pro fundo. */
  perspectiva?: boolean
  /**
   * Numero da proxima ficha. Anotacoes e Prancheta numeram sozinhas (e'
   * um esquema, os numeros so' precisam diferenciar); na Analise de
   * Decisao o numero e' o da camisa do menino, entao la' pergunta.
   */
  proximoNumero?: () => number
}) {
  const [previa, setPrevia] = useState<Forma | null>(null)
  const [parcial, setParcial] = useState<Ponto[]>([])
  const [selecionada, setSelecionada] = useState<number | null>(null)
  // Selecao e' por indice: apagar ou desfazer embaralha a lista, e um indice
  // velho apontaria pra outra forma. A correcao acontece na propria
  // renderizacao em que a lista muda de tamanho — antes era um efeito, que
  // repintava a tela uma vez com o indice velho ainda valendo.
  const [tamanhoNaSelecao, setTamanhoNaSelecao] = useState(formas.length)
  if (formas.length !== tamanhoNaSelecao) {
    setTamanhoNaSelecao(formas.length)
    if (selecionada !== null && selecionada >= formas.length) setSelecionada(null)
  }
  // Arrasto de forma ja' existente. Guarda o ponto anterior pra mover
  // por delta: mover pelo ponto absoluto faria a forma pular pro dedo
  // na primeira mexida, em vez de acompanhar de onde ele pegou.
  const movendo = useRef<{ i: number; ult: Ponto } | null>(null)
  // Caminho cru do arrasto: so' a seta curva usa, pra achar o quanto o
  // analista desviou da reta. Em ref porque muda a cada pointermove e
  // nao precisa repintar sozinho.
  const caminho = useRef<Ponto[]>([])

  const ponto = (e: React.PointerEvent<HTMLCanvasElement>): Ponto => {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 100,
    }
  }

  const apagarSelecionada = useCallback(() => {
    if (selecionada === null) return
    onFormas(formas.filter((_, i) => i !== selecionada))
    setSelecionada(null)
  }, [selecionada, formas, onFormas])

  // Delete/Backspace apaga a forma selecionada. Ignora quando o foco
  // esta' num campo de texto, senao apagar uma letra da observacao
  // apagaria a seta junto.
  useEffect(() => {
    if (selecionada === null || somenteLeitura) return
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return
      e.preventDefault()
      apagarSelecionada()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [selecionada, somenteLeitura, apagarSelecionada])

  /** Achatamento gravado na forma: 0 na visao de cima (vira circulo). */
  const ach = useCallback(
    (y: number) => (perspectiva ? achatamentoPorAltura(y) : 1),
    [perspectiva],
  )

  const montarArrasto = useCallback((p0: Ponto, p: Ponto): Forma => {
    const base = { x1: p0.x, y1: p0.y, x2: p.x, y2: p.y, cor, camada }
    if (ferramenta === 'holofote' || ferramenta === 'elipse' || ferramenta === 'corredor') {
      return { tipo: ferramenta, ...base, ach: ach(p0.y) }
    }
    if (ferramenta === 'setacurva') {
      // Ponto de controle tirado do desvio maximo do proprio arrasto: se
      // ele arrastar reto sai uma reta, se contornar o marcador sai a
      // curva que ele fez. Evita um segundo gesto so' pra "curvar".
      const dx = p.x - p0.x
      const dy = p.y - p0.y
      const comp = Math.hypot(dx, dy) || 1
      let melhor = { x: (p0.x + p.x) / 2, y: (p0.y + p.y) / 2 }
      let maior = 0
      for (const q of caminho.current) {
        const d = Math.abs((q.x - p0.x) * dy - (q.y - p0.y) * dx) / comp
        if (d > maior) { maior = d; melhor = q }
      }
      // Bezier quadratica em t=0.5 passa por (P0 + 2C + P2)/4; invertendo,
      // C = 2M - (P0+P2)/2 faz a curva passar pelo ponto que ele marcou.
      return {
        tipo: 'setacurva',
        ...base,
        cx: 2 * melhor.x - (p0.x + p.x) / 2,
        cy: 2 * melhor.y - (p0.y + p.y) / 2,
      }
    }
    return { tipo: ferramenta, ...base } as Forma
  }, [ferramenta, cor, camada, ach])

  const aoApertar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (somenteLeitura) return
    const p = ponto(e)

    if (ferramenta === 'selecionar') {
      const r = e.currentTarget.getBoundingClientRect()
      const i = acharForma(formas, p, r.width, r.height)
      setSelecionada(i >= 0 ? i : null)
      if (i >= 0) {
        e.currentTarget.setPointerCapture(e.pointerId)
        movendo.current = { i, ult: p }
      }
      return
    }

    if (ferramenta === 'texto') {
      const texto = window.prompt('Texto da anotação:')
      if (texto?.trim()) onFormas([...formas, { tipo: 'texto', x1: p.x, y1: p.y, texto: texto.trim(), cor, camada }])
      return
    }

    if (ferramenta === 'ficha') {
      if (proximoNumero) {
        onFormas([...formas, { tipo: 'ficha', x1: p.x, y1: p.y, numero: proximoNumero(), cor, camada }])
        return
      }
      const n = window.prompt('Número do jogador:')
      const numero = Number(n)
      if (Number.isFinite(numero) && numero > 0) {
        onFormas([...formas, { tipo: 'ficha', x1: p.x, y1: p.y, numero, cor, camada }])
      }
      return
    }

    if (ferramenta === 'bloqueio') {
      onFormas([...formas, { tipo: 'bloqueio', x1: p.x, y1: p.y, cor, camada }])
      return
    }

    if (FERRAMENTAS_MULTIPONTO.has(ferramenta)) {
      // Clicar de novo em cima do primeiro ponto fecha o bloco — e' o
      // gesto que todo editor de poligono tem, e evita depender do
      // duplo-clique, que no celular nao existe direito.
      if (parcial.length >= 3) {
        const p0 = parcial[0]
        if (Math.hypot(p.x - p0.x, p.y - p0.y) < 3) {
          onFormas([...formas, { tipo: 'poligono', pontos: parcial, cor, camada }])
          setParcial([])
          return
        }
      }
      setParcial(prev => [...prev, p])
      return
    }

    if (FERRAMENTAS_LIVRES.has(ferramenta)) {
      e.currentTarget.setPointerCapture(e.pointerId)
      setPrevia({ tipo: 'livre', pontos: [p], cor, camada })
      return
    }

    if (!FERRAMENTAS_ARRASTO.has(ferramenta)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    caminho.current = [p]
    setPrevia(montarArrasto(p, p))
  }

  const aoMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (movendo.current) {
      const p = ponto(e)
      const { i, ult } = movendo.current
      const dx = p.x - ult.x
      const dy = p.y - ult.y
      movendo.current = { i, ult: p }
      onFormas(formas.map((f, k) => (k === i ? moverForma(f, dx, dy) : f)))
      return
    }
    if (!previa) return
    const p = ponto(e)
    if (previa.tipo === 'livre') {
      // Descarta micro-movimento: sem isso um traco de 2cm guarda umas
      // 300 coordenadas e incha o JSONB do lance a' toa.
      const ult = previa.pontos[previa.pontos.length - 1]
      if (Math.hypot(p.x - ult.x, p.y - ult.y) < 0.4) return
      setPrevia({ ...previa, pontos: [...previa.pontos, p] })
      return
    }
    caminho.current.push(p)
    setPrevia(a => (a && 'x2' in a ? montarArrasto({ x: a.x1, y: a.y1 }, p) : a))
  }

  const aoSoltar = () => {
    if (movendo.current) {
      movendo.current = null
      return
    }
    const f = previa
    if (!f) return
    setPrevia(null)
    caminho.current = []
    if (f.tipo === 'livre') {
      if (f.pontos.length >= 2) onFormas([...formas, f])
      return
    }
    // Descarta clique sem arrasto: viraria uma forma de tamanho zero,
    // invisivel na tela mas presente no JSON e no "desfazer".
    if ('x2' in f && (Math.abs(f.x2 - f.x1) > 0.8 || Math.abs(f.y2 - f.y1) > 0.8)) {
      onFormas([...formas, f])
    }
  }

  /** Duplo-clique fecha o bloco sem precisar mirar no primeiro ponto. */
  const aoDuploClique = () => {
    if (parcial.length < 3) return
    onFormas([...formas, { tipo: 'poligono', pontos: parcial, cor, camada }])
    setParcial([])
  }

  const cancelarParcial = () => setParcial([])

  // O bloco em construcao aparece como linha aberta enquanto ele clica.
  const previaParcial: Forma | null = parcial.length
    ? { tipo: 'livre', pontos: parcial, cor, camada }
    : null

  return {
    previa,
    selecionada,
    apagarSelecionada,
    previaParcial,
    parcial,
    cancelarParcial,
    handlers: {
      onPointerDown: aoApertar,
      onPointerMove: aoMover,
      onPointerUp: aoSoltar,
      onPointerCancel: aoSoltar,
      onDoubleClick: aoDuploClique,
    },
  }
}
