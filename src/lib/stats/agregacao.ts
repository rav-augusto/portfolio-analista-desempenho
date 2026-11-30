// Fecha as notas do jogo a partir dos lances lidos um a um.
//
// Este arquivo existe por causa de um problema concreto do analista: ele
// via o jogo, nao conseguia converter em nota, e quase toda avaliacao
// saia 3,0 em tudo. A tentacao oposta e' tao ruim quanto — depois de ver
// um gol bonito, dar 4,5 em Finalizacao.
//
// A regra que separa as duas: UMA OCORRENCIA NAO E' FREQUENCIA. Um gol
// de pe nao dominante prova que ele consegue uma vez, nao que ele faz.
// O que vira nota e' quantas vezes a situacao apareceu e o que ele fez
// em cada uma, INCLUINDO as que deram errado.

import { DIMS_20, obterBenchmark, type DimKey, type Grupo, type StatusBench } from './benchmark'
import type { NotaSugerida, TipoLance } from './ia-video'

export type NotaAnalista = { dim: string; nota: number }

export type LanceAgregavel = {
  ordem: number
  decisao?: 'boa' | 'razoavel' | 'ruim' | 'sem_decisao' | null
  /** Nota que o analista deu neste lance. Vence a da IA na mesma dimensao. */
  notas_analista?: NotaAnalista[]
  tipo: TipoLance | 'indefinido'
  resultado: 'positivo' | 'neutro' | 'negativo' | null
  notas: NotaSugerida[]
  sem_base: { dim: string; motivo: string }[]
}

/** Quantas ocorrencias bastam pra chamar de nota em vez de indicio. */
export const MIN_SUFICIENTE = 3

export type Suficiencia = 'suficiente' | 'indicio' | 'sem_dados'

export type ResumoDimensao = {
  dim: DimKey
  label: string
  short: string
  grupo: Grupo
  ocorrencias: number
  positivos: number
  neutros: number
  negativos: number
  /** Media ponderada pela confianca que a IA declarou em cada leitura. */
  nota: number
  min: number
  max: number
  benchmark: number
  diferenca: number
  status: StatusBench
  suficiencia: Suficiencia
  /** Toda ocorrencia veio de lance que deu certo. Amostra enviesada. */
  unilateral: boolean
  semBase: number
  motivosSemBase: string[]
  /** Quantas das ocorrencias vieram de nota sua, nao da IA. */
  doAnalista: number
}

export type Agregado = {
  totalLances: number
  lidos: number
  semLeitura: number
  porTipo: Record<string, number>
  porResultado: { positivo: number; neutro: number; negativo: number; sem: number }
  /** Lances tirados da conta tecnica e por que. */
  foraDaConta: { ordem: number; motivo: string }[]
  dimensoes: ResumoDimensao[]
  alertas: string[]
}

const PESO: Record<string, number> = { alta: 1, media: 0.6, baixa: 0.3 }

const ROTULO_TIPO: Record<string, string> = {
  bola_rolando: 'Bola rolando',
  bola_parada: 'Bola parada',
  penalti: 'Pênalti',
  sem_bola: 'Sem bola',
  indefinido: 'A classificar',
}

/**
 * Pênalti sai da conta técnica.
 *
 * Nao e' preciosismo: 11 metros sem marcacao, sem dominio e sem tempo de
 * decisao nao testa nenhuma das dimensoes que a gente esta' medindo.
 * Somar um gol de penalti junto com um de bola rolando dobra a prova de
 * Finalizacao sem dobrar o que foi provado.
 */
function entraNaContaTecnica(l: LanceAgregavel): { entra: boolean; motivo?: string } {
  if (l.tipo === 'penalti') {
    return { entra: false, motivo: 'pênalti — não testa domínio, 1x1 nem movimentação' }
  }
  if (l.tipo === 'indefinido') {
    return { entra: false, motivo: 'tipo não classificado' }
  }
  return { entra: true }
}

