// Leva a contagem da analise de video para dentro da ficha de avaliacao.
//
// Sem isso o analista tem os dois lados separados: conta as decisoes numa
// tela e da' a nota noutra, de memoria. A regua da CBF fala em frequencia
// ("as vezes erra", "na maioria das vezes acerta") — a contagem precisa
// estar na frente dele no momento de escolher, ou nao serve de nada.

import type { SupabaseClient } from '@supabase/supabase-js'
import { agregar, resumirDecisoes, type LanceAgregavel } from './agregacao'

export type EvidenciaVideo = {
  analiseId: string
  titulo: string
  dataJogo: string | null
  totalLances: number
  /** Texto curto por chave de dimensao, pronto para exibir. */
  porDimensao: Record<string, string>
}

const n1 = (v: number) => v.toFixed(1).replace('.', ',')

/**
 * Procura a analise de video do MESMO atleta na MESMA data.
 *
 * Nao cai para "a mais recente" de proposito: mostrar a contagem de outro
 * jogo ao lado da nota deste seria pior que nao mostrar nada, e o
 * analista nao teria como perceber. Quando nao acha, devolve null e a
 * ficha diz que nao achou.
 */
export async function buscarEvidenciaVideo(
  supabase: SupabaseClient,
  atletaId: string,
  data: string
): Promise<EvidenciaVideo | null> {
  if (!atletaId || !data) return null

  const { data: analises } = await supabase
    .from('analises_video')
    .select('id, titulo, data_jogo, categoria, posicao')
    .eq('atleta_id', atletaId)
    .eq('data_jogo', data)
    .order('created_at', { ascending: false })
    .limit(1)

  const a = analises?.[0]
  if (!a) return null

  const { data: lances } = await supabase
    .from('lances_video')
    .select('ordem, tipo, resultado, notas_sugeridas, sem_base, decisao')
    .eq('analise_id', a.id)
    .order('ordem')

  const lista = (lances ?? []) as unknown as LanceAgregavel[]
  if (lista.length === 0) return null

  const ag = agregar(lista, a.posicao ?? null, a.categoria ?? 'U17')
  const dec = resumirDecisoes(lista)
  const porDimensao: Record<string, string> = {}

  for (const d of ag.dimensoes) {
    const partes: string[] = []
    if (d.ocorrencias > 0) {
      partes.push(
        `${d.ocorrencias} ${d.ocorrencias === 1 ? 'ocorrência' : 'ocorrências'} na leitura do vídeo, ` +
        `média ${n1(d.nota)}` + (d.min !== d.max ? ` (de ${n1(d.min)} a ${n1(d.max)})` : '')
      )
      partes.push(`${d.positivos} em lance positivo, ${d.negativos} em negativo`)
      if (d.unilateral) partes.push('todas em lances que deram certo — amostra de um lado só')
      if (d.suficiencia === 'indicio') partes.push('ainda é indício, não frequência')
    }
    if (d.semBase > 0) {
      partes.push(`${d.semBase}x a câmera não permitiu avaliar`)
    }
    if (partes.length) porDimensao[d.dim] = partes.join(' · ')
  }

  // Inteligencia e' a dimensao que a contagem de decisao mede de frente,
  // entao ela ganha a frase da decisao na primeira linha.
  if (dec.comEscolha > 0) {
    const linha =
      `${dec.boas} boas, ${dec.razoaveis} razoáveis, ${dec.ruins} ruins em ` +
      `${dec.comEscolha} escolhas (${Math.round(dec.indice * 100)}%)` +
      (dec.semEscolha ? ` · ${dec.semEscolha} sem escolha a fazer` : '') +
      (dec.nivel === null ? ' · abaixo da amostra mínima, ainda é indício' : '')
    porDimensao.inteligencia = porDimensao.inteligencia
      ? `${linha} · ${porDimensao.inteligencia}`
      : linha
  }

  return {
    analiseId: a.id,
    titulo: a.titulo,
    dataJogo: a.data_jogo,
    totalLances: lista.length,
    porDimensao,
  }
}
