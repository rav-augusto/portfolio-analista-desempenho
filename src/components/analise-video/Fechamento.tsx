'use client'

import { useMemo, useState } from 'react'
import { Card, Badge, Button } from '@/components/app'
import {
  agregar, resumirDecisoes, resumoEmTexto, rotuloTipo, plural, MIN_SUFICIENTE,
  type LanceAgregavel,
} from '@/lib/stats/agregacao'
import { AlertTriangle, Copy, Check, Scale } from 'lucide-react'

export function Fechamento({
  lances, posicao, categoria, nomeAtleta,
}: {
  lances: LanceAgregavel[]
  posicao: string | null
  categoria: string
  nomeAtleta: string
}) {
  const [copiado, setCopiado] = useState(false)
  const ag = useMemo(() => agregar(lances, posicao, categoria), [lances, posicao, categoria])
  const dec = useMemo(() => resumirDecisoes(lances), [lances])

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(resumoEmTexto(ag, nomeAtleta))
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      setCopiado(false)
    }
  }

  const firmes = ag.dimensoes.filter(d => d.suficiencia === 'suficiente')
  const indicios = ag.dimensoes.filter(d => d.suficiencia === 'indicio')
  const soSemBase = ag.dimensoes.filter(d => d.ocorrencias === 0 && d.semBase > 0)

  return (
    <Card className="p-3 sm:p-4 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold flex items-center gap-2">
            <Scale className="w-4 h-4" /> Fechamento do jogo
          </h3>
          <p className="text-xs text-faint mt-0.5">
            {ag.totalLances} ações · {ag.lidos} lidas
            {ag.semLeitura > 0 && ` · ${ag.semLeitura} sem leitura`}
          </p>
        </div>
        <Button variant="ghost" onClick={copiar} disabled={ag.lidos === 0}>
          {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copiado ? 'Copiado' : 'Copiar parecer'}
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {Object.entries(ag.porTipo)
          .filter(([, n]) => n > 0)
          .map(([t, n]) => <Badge key={t}>{n} {rotuloTipo(t).toLowerCase()}</Badge>)}
        <Badge variant="positive">{plural(ag.porResultado.positivo, 'positiva', 'positivas')}</Badge>
        <Badge>{plural(ag.porResultado.neutro, 'neutra', 'neutras')}</Badge>
        <Badge variant="negative">{plural(ag.porResultado.negativo, 'negativa', 'negativas')}</Badge>
        {ag.porResultado.sem > 0 && <Badge variant="caution">{ag.porResultado.sem} sem classificar</Badge>}
      </div>

      {ag.alertas.length > 0 && (
        <div className="rounded-lg border border-caution/40 bg-caution/10 p-3 space-y-2">
          {ag.alertas.map((a, i) => (
            <p key={i} className="text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-caution" />
              <span>{a}</span>
            </p>
          ))}
        </div>
      )}

      <div>
        <h4 className="text-sm font-semibold mb-1.5">Decisão</h4>
        <div className="flex flex-wrap gap-1.5 mb-2">
          <Badge variant="positive">{dec.boas} boas</Badge>
          <Badge variant="caution">{dec.razoaveis} razoáveis</Badge>
          <Badge variant="negative">{dec.ruins} ruins</Badge>
          {dec.semEscolha > 0 && <Badge>{dec.semEscolha} sem escolha a fazer</Badge>}
          {dec.nivel && <Badge variant="brand">Inteligência ≈ {dec.nivel}</Badge>}
        </div>
        <p className="text-sm text-muted">{dec.nota}</p>
        {dec.nivel !== null && (
          <p className="text-xs text-faint mt-1.5">
            O corte entre os níveis é proposta minha, não da régua da CBF — o guia descreve em palavras
            (&quot;às vezes erra&quot;, &quot;na maioria acerta&quot;) e nunca em porcentagem. Olhe a contagem crua
            acima e decida se concorda.
          </p>
        )}
      </div>

      {ag.lidos === 0 ? (
        <p className="text-sm text-muted">
          Nenhum lance lido ainda. Leia os lances um a um e o fechamento se monta sozinho aqui.
        </p>
      ) : (
        <>
          <Secao
            titulo={`Com amostra suficiente (${MIN_SUFICIENTE}+ ocorrências)`}
            vazio="Nenhuma dimensão chegou a três ocorrências ainda."
            dims={firmes}
          />
          <Secao
            titulo="Indício — ainda não vira nota"
            vazio={null}
            dims={indicios}
            nota="Uma ou duas ocorrências mostram que ele consegue, não com que frequência. Precisa de mais lances, incluindo os que deram errado."
          />

          {soSemBase.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold mb-1.5">Sem base na imagem</h4>
              <ul className="text-sm text-muted space-y-1">
                {soSemBase.map(d => (
                  <li key={d.dim}>
                    • <strong>{d.label}</strong> — {d.semBase}x sem base
                    {d.motivosSemBase.length > 0 && <span className="text-faint"> ({d.motivosSemBase[0]})</span>}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-faint mt-1.5">
                Campo vazio por falta de imagem não é nota baixa. Preencha pelo que você viu ao vivo, ou deixe em branco.
              </p>
            </div>
          )}

          {ag.foraDaConta.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold mb-1.5">Fora da conta técnica</h4>
              <ul className="text-sm text-muted space-y-1">
                {ag.foraDaConta.map(f => (
                  <li key={f.ordem}>• Lance #{f.ordem} — {f.motivo}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function Secao({
  titulo, dims, vazio, nota,
}: {
  titulo: string
  dims: ReturnType<typeof agregar>['dimensoes']
  vazio: string | null
  nota?: string
}) {
  if (dims.length === 0) {
    return vazio ? (
      <div>
        <h4 className="text-sm font-semibold mb-1.5">{titulo}</h4>
        <p className="text-sm text-muted">{vazio}</p>
      </div>
    ) : null
  }

  return (
    <div>
      <h4 className="text-sm font-semibold mb-2">{titulo}</h4>
      <div className="space-y-2">
        {dims.map(d => (
          <div key={d.dim} className="rounded-lg bg-surface-2 p-2.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-medium text-sm">{d.label}</span>
              <span className="text-lg font-semibold tabular-nums">{d.nota.toFixed(1)}</span>
              <span className="text-xs text-faint tabular-nums">
                esperado {d.benchmark.toFixed(1)}
              </span>
              <Badge
                variant={d.status === 'acima' ? 'positive' : d.status === 'abaixo' ? 'negative' : 'neutral'}
                size="sm"
              >
                {d.status}
              </Badge>
              {d.unilateral && <Badge variant="caution" size="sm">só acertos</Badge>}
            </div>
            <p className="text-xs text-muted mt-1 tabular-nums">
              {d.ocorrencias} {d.ocorrencias === 1 ? 'ocorrência' : 'ocorrências'}
              {d.min !== d.max && ` · notas de ${d.min.toFixed(1)} a ${d.max.toFixed(1)}`}
              {' · '}
              {d.positivos}+ / {d.neutros}= / {d.negativos}−
              {d.semBase > 0 && ` · ${d.semBase}x sem base`}
            </p>
          </div>
        ))}
      </div>
      {nota && <p className="text-xs text-faint mt-2">{nota}</p>}
    </div>
  )
}