export function agregar(
  lances: LanceAgregavel[],
  posicao: string | null,
  categoria: string
): Agregado {
  const bench = obterBenchmark(posicao, categoria)

  const porTipo: Record<string, number> = {}
  const porResultado = { positivo: 0, neutro: 0, negativo: 0, sem: 0 }
  const foraDaConta: Agregado['foraDaConta'] = []
  const lidos = lances.filter(l => l.notas.length > 0 || l.sem_base.length > 0)

  for (const l of lances) {
    porTipo[l.tipo] = (porTipo[l.tipo] ?? 0) + 1
    if (l.resultado) porResultado[l.resultado]++
    else porResultado.sem++
    const { entra, motivo } = entraNaContaTecnica(l)
    if (!entra && motivo) foraDaConta.push({ ordem: l.ordem, motivo })
  }

  const naConta = lances.filter(l => entraNaContaTecnica(l).entra)

  const dimensoes: ResumoDimensao[] = []
  for (const d of DIMS_20) {
    let somaPeso = 0
    let somaNota = 0
    let min = Infinity
    let max = -Infinity
    let ocorrencias = 0
    let positivos = 0
    let neutros = 0
    let negativos = 0

    let doAnalista = 0

    for (const l of naConta) {
      // A nota do analista naquele lance SUBSTITUI a da IA na mesma
      // dimensao — ele viu o jogo, o modelo viu 30 pixels. Nao e' media
      // das duas: media faria a leitura do modelo puxar a dele.
      const dele = (l.notas_analista ?? []).filter(n => n.dim === d.key && Number.isFinite(Number(n.nota)))
      const fontes = dele.length
        ? dele.map(n => ({ nota: Number(n.nota), peso: 1 }))
        : l.notas
            .filter(n => n.dim === d.key && isFinite(Number(n.nota)))
            .map(n => ({ nota: Number(n.nota), peso: PESO[n.confianca] ?? 0.3 }))
      if (dele.length) doAnalista += dele.length

      for (const { nota, peso } of fontes) {
        somaPeso += peso
        somaNota += nota * peso
        min = Math.min(min, nota)
        max = Math.max(max, nota)
        ocorrencias++
        if (l.resultado === 'positivo') positivos++
        else if (l.resultado === 'negativo') negativos++
        else neutros++
      }
    }

    // sem_base conta o vídeo inteiro, inclusive os lances fora da conta
    // técnica: saber que não deu pra ver é útil mesmo num pênalti.
    const semBaseItens = lances.flatMap(l => l.sem_base.filter(s => s.dim === d.key))

    if (ocorrencias === 0 && semBaseItens.length === 0) continue

    const nota = somaPeso > 0 ? somaNota / somaPeso : 0
    const b = bench[d.key] ?? 0
    const dif = nota - b

    dimensoes.push({
      dim: d.key,
      label: d.label,
      short: d.short,
      grupo: d.grupo,
      ocorrencias,
      positivos,
      neutros,
      negativos,
      nota: Number(nota.toFixed(2)),
      min: isFinite(min) ? min : 0,
      max: isFinite(max) ? max : 0,
      benchmark: b,
      diferenca: Number(dif.toFixed(2)),
      status: dif >= 0.5 ? 'acima' : dif <= -0.5 ? 'abaixo' : 'dentro',
      suficiencia:
        ocorrencias >= MIN_SUFICIENTE ? 'suficiente' : ocorrencias > 0 ? 'indicio' : 'sem_dados',
      // So' faz sentido falar em viés quando ha' o que enviesar: com uma
      // ocorrencia so', "todas positivas" nao diz nada.
      unilateral: ocorrencias >= 2 && negativos === 0,
      doAnalista,
      semBase: semBaseItens.length,
      motivosSemBase: [...new Set(semBaseItens.map(s => s.motivo))].slice(0, 3),
    })
  }

  dimensoes.sort((a, b) => b.ocorrencias - a.ocorrencias || a.label.localeCompare(b.label))

  return {
    totalLances: lances.length,
    lidos: lidos.length,
    semLeitura: lances.length - lidos.length,
    porTipo,
    porResultado,
    foraDaConta,
    dimensoes,
    alertas: montarAlertas(lances, naConta, dimensoes, porResultado),
  }
}

