'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

type PortalProps = {
  children: React.ReactNode
}

export default function Portal({ children }: PortalProps) {
  // createPortal precisa do document, que nao existe no SSR. Este setState no
  // efeito nao e' estado derivado: e' justamente o sinal de que a hidratacao
  // terminou. Roda uma vez, de proposito, e nao cascateia — a regra
  // set-state-in-effect nao distingue esse caso do estado derivado.
  const [montado, setMontado] = useState(false)

  // eslint-disable-next-line react-hooks/set-state-in-effect -- marcador de hidratacao, ver comentario acima
  useEffect(() => setMontado(true), [])

  if (!montado) return null

  return createPortal(children, document.body)
}
