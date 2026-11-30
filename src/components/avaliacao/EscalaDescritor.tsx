'use client'

import { descritorPorKey } from '@/lib/stats/descritores'

/**
 * Os 5 niveis da dimensao, clicaveis, no momento de dar a nota.
 *
 * Por que existe: a regua da CBF ja' estava escrita e completa, mas
 * morava no Guia de Avaliacao — uma pagina longe da ficha. Na ficha o
 * analista via um slider de 1 a 5 sem ancora nenhuma, e slider sem
 * ancora devolve 3. Era literalmente o que acontecia: avaliacao inteira
 * em 3,0.
 *
 * Escolher entre "as vezes erra a leitura" e "boas decisoes na maioria
 * das vezes" e' uma tarefa de reconhecimento. Arrastar uma barra de 1 a
 * 5 e' uma tarefa de estimativa sem referencia. A regua foi escrita para
 * a primeira.
 */
export function EscalaDescritor({
  dimKey, valor, onEscolher, evidencia,
}: {
  dimKey: string
  valor: string
  onEscolher: (nota: number) => void
  /** Contagem vinda da analise de video, quando houver. */
  evidencia?: string | null
}) {
  const d = descritorPorKey(dimKey)
  if (!d) return null

  const atual = Math.floor(parseFloat(valor) || 0)

  return (
    <div>
      {evidencia && (
        <div style={{
          backgroundColor: '#0f172a', border: '1px solid #f59e0b55', borderRadius: 8,
          padding: '8px 10px', marginBottom: 12,
        }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#f59e0b', letterSpacing: 0.4 }}>
            CONTADO NO VÍDEO
          </div>
          <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 2 }}>{evidencia}</div>
        </div>
      )}

      {/* Cabecalho proprio: o "?" existe para explicar a dimensao, e essa
          funcao nao pode se perder. A regua e' outra coisa, entra abaixo
          e identificada. */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        borderTop: '1px solid #334155', paddingTop: 12, marginBottom: 8,
      }}>
        <span style={{ fontSize: 12, fontWeight: 800, color: '#f59e0b', letterSpacing: 0.3 }}>
          ESCOLHER A NOTA
        </span>
        <span style={{ fontSize: 11, color: '#94a3b8' }}>
          clique na descrição que bate com o que você viu
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {d.niveis.map(n => {
          const ativo = atual === n.nota
          return (
            <button
              key={n.nota}
              type="button"
              onClick={() => onEscolher(n.nota)}
              style={{
                textAlign: 'left',
                display: 'flex',
                gap: 10,
                padding: '9px 10px',
                borderRadius: 8,
                cursor: 'pointer',
                backgroundColor: ativo ? '#f59e0b1a' : '#0f172a',
                border: `1px solid ${ativo ? '#f59e0b' : '#334155'}`,
                transition: 'border-color .12s',
              }}
            >
              <span style={{
                flexShrink: 0, width: 26, height: 26, borderRadius: 6,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 900, fontSize: 14,
                backgroundColor: ativo ? '#f59e0b' : '#1e293b',
                color: ativo ? '#0f172a' : '#94a3b8',
              }}>{n.nota}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{
                  display: 'block', fontSize: 12, fontWeight: 700,
                  color: ativo ? '#f59e0b' : '#e2e8f0',
                }}>{n.rotulo}</span>
                <span style={{ display: 'block', fontSize: 11.5, lineHeight: 1.45, color: '#94a3b8', marginTop: 2 }}>
                  {n.descricao}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {d.avisoIdade && (
        <div style={{
          marginTop: 12, backgroundColor: '#0f172a', border: '1px solid #334155',
          borderRadius: 8, padding: '8px 10px',
        }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.4 }}>
            ATENÇÃO POR IDADE
          </div>
          <div style={{ fontSize: 11.5, lineHeight: 1.45, color: '#cbd5e1', marginTop: 2 }}>
            {d.avisoIdade}
          </div>
        </div>
      )}

      <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 10, lineHeight: 1.45 }}>
        O ½ na ficha serve para o caso de ficar entre dois níveis. Se estiver em dúvida entre 3 e 4,
        3,5 é uma resposta melhor que escolher no chute.
      </div>
    </div>
  )
}