/**
 * Os avisos sao o produto principal desta tela, nao um enfeite.
 *
 * A nota media' qualquer planilha calcula. O que o analista nao consegue
 * ver sozinho e' QUANDO a nota nao deveria ser calculada — e e' nessa
 * hora que o 3,0 em tudo (ou o 4,5 por causa de um gol) aparece.
 */
function montarAlertas(
  todos: LanceAgregavel[],
  naConta: LanceAgregavel[],
  dims: ResumoDimensao[],
  porResultado: Agregado['porResultado']
): string[] {
  const a: string[] = []

  const semLeitura = todos.filter(l => l.notas.length === 0 && l.sem_base.length === 0).length
  if (semLeitura > 0) {
    a.push(`${semLeitura} de ${todos.length} lances ainda não foram lidos. A conta abaixo ignora esses.`)
  }

  const indefinidos = todos.filter(l => l.tipo === 'indefinido').length
  if (indefinidos > 0) {
    a.push(
      `${indefinidos} ${indefinidos === 1 ? 'lance está' : 'lances estão'} sem tipo e ` +
      `${indefinidos === 1 ? 'ficou' : 'ficaram'} fora da conta. Classifique para entrarem.`
    )
  }

  if (naConta.length > 0 && porResultado.negativo === 0) {
    a.push(
      'Nenhum lance está marcado como negativo. Se o vídeo tem os erros dele e nenhum foi marcado, ' +
      'as notas abaixo saem infladas — é o mesmo viés de um vídeo de melhores momentos, só que criado na classificação.'
    )
  }

  const indicios = dims.filter(d => d.suficiencia === 'indicio').length
  if (indicios > 0) {
    a.push(
      `${indicios} ${indicios === 1 ? 'dimensão tem' : 'dimensões têm'} menos de ${MIN_SUFICIENTE} ocorrências. ` +
      'Isso é indício, não frequência — não vira nota ainda.'
    )
  }

  const unilaterais = dims.filter(d => d.unilateral)
  if (unilaterais.length > 0) {
    a.push(
      `Amostra de um lado só em: ${unilaterais.map(d => d.label).join(', ')}. ` +
      'Todas as ocorrências vieram de lances que deram certo — a nota mede o acerto, não a constância.'
    )
  }

  const muitoSemBase = dims.filter(d => d.semBase >= 2 && d.ocorrencias === 0)
  if (muitoSemBase.length > 0) {
    a.push(
      `A câmera não permitiu avaliar ${muitoSemBase.map(d => d.label).join(', ')}. ` +
      'Isso não é nota baixa — é ausência de dado. Preencha pelo que você viu ao vivo ou deixe em branco.'
    )
  }

  return a
}

export type ResumoDecisao = {
  comEscolha: number
  boas: number
  razoaveis: number
  ruins: number
  semEscolha: number
  /** (boas + meia razoavel) / comEscolha. Razoavel conta meio porque o
   *  descritor 3 fala em "algumas boas jogadas, alguns erros" — tratar
   *  razoavel como acerto inteiro empurraria todo mundo para 4. */
  indice: number
  /** Nivel sugerido de Inteligencia (1-5), ou null sem amostra. */
  nivel: number | null
  nota: string
}

/** Abaixo disso nao e' frequencia, e os descritores falam em frequencia. */
export const MIN_DECISOES = 6

/**
 * Converte a contagem de decisoes no nivel do descritor de Inteligencia.
 *
 * Os cortes abaixo sao PROPOSTA minha, nao da regua da CBF: o guia
 * descreve em palavras ("as vezes erra", "na maioria das vezes acerta")
 * e nunca em porcentagem. Traduzi para numero porque sem isso nao da'
 * para contar — mas quem decide se 60% e' "na maioria das vezes" e' o
 * analista, e por isso a tela mostra a contagem crua ao lado do nivel.
 */
export function resumirDecisoes(lances: LanceAgregavel[]): ResumoDecisao {
  const classificados = lances.filter(l => l.decisao)
  const semEscolha = classificados.filter(l => l.decisao === 'sem_decisao').length
  const boas = classificados.filter(l => l.decisao === 'boa').length
  const razoaveis = classificados.filter(l => l.decisao === 'razoavel').length
  const ruins = classificados.filter(l => l.decisao === 'ruim').length
  const comEscolha = boas + razoaveis + ruins

  const indice = comEscolha ? (boas + razoaveis * 0.5) / comEscolha : 0

  let nivel: number | null = null
  let nota: string
  if (comEscolha === 0) {
    nota = 'Nenhuma decisão classificada ainda. Desenhe a escolha nos lances que tinham opção.'
  } else if (comEscolha < MIN_DECISOES) {
    nota = `${comEscolha} ${comEscolha === 1 ? 'decisão classificada' : 'decisões classificadas'} — ` +
      `abaixo de ${MIN_DECISOES} ainda é indício, não frequência.`
  } else {
    nivel = indice < 0.35 ? 2 : indice < 0.55 ? 3 : indice < 0.8 ? 4 : 5
    const frase: Record<number, string> = {
      2: 'decisões ruins frequentes',
      3: 'às vezes erra a leitura',
      4: 'boas decisões na maioria das vezes',
      5: 'quase sempre decide certo',
    }
    nota = `${Math.round(indice * 100)}% de aproveitamento em ${comEscolha} escolhas — ` +
      `cai no descritor ${nivel} de Inteligência: "${frase[nivel]}".`
  }

  return { comEscolha, boas, razoaveis, ruins, semEscolha, indice, nivel, nota }
}

export const rotuloTipo = (t: string) => ROTULO_TIPO[t] ?? t

/** Concorda em numero. Este texto vai parar na ficha do atleta. */
export const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`

/** Linha pronta pro campo de parecer da avaliação do atleta. */
export function resumoEmTexto(ag: Agregado, nomeAtleta: string): string {
  const l: string[] = []
  l.push(
    `${nomeAtleta} — ${ag.totalLances} ${ag.totalLances === 1 ? 'ação' : 'ações'} no vídeo, ` +
    `${ag.lidos} ${ag.lidos === 1 ? 'lida' : 'lidas'}.`
  )

  const tipos = Object.entries(ag.porTipo)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} ${rotuloTipo(t).toLowerCase()}`)
  if (tipos.length) l.push(`Distribuição: ${tipos.join(', ')}.`)

  l.push(
    'Resultado: ' +
    [
      plural(ag.porResultado.positivo, 'positiva', 'positivas'),
      plural(ag.porResultado.neutro, 'neutra', 'neutras'),
      plural(ag.porResultado.negativo, 'negativa', 'negativas'),
    ].join(', ') +
    (ag.porResultado.sem ? `, ${ag.porResultado.sem} sem classificar` : '') + '.'
  )

  const firmes = ag.dimensoes.filter(d => d.suficiencia === 'suficiente')
  if (firmes.length) {
    l.push('')
    l.push('Com amostra suficiente:')
    for (const d of firmes) {
      l.push(
        `- ${d.label}: ${d.nota.toFixed(1)} (esperado ${d.benchmark.toFixed(1)}, ${d.status}) ` +
        `em ${d.ocorrencias} ocorrências${d.unilateral ? ' — todas em lances que deram certo' : ''}.`
      )
    }
  }

  const fracos = ag.dimensoes.filter(d => d.suficiencia === 'indicio')
  if (fracos.length) {
    l.push('')
    l.push(
      'Indício, sem amostra para nota: ' +
      fracos.map(d => `${d.label} (${d.ocorrencias})`).join(', ') + '.'
    )
  }

  if (ag.foraDaConta.length) {
    l.push('')
    l.push('Fora da conta técnica: ' + ag.foraDaConta.map(f => `#${f.ordem} (${f.motivo})`).join('; ') + '.')
  }

  return l.join('\n')
}
