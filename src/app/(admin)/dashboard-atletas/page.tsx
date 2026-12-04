'use client'

import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Users, TrendingUp, Scale, Ruler, Star, BarChart3, Trophy, Search, Clock, FileDown, Target, Sparkles, Share2, Check, Copy, FileText } from 'lucide-react'
import Link from 'next/link'
import {
  calcularEstatisticasJogo,
  calcularSerieAcumulada,
  calcularMediasPorPosicao,
  calcularComparativoPosicao,
  projetarTemporada,
  explicarMedias,
  explicarInsights,
  type AvaliacaoComPosicao,
} from '@/lib/stats/desempenho'
import {
  resumoFisico,
  serieFisica,
  serieIMC,
  interpretarMaturacao,
  idadeCronologicaEm,
  METRICAS_FISICAS,
  type AvaliacaoFisica,
} from '@/lib/stats/desenvolvimento'
import { calcularIDA, calcularIDP, classificarIndice } from '@/lib/stats/indices'
import { calcularEficiencia, explicarEficiencia, calcularContextoProducao } from '@/lib/stats/eventos'
import { IndiceCard } from '@/components/app/IndiceCard'
import { InfoTip } from '@/components/app/InfoTip'
import { abrirDossieParaImpressao, gerarDossieHTML, type DossieParams } from '@/lib/stats/dossie'
import {
  abrirBoletimParaImpressao, gerarBoletimHTML, type BoletimParams,
  abrirBoletimRapidoParaImpressao, gerarBoletimRapidoHTML,
  type BoletimRapidoParams, type PontoAvaliacaoRapida,
} from '@/lib/stats/boletim'
import { DIMS_20 } from '@/lib/stats/benchmark'
import type { PontoAvaliacao } from '@/lib/stats/curva'
import { FAIXAS, faixaPorIdade, idadeAnosEm } from '@/lib/stats/faixas'
import { gerarAnaliseGratis, type DadosAnaliseIA } from '@/lib/stats/ia'
import { percentilDe, classificarPercentil, corPercentil, type MetricaPercentil } from '@/lib/stats/percentis'
import { calcularAderenciaPosicao, type DimKey } from '@/lib/stats/perfilPosicao'
import { compararComBenchmark } from '@/lib/stats/benchmark'
import { gerarAlertas } from '@/lib/stats/alertas'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  RadialLinearScale,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js'
import { Radar, Line, Bar, Doughnut } from 'react-chartjs-2'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  RadialLinearScale,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
)

type Atleta = {
  id: string
  nome: string
  foto_url: string | null
  posicao: string | null
  altura: number | null
  peso: number | null
  data_nascimento: string | null
  clubes: { nome: string } | { nome: string }[] | null
}

const getClubeName = (clubes: { nome: string } | { nome: string }[] | null | undefined): string => {
  if (!clubes) return ''
  if (Array.isArray(clubes)) return clubes[0]?.nome || ''
  return clubes.nome || ''
}

type Avaliacao = {
  id: string
  atleta_id: string
  data_avaliacao: string
  minutos_jogados: number | null
  gols: number | null
  assistencias: number | null
  // Detalhes Gols
  gols_pe_direito: number | null
  gols_pe_esquerdo: number | null
  gols_cabeca: number | null
  gols_dentro_area: number | null
  gols_fora_area: number | null
  gols_jogada: number | null
  gols_penalti: number | null
  gols_falta: number | null
  gols_contra_ataque: number | null
  // Detalhes Assistencias
  assist_passe: number | null
  assist_cruzamento: number | null
  assist_lancamento: number | null
  assist_bola_parada: number | null
  // CBF
  forca: number | null
  velocidade: number | null
  tecnica: number | null
  dinamica: number | null
  inteligencia: number | null
  um_contra_um: number | null
  atitude: number | null
  potencial: number | null
  // OFE
  penetracao: number | null
  cobertura_ofensiva: number | null
  espaco_com_bola: number | null
  espaco_sem_bola: number | null
  mobilidade: number | null
  unidade_ofensiva: number | null
  // DEF
  contencao: number | null
  cobertura_defensiva: number | null
  equilibrio_recuperacao: number | null
  equilibrio_defensivo: number | null
  concentracao_def: number | null
  unidade_defensiva: number | null
  // Outros
  pontos_fortes: string | null
  pontos_desenvolver: string | null
  observacoes: string | null
  // Avaliacao fisica / maturacao (006_avaliacao_fisica.sql)
  altura_avaliacao: number | null
  peso_avaliacao: number | null
  envergadura: number | null
  velocidade_10m: number | null
  velocidade_30m: number | null
  salto_vertical: number | null
  agilidade_teste: number | null
  yoyo_distancia: number | null
  sentar_alcancar: number | null
  idade_biologica: number | null
  estagio_phv: string | null
  // Eventos por jogo (007/010) + contexto (009)
  finalizacoes_no_alvo: number | null
  finalizacoes_fora: number | null
  finalizacoes_bloqueadas: number | null
  passes_certos: number | null
  passes_errados: number | null
  passes_decisivos: number | null
  duelos_ganhos: number | null
  duelos_perdidos: number | null
  desarmes: number | null
  interceptacoes: number | null
  perdas_posse: number | null
  dribles_tentados: number | null
  dribles_certos: number | null
  bolas_recuperadas: number | null
  toques_area: number | null
  nivel_adversario: string | null
  importancia_jogo: string | null
  situacao_jogo: string | null
  gols_decisivos: number | null
  assistencias_decisivas: number | null
}

// Dimensoes CBF
const dimensoesCBF = [
  { key: 'forca', label: 'Força', shortLabel: 'FOR', color: '#ef4444' },
  { key: 'velocidade', label: 'Velocidade', shortLabel: 'VEL', color: '#f97316' },
  { key: 'tecnica', label: 'Técnica', shortLabel: 'TEC', color: '#eab308' },
  { key: 'dinamica', label: 'Dinâmica', shortLabel: 'DIN', color: '#22c55e' },
  { key: 'inteligencia', label: 'Inteligência', shortLabel: 'INT', color: '#06b6d4' },
  { key: 'um_contra_um', label: '1 contra 1', shortLabel: '1x1', color: '#3b82f6' },
  { key: 'atitude', label: 'Atitude', shortLabel: 'ATI', color: '#8b5cf6' },
  { key: 'potencial', label: 'Potencial', shortLabel: 'POT', color: '#ec4899' }
]

// Dimensoes Ofensivas
const dimensoesOFE = [
  { key: 'penetracao', label: 'Penetração', shortLabel: 'PEN', color: '#10b981' },
  { key: 'cobertura_ofensiva', label: 'Cob. Ofensiva', shortLabel: 'COB', color: '#14b8a6' },
  { key: 'espaco_com_bola', label: 'Espaço c/ Bola', shortLabel: 'ECB', color: '#06b6d4' },
  { key: 'espaco_sem_bola', label: 'Espaço s/ Bola', shortLabel: 'ESB', color: '#0ea5e9' },
  { key: 'mobilidade', label: 'Mobilidade', shortLabel: 'MOB', color: '#3b82f6' },
  { key: 'unidade_ofensiva', label: 'Unid. Ofensiva', shortLabel: 'UNI', color: '#6366f1' }
]

// Dimensoes Defensivas
const dimensoesDEF = [
  { key: 'contencao', label: 'Contenção', shortLabel: 'CON', color: '#dc2626' },
  { key: 'cobertura_defensiva', label: 'Cob. Defensiva', shortLabel: 'CBD', color: '#ea580c' },
  { key: 'equilibrio_recuperacao', label: 'Equil. Recup.', shortLabel: 'EQR', color: '#d97706' },
  { key: 'equilibrio_defensivo', label: 'Equil. Def.', shortLabel: 'EQD', color: '#ca8a04' },
  { key: 'concentracao_def', label: 'Concentração', shortLabel: 'CNC', color: '#65a30d' },
  { key: 'unidade_defensiva', label: 'Unid. Defensiva', shortLabel: 'UND', color: '#16a34a' }
]

// Todas as dimensoes
const todasDimensoes = [...dimensoesCBF, ...dimensoesOFE, ...dimensoesDEF]

// Estilos de linha para diferenciar linhas sobrepostas
const lineStyles = [
  { borderDash: [], pointStyle: 'circle' as const },
  { borderDash: [5, 5], pointStyle: 'rect' as const },
  { borderDash: [2, 2], pointStyle: 'triangle' as const },
  { borderDash: [10, 5], pointStyle: 'rectRot' as const },
  { borderDash: [], pointStyle: 'cross' as const },
  { borderDash: [5, 5], pointStyle: 'star' as const },
  { borderDash: [2, 2], pointStyle: 'crossRot' as const },
  { borderDash: [10, 5], pointStyle: 'dash' as const },
]

export default function DashboardAtletasPage() {
  const [atletas, setAtletas] = useState<Atleta[]>([])
  const [atletaSelecionado, setAtletaSelecionado] = useState<string>('')
  const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingAvaliacoes, setLoadingAvaliacoes] = useState(false)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'geral' | 'cbf' | 'ofe' | 'def'>('geral')
  const [avaliacaoIndex, setAvaliacaoIndex] = useState<number>(-1) // -1 = última
  const [modeloComparativo, setModeloComparativo] = useState<1 | 2 | 3 | 4>(1)
  const [dimensoesVisiveis, setDimensoesVisiveis] = useState<string[]>(dimensoesCBF.map(d => d.key)) // Começa com CBF
  const [avaliacoesPosicao, setAvaliacoesPosicao] = useState<AvaliacaoComPosicao[]>([]) // agregado p/ comparativo por posição
  const [perfisRaw, setPerfisRaw] = useState<{ atleta_id: string; posicao: string | null; vals: Record<string, number> }[]>([]) // perfis (20 dims) p/ percentis
  const [avaliacoesFisicas, setAvaliacoesFisicas] = useState<AvaliacaoFisica[]>([]) // avaliacoes fisicas separadas
  const [analiseIA, setAnaliseIA] = useState<string>('')
  const [loadingIA, setLoadingIA] = useState(false)
  const [erroIA, setErroIA] = useState<string>('')
  const supabase = createClient()

  // Dimensoes ativas baseadas na tab
  const dimensoesAtivas = activeTab === 'geral' ? todasDimensoes : activeTab === 'cbf' ? dimensoesCBF : activeTab === 'ofe' ? dimensoesOFE : dimensoesDEF

  // Carregar atletas
  useEffect(() => {
    const loadAtletas = async () => {
      const { data } = await supabase
        .from('atletas')
        .select('id, nome, foto_url, posicao, altura, peso, data_nascimento, clubes(nome)')
        .order('nome')

      if (data) setAtletas(data)
      setLoading(false)
    }
    loadAtletas()
  }, [supabase])

  // Carregar agregado (todas avaliações + posição) para comparativo por posição
  useEffect(() => {
    const loadAgregado = async () => {
      const dimCols = todasDimensoes.map((d) => d.key).join(', ')
      const { data } = await supabase
        .from('avaliacoes_atleta')
        .select(`atleta_id, minutos_jogados, gols, assistencias, ${dimCols}, atletas(posicao)`)

      const rows = data as unknown as Array<{
        atleta_id: string
        minutos_jogados: number | null
        gols: number | null
        assistencias: number | null
        atletas: { posicao: string | null } | { posicao: string | null }[] | null
        [k: string]: unknown
      }> | null

      if (rows) {
        const linhas: AvaliacaoComPosicao[] = []
        const perfis: { atleta_id: string; posicao: string | null; vals: Record<string, number> }[] = []
        rows.forEach((row) => {
          const atletasRel = row.atletas as { posicao: string | null } | { posicao: string | null }[] | null
          const posicao = Array.isArray(atletasRel) ? atletasRel[0]?.posicao ?? null : atletasRel?.posicao ?? null
          linhas.push({
            atleta_id: row.atleta_id,
            minutos_jogados: row.minutos_jogados,
            gols: row.gols,
            assistencias: row.assistencias,
            posicao,
          })
          const vals: Record<string, number> = {}
          todasDimensoes.forEach((d) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const v = Number((row as any)[d.key])
            if (!Number.isNaN(v) && v > 0) vals[d.key] = v
          })
          perfis.push({ atleta_id: row.atleta_id, posicao, vals })
        })
        setAvaliacoesPosicao(linhas)
        setPerfisRaw(perfis)
      }
    }
    loadAgregado()
  }, [supabase])

  // Função para carregar avaliações
  const ultimaCargaRef = useRef(0)
  const loadAvaliacoes = useCallback(async () => {
    if (!atletaSelecionado) {
      setAvaliacoes([])
      return
    }
    setLoadingAvaliacoes(true)
    const { data } = await supabase
      .from('avaliacoes_atleta')
      .select('*')
      .eq('atleta_id', atletaSelecionado)
      .order('data_avaliacao', { ascending: true })

    if (data) setAvaliacoes(data)
    ultimaCargaRef.current = Date.now()
    setLoadingAvaliacoes(false)
  }, [atletaSelecionado, supabase])

  // Carregar avaliações do atleta selecionado
  useEffect(() => {
    loadAvaliacoes()
  }, [loadAvaliacoes])

  // Carregar avaliações FÍSICAS (tabela separada) do atleta selecionado
  useEffect(() => {
    const loadFisicas = async () => {
      if (!atletaSelecionado) {
        setAvaliacoesFisicas([])
        return
      }
      const { data } = await supabase
        .from('avaliacoes_fisicas')
        .select('*')
        .eq('atleta_id', atletaSelecionado)
        .order('data_avaliacao', { ascending: true })
      setAvaliacoesFisicas((data as AvaliacaoFisica[]) ?? [])
    }
    loadFisicas()
  }, [atletaSelecionado, supabase])

  // Carregar avaliacoes RAPIDAS (modulo Escolinha, tabela separada com JSONB).
  // Usado pra decidir se o boletim do pai sai na versao CBF ou na versao rapida por faixa.
  const [avaliacoesRapidas, setAvaliacoesRapidas] = useState<{ data_avaliacao: string; faixa: string; notas: Record<string, number> }[]>([])
  useEffect(() => {
    const loadRapidas = async () => {
      if (!atletaSelecionado) { setAvaliacoesRapidas([]); return }
      const { data } = await supabase
        .from('avaliacoes_rapidas')
        .select('data_avaliacao, faixa, notas')
        .eq('atleta_id', atletaSelecionado)
        .order('data_avaliacao', { ascending: true })
      setAvaliacoesRapidas((data as { data_avaliacao: string; faixa: string; notas: Record<string, number> }[]) ?? [])
    }
    loadRapidas()
  }, [atletaSelecionado, supabase])

  // Recarregar dados quando a página recebe foco (após editar)
  useEffect(() => {
    const handleFocus = () => {
      // Só recarrega se os dados estiverem "velhos" (>60s) — evita refresh a cada troca de aba.
      if (atletaSelecionado && Date.now() - ultimaCargaRef.current > 60000) {
        loadAvaliacoes()
      }
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [atletaSelecionado, loadAvaliacoes])

  // Atleta atual
  const atletaAtual = useMemo(() => {
    return atletas.find(a => a.id === atletaSelecionado)
  }, [atletas, atletaSelecionado])

  // Avaliacao selecionada (última por padrão)
  const avaliacaoSelecionada = useMemo(() => {
    if (avaliacoes.length === 0) return null
    if (avaliacaoIndex === -1 || avaliacaoIndex >= avaliacoes.length) {
      return avaliacoes[avaliacoes.length - 1]
    }
    return avaliacoes[avaliacaoIndex]
  }, [avaliacoes, avaliacaoIndex])

  // Reset index quando muda de atleta
  useEffect(() => {
    setAvaliacaoIndex(-1)
  }, [atletaSelecionado])

  // Media geral do atleta (todas as dimensoes preenchidas)
  const mediaGeral = useMemo(() => {
    if (!avaliacaoSelecionada) return 0
    const valores = todasDimensoes
      .map(d => avaliacaoSelecionada[d.key as keyof Avaliacao] as number || 0)
      .filter(v => v > 0)
    if (valores.length === 0) return 0
    return valores.reduce((a, b) => a + b, 0) / valores.length
  }, [avaliacaoSelecionada])

  // Total de minutos jogados
  const minutosData = useMemo(() => {
    const avaliacoesComMinutos = avaliacoes.filter(a => a.minutos_jogados && a.minutos_jogados > 0)
    const total = avaliacoesComMinutos.reduce((acc, a) => acc + (a.minutos_jogados || 0), 0)
    return { total, jogos: avaliacoesComMinutos.length, avaliacoes: avaliacoesComMinutos }
  }, [avaliacoes])

  // Estatísticas de jogo consolidadas (lib compartilhada admin/portal)
  const statsJogo = useMemo(() => calcularEstatisticasJogo(avaliacoes), [avaliacoes])
  const golsAssistencias = statsJogo // { gols, assistencias, participacoes, ... }
  const mediasJogo = statsJogo.medias
  const insightsOfensivos = statsJogo.insights
  const mediasExplicadas = useMemo(() => explicarMedias(statsJogo), [statsJogo])
  const insightsExplicados = useMemo(() => explicarInsights(statsJogo), [statsJogo])
  const eficiencia = useMemo(() => calcularEficiencia(avaliacoes), [avaliacoes])
  const eficienciaExplicada = useMemo(() => explicarEficiencia(eficiencia), [eficiencia])
  const contextoProd = useMemo(() => calcularContextoProducao(avaliacoes), [avaliacoes])

  // Projeção de temporada (seletor de nº de jogos)
  const [nJogosProjecao, setNJogosProjecao] = useState<number>(30)
  const projecao = useMemo(() => projetarTemporada(statsJogo, nJogosProjecao), [statsJogo, nJogosProjecao])

  // Agregado de todas as avaliações (com posição) p/ comparativo por posição
  const mediasPorPosicao = useMemo(() => calcularMediasPorPosicao(avaliacoesPosicao), [avaliacoesPosicao])
  const comparativoPosicao = useMemo(
    () => calcularComparativoPosicao(statsJogo, atletaAtual?.posicao ?? null, mediasPorPosicao),
    [statsJogo, atletaAtual, mediasPorPosicao]
  )

  // ---- Percentis por dimensão vs pares de MESMA posição ----
  // População: media de cada dimensão por atleta, agrupada por posição.
  // Perfil médio (por dimensão) de cada atleta, agrupado por posição — mantém o id
  // para poder EXCLUIR o próprio atleta ao calcular o percentil dele (sem autoviés).
  const perfisPorPosicao = useMemo(() => {
    const porAtleta = new Map<string, { posicao: string | null; sums: Record<string, { s: number; c: number }> }>()
    for (const row of perfisRaw) {
      let e = porAtleta.get(row.atleta_id)
      if (!e) { e = { posicao: row.posicao, sums: {} }; porAtleta.set(row.atleta_id, e) }
      for (const k in row.vals) {
        const cur = e.sums[k] || { s: 0, c: 0 }
        cur.s += row.vals[k]; cur.c++
        e.sums[k] = cur
      }
    }
    const pop: Record<string, { id: string; vals: Record<string, number> }[]> = {}
    for (const [id, e] of porAtleta) {
      const pos = e.posicao || 'Sem posição'
      const vals: Record<string, number> = {}
      for (const k in e.sums) vals[k] = e.sums[k].s / e.sums[k].c
      ;(pop[pos] = pop[pos] || []).push({ id, vals })
    }
    return pop
  }, [perfisRaw])

  const percentis = useMemo<MetricaPercentil[]>(() => {
    if (!atletaAtual || avaliacoes.length === 0) return []
    const pos = atletaAtual.posicao || 'Sem posição'
    const outros = (perfisPorPosicao[pos] || []).filter((p) => p.id !== atletaAtual.id)
    const out: MetricaPercentil[] = []
    for (const d of todasDimensoes) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const subjVals = avaliacoes.map((a) => Number((a as any)[d.key])).filter((v) => !Number.isNaN(v) && v > 0)
      if (!subjVals.length) continue
      const subjAvg = subjVals.reduce((a, b) => a + b, 0) / subjVals.length
      const popAll = outros.map((p) => p.vals[d.key]).filter((v) => v != null && v > 0)
      if (popAll.length < 2) continue // precisa de pares suficientes (fora o próprio atleta)
      out.push({ chave: d.key, label: d.label, valor: subjAvg, percentil: percentilDe(subjAvg, popAll), n: popAll.length })
    }
    return out.sort((a, b) => b.percentil - a.percentil)
  }, [atletaAtual, avaliacoes, perfisPorPosicao])

  // Aderência ao perfil da posição (nota ponderada)
  const aderenciaPosicao = useMemo(() => {
    if (!avaliacaoSelecionada) return null
    const vals: Partial<Record<DimKey, number>> = {}
    todasDimensoes.forEach((d) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const v = Number((avaliacaoSelecionada as any)[d.key])
      if (!Number.isNaN(v)) vals[d.key as DimKey] = v
    })
    return calcularAderenciaPosicao(vals, atletaAtual?.posicao ?? null)
  }, [avaliacaoSelecionada, atletaAtual])

  // Nível técnico vs esperado para a idade (categoria) e posição
  const comparacaoBenchmark = useMemo(() => {
    if (!avaliacaoSelecionada || !atletaAtual) return null
    const vals: Partial<Record<DimKey, number>> = {}
    todasDimensoes.forEach((d) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const v = Number((avaliacaoSelecionada as any)[d.key])
      if (!Number.isNaN(v)) vals[d.key as DimKey] = v
    })
    return compararComBenchmark(vals, atletaAtual.posicao ?? null, atletaAtual.data_nascimento ?? null)
  }, [avaliacaoSelecionada, atletaAtual])

  // Alertas automáticos (pontos de atenção)
  // ---- Desenvolvimento (físico + maturação) — lê da tabela avaliacoes_fisicas ----
  const perfilMaturacao = useMemo(() => {
    const ordenadas = [...avaliacoesFisicas].sort((a, b) => new Date(b.data_avaliacao).getTime() - new Date(a.data_avaliacao).getTime())
    const ref = ordenadas[0] ?? null
    const idadeCron = ref ? idadeCronologicaEm(atletaAtual?.data_nascimento ?? null, ref.data_avaliacao) : null
    return interpretarMaturacao(ref?.idade_biologica ?? null, idadeCron, ref?.estagio_phv ?? null)
  }, [avaliacoesFisicas, atletaAtual])

  const resumoFisicoData = useMemo(() => resumoFisico(avaliacoesFisicas), [avaliacoesFisicas])
  const imcSerie = useMemo(() => serieIMC(avaliacoesFisicas), [avaliacoesFisicas])

  // Alertas automáticos (pontos de atenção) — depende de benchmark/físico/maturação
  const alertas = useMemo(() => {
    if (!atletaAtual) return []
    const ultima = avaliacoes.length ? avaliacoes[avaliacoes.length - 1].data_avaliacao : null
    const dias = ultima ? Math.floor((Date.now() - new Date(ultima).getTime()) / 86400000) : null
    return gerarAlertas({
      diasDesdeUltima: dias,
      benchmark: comparacaoBenchmark?.disponivel ? { acima: comparacaoBenchmark.acima, dentro: comparacaoBenchmark.dentro, abaixo: comparacaoBenchmark.abaixo, diferencaMedia: comparacaoBenchmark.diferencaMedia } : null,
      fisico: resumoFisicoData.map(r => ({ label: r.label, melhorou: r.melhorou })),
      maturacao: perfilMaturacao?.classificacao ?? null,
    })
  }, [atletaAtual, avaliacoes, comparacaoBenchmark, resumoFisicoData, perfilMaturacao])

  // Evolução da média do atleta vs o nível esperado (está encurtando a distância?)
  const evoVsEsperado = useMemo(() => {
    if (avaliacoes.length < 2 || !comparacaoBenchmark?.disponivel) return null
    const labels = avaliacoes.map(a => new Date(a.data_avaliacao + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }))
    const mediaAtleta = avaliacoes.map(a => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const vals = todasDimensoes.map(d => Number((a as any)[d.key]) || 0).filter(v => v > 0)
      return vals.length ? Number((vals.reduce((x, y) => x + y, 0) / vals.length).toFixed(2)) : 0
    })
    return {
      labels,
      datasets: [
        { label: 'Atleta', data: mediaAtleta, borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,.12)', fill: true, tension: 0.3, pointRadius: 4, pointBackgroundColor: '#06b6d4', pointBorderColor: '#1e293b' },
        { label: 'Esperado p/ idade', data: avaliacoes.map(() => Number(comparacaoBenchmark.mediaBenchmark.toFixed(2))), borderColor: '#94a3b8', borderDash: [6, 4], pointRadius: 0, fill: false, tension: 0 },
      ],
    }
  }, [avaliacoes, comparacaoBenchmark])
  const metricasFisicasDisponiveis = useMemo(
    () => METRICAS_FISICAS.filter(m => serieFisica(avaliacoesFisicas, m.key).valores.length > 0),
    [avaliacoesFisicas]
  )
  const [metricaFisicaSel, setMetricaFisicaSel] = useState<string>('velocidade_30m')
  const graficoFisico = useMemo(() => {
    const metrica = METRICAS_FISICAS.find(m => (m.key as string) === metricaFisicaSel) ?? metricasFisicasDisponiveis[0]
    if (!metrica) return null
    const serie = serieFisica(avaliacoesFisicas, metrica.key)
    if (serie.valores.length === 0) return null
    return {
      metrica,
      data: {
        labels: serie.labels,
        datasets: [{
          label: `${metrica.label} (${metrica.unidade})`,
          data: serie.valores,
          borderColor: '#06b6d4',
          backgroundColor: 'rgba(6, 182, 212, 0.15)',
          tension: 0.3,
          fill: true,
          borderWidth: 3,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#06b6d4',
          pointBorderColor: '#1e293b',
          pointBorderWidth: 2,
        }],
      },
    }
  }, [avaliacoesFisicas, metricaFisicaSel, metricasFisicasDisponiveis])

  const temDesenvolvimento =
    mediaGeral > 0 ||
    resumoFisicoData.length > 0 ||
    imcSerie.valores.length > 0 ||
    (perfilMaturacao != null && perfilMaturacao.classificacao !== 'sem_dados')

  // ---- Índices compostos (IDA / IDP) ----
  const evolucaoTecnicaGeral = useMemo(() => {
    if (avaliacoes.length < 2) return null
    const mediaDe = (a: Avaliacao) => {
      const vals = todasDimensoes.map(d => (a[d.key as keyof Avaliacao] as number) || 0).filter(v => v > 0)
      return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0
    }
    const p = mediaDe(avaliacoes[0])
    const u = mediaDe(avaliacoes[avaliacoes.length - 1])
    if (p === 0 && u === 0) return null
    return u - p
  }, [avaliacoes])

  const ida = useMemo(() => {
    const comparaveis = resumoFisicoData.filter(r => r.melhorou !== null)
    const percentFisico = comparaveis.length ? (comparaveis.filter(r => r.melhorou).length / comparaveis.length) * 100 : null
    return calcularIDA({ mediaGeralTecnica: mediaGeral, evolucaoTecnica: evolucaoTecnicaGeral, percentFisicoMelhorou: percentFisico })
  }, [mediaGeral, evolucaoTecnicaGeral, resumoFisicoData])

  const idp = useMemo(() => {
    let producaoVs: number | null = null
    if (comparativoPosicao) {
      const rel = comparativoPosicao.metricas.filter(m => m.label.toLowerCase().includes('partida'))
      producaoVs = rel.length ? rel.reduce((a, m) => a + m.percentVsMedia, 0) / rel.length : null
    }
    return calcularIDP({ percentDecisivo: statsJogo.insights.percentDecisivo, producaoVsPosicao: producaoVs, temJogos: statsJogo.jogos > 0 })
  }, [comparativoPosicao, statsJogo])

  // Participações acumuladas ao longo dos jogos (trajetória de crescimento)
  const participacoesAcumuladasChartData = useMemo(() => {
    const serie = calcularSerieAcumulada(avaliacoes)
    if (!serie) return null

    return {
      labels: serie.labels,
      datasets: [
        {
          label: 'Participações (G+A)',
          data: serie.participacoesAcumuladas,
          borderColor: '#a855f7',
          backgroundColor: 'rgba(168, 85, 247, 0.15)',
          tension: 0.3,
          fill: true,
          borderWidth: 3,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: '#a855f7',
          pointBorderColor: '#1e293b',
          pointBorderWidth: 2,
        },
        {
          label: 'Gols',
          data: serie.golsAcumulados,
          borderColor: '#22c55e',
          backgroundColor: 'rgba(34, 197, 94, 0.1)',
          tension: 0.3,
          fill: true,
          borderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: '#22c55e',
          pointBorderColor: '#1e293b',
          pointBorderWidth: 2,
        },
      ],
    }
  }, [avaliacoes])

  // Detalhes dos gols (parte do corpo, zona, tipo)
  const golsDetalhes = useMemo(() => {
    const peDireito = avaliacoes.reduce((acc, a) => acc + (a.gols_pe_direito || 0), 0)
    const peEsquerdo = avaliacoes.reduce((acc, a) => acc + (a.gols_pe_esquerdo || 0), 0)
    const cabeca = avaliacoes.reduce((acc, a) => acc + (a.gols_cabeca || 0), 0)
    const dentroArea = avaliacoes.reduce((acc, a) => acc + (a.gols_dentro_area || 0), 0)
    const foraArea = avaliacoes.reduce((acc, a) => acc + (a.gols_fora_area || 0), 0)
    const jogada = avaliacoes.reduce((acc, a) => acc + (a.gols_jogada || 0), 0)
    const penalti = avaliacoes.reduce((acc, a) => acc + (a.gols_penalti || 0), 0)
    const falta = avaliacoes.reduce((acc, a) => acc + (a.gols_falta || 0), 0)
    const contraAtaque = avaliacoes.reduce((acc, a) => acc + (a.gols_contra_ataque || 0), 0)

    const totalCorpo = peDireito + peEsquerdo + cabeca
    const totalZona = dentroArea + foraArea
    const totalTipo = jogada + penalti + falta + contraAtaque

    return {
      corpo: { peDireito, peEsquerdo, cabeca, total: totalCorpo },
      zona: { dentroArea, foraArea, total: totalZona },
      tipo: { jogada, penalti, falta, contraAtaque, total: totalTipo }
    }
  }, [avaliacoes])

  // Detalhes das assistências
  const assistDetalhes = useMemo(() => {
    const passe = avaliacoes.reduce((acc, a) => acc + (a.assist_passe || 0), 0)
    const cruzamento = avaliacoes.reduce((acc, a) => acc + (a.assist_cruzamento || 0), 0)
    const lancamento = avaliacoes.reduce((acc, a) => acc + (a.assist_lancamento || 0), 0)
    const bolaParada = avaliacoes.reduce((acc, a) => acc + (a.assist_bola_parada || 0), 0)
    const total = passe + cruzamento + lancamento + bolaParada

    return { passe, cruzamento, lancamento, bolaParada, total }
  }, [avaliacoes])

  // Dados do gráfico de minutagem
  const minutagemChartData = useMemo(() => {
    if (minutosData.avaliacoes.length === 0) return null

    const avaliacoesOrdenadas = [...minutosData.avaliacoes].sort(
      (a, b) => new Date(a.data_avaliacao).getTime() - new Date(b.data_avaliacao).getTime()
    )

    return {
      labels: avaliacoesOrdenadas.map(a => {
        const date = new Date(a.data_avaliacao + 'T12:00:00')
        return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
      }),
      datasets: [{
        label: 'Minutos',
        data: avaliacoesOrdenadas.map(a => a.minutos_jogados || 0),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        tension: 0.3,
        fill: true,
        borderWidth: 3,
        pointRadius: 6,
        pointHoverRadius: 8,
        pointBackgroundColor: '#f59e0b',
        pointBorderColor: '#1e293b',
        pointBorderWidth: 2,
      }]
    }
  }, [minutosData])

  // Dados do gráfico de gols e assistências
  const golsAssistenciasChartData = useMemo(() => {
    const avaliacoesComStats = avaliacoes.filter(a => (a.gols && a.gols > 0) || (a.assistencias && a.assistencias > 0))
    if (avaliacoesComStats.length === 0) return null

    const avaliacoesOrdenadas = [...avaliacoes].sort(
      (a, b) => new Date(a.data_avaliacao).getTime() - new Date(b.data_avaliacao).getTime()
    )

    return {
      labels: avaliacoesOrdenadas.map(a => {
        const date = new Date(a.data_avaliacao + 'T12:00:00')
        return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
      }),
      datasets: [
        {
          label: 'Gols',
          data: avaliacoesOrdenadas.map(a => a.gols || 0),
          backgroundColor: 'rgba(34, 197, 94, 0.8)',
          borderColor: '#22c55e',
          borderWidth: 2,
          borderRadius: 4,
        },
        {
          label: 'Assistências',
          data: avaliacoesOrdenadas.map(a => a.assistencias || 0),
          backgroundColor: 'rgba(59, 130, 246, 0.8)',
          borderColor: '#3b82f6',
          borderWidth: 2,
          borderRadius: 4,
        }
      ]
    }
  }, [avaliacoes])

  // Dados do radar chart
  const radarData = useMemo(() => {
    const corPrincipal = activeTab === 'geral' ? 'rgba(139, 92, 246, 1)' : activeTab === 'cbf' ? 'rgba(245, 158, 11, 1)' : activeTab === 'ofe' ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
    const corBg = activeTab === 'geral' ? 'rgba(139, 92, 246, 0.2)' : activeTab === 'cbf' ? 'rgba(245, 158, 11, 0.2)' : activeTab === 'ofe' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'

    if (!avaliacaoSelecionada) {
      return {
        labels: dimensoesAtivas.map(d => d.shortLabel),
        datasets: []
      }
    }

    return {
      labels: dimensoesAtivas.map(d => d.shortLabel),
      datasets: [
        {
          label: 'Última Avaliação',
          data: dimensoesAtivas.map(d => avaliacaoSelecionada[d.key as keyof Avaliacao] as number || 0),
          backgroundColor: corBg,
          borderColor: corPrincipal,
          borderWidth: 2,
          pointBackgroundColor: corPrincipal,
          pointBorderColor: '#1e293b',
          pointHoverBackgroundColor: '#1e293b',
          pointHoverBorderColor: corPrincipal
        }
      ]
    }
  }, [avaliacaoSelecionada, dimensoesAtivas, activeTab])

  // Dados do grafico de evolucao (filtrado por dimensoesVisiveis)
  const evolucaoData = useMemo(() => {
    if (avaliacoes.length === 0) {
      return { labels: [], datasets: [] }
    }

    const labels = avaliacoes.map(a => {
      const date = new Date(a.data_avaliacao + 'T12:00:00')
      return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
    })

    // Filtrar apenas as dimensões visíveis
    const dimensoesFiltradas = todasDimensoes.filter(d => dimensoesVisiveis.includes(d.key))

    return {
      labels,
      datasets: dimensoesFiltradas.map((d, index) => ({
        label: d.label,
        data: avaliacoes.map(a => a[d.key as keyof Avaliacao] as number || 0),
        borderColor: d.color,
        backgroundColor: d.color + '20',
        tension: 0.3,
        fill: false,
        borderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: d.color,
        pointBorderColor: '#1e293b',
        pointBorderWidth: 1,
        ...lineStyles[index % lineStyles.length]
      }))
    }
  }, [avaliacoes, dimensoesVisiveis])

  // Dados do grafico de media por dimensao
  const mediaPorDimensaoData = useMemo(() => {
    if (avaliacoes.length === 0) {
      return { labels: [], datasets: [] }
    }

    const medias = dimensoesAtivas.map(d => {
      const valores = avaliacoes.map(a => a[d.key as keyof Avaliacao] as number || 0).filter(v => v > 0)
      if (valores.length === 0) return 0
      return valores.reduce((a, b) => a + b, 0) / valores.length
    })

    return {
      labels: dimensoesAtivas.map(d => d.shortLabel),
      datasets: [
        {
          label: 'Media',
          data: medias,
          backgroundColor: dimensoesAtivas.map(d => d.color + '80'),
          borderColor: dimensoesAtivas.map(d => d.color),
          borderWidth: 2
        }
      ]
    }
  }, [avaliacoes, dimensoesAtivas])

  // Dados comparativo primeira vs última avaliação
  const comparativoData = useMemo(() => {
    if (avaliacoes.length < 2) return null
    const primeira = avaliacoes[0]
    const ultima = avaliacoes[avaliacoes.length - 1]

    return dimensoesAtivas.map(d => {
      const valorPrimeira = primeira[d.key as keyof Avaliacao] as number || 0
      const valorUltima = ultima[d.key as keyof Avaliacao] as number || 0
      const evolucao = valorUltima - valorPrimeira
      return {
        ...d,
        primeira: valorPrimeira,
        ultima: valorUltima,
        evolucao,
        percentual: valorPrimeira > 0 ? ((evolucao / valorPrimeira) * 100) : 0
      }
    })
  }, [avaliacoes, dimensoesAtivas])

  // Maiores evoluções (ordenadas)
  const maioresEvolucoes = useMemo(() => {
    if (!comparativoData) return null
    return [...comparativoData]
      .filter(d => d.primeira > 0 || d.ultima > 0)
      .sort((a, b) => b.evolucao - a.evolucao)
  }, [comparativoData])

  // Dados do gráfico de barras de evolução (estilo momento de ataque)
  const evolucaoBarData = useMemo(() => {
    if (!comparativoData || avaliacoes.length < 2) {
      return { labels: [], datasets: [] }
    }

    const dados = comparativoData.filter(d => d.primeira > 0 || d.ultima > 0)

    const getColor = (evolucao: number) => {
      if (evolucao > 0) return 'rgba(34, 197, 94, 0.8)' // verde
      if (evolucao < 0) return 'rgba(239, 68, 68, 0.8)' // vermelho
      return 'rgba(100, 116, 139, 0.8)' // cinza para igual
    }

    const getBorderColor = (evolucao: number) => {
      if (evolucao > 0) return '#22c55e'
      if (evolucao < 0) return '#ef4444'
      return '#64748b'
    }

    return {
      labels: dados.map(d => d.shortLabel),
      datasets: [
        {
          label: 'Evolução',
          data: dados.map(d => d.evolucao === 0 ? 0.15 : d.evolucao), // mostra barra pequena se igual
          backgroundColor: dados.map(d => getColor(d.evolucao)),
          borderColor: dados.map(d => getBorderColor(d.evolucao)),
          borderWidth: 1,
          borderRadius: 4,
        }
      ]
    }
  }, [comparativoData, avaliacoes])

  // Opções do gráfico de barras de evolução
  const evolucaoBarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'x' as const,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1e293b',
        titleColor: '#f1f5f9',
        bodyColor: '#cbd5e1',
        borderColor: '#475569',
        borderWidth: 1,
        callbacks: {
          label: (ctx: { raw: number }) => {
            const val = ctx.raw as number
            return val >= 0 ? `+${val.toFixed(1)}` : val.toFixed(1)
          }
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#94a3b8', font: { size: 10 } }
      },
      y: {
        grid: { color: 'rgba(71, 85, 105, 0.3)' },
        ticks: {
          color: '#94a3b8',
          callback: (value: number) => value >= 0 ? `+${value}` : value
        },
        suggestedMin: -2,
        suggestedMax: 2
      }
    }
  }

  // Modelo 1: Média por grupo (CBF, OFE, DEF)
  const mediaPorGrupo = useMemo(() => {
    if (!avaliacaoSelecionada) return null

    const calcMedia = (dims: typeof dimensoesCBF) => {
      const valores = dims.map(d => avaliacaoSelecionada[d.key as keyof Avaliacao] as number || 0).filter(v => v > 0)
      if (valores.length === 0) return 0
      return valores.reduce((a, b) => a + b, 0) / valores.length
    }

    return {
      cbf: calcMedia(dimensoesCBF),
      ofe: calcMedia(dimensoesOFE),
      def: calcMedia(dimensoesDEF)
    }
  }, [avaliacaoSelecionada])

  // Modelo 2: Radar antes vs depois
  const radarAntesDepois = useMemo(() => {
    if (avaliacoes.length < 2) return null
    const primeira = avaliacoes[0]
    const ultima = avaliacoes[avaliacoes.length - 1]

    return {
      labels: dimensoesCBF.map(d => d.shortLabel),
      datasets: [
        {
          label: 'Primeira',
          data: dimensoesCBF.map(d => primeira[d.key as keyof Avaliacao] as number || 0),
          backgroundColor: 'rgba(100, 116, 139, 0.2)',
          borderColor: '#64748b',
          borderWidth: 2,
          pointBackgroundColor: '#64748b'
        },
        {
          label: 'Última',
          data: dimensoesCBF.map(d => ultima[d.key as keyof Avaliacao] as number || 0),
          backgroundColor: 'rgba(34, 197, 94, 0.2)',
          borderColor: '#22c55e',
          borderWidth: 2,
          pointBackgroundColor: '#22c55e'
        }
      ]
    }
  }, [avaliacoes])

  // Modelo 3: Perfil do atleta (ofensivo vs defensivo)
  const perfilAtleta = useMemo(() => {
    if (!avaliacaoSelecionada) return null

    const mediaOfe = dimensoesOFE.map(d => avaliacaoSelecionada[d.key as keyof Avaliacao] as number || 0).filter(v => v > 0)
    const mediaDef = dimensoesDEF.map(d => avaliacaoSelecionada[d.key as keyof Avaliacao] as number || 0).filter(v => v > 0)

    const ofe = mediaOfe.length > 0 ? mediaOfe.reduce((a, b) => a + b, 0) / mediaOfe.length : 0
    const def = mediaDef.length > 0 ? mediaDef.reduce((a, b) => a + b, 0) / mediaDef.length : 0
    const total = ofe + def

    return {
      ofe,
      def,
      percentOfe: total > 0 ? (ofe / total) * 100 : 50,
      percentDef: total > 0 ? (def / total) * 100 : 50
    }
  }, [avaliacaoSelecionada])

  // Modelo 4: Estatísticas gerais
  const estatisticas = useMemo(() => {
    if (!comparativoData || avaliacoes.length < 2) return null

    const melhoraram = comparativoData.filter(d => d.evolucao > 0).length
    const pioraram = comparativoData.filter(d => d.evolucao < 0).length
    const estagnaram = comparativoData.filter(d => d.evolucao === 0).length

    const mediaPrimeira = comparativoData.map(d => d.primeira).filter(v => v > 0)
    const mediaUltima = comparativoData.map(d => d.ultima).filter(v => v > 0)

    return {
      melhoraram,
      pioraram,
      estagnaram,
      total: comparativoData.length,
      mediaPrimeira: mediaPrimeira.length > 0 ? mediaPrimeira.reduce((a, b) => a + b, 0) / mediaPrimeira.length : 0,
      mediaUltima: mediaUltima.length > 0 ? mediaUltima.reduce((a, b) => a + b, 0) / mediaUltima.length : 0,
      maiorEvolucao: maioresEvolucoes ? maioresEvolucoes[0] : null,
      maiorQueda: maioresEvolucoes ? maioresEvolucoes[maioresEvolucoes.length - 1] : null
    }
  }, [comparativoData, avaliacoes, maioresEvolucoes])

  // Filtrar atletas
  const atletasFiltrados = useMemo(() => {
    if (!search) return atletas
    return atletas.filter(a =>
      a.nome.toLowerCase().includes(search.toLowerCase()) ||
      a.posicao?.toLowerCase().includes(search.toLowerCase()) ||
      getClubeName(a.clubes).toLowerCase().includes(search.toLowerCase())
    )
  }, [atletas, search])

  // Calcular idade
  const calcularIdade = (dataNascimento: string | null) => {
    if (!dataNascimento) return null
    const hoje = new Date()
    const nascimento = new Date(dataNascimento + 'T12:00:00')
    let idade = hoje.getFullYear() - nascimento.getFullYear()
    const mes = hoje.getMonth() - nascimento.getMonth()
    if (mes < 0 || (mes === 0 && hoje.getDate() < nascimento.getDate())) {
      idade--
    }
    return idade
  }

  // Exportar dossiê do atleta (PDF via impressão do navegador)
  const montarDossieParams = (): DossieParams | null => {
    if (!atletaAtual) return null
    const payloadParecer = montarPayloadIA()
    const parecer = payloadParecer ? gerarAnaliseGratis(payloadParecer) : null
    const dimVal = (key: string) => Number(avaliacaoSelecionada?.[key as keyof Avaliacao]) || 0
    const radar = avaliacaoSelecionada ? dimensoesCBF.map(d => ({ label: d.shortLabel, valor: dimVal(d.key) })) : undefined
    const dimensoes = avaliacaoSelecionada ? [
      ...dimensoesCBF.map(d => ({ grupo: 'CBF' as const, label: d.label, valor: dimVal(d.key) })),
      ...dimensoesOFE.map(d => ({ grupo: 'OFE' as const, label: d.label, valor: dimVal(d.key) })),
      ...dimensoesDEF.map(d => ({ grupo: 'DEF' as const, label: d.label, valor: dimVal(d.key) })),
    ] : undefined
    return {
      atleta: {
        nome: atletaAtual.nome,
        posicao: atletaAtual.posicao,
        clube: getClubeName(atletaAtual.clubes),
        idade: calcularIdade(atletaAtual.data_nascimento),
        altura: atletaAtual.altura,
        peso: atletaAtual.peso,
        fotoUrl: atletaAtual.foto_url,
      },
      stats: statsJogo,
      medias: mediaPorGrupo ? { geral: mediaGeral, cbf: mediaPorGrupo.cbf, ofe: mediaPorGrupo.ofe, def: mediaPorGrupo.def } : null,
      comparativo: comparativoPosicao,
      ida,
      idp,
      maturacao: perfilMaturacao,
      fisico: resumoFisicoData,
      eficiencia: eficiencia.temDados ? eficienciaExplicada : undefined,
      contexto: contextoProd.disponivel ? contextoProd : null,
      parecer,
      radar,
      dimensoes,
      percentis: percentis.length ? percentis : undefined,
      aderencia: aderenciaPosicao?.disponivel && aderenciaPosicao.grupo !== 'GERAL' ? aderenciaPosicao : undefined,
      benchmarkIdade: comparacaoBenchmark?.disponivel ? comparacaoBenchmark : undefined,
      imc: imcSerie.valores.length ? imcSerie.valores[imcSerie.valores.length - 1] : null,
      pontosFortes: avaliacaoSelecionada?.pontos_fortes ?? null,
      pontosDesenvolver: avaliacaoSelecionada?.pontos_desenvolver ?? null,
      observacoes: avaliacaoSelecionada?.observacoes ?? null,
      dataAvaliacao: avaliacaoSelecionada?.data_avaliacao ?? null,
    }
  }

  const handleExportarDossie = () => {
    const params = montarDossieParams()
    if (!params) return
    const ok = abrirDossieParaImpressao(params)
    if (!ok) {
      alert('Não foi possível abrir a janela do dossiê. Verifique se o bloqueador de pop-ups está desativado.')
    }
  }

  const [gerandoLink, setGerandoLink] = useState(false)
  const [linkDossie, setLinkDossie] = useState<string | null>(null)
  const [dossiesAtleta, setDossiesAtleta] = useState<{ id: string; criado_em: string }[]>([])

  const carregarDossies = useCallback(async () => {
    if (!atletaSelecionado) { setDossiesAtleta([]); return }
    const { data } = await supabase
      .from('dossies_publicos')
      .select('id, criado_em')
      .eq('atleta_id', atletaSelecionado)
      .eq('tipo', 'dossie')
      .order('criado_em', { ascending: false })
    setDossiesAtleta(data || [])
  }, [atletaSelecionado, supabase])

  useEffect(() => { carregarDossies() }, [carregarDossies])

  const handleGerarLink = async () => {
    const params = montarDossieParams()
    if (!params || !atletaAtual) return
    setGerandoLink(true)
    setLinkDossie(null)
    try {
      const html = gerarDossieHTML(params)
      const { data, error } = await supabase
        .from('dossies_publicos')
        .insert({ atleta_id: atletaAtual.id, atleta_nome: atletaAtual.nome, html })
        .select('id')
        .single()
      if (error || !data) throw error || new Error('Sem ID')
      const url = `${window.location.origin}/dossie/${data.id}`
      setLinkDossie(url)
      try { await navigator.clipboard.writeText(url) } catch { /* clipboard bloqueado */ }
      carregarDossies()
    } catch {
      alert('Não foi possível gerar o link. Confirme que a migração 011 (dossies_publicos) foi rodada no Supabase.')
    } finally {
      setGerandoLink(false)
    }
  }

  const handleRevogarDossie = async (id: string) => {
    const { error } = await supabase.from('dossies_publicos').delete().eq('id', id)
    if (error) { alert('Não foi possível revogar. Rode a migração 012 (permissão de revogar) no Supabase.'); return }
    setDossiesAtleta(prev => prev.filter(d => d.id !== id))
    if (linkDossie?.endsWith(id)) setLinkDossie(null)
  }

  // -------------------- Boletim do PAI --------------------
  // Regra: se o atleta so tem avaliacoes rapidas (modulo Escolinha), sai o boletim
  // rapido (dimensoes da faixa dele, sem curva CBF). Se tem avaliacoes CBF, sai o
  // boletim classico com curva por idade. Se tem os dois, prefere CBF (mais rico).
  const usaBoletimRapido = avaliacoes.length === 0 && avaliacoesRapidas.length > 0

  const montarBoletimParams = (): BoletimParams | null => {
    if (!atletaAtual) return null
    const pontos: PontoAvaliacao[] = avaliacoes.map(av => ({
      data_avaliacao: av.data_avaliacao,
      valores: DIMS_20.reduce((acc, d) => {
        const v = Number(av[d.key as keyof typeof av])
        if (!Number.isNaN(v) && v > 0) acc[d.key] = v
        return acc
      }, {} as Record<string, number>),
    }))
    return {
      atleta: {
        nome: atletaAtual.nome,
        posicao: atletaAtual.posicao,
        clube: getClubeName(atletaAtual.clubes),
        dataNascimento: atletaAtual.data_nascimento,
        fotoUrl: atletaAtual.foto_url,
      },
      pontos,
      dataAvaliacao: avaliacaoSelecionada?.data_avaliacao ?? null,
      // Boletim do pai: apenas as 8 dimensoes CBF (as OFE/DEF sao jargao demais pra ele).
      dimensoesMostrar: DIMS_20.filter(d => d.grupo === 'CBF').map(d => ({ key: d.key, label: d.label })),
    }
  }

  const montarBoletimRapidoParams = (): BoletimRapidoParams | null => {
    if (!atletaAtual || avaliacoesRapidas.length === 0) return null
    // Faixa: usa a REGISTRADA na avaliacao mais recente (fix bug #2 revisor).
    // Se por algum motivo veio null/vazio, cai no calculo por idade como fallback.
    const ultima = avaliacoesRapidas[avaliacoesRapidas.length - 1]
    const ultimaData = ultima.data_avaliacao
    const idade = idadeAnosEm(atletaAtual.data_nascimento, ultimaData)
    const faixa = ultima.faixa
      ? (FAIXAS.find(f => f.key === ultima.faixa) ?? faixaPorIdade(idade))
      : faixaPorIdade(idade)
    const pontos: PontoAvaliacaoRapida[] = avaliacoesRapidas.map(av => ({
      data_avaliacao: av.data_avaliacao,
      faixa: av.faixa,
      notas: av.notas ?? {},
    }))
    return {
      atleta: {
        nome: atletaAtual.nome,
        posicao: atletaAtual.posicao,
        clube: getClubeName(atletaAtual.clubes),
        dataNascimento: atletaAtual.data_nascimento,
        fotoUrl: atletaAtual.foto_url,
      },
      pontos,
      dataAvaliacao: ultimaData,
      faixa,
      idadeAtleta: idade,
    }
  }

  const handleExportarBoletim = () => {
    if (usaBoletimRapido) {
      const params = montarBoletimRapidoParams()
      if (!params) return
      const ok = abrirBoletimRapidoParaImpressao(params)
      if (!ok) alert('Não foi possível abrir a janela do boletim. Verifique se o bloqueador de pop-ups está desativado.')
      return
    }
    const params = montarBoletimParams()
    if (!params) return
    const ok = abrirBoletimParaImpressao(params)
    if (!ok) alert('Não foi possível abrir a janela do boletim. Verifique se o bloqueador de pop-ups está desativado.')
  }

  const [gerandoLinkBoletim, setGerandoLinkBoletim] = useState(false)
  const [linkBoletim, setLinkBoletim] = useState<string | null>(null)
  const [boletinsAtleta, setBoletinsAtleta] = useState<{ id: string; criado_em: string }[]>([])

  const carregarBoletins = useCallback(async () => {
    if (!atletaSelecionado) { setBoletinsAtleta([]); return }
    const { data } = await supabase
      .from('dossies_publicos')
      .select('id, criado_em')
      .eq('atleta_id', atletaSelecionado)
      .eq('tipo', 'boletim')
      .order('criado_em', { ascending: false })
    setBoletinsAtleta(data || [])
  }, [atletaSelecionado, supabase])

  useEffect(() => { carregarBoletins() }, [carregarBoletins])

  const handleGerarLinkBoletim = async () => {
    if (!atletaAtual) return
    // Escolhe qual HTML gerar de acordo com o mesmo criterio do botao "Boletim do pai".
    let html: string | null = null
    if (usaBoletimRapido) {
      const rapidoParams = montarBoletimRapidoParams()
      if (rapidoParams) html = gerarBoletimRapidoHTML(rapidoParams)
    } else {
      const params = montarBoletimParams()
      if (params) html = gerarBoletimHTML(params)
    }
    if (!html) return
    setGerandoLinkBoletim(true)
    setLinkBoletim(null)
    try {
      const { data, error } = await supabase
        .from('dossies_publicos')
        .insert({ atleta_id: atletaAtual.id, atleta_nome: atletaAtual.nome, html, tipo: 'boletim' })
        .select('id')
        .single()
      if (error || !data) throw error || new Error('Sem ID')
      const url = `${window.location.origin}/boletim/${data.id}`
      setLinkBoletim(url)
      try { await navigator.clipboard.writeText(url) } catch { /* clipboard bloqueado */ }
      carregarBoletins()
    } catch {
      alert('Não foi possível gerar o link. Confirme que a migração 020 (boletim_publico) foi rodada no Supabase.')
    } finally {
      setGerandoLinkBoletim(false)
    }
  }

  const handleRevogarBoletim = async (id: string) => {
    const { error } = await supabase.from('dossies_publicos').delete().eq('id', id)
    if (error) { alert('Não foi possível revogar.'); return }
    setBoletinsAtleta(prev => prev.filter(d => d.id !== id))
    if (linkBoletim?.endsWith(id)) setLinkBoletim(null)
  }

  // Gerar análise por IA
  const montarPayloadIA = (): DadosAnaliseIA | null => {
    if (!atletaAtual) return null
    return {
      nome: atletaAtual.nome,
      posicao: atletaAtual.posicao,
      clube: getClubeName(atletaAtual.clubes),
      idade: calcularIdade(atletaAtual.data_nascimento),
      ida: ida.disponivel ? { valor: ida.valor, disponivel: true, classificacao: classificarIndice(ida.valor) } : null,
      idp: idp.disponivel ? { valor: idp.valor, disponivel: true, classificacao: classificarIndice(idp.valor) } : null,
      maturacao:
        perfilMaturacao && perfilMaturacao.classificacao !== 'sem_dados'
          ? {
              classificacao: perfilMaturacao.classificacaoLabel,
              idadeBiologica: perfilMaturacao.idadeBiologica,
              idadeCronologica: perfilMaturacao.idadeCronologica,
              estagio: perfilMaturacao.estagioPHVLabel,
            }
          : null,
      medias: mediaPorGrupo ? { geral: mediaGeral, cbf: mediaPorGrupo.cbf, ofe: mediaPorGrupo.ofe, def: mediaPorGrupo.def } : null,
      jogo: {
        gols: statsJogo.gols,
        assistencias: statsJogo.assistencias,
        participacoes: statsJogo.participacoes,
        jogos: statsJogo.jogos,
        minutos: statsJogo.minutos,
        golsPorPartida: statsJogo.medias.golsPorPartida,
        participacoesPorPartida: statsJogo.medias.participacoesPorPartida,
        percentDecisivo: statsJogo.insights.percentDecisivo,
        minutosPorJogo: statsJogo.medias.minutosPorJogo,
      },
      fisico: resumoFisicoData.map(r => ({ label: r.label, ultimo: r.ultimo, unidade: r.unidade, evoluiu: r.melhorou })),
      pontosFortes: avaliacaoSelecionada?.pontos_fortes ?? null,
      pontosDesenvolver: avaliacaoSelecionada?.pontos_desenvolver ?? null,
      comparativo: comparativoPosicao ? comparativoPosicao.metricas.map(m => ({ label: m.label, atleta: m.atleta, media: m.media, percentVsMedia: m.percentVsMedia })) : null,
      finalizacao: golsDetalhes.corpo.total > 0 || golsDetalhes.tipo.total > 0 ? {
        peDireito: golsDetalhes.corpo.peDireito, peEsquerdo: golsDetalhes.corpo.peEsquerdo, cabeca: golsDetalhes.corpo.cabeca,
        dentroArea: golsDetalhes.zona.dentroArea, foraArea: golsDetalhes.zona.foraArea,
        jogada: golsDetalhes.tipo.jogada, penalti: golsDetalhes.tipo.penalti, bolaParada: golsDetalhes.tipo.falta, contraAtaque: golsDetalhes.tipo.contraAtaque,
        total: golsDetalhes.corpo.total,
      } : null,
      insights: { sequenciaAtual: statsJogo.insights.sequenciaAtual, melhorSequencia: statsJogo.insights.melhorSequencia, minutosPorGol: statsJogo.insights.minutosPorGol },
      perfil: perfilAtleta ? { percentOfe: perfilAtleta.percentOfe, percentDef: perfilAtleta.percentDef } : null,
      evolucaoTecnica: evolucaoTecnicaGeral,
      eficiencia: eficiencia.temDados ? eficienciaExplicada.map(m => ({ titulo: m.titulo, valor: m.valor, descricao: m.descricao })) : null,
      contexto: contextoProd.disponivel ? { participacoes: contextoProd.participacoes, participacoesAjustadas: contextoProd.participacoesAjustadas, fator: contextoProd.fator } : null,
    }
  }

  // Parecer rápido gerado por regras, sem IA e sem custo
  const handleAnaliseGratis = () => {
    const payload = montarPayloadIA()
    if (!payload) return
    setErroIA('')
    setAnaliseIA(gerarAnaliseGratis(payload))
  }

  const handleAnaliseIA = async () => {
    const payload = montarPayloadIA()
    if (!payload) return
    setLoadingIA(true)
    setErroIA('')
    setAnaliseIA('')
    try {
      const resp = await fetch('/api/analise-ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await resp.json()
      if (!resp.ok) {
        setErroIA(data?.error || 'Falha ao gerar análise.')
      } else {
        setAnaliseIA(data.analise || '')
      }
    } catch {
      setErroIA('Não foi possível conectar à IA. Tente novamente.')
    } finally {
      setLoadingIA(false)
    }
  }

  const radarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      r: {
        min: 0,
        max: 5,
        ticks: {
          stepSize: 1,
          font: { size: 10 },
          color: '#94a3b8',
          backdropColor: 'transparent'
        },
        pointLabels: {
          font: { size: 11, weight: 'bold' as const },
          color: '#e2e8f0'
        },
        grid: {
          color: 'rgba(148, 163, 184, 0.15)'
        },
        angleLines: {
          color: 'rgba(148, 163, 184, 0.15)'
        }
      }
    },
    plugins: {
      legend: { display: false }
    }
  }

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        min: 0,
        max: 5,
        ticks: { stepSize: 1, color: '#94a3b8' },
        grid: { display: false }
      },
      x: {
        ticks: { color: '#e2e8f0' },
        grid: { display: false }
      }
    },
    plugins: {
      legend: { display: false }
    }
  }

  // Funções para selecionar/desmarcar grupos de dimensões
  const toggleGrupo = (grupo: 'cbf' | 'ofe' | 'def' | 'todas') => {
    if (grupo === 'todas') {
      if (dimensoesVisiveis.length === todasDimensoes.length) {
        setDimensoesVisiveis([])
      } else {
        setDimensoesVisiveis(todasDimensoes.map(d => d.key))
      }
      return
    }

    const dimensoesGrupo = grupo === 'cbf' ? dimensoesCBF : grupo === 'ofe' ? dimensoesOFE : dimensoesDEF
    const keysGrupo = dimensoesGrupo.map(d => d.key)
    const todasSelecionadas = keysGrupo.every(k => dimensoesVisiveis.includes(k))

    if (todasSelecionadas) {
      setDimensoesVisiveis(prev => prev.filter(k => !keysGrupo.includes(k)))
    } else {
      setDimensoesVisiveis(prev => [...new Set([...prev, ...keysGrupo])])
    }
  }

  const toggleDimensao = (key: string) => {
    setDimensoesVisiveis(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    )
  }

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        min: 0,
        max: 5,
        ticks: { stepSize: 1, color: '#94a3b8' },
        grid: { display: false }
      },
      x: {
        ticks: { color: '#e2e8f0', font: { size: 10 } },
        grid: { display: false }
      }
    },
    plugins: {
      legend: { display: false }
    }
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-100">Dashboard de Atletas</h1>
          <p className="text-sm text-slate-400 mt-1">Acompanhe a evolução dos atletas</p>
        </div>
        <Link
          href="/avaliacoes/nova"
          className="inline-flex items-center gap-2 bg-amber-500 text-slate-900 px-4 py-2 rounded-xl font-medium hover:bg-amber-400 transition-colors"
        >
          <Star className="w-5 h-5" />
          Nova Avaliação
        </Link>
      </div>

      {/* Filtro de Atleta */}
      <div className="rounded-2xl p-4 shadow-sm mb-6" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar atleta..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full px-4 py-2 rounded-xl focus:outline-none"
                style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
              />
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
            </div>
          </div>
          <div className="flex-1">
            <select
              value={atletaSelecionado}
              onChange={(e) => setAtletaSelecionado(e.target.value)}
              className="w-full px-4 py-2 rounded-xl focus:outline-none"
              style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
            >
              <option value="">Selecione um atleta</option>
              {atletasFiltrados.map((atleta) => (
                <option key={atleta.id} value={atleta.id}>
                  {atleta.nome} {atleta.posicao && `- ${atleta.posicao}`} {getClubeName(atleta.clubes) && `(${getClubeName(atleta.clubes)})`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!atletaSelecionado ? (
        // Estado vazio
        <div className="bg-slate-800 rounded-2xl p-12 shadow-sm border border-slate-700 text-center">
          <Users className="w-16 h-16 text-slate-500 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-slate-100 mb-2">Selecione um Atleta</h3>
          <p className="text-slate-400 max-w-md mx-auto mb-6">
            Escolha um atleta no filtro acima para acompanhar sua evolução completa.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
            <div className="bg-slate-700/50 rounded-xl p-4 border border-slate-600">
              <div className="w-10 h-10 bg-amber-500/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                <span className="text-xl">⚽</span>
              </div>
              <p className="text-sm font-medium text-slate-200">8 Dimensões CBF</p>
              <p className="text-xs text-slate-500">Força, Velocidade, Técnica...</p>
            </div>
            <div className="bg-slate-700/50 rounded-xl p-4 border border-slate-600">
              <div className="w-10 h-10 bg-green-500/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                <span className="text-xl">↗️</span>
              </div>
              <p className="text-sm font-medium text-slate-200">6 Dimensões Ofensivas</p>
              <p className="text-xs text-slate-500">Penetração, Mobilidade...</p>
            </div>
            <div className="bg-slate-700/50 rounded-xl p-4 border border-slate-600">
              <div className="w-10 h-10 bg-red-500/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                <span className="text-xl">🛡️</span>
              </div>
              <p className="text-sm font-medium text-slate-200">6 Dimensões Defensivas</p>
              <p className="text-xs text-slate-500">Contenção, Equilíbrio...</p>
            </div>
          </div>
          <p className="text-slate-500 text-sm mt-6">
            Visualize gráficos radar, evolução ao longo do tempo e média geral do atleta
          </p>
        </div>
      ) : loadingAvaliacoes ? (
        <div className="bg-slate-800 rounded-2xl p-12 shadow-sm border border-slate-700 text-center">
          <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-400">Carregando dados do atleta...</p>
        </div>
      ) : (
        <>
          {/* Card do Atleta */}
          {atletaAtual && (
            <div className="rounded-2xl p-4 md:p-6 shadow-sm mb-4 md:mb-6" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
              <div className="flex flex-col sm:flex-row items-center gap-4 md:gap-6">
                {/* Foto */}
                <div className="w-20 h-20 md:w-24 md:h-24 bg-slate-700 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0">
                  {atletaAtual.foto_url ? (
                    <img src={atletaAtual.foto_url} alt={atletaAtual.nome} className="w-full h-full object-cover" />
                  ) : (
                    <Users className="w-10 h-10 md:w-12 md:h-12 text-slate-500" />
                  )}
                </div>

                {/* Nome e Info */}
                <div className="flex-1 text-center sm:text-left">
                  <h2 className="text-xl md:text-2xl font-bold text-slate-100">{atletaAtual.nome}</h2>
                  <p className="text-sm md:text-base text-slate-400">
                    {atletaAtual.posicao || 'Posição não informada'}
                    {getClubeName(atletaAtual.clubes) && ` - ${getClubeName(atletaAtual.clubes)}`}
                  </p>
                </div>

                {/* Indicador de Evolução */}
                {avaliacoes.length >= 2 && estatisticas && (
                  <div
                    className="flex flex-col items-center justify-center px-3 md:px-4 py-2 rounded-xl"
                    style={{
                      backgroundColor: estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                      border: estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                    }}
                  >
                    <div className="flex items-center gap-2">
                      {estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? (
                        <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-green-500" />
                      ) : (
                        <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-red-500 rotate-180" />
                      )}
                      <p className={`text-xl md:text-2xl font-black ${estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? 'text-green-500' : 'text-red-500'}`}>
                        {estatisticas.mediaPrimeira > 0 ? (estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? '+' : '') + (((estatisticas.mediaUltima - estatisticas.mediaPrimeira) / estatisticas.mediaPrimeira) * 100).toFixed(0) : 0}%
                      </p>
                    </div>
                    <p className={`text-xs font-medium ${estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? 'text-green-400' : 'text-red-400'}`}>
                      {estatisticas.mediaUltima > estatisticas.mediaPrimeira ? 'Evoluindo' : estatisticas.mediaUltima < estatisticas.mediaPrimeira ? 'Em Queda' : 'Estável'}
                    </p>
                  </div>
                )}

                {/* Modulo Escolinha — resumo das avaliacoes rapidas.
                    Aparece sempre que existirem, com destaque quando o atleta so tem essas.
                    Sem isso, atleta so-rapida caia em "Selecione um atleta" perpetuo. */}
                {avaliacoesRapidas.length > 0 && (() => {
                  const ord = [...avaliacoesRapidas].sort((a, b) => a.data_avaliacao.localeCompare(b.data_avaliacao))
                  const ultima = ord[ord.length - 1]
                  const faixaLabel = FAIXAS.find(f => f.key === ultima.faixa)?.label ?? ultima.faixa
                  return (
                    <div className="mt-4 rounded-xl p-3 md:p-4" style={{ backgroundColor: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.35)' }}>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400 mb-1">Módulo Escolinha</p>
                          <p className="text-sm text-slate-200">
                            <b className="text-white">{avaliacoesRapidas.length} avaliação{avaliacoesRapidas.length !== 1 ? 'ões' : ''} rápida{avaliacoesRapidas.length !== 1 ? 's' : ''}</b> — última em {new Date(ultima.data_avaliacao + 'T12:00:00').toLocaleDateString('pt-BR')}, faixa <b>{faixaLabel}</b>.
                          </p>
                          {usaBoletimRapido && (
                            <p className="text-xs text-slate-400 mt-1">Este atleta ainda não tem avaliação CBF completa — use o boletim rápido no botão abaixo.</p>
                          )}
                        </div>
                        <Link href="/avaliacao-rapida">
                          <button className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium shrink-0" style={{ backgroundColor: '#334155', border: '1px solid #64748b', color: '#e2e8f0' }}>
                            <Star className="w-4 h-4 text-blue-400" />
                            <span className="hidden sm:inline">Nova avaliação rápida</span>
                            <span className="sm:hidden">Nova</span>
                          </button>
                        </Link>
                      </div>
                    </div>
                  )
                })()}

                {/* Ações: parecer + IA + dossiê */}
                {avaliacoes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleAnaliseGratis}
                      className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl font-medium text-sm transition-colors"
                      style={{ background: 'linear-gradient(135deg, #8b5cf6, #06b6d4)', color: '#fff' }}
                      title="Gerar análise técnica do atleta"
                    >
                      <Sparkles className="w-4 h-4 md:w-5 md:h-5" />
                      <span className="hidden sm:inline">Análise</span>
                    </button>
                    <button
                      onClick={handleAnaliseIA}
                      disabled={loadingIA}
                      className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl font-medium text-sm transition-colors disabled:opacity-50"
                      style={{ backgroundColor: '#334155', border: '1px solid #7c3aed', color: '#e2e8f0' }}
                      title="Parecer escrito pela IA a partir destes dados (o botão Análise ao lado é por regras, sem custo)"
                    >
                      <Sparkles className="w-4 h-4 md:w-5 md:h-5 text-violet-400" />
                      <span className="hidden sm:inline">{loadingIA ? 'Gerando...' : 'Análise IA'}</span>
                    </button>
                    <button
                      onClick={handleExportarDossie}
                      className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl font-medium text-sm transition-colors"
                      style={{ backgroundColor: '#334155', border: '1px solid #64748b', color: '#e2e8f0' }}
                      title="Gerar dossiê em PDF"
                    >
                      <FileDown className="w-4 h-4 md:w-5 md:h-5 text-amber-400" />
                      <span className="hidden sm:inline">Dossiê PDF</span>
                    </button>
                    <button
                      onClick={handleGerarLink}
                      disabled={gerandoLink}
                      className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl font-medium text-sm transition-colors disabled:opacity-50"
                      style={{ backgroundColor: '#334155', border: '1px solid #64748b', color: '#e2e8f0' }}
                      title="Gerar link compartilhável do dossiê (para enviar ao empresário)"
                    >
                      <Share2 className="w-4 h-4 md:w-5 md:h-5 text-cyan-400" />
                      <span className="hidden sm:inline">{gerandoLink ? 'Gerando...' : 'Gerar link'}</span>
                    </button>
                  </div>
                )}

                {/* Botoes de Boletim do Pai — aparecem se existir qualquer avaliacao
                    (CBF classica OU rapida do modulo Escolinha). Sem isso, atleta com
                    so avaliacoes_rapidas nao teria como gerar boletim (bug critico do
                    revisor: o wrapper acima era gated por `avaliacoes.length > 0`). */}
                {(avaliacoes.length > 0 || avaliacoesRapidas.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <button
                      onClick={handleExportarBoletim}
                      className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl font-medium text-sm transition-colors"
                      style={{ backgroundColor: '#1e3a8a', border: '1px solid #3b82f6', color: '#e2e8f0' }}
                      title={usaBoletimRapido ? 'Boletim do pai (versão rápida, dimensões da faixa)' : 'Boletim do pai (versão CBF, curva por idade)'}
                    >
                      <FileText className="w-4 h-4 md:w-5 md:h-5 text-emerald-400" />
                      <span className="hidden sm:inline">Boletim do pai{usaBoletimRapido ? ' (rápido)' : ''}</span>
                    </button>
                    <button
                      onClick={handleGerarLinkBoletim}
                      disabled={gerandoLinkBoletim}
                      className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl font-medium text-sm transition-colors disabled:opacity-50"
                      style={{ backgroundColor: '#1e3a8a', border: '1px solid #3b82f6', color: '#e2e8f0' }}
                      title="Gerar link compartilhável do boletim (para enviar ao pai)"
                    >
                      <Share2 className="w-4 h-4 md:w-5 md:h-5 text-emerald-400" />
                      <span className="hidden sm:inline">{gerandoLinkBoletim ? 'Gerando...' : 'Link do boletim'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Link do boletim */}
              {linkBoletim && (
                <div className="mt-3 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2" style={{ backgroundColor: '#0f172a', border: '1px solid #10b98155' }}>
                  <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium shrink-0">
                    <Check className="w-4 h-4" /> Link do boletim gerado (copiado):
                  </div>
                  <input
                    readOnly
                    value={linkBoletim}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded-lg text-slate-200 bg-slate-800 border border-slate-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => { navigator.clipboard?.writeText(linkBoletim) }} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 transition-colors"><Copy className="w-3.5 h-3.5" />Copiar</button>
                    <a href={linkBoletim} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 transition-colors">Abrir</a>
                  </div>
                </div>
              )}

              {/* Boletins compartilhados */}
              {boletinsAtleta.length > 0 && (
                <div className="mt-3 rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                  <p className="text-[11px] font-medium text-slate-400 mb-2 flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Boletins do pai deste atleta ({boletinsAtleta.length})</p>
                  <ul className="space-y-1.5">
                    {boletinsAtleta.map((d) => (
                      <li key={d.id} className="flex items-center gap-2 text-xs">
                        <span className="text-slate-500 tabular-nums shrink-0">{new Date(d.criado_em).toLocaleDateString('pt-BR')} {new Date(d.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="text-slate-600 truncate flex-1 hidden sm:inline">/boletim/{d.id.slice(0, 8)}…</span>
                        <a href={`/boletim/${d.id}`} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 transition-colors shrink-0">Abrir</a>
                        <button onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/boletim/${d.id}`) }} className="px-2 py-1 rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 transition-colors shrink-0">Copiar</button>
                        <button onClick={() => handleRevogarBoletim(d.id)} className="px-2 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors shrink-0">Revogar</button>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[10px] text-slate-600 mt-2">Revogar apaga o link — quem tiver a URL deixa de conseguir abrir.</p>
                </div>
              )}

              {/* Link compartilhável gerado */}
              {linkDossie && (
                <div className="mt-3 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2" style={{ backgroundColor: '#0f172a', border: '1px solid #22d3ee55' }}>
                  <div className="flex items-center gap-2 text-cyan-400 text-xs font-medium shrink-0">
                    <Check className="w-4 h-4" /> Link gerado (copiado):
                  </div>
                  <input
                    readOnly
                    value={linkDossie}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded-lg text-slate-200 bg-slate-800 border border-slate-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => { navigator.clipboard?.writeText(linkDossie) }} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 transition-colors"><Copy className="w-3.5 h-3.5" />Copiar</button>
                    <a href={linkDossie} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 transition-colors">Abrir</a>
                  </div>
                </div>
              )}

              {/* Dossiês compartilhados (gerenciar / revogar) */}
              {dossiesAtleta.length > 0 && (
                <div className="mt-3 rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                  <p className="text-[11px] font-medium text-slate-400 mb-2 flex items-center gap-1"><Share2 className="w-3.5 h-3.5" /> Dossiês compartilhados deste atleta ({dossiesAtleta.length})</p>
                  <ul className="space-y-1.5">
                    {dossiesAtleta.map((d) => (
                      <li key={d.id} className="flex items-center gap-2 text-xs">
                        <span className="text-slate-500 tabular-nums shrink-0">{new Date(d.criado_em).toLocaleDateString('pt-BR')} {new Date(d.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="text-slate-600 truncate flex-1 hidden sm:inline">/dossie/{d.id.slice(0, 8)}…</span>
                        <a href={`/dossie/${d.id}`} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 transition-colors shrink-0">Abrir</a>
                        <button onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/dossie/${d.id}`) }} className="px-2 py-1 rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 transition-colors shrink-0">Copiar</button>
                        <button onClick={() => handleRevogarDossie(d.id)} className="px-2 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors shrink-0">Revogar</button>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[10px] text-slate-600 mt-2">Revogar apaga o link — quem tiver a URL deixa de conseguir abrir.</p>
                </div>
              )}
            </div>
          )}

          {/* Resultado da análise por IA */}
          {(analiseIA || erroIA || loadingIA) && (
            <div className="rounded-2xl p-4 md:p-6 shadow-sm mb-4 md:mb-6" style={{ backgroundColor: '#1e293b', border: '1px solid #7c3aed55' }}>
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 md:w-5 md:h-5 text-violet-400" />
                <h3 className="text-base md:text-lg font-semibold text-slate-100">Análise do Atleta</h3>
                <span className="text-[10px] text-slate-500">gerada a partir dos dados</span>
              </div>
              {loadingIA && <p className="text-sm text-slate-400">Gerando análise... isso pode levar alguns segundos.</p>}
              {erroIA && <p className="text-sm text-red-400">{erroIA}</p>}
              {analiseIA && (
                <div className="space-y-2">
                  {analiseIA.split('\n').filter(l => l.trim()).map((linha, i) => {
                    if (linha.startsWith('## ')) {
                      return <h4 key={i} className="text-sm md:text-base font-bold text-violet-300 mt-3">{linha.replace(/^##\s*/, '')}</h4>
                    }
                    const semMarcacao = linha.replace(/^[-*]\s*/, '• ').replace(/\*\*/g, '')
                    return <p key={i} className="text-sm text-slate-300 leading-relaxed">{semMarcacao}</p>
                  })}
                </div>
              )}
            </div>
          )}

          {avaliacoes.length === 0 ? (
            <div className="bg-slate-800 rounded-2xl p-12 shadow-sm border border-slate-700 text-center">
              <BarChart3 className="w-16 h-16 text-slate-500 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-slate-100 mb-2">Nenhuma Avaliação</h3>
              <p className="text-slate-400 mb-4">Este atleta ainda não possui avaliações registradas.</p>
              <Link
                href="/avaliacoes/nova"
                className="inline-flex items-center gap-2 bg-amber-500 text-slate-900 px-4 py-2 rounded-xl font-medium hover:bg-amber-400 transition-colors"
              >
                <Star className="w-5 h-5" />
                Criar Primeira Avaliação
              </Link>
            </div>
          ) : (
            <>
              {/* Alertas automáticos (pontos de atenção) */}
              {alertas.length > 0 && (
                <div className="mb-4 rounded-2xl p-4 md:p-5" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <h3 className="text-base md:text-lg font-semibold text-slate-100 mb-3 flex items-center gap-1">⚠️ Pontos de atenção<InfoTip text="O sistema aponta sozinho o que merece o seu olhar: nível abaixo do esperado pra idade, avaliação desatualizada, queda física, leitura de maturação e destaques positivos. Priorizados por urgência." /></h3>
                  <ul className="space-y-2">
                    {alertas.map((a, i) => {
                      const cor = a.severidade === 'alta' ? '#f87171' : a.severidade === 'media' ? '#fbbf24' : a.severidade === 'positiva' ? '#4ade80' : '#22d3ee'
                      return (
                        <li key={i} className="flex items-start gap-2.5 text-sm">
                          <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: cor }} />
                          <span className="text-slate-300">{a.texto}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {/* Tabs Geral / CBF / OFE / DEF */}
              <div className="flex gap-1 md:gap-2 mb-4 overflow-x-auto pb-1">
                <button
                  onClick={() => setActiveTab('geral')}
                  className="flex-1 min-w-[70px] flex items-center justify-center gap-1 md:gap-2 px-2 md:px-3 py-2 rounded-xl text-xs md:text-sm font-medium transition-all whitespace-nowrap"
                  style={activeTab === 'geral' ? { backgroundColor: '#8b5cf6', color: '#ffffff' } : { backgroundColor: '#334155', color: '#94a3b8', border: '1px solid #475569' }}
                >
                  <span className="hidden sm:inline">📊</span> Geral
                </button>
                <button
                  onClick={() => setActiveTab('cbf')}
                  className="flex-1 min-w-[70px] flex items-center justify-center gap-1 md:gap-2 px-2 md:px-3 py-2 rounded-xl text-xs md:text-sm font-medium transition-all whitespace-nowrap"
                  style={activeTab === 'cbf' ? { backgroundColor: '#f59e0b', color: '#0f172a' } : { backgroundColor: '#334155', color: '#94a3b8', border: '1px solid #475569' }}
                >
                  <span className="hidden sm:inline">⚽</span> CBF
                </button>
                <button
                  onClick={() => setActiveTab('ofe')}
                  className="flex-1 min-w-[70px] flex items-center justify-center gap-1 md:gap-2 px-2 md:px-3 py-2 rounded-xl text-xs md:text-sm font-medium transition-all whitespace-nowrap"
                  style={activeTab === 'ofe' ? { backgroundColor: '#22c55e', color: '#0f172a' } : { backgroundColor: '#334155', color: '#94a3b8', border: '1px solid #475569' }}
                >
                  <span className="hidden sm:inline">↗️</span> OFE
                </button>
                <button
                  onClick={() => setActiveTab('def')}
                  className="flex-1 min-w-[70px] flex items-center justify-center gap-1 md:gap-2 px-2 md:px-3 py-2 rounded-xl text-xs md:text-sm font-medium transition-all whitespace-nowrap"
                  style={activeTab === 'def' ? { backgroundColor: '#ef4444', color: '#ffffff' } : { backgroundColor: '#334155', color: '#94a3b8', border: '1px solid #475569' }}
                >
                  <span className="hidden sm:inline">🛡️</span> DEF
                </button>
              </div>

              {/* Linha 1: Radar + Evolução ao Longo do Tempo */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-4 md:mb-6">
                {/* Radar Chart */}
                <div className="rounded-2xl p-4 md:p-6 shadow-sm" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex items-center gap-2 mb-3 md:mb-4">
                    <Trophy className="w-4 h-4 md:w-5 md:h-5" style={{ color: activeTab === 'geral' ? '#8b5cf6' : activeTab === 'cbf' ? '#f59e0b' : activeTab === 'ofe' ? '#22c55e' : '#ef4444' }} />
                    <h3 className="text-base md:text-lg font-semibold text-slate-100 inline-flex items-center gap-1">
                      Radar {activeTab === 'geral' ? 'Geral' : activeTab === 'cbf' ? 'CBF' : activeTab === 'ofe' ? 'Ofensivo' : 'Defensivo'}
                      <InfoTip text="São 20 dimensões, nota de 1 a 5, em 3 grupos: CBF = 8 fundamentos individuais (força, velocidade, técnica, dinâmica, inteligência, 1v1, atitude, potencial); Ofensivos = 6 princípios com a bola; Defensivos = 6 princípios sem a bola. 'Geral' mostra as 20 juntas. Quanto mais 'cheio' o radar, melhor." />
                    </h3>
                  </div>
                  <div className="h-[220px] md:h-[280px]">
                    <Radar data={radarData} options={radarOptions} />
                  </div>
                  {avaliacaoSelecionada && (
                    <p className="text-xs text-slate-400 text-center mt-2">
                      Avaliação de {new Date(avaliacaoSelecionada.data_avaliacao + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </p>
                  )}
                </div>

                {/* Grafico de Evolução (Barras - estilo momento de ataque) */}
                <div className="rounded-2xl p-4 md:p-6 shadow-sm" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-amber-500" />
                      <h3 className="text-base md:text-lg font-semibold text-slate-100">Evolução</h3>
                      <span className="text-xs text-slate-500 hidden sm:inline">(1ª vs última)</span>
                    </div>
                    <div className="flex items-center gap-2 md:gap-3 text-[10px] md:text-xs">
                      <div className="flex items-center gap-1">
                        <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, backgroundColor: '#22c55e' }} />
                        <span className="text-slate-400">Melhorou</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, backgroundColor: '#64748b' }} />
                        <span className="text-slate-400">Igual</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, backgroundColor: '#ef4444' }} />
                        <span className="text-slate-400">Piorou</span>
                      </div>
                    </div>
                  </div>

                  {avaliacoes.length < 2 ? (
                    <div className="h-[180px] md:h-[240px] flex items-center justify-center text-slate-500 text-sm">
                      Necessário pelo menos 2 avaliações para comparar evolução
                    </div>
                  ) : (
                    <div className="h-[180px] md:h-[240px]">
                      <Bar data={evolucaoBarData} options={evolucaoBarOptions as object} />
                    </div>
                  )}
                </div>
              </div>

              {/* Linha 2: Resumo (3 cards) e Destaques */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-4 md:mb-6">
                {/* Coluna 1: 3 cards empilhados */}
                <div className="flex flex-col gap-3">
                  {/* Card 1: Médias */}
                  <div className="flex-1 rounded-2xl p-3 md:p-4 shadow-sm" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                    {mediaPorGrupo && (
                      <div className="w-full">
                        <div className="flex items-center gap-2 mb-3 md:mb-0">
                          <BarChart3 className="w-4 h-4 md:w-5 md:h-5 text-violet-500" />
                          <h3 className="text-base md:text-lg font-semibold text-slate-100 inline-flex items-center gap-1">Médias<InfoTip text="Média das notas (escala 1 a 5) da última avaliação, separada por grupo: CBF (fundamentos), Ofensivo, Defensivo e a Geral (as 20 juntas). É a nota técnica do atleta — não confundir com os índices IDA/IDP, que vão de 0 a 100." /></h3>
                        </div>
                        <div className="flex items-center justify-around md:justify-center gap-3 md:gap-6 mt-2">
                          <div className="flex flex-col items-center">
                            <div className="relative" style={{ width: 40, height: 40 }}>
                              <svg className="-rotate-90" width="40" height="40" viewBox="0 0 40 40">
                                <circle cx="20" cy="20" r="16" stroke="#334155" strokeWidth="3" fill="none" />
                                <circle cx="20" cy="20" r="16" stroke="#8b5cf6" strokeWidth="3" fill="none"
                                  strokeDasharray={`${(mediaGeral / 5) * 100} 100`} strokeLinecap="round" />
                              </svg>
                              <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-[10px] md:text-xs font-bold text-violet-500">{mediaGeral.toFixed(1)}</span>
                              </div>
                            </div>
                            <span className="text-[9px] md:text-[10px] text-slate-500 mt-1">Geral</span>
                          </div>
                          <div className="flex flex-col items-center">
                            <div className="relative" style={{ width: 40, height: 40 }}>
                              <svg className="-rotate-90" width="40" height="40" viewBox="0 0 40 40">
                                <circle cx="20" cy="20" r="16" stroke="#334155" strokeWidth="3" fill="none" />
                                <circle cx="20" cy="20" r="16" stroke="#f59e0b" strokeWidth="3" fill="none"
                                  strokeDasharray={`${(mediaPorGrupo.cbf / 5) * 100} 100`} strokeLinecap="round" />
                              </svg>
                              <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-[10px] md:text-xs font-bold text-amber-500">{mediaPorGrupo.cbf.toFixed(1)}</span>
                              </div>
                            </div>
                            <span className="text-[9px] md:text-[10px] text-slate-500 mt-1">CBF</span>
                          </div>
                          <div className="flex flex-col items-center">
                            <div className="relative" style={{ width: 40, height: 40 }}>
                              <svg className="-rotate-90" width="40" height="40" viewBox="0 0 40 40">
                                <circle cx="20" cy="20" r="16" stroke="#334155" strokeWidth="3" fill="none" />
                                <circle cx="20" cy="20" r="16" stroke="#22c55e" strokeWidth="3" fill="none"
                                  strokeDasharray={`${(mediaPorGrupo.ofe / 5) * 100} 100`} strokeLinecap="round" />
                              </svg>
                              <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-[10px] md:text-xs font-bold text-green-500">{mediaPorGrupo.ofe.toFixed(1)}</span>
                              </div>
                            </div>
                            <span className="text-[9px] md:text-[10px] text-slate-500 mt-1">OFE</span>
                          </div>
                          <div className="flex flex-col items-center">
                            <div className="relative" style={{ width: 40, height: 40 }}>
                              <svg className="-rotate-90" width="40" height="40" viewBox="0 0 40 40">
                                <circle cx="20" cy="20" r="16" stroke="#334155" strokeWidth="3" fill="none" />
                                <circle cx="20" cy="20" r="16" stroke="#ef4444" strokeWidth="3" fill="none"
                                  strokeDasharray={`${(mediaPorGrupo.def / 5) * 100} 100`} strokeLinecap="round" />
                              </svg>
                              <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-[10px] md:text-xs font-bold text-red-500">{mediaPorGrupo.def.toFixed(1)}</span>
                              </div>
                            </div>
                            <span className="text-[9px] md:text-[10px] text-slate-500 mt-1">DEF</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card 2: Perfil */}
                  <div className="flex-1 rounded-2xl p-3 md:p-4 shadow-sm" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                    {perfilAtleta && (
                      <div className="w-full">
                        <div className="flex items-center gap-2 mb-3">
                          <Scale className="w-4 h-4 md:w-5 md:h-5 text-cyan-500" />
                          <h3 className="text-base md:text-lg font-semibold text-slate-100">Perfil</h3>
                        </div>
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-full flex items-center gap-2 md:gap-3">
                            <span className="text-[10px] md:text-xs font-bold text-green-400">OFE</span>
                            <div className="flex-1 h-6 md:h-7 rounded-full overflow-hidden flex shadow-lg" style={{ backgroundColor: '#1e293b', border: '2px solid #475569' }}>
                              <div
                                className="h-full flex items-center justify-center transition-all duration-500"
                                style={{
                                  width: `${perfilAtleta.percentOfe}%`,
                                  background: 'linear-gradient(90deg, #10b981 0%, #22c55e 50%, #4ade80 100%)',
                                  boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.3), 0 0 10px rgba(34,197,94,0.5)'
                                }}
                              >
                                <span className="text-[10px] md:text-xs font-bold text-white drop-shadow">{perfilAtleta.ofe.toFixed(1)}</span>
                              </div>
                              <div
                                className="h-full flex items-center justify-center transition-all duration-500"
                                style={{
                                  width: `${perfilAtleta.percentDef}%`,
                                  background: 'linear-gradient(90deg, #f87171 0%, #ef4444 50%, #dc2626 100%)',
                                  boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.3), 0 0 10px rgba(239,68,68,0.5)'
                                }}
                              >
                                <span className="text-[10px] md:text-xs font-bold text-white drop-shadow">{perfilAtleta.def.toFixed(1)}</span>
                              </div>
                            </div>
                            <span className="text-[10px] md:text-xs font-bold text-red-400">DEF</span>
                          </div>
                          <span className="text-xs md:text-sm font-medium text-slate-100 mt-2">
                            {perfilAtleta.percentOfe > 55 ? '↗️ Atleta Ofensivo' : perfilAtleta.percentDef > 55 ? '🛡️ Atleta Defensivo' : '⚖️ Atleta Equilibrado'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card 3: Evolução */}
                  <div className="flex-1 rounded-2xl p-3 md:p-4 shadow-sm overflow-hidden" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                    {estatisticas ? (
                      <div className="w-full">
                        <div className="flex items-center gap-2 mb-2 md:mb-3">
                          <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-amber-500" />
                          <h3 className="text-base md:text-lg font-semibold text-slate-100">Evolução</h3>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 md:gap-2">
                          <div
                            className="flex flex-col items-center p-2 rounded-lg"
                            style={{ background: 'linear-gradient(180deg, rgba(34,197,94,0.2) 0%, rgba(34,197,94,0.05) 100%)', border: '1px solid rgba(34,197,94,0.3)' }}
                          >
                            <span className="text-lg font-bold text-green-400">{estatisticas.melhoraram}</span>
                            <span className="text-[9px] text-green-400/70 text-center leading-tight">Melhoraram</span>
                          </div>
                          <div
                            className="flex flex-col items-center p-2 rounded-lg"
                            style={{ background: 'linear-gradient(180deg, rgba(239,68,68,0.2) 0%, rgba(239,68,68,0.05) 100%)', border: '1px solid rgba(239,68,68,0.3)' }}
                          >
                            <span className="text-lg font-bold text-red-400">{estatisticas.pioraram}</span>
                            <span className="text-[9px] text-red-400/70 text-center leading-tight">Pioraram</span>
                          </div>
                          <div
                            className="flex flex-col items-center p-2 rounded-lg"
                            style={{ background: 'linear-gradient(180deg, rgba(100,116,139,0.2) 0%, rgba(100,116,139,0.05) 100%)', border: '1px solid rgba(100,116,139,0.3)' }}
                          >
                            <span className="text-lg font-bold text-slate-400">{estatisticas.estagnaram}</span>
                            <span className="text-[9px] text-slate-400/70 text-center leading-tight">Estáveis</span>
                          </div>
                          <div
                            className="flex flex-col items-center p-2 rounded-lg"
                            style={{
                              background: estatisticas.mediaUltima >= estatisticas.mediaPrimeira
                                ? 'linear-gradient(180deg, rgba(245,158,11,0.2) 0%, rgba(245,158,11,0.05) 100%)'
                                : 'linear-gradient(180deg, rgba(239,68,68,0.2) 0%, rgba(239,68,68,0.05) 100%)',
                              border: estatisticas.mediaUltima >= estatisticas.mediaPrimeira
                                ? '1px solid rgba(245,158,11,0.3)'
                                : '1px solid rgba(239,68,68,0.3)'
                            }}
                          >
                            <span className={`text-lg font-bold ${estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? 'text-amber-400' : 'text-red-400'}`}>
                              {estatisticas.mediaPrimeira > 0 ? (estatisticas.mediaUltima >= estatisticas.mediaPrimeira ? '+' : '') + (((estatisticas.mediaUltima - estatisticas.mediaPrimeira) / estatisticas.mediaPrimeira) * 100).toFixed(0) : 0}%
                            </span>
                            <span className="text-[9px] text-slate-400 text-center leading-tight">Evolução</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center w-full">
                        <div className="flex items-center gap-2">
                          <TrendingUp className="w-5 h-5 text-amber-500" />
                          <h3 className="text-lg font-semibold text-slate-100">Evolução</h3>
                        </div>
                        <span className="flex-1 text-center text-xs text-slate-500">Necessário 2+ avaliações</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Coluna 2: Destaques */}
                <div className="rounded-2xl p-4 md:p-6 shadow-sm" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex items-center gap-2 mb-3 md:mb-4">
                    <BarChart3 className="w-4 h-4 md:w-5 md:h-5 text-green-400" />
                    <h3 className="text-base md:text-lg font-semibold text-slate-100">Destaques</h3>
                  </div>
                  {maioresEvolucoes && avaliacoes.length >= 2 ? (
                    <div className="space-y-4">
                      {/* Top 3 Evolução */}
                      <div>
                        <p className="text-xs text-green-400 font-medium mb-2 flex items-center gap-1">
                          <span>↑</span> Maiores Evoluções
                        </p>
                        <div className="space-y-1.5">
                          {maioresEvolucoes.slice(0, 3).map((d, idx) => (
                            <div
                              key={d.key}
                              className="flex items-center gap-2 p-2 rounded-lg"
                              style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)' }}
                            >
                              <div
                                className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold"
                                style={{ backgroundColor: '#22c55e', color: '#fff' }}
                              >
                                {idx + 1}
                              </div>
                              <span className="text-sm text-slate-200 flex-1 truncate">{d.label}</span>
                              <span className="text-xs text-slate-500">{d.primeira.toFixed(1)}→{d.ultima.toFixed(1)}</span>
                              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-green-500/20 text-green-400">
                                +{d.evolucao.toFixed(1)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Top 3 Queda */}
                      <div>
                        <p className="text-xs text-red-400 font-medium mb-2 flex items-center gap-1">
                          <span>↓</span> Pontos de Atenção
                        </p>
                        <div className="space-y-1.5">
                          {maioresEvolucoes.slice(-3).reverse().filter(d => d.evolucao <= 0 || maioresEvolucoes.indexOf(d) >= maioresEvolucoes.length - 3).map((d, idx) => (
                            <div
                              key={d.key}
                              className="flex items-center gap-2 p-2 rounded-lg"
                              style={{ backgroundColor: d.evolucao < 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(100, 116, 139, 0.1)' }}
                            >
                              <div
                                className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold"
                                style={{ backgroundColor: d.evolucao < 0 ? '#ef4444' : '#64748b', color: '#fff' }}
                              >
                                {idx + 1}
                              </div>
                              <span className="text-sm text-slate-200 flex-1 truncate">{d.label}</span>
                              <span className="text-xs text-slate-500">{d.primeira.toFixed(1)}→{d.ultima.toFixed(1)}</span>
                              <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${d.evolucao < 0 ? 'bg-red-500/20 text-red-400' : 'bg-slate-700 text-slate-400'}`}>
                                {d.evolucao > 0 ? '+' : ''}{d.evolucao.toFixed(1)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="h-[280px] flex items-center justify-center">
                      <p className="text-slate-500 text-sm">Necessário pelo menos 2 avaliações</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Aderência ao perfil da posição (nota ponderada) — mostra com qualquer avaliação técnica */}
              {aderenciaPosicao?.disponivel && aderenciaPosicao.grupo !== 'GERAL' && (
                <div className="mb-4 md:mb-6 rounded-2xl p-4 md:p-5" style={{ backgroundColor: '#1e293b', border: '1px solid #f59e0b55' }}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-base md:text-lg font-semibold text-slate-100 inline-flex items-center gap-1">
                      🎯 Aderência ao perfil de {aderenciaPosicao.grupoLabel}
                      <InfoTip text="Cada posição valoriza dimensões diferentes. Esta nota (0–5) pondera as 20 dimensões pelo peso que a função exige — no atacante, finalização e 1v1 pesam mais; no zagueiro, contenção e duelo. Mede 'jogador para a posição' melhor que a média simples." />
                    </h3>
                    <div className="text-right shrink-0">
                      <span className="text-2xl md:text-3xl font-black text-amber-400">{aderenciaPosicao.nota.toFixed(1).replace('.', ',')}</span>
                      <span className="text-[10px] md:text-xs text-slate-500"> /5 · {aderenciaPosicao.classificacao}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 mb-3">
                    Nota ponderada pelo que a posição exige (média simples: {aderenciaPosicao.notaFlat.toFixed(1).replace('.', ',')}). Abaixo, as maiores exigências da função e a nota do atleta em cada uma.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5">
                    {aderenciaPosicao.requisitos.map((r) => {
                      const cor = r.valor >= 4 ? '#4ade80' : r.valor >= 3 ? '#fbbf24' : r.valor >= 2 ? '#fb923c' : '#f87171'
                      return (
                        <div key={r.chave} className="flex items-center gap-2">
                          <span className="text-[10px] md:text-[11px] text-slate-400 w-28 md:w-32 flex-shrink-0 truncate">{r.label}</span>
                          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#0f172a' }}>
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (r.valor / 5) * 100)}%`, backgroundColor: cor }} />
                          </div>
                          <span className="text-[10px] md:text-[11px] font-bold w-6 text-right tabular-nums" style={{ color: cor }}>{r.valor.toFixed(1).replace('.', ',')}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Nível técnico vs esperado para a idade/posição */}
              {comparacaoBenchmark?.disponivel && (
                <div className="mb-4 md:mb-6 rounded-2xl p-4 md:p-5" style={{ backgroundColor: '#1e293b', border: '1px solid #06b6d455' }}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <h3 className="text-base md:text-lg font-semibold text-slate-100 inline-flex items-center gap-1">
                      🎯 Nível técnico vs esperado para a idade
                      <InfoTip text="Compara cada dimensão com o NÍVEL ESPERADO para a idade (categoria) e a posição do atleta — referência de CBF/FIFA/centros de formação. Verde = acima do esperado, âmbar = no nível, vermelho = abaixo. Responde 'em que pé ele está para a idade dele'." />
                    </h3>
                    <span className="text-[10px] md:text-xs text-slate-500">{comparacaoBenchmark.categoria} · {comparacaoBenchmark.posicao}</span>
                  </div>
                  <div className="flex items-center gap-4 flex-wrap mb-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl md:text-3xl font-black text-cyan-400">{comparacaoBenchmark.mediaAtleta.toFixed(1).replace('.', ',')}</span>
                      <span className="text-xs text-slate-500">atleta</span>
                      <span className="text-slate-600">vs</span>
                      <span className="text-lg font-bold text-slate-300">{comparacaoBenchmark.mediaBenchmark.toFixed(1).replace('.', ',')}</span>
                      <span className="text-xs text-slate-500">esperado</span>
                    </div>
                    <span className="text-sm font-bold px-2 py-0.5 rounded-lg" style={{ backgroundColor: comparacaoBenchmark.diferencaMedia >= 0 ? 'rgba(34,197,94,.15)' : 'rgba(239,68,68,.15)', color: comparacaoBenchmark.diferencaMedia >= 0 ? '#4ade80' : '#f87171' }}>
                      {comparacaoBenchmark.diferencaMedia >= 0 ? '+' : ''}{comparacaoBenchmark.diferencaMedia.toFixed(1).replace('.', ',')} vs esperado
                    </span>
                    <span className="text-[11px] text-slate-400">
                      <b className="text-green-400">{comparacaoBenchmark.acima}</b> acima · <b className="text-amber-400">{comparacaoBenchmark.dentro}</b> no nível · <b className="text-red-400">{comparacaoBenchmark.abaixo}</b> abaixo
                    </span>
                  </div>
                  <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(62px, 1fr))' }}>
                    {comparacaoBenchmark.dimensoes.map((d) => {
                      const base = d.status === 'acima' ? '34,197,94' : d.status === 'abaixo' ? '239,68,68' : '245,158,11'
                      const intensidade = Math.min(1, 0.35 + Math.abs(d.diferenca) / 2)
                      return (
                        <div key={d.key} title={`${d.label}: ${d.valor.toFixed(1)} (esperado ${d.benchmark.toFixed(1)}, ${d.diferenca >= 0 ? '+' : ''}${d.diferenca.toFixed(1)})`}
                          className="rounded-lg px-1 py-2 text-center" style={{ backgroundColor: `rgba(${base}, ${intensidade})`, border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div className="text-[10px] font-bold text-white/90 truncate">{d.short}</div>
                          <div className="text-sm font-black text-white tabular-nums leading-tight">{d.valor.toFixed(1)}</div>
                          <div className="text-[9px] text-white/75 tabular-nums">{d.diferenca >= 0 ? '+' : ''}{d.diferenca.toFixed(1)}</div>
                        </div>
                      )
                    })}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">Nota do atleta em cima, diferença para o esperado embaixo. Passe o mouse para ver o valor esperado.</p>
                </div>
              )}

              {/* Evolução vs nível esperado */}
              {evoVsEsperado && (
                <div className="mb-4 md:mb-6 rounded-2xl p-4 md:p-5" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <h3 className="text-base md:text-lg font-semibold text-slate-100 mb-1 flex items-center gap-1">📈 Evolução vs nível esperado<InfoTip text="Média geral do atleta a cada avaliação (linha cheia) contra o nível esperado para a idade/posição (linha tracejada). A pergunta de ouro do desenvolvimento: ele está encurtando a distância — ou já passou — do nível esperado?" /></h3>
                  <p className="text-[11px] text-slate-400 mb-3">Se a linha do atleta sobe em direção (ou acima) da tracejada, está evoluindo na direção certa.</p>
                  <div className="h-[220px]">
                    <Line
                      data={evoVsEsperado}
                      options={{
                        responsive: true, maintainAspectRatio: false,
                        scales: { y: { min: 0, max: 5, ticks: { stepSize: 1, color: '#94a3b8' }, grid: { color: '#334155' } }, x: { ticks: { color: '#94a3b8' }, grid: { color: '#334155' } } },
                        plugins: { legend: { position: 'bottom' as const, labels: { color: '#e2e8f0', boxWidth: 12, font: { size: 11 } } } },
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Ranking percentil vs pares de mesma posição */}
              {percentis.length > 0 && (
                <div className="mb-4 md:mb-6 rounded-2xl p-4 md:p-5" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-base md:text-lg font-semibold text-slate-100 inline-flex items-center gap-1">
                      📊 Ranking percentil
                      <InfoTip text="Onde o atleta está em relação aos pares de mesma posição. P75 = melhor que 75% deles. Compara cada dimensão com a média de todos os atletas da mesma função (mínimo 3 para ser confiável). Ordenado do ponto mais forte ao mais fraco." />
                    </h3>
                    <span className="text-[10px] md:text-xs text-slate-500">vs {Math.max(...percentis.map(m => m.n))} atletas da posição</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mb-3">Posição relativa entre os pares. Quanto mais à direita (verde), mais o atleta se destaca naquela dimensão.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5">
                    {percentis.map((m) => (
                      <div key={m.chave} className="flex items-center gap-2">
                        <span className="text-[10px] md:text-[11px] text-slate-400 w-24 md:w-28 flex-shrink-0 truncate">{m.label}</span>
                        <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#0f172a' }}>
                          <div className="h-full rounded-full" style={{ width: `${m.percentil}%`, backgroundColor: corPercentil(m.percentil) }} />
                        </div>
                        <span className="text-[10px] md:text-[11px] font-bold w-8 text-right tabular-nums" style={{ color: corPercentil(m.percentil) }}>P{m.percentil}</span>
                        <span className="text-[9px] text-slate-500 w-20 hidden md:inline truncate">{classificarPercentil(m.percentil)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Estatísticas de Jogo - Minutagem, Gols e Assistências */}
              {(minutosData.total > 0 || golsAssistencias.gols > 0 || golsAssistencias.assistencias > 0) && (
                <div className="rounded-2xl p-4 md:p-6 shadow-sm mb-4 md:mb-6" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}>
                        <BarChart3 className="w-4 h-4 md:w-5 md:h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="text-base md:text-lg font-semibold text-slate-100">Estatísticas de Jogo</h3>
                        <p className="text-xs text-slate-400 hidden sm:block">Minutagem, gols e assistências</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 md:gap-4">
                      {/* Gols */}
                      <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-1.5 md:py-2 rounded-xl" style={{ backgroundColor: '#0f172a', border: '1px solid #22c55e40' }}>
                        <span className="text-base md:text-xl">⚽</span>
                        <div className="text-center">
                          <p className="text-lg md:text-2xl font-black text-green-500">{golsAssistencias.gols}</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase">Gols</p>
                        </div>
                      </div>
                      {/* Assistências */}
                      <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-1.5 md:py-2 rounded-xl" style={{ backgroundColor: '#0f172a', border: '1px solid #3b82f640' }}>
                        <span className="text-base md:text-xl">🎯</span>
                        <div className="text-center">
                          <p className="text-lg md:text-2xl font-black text-blue-500">{golsAssistencias.assistencias}</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase">Assist.</p>
                        </div>
                      </div>
                      {/* Participações em Gols (G+A) */}
                      <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-1.5 md:py-2 rounded-xl" style={{ backgroundColor: '#0f172a', border: '1px solid #a855f740' }}>
                        <span className="text-base md:text-xl">🅖🅐</span>
                        <div className="text-center">
                          <p className="text-lg md:text-2xl font-black text-violet-400">{golsAssistencias.participacoes}</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase inline-flex items-center gap-1">Particip.<InfoTip text="Participações em gol (G+A) = gols + assistências. É a métrica mais usada no mercado para medir o envolvimento direto do atleta na produção ofensiva do time." /></p>
                        </div>
                      </div>
                      {/* Minutagem */}
                      <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-1.5 md:py-2 rounded-xl" style={{ backgroundColor: '#0f172a', border: '1px solid #f59e0b40' }}>
                        <Clock className="w-4 h-4 md:w-5 md:h-5 text-amber-500" />
                        <div className="text-center">
                          <p className="text-lg md:text-2xl font-black text-amber-500">{minutosData.total}&apos;</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase">{minutosData.jogos} jogos</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Gráficos lado a lado */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Gráfico de Minutagem */}
                    {minutagemChartData && minutosData.total > 0 && (
                      <div>
                        <p className="text-xs text-amber-400 font-medium mb-2 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Minutagem por Jogo
                        </p>
                        <div style={{ height: '160px' }}>
                          <Line
                            data={minutagemChartData}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              scales: {
                                y: {
                                  min: 0,
                                  max: 120,
                                  ticks: {
                                    stepSize: 30,
                                    color: '#94a3b8',
                                    callback: (value) => `${value}'`
                                  },
                                  grid: { color: 'rgba(71, 85, 105, 0.3)' }
                                },
                                x: {
                                  ticks: { color: '#e2e8f0', font: { size: 10 } },
                                  grid: { display: false }
                                }
                              },
                              plugins: {
                                legend: { display: false },
                                tooltip: {
                                  backgroundColor: '#0f172a',
                                  titleColor: '#f59e0b',
                                  bodyColor: '#ffffff',
                                  borderColor: '#f59e0b',
                                  borderWidth: 1,
                                  padding: 12,
                                  displayColors: false,
                                  callbacks: {
                                    title: (items) => `📅 ${items[0]?.label || ''}`,
                                    label: (ctx) => `⏱️ ${ctx.raw} minutos jogados`
                                  }
                                }
                              },
                              elements: {
                                point: {
                                  radius: 5,
                                  hoverRadius: 8,
                                  backgroundColor: '#f59e0b',
                                  borderColor: '#1e293b',
                                  borderWidth: 2
                                },
                                line: {
                                  borderWidth: 3,
                                  tension: 0.3
                                }
                              }
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Gráfico de Gols e Assistências */}
                    {golsAssistenciasChartData && (
                      <div>
                        <p className="text-xs text-green-400 font-medium mb-2 flex items-center gap-1">
                          ⚽ Gols e Assistências por Jogo
                        </p>
                        <div style={{ height: '160px' }}>
                          <Bar
                            data={golsAssistenciasChartData}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              scales: {
                                y: {
                                  min: 0,
                                  ticks: {
                                    stepSize: 1,
                                    color: '#94a3b8'
                                  },
                                  grid: { color: 'rgba(71, 85, 105, 0.3)' }
                                },
                                x: {
                                  ticks: { color: '#e2e8f0', font: { size: 10 } },
                                  grid: { display: false }
                                }
                              },
                              plugins: {
                                legend: {
                                  display: true,
                                  position: 'top' as const,
                                  labels: {
                                    color: '#e2e8f0',
                                    boxWidth: 12,
                                    padding: 8,
                                    font: { size: 10 }
                                  }
                                },
                                tooltip: {
                                  backgroundColor: '#0f172a',
                                  titleColor: '#22c55e',
                                  bodyColor: '#ffffff',
                                  borderColor: '#22c55e',
                                  borderWidth: 1,
                                  padding: 12
                                }
                              }
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Gráfico de Participações Acumuladas (trajetória de crescimento) */}
                  {participacoesAcumuladasChartData && golsAssistencias.participacoes > 0 && (
                    <div className="mt-4">
                      <p className="text-xs text-violet-300 font-medium mb-2 flex items-center gap-1">
                        📈 Participações Acumuladas (trajetória)<InfoTip text="Soma dos gols + assistências jogo a jogo, do primeiro ao último. A linha subindo forte mostra um atleta em fase produtiva; uma linha que 'estaciona' indica queda de participação — ótimo para ver o momento, não só o total." />
                      </p>
                      <div style={{ height: '180px' }}>
                        <Line
                          data={participacoesAcumuladasChartData}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            interaction: { mode: 'index' as const, intersect: false },
                            scales: {
                              y: {
                                min: 0,
                                ticks: { stepSize: 1, color: '#94a3b8' },
                                grid: { color: 'rgba(71, 85, 105, 0.3)' }
                              },
                              x: {
                                ticks: { color: '#e2e8f0', font: { size: 10 } },
                                grid: { display: false }
                              }
                            },
                            plugins: {
                              legend: {
                                display: true,
                                position: 'top' as const,
                                labels: { color: '#e2e8f0', boxWidth: 12, padding: 8, font: { size: 10 } }
                              },
                              tooltip: {
                                backgroundColor: '#0f172a',
                                titleColor: '#a855f7',
                                bodyColor: '#ffffff',
                                borderColor: '#a855f7',
                                borderWidth: 1,
                                padding: 12
                              }
                            }
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Índice de Desempenho (IDP) */}
                  <div className="mb-4">
                    <IndiceCard titulo="Índice de Desempenho (IDP)" subtitulo="Produção em campo vs a posição + regularidade" indice={idp} cor="#f59e0b" info="Índice de Desempenho (0–100): resume o que o atleta entrega em jogo — gols, assistências e participações por partida, além da regularidade — comparado ao esperado para a posição. Quanto maior, mais decisivo em campo." />
                  </div>

                  {/* Médias explicadas (cada número vira uma frase) */}
                  {minutosData.total > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3 mb-4">
                      {mediasExplicadas.map((m) => {
                        const cor: Record<string, string> = { min_jogo: '#f59e0b', ga_jogo: '#a855f7', gols_partida: '#22c55e', ga_partida: '#a855f7' }
                        return (
                          <div key={m.chave} className="rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg md:text-xl font-black" style={{ color: cor[m.chave] }}>{m.valor}</span>
                              <span className="text-xs md:text-sm font-medium text-slate-200">{m.titulo}</span>
                            </div>
                            <p className="text-[11px] md:text-xs text-slate-400 mt-1 leading-snug">{m.descricao}</p>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Insights explicados (regularidade, sequências, ritmo) */}
                  {insightsOfensivos.totalJogos > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3 mb-4">
                      {insightsExplicados.map((m) => {
                        const cor: Record<string, string> = { decisivo: '#22d3ee', seq_atual: '#fb923c', melhor_seq: '#fbbf24', ritmo_gol: '#4ade80' }
                        return (
                          <div key={m.chave} className="rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg md:text-xl font-black" style={{ color: cor[m.chave] }}>{m.valor}</span>
                              <span className="text-xs md:text-sm font-medium text-slate-200">{m.titulo}</span>
                            </div>
                            <p className="text-[11px] md:text-xs text-slate-400 mt-1 leading-snug">{m.descricao}</p>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Eficiência (estilo scout — 007/010) */}
                  {eficiencia.temDados && (
                    <div className="mb-4">
                      <p className="text-xs text-cyan-300 font-medium mb-2 flex items-center gap-1">🎯 Eficiência (padrão de análise profissional)<InfoTip text="Eficiência mede a qualidade das ações, não o volume: precisão de passe, finalização no alvo, aproveitamento no 1v1 e duelos ganhos (em %), além de criação e recuperação por partida de 60'. É o que separa quem faz muito de quem faz bem." /></p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3">
                        {eficienciaExplicada.map((m) => (
                          <div key={m.chave} className="rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg md:text-xl font-black text-cyan-400">{m.valor}</span>
                              <span className="text-xs md:text-sm font-medium text-slate-200">{m.titulo}</span>
                            </div>
                            <p className="text-[11px] md:text-xs text-slate-400 mt-1 leading-snug">{m.descricao}</p>
                          </div>
                        ))}
                      </div>
                      {contextoProd.disponivel && (
                        <div className="mt-2 rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #f59e0b40' }}>
                          <p className="text-[11px] md:text-xs text-slate-300 leading-snug">
                            <span className="text-base font-black text-amber-400">{contextoProd.participacoesAjustadas}</span> participações <span className="font-semibold text-amber-300">ajustadas ao contexto</span><InfoTip text="Pondera gols e assistências pela dificuldade real: vale mais marcar contra adversário forte, em jogo decisivo ou com o time perdendo. Fator acima de 1,00 indica produção em cenários mais difíceis — não é 'história', é peso objetivo." className="mx-1" /> (vs {contextoProd.participacoes} brutas) — fator médio {contextoProd.fator}× por dificuldade do adversário, importância do jogo e situação de placar.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Comparativo com a média da posição */}
                  {comparativoPosicao && (
                    <div className="mt-4 rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                      <div className="flex items-center gap-2 mb-1">
                        <Target className="w-4 h-4 text-cyan-400" />
                        <p className="text-xs md:text-sm font-medium text-slate-200">
                          Comparativo com a posição — <span className="text-cyan-400">{comparativoPosicao.posicao}</span>
                          <span className="text-slate-500"> ({comparativoPosicao.atletasNaPosicao} atletas)</span>
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-400 mb-3">
                        Como este atleta se compara com a média de quem joga na mesma posição. O % à direita mostra o quanto ele está acima (verde) ou abaixo (vermelho) dessa média.
                      </p>
                      <div className="space-y-2.5">
                        {comparativoPosicao.metricas.map((m) => {
                          const acima = m.percentVsMedia >= 0
                          const escala = Math.max(m.atleta, m.media, 0.01) * 1.25
                          return (
                            <div key={m.label} className="flex items-center gap-2 md:gap-3">
                              <span className="text-[10px] md:text-xs text-slate-400 w-16 md:w-24 flex-shrink-0">{m.label}</span>
                              <div className="flex-1 h-5 rounded-full relative overflow-hidden" style={{ backgroundColor: '#1e293b' }}>
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{ width: `${(m.atleta / escala) * 100}%`, backgroundColor: acima ? '#22c55e' : '#ef4444', opacity: 0.85 }}
                                />
                                {/* marcador da média da posição */}
                                <div
                                  className="absolute top-0 bottom-0"
                                  style={{ left: `${(m.media / escala) * 100}%`, width: 2, backgroundColor: '#e2e8f0' }}
                                  title={`Média da posição: ${m.media.toFixed(2)}`}
                                />
                                <span className="absolute inset-0 flex items-center pl-2 text-[10px] font-bold text-white drop-shadow">{m.atleta.toFixed(2)}</span>
                              </div>
                              <span className={`text-[10px] md:text-xs font-bold w-12 text-right ${acima ? 'text-green-400' : 'text-red-400'}`}>
                                {acima ? '+' : ''}{m.percentVsMedia.toFixed(0)}%
                              </span>
                            </div>
                          )
                        })}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
                        <span className="inline-block" style={{ width: 8, height: 8, backgroundColor: '#e2e8f0' }} /> linha branca = média da posição
                      </p>
                    </div>
                  )}

                  {/* Projeção de temporada */}
                  {statsJogo.jogos > 0 && (
                    <div className="mt-4 rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-violet-400" />
                          <p className="text-xs md:text-sm font-medium text-slate-200 inline-flex items-center gap-1">Projeção de temporada<InfoTip text="Estimativa de quanto o atleta produziria numa temporada cheia, projetando o ritmo atual (gols e assistências por partida) para o nº de jogos que você escolher ao lado. É um 'e se mantiver esse ritmo', não uma garantia." /></p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] md:text-xs text-slate-500">Nº de jogos:</span>
                          <select
                            value={nJogosProjecao}
                            onChange={(e) => setNJogosProjecao(Number(e.target.value))}
                            className="px-2 py-1 rounded-lg text-xs focus:outline-none"
                            style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
                          >
                            <option value={20}>20</option>
                            <option value={30}>30</option>
                            <option value={38}>38</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 md:gap-3">
                        <div className="text-center rounded-lg p-2" style={{ backgroundColor: '#1e293b' }}>
                          <p className="text-lg md:text-xl font-black text-green-400">{Math.round(projecao.gols)}</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase">Gols proj.</p>
                        </div>
                        <div className="text-center rounded-lg p-2" style={{ backgroundColor: '#1e293b' }}>
                          <p className="text-lg md:text-xl font-black text-blue-400">{Math.round(projecao.assistencias)}</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase">Assist. proj.</p>
                        </div>
                        <div className="text-center rounded-lg p-2" style={{ backgroundColor: '#1e293b' }}>
                          <p className="text-lg md:text-xl font-black text-violet-400">{Math.round(projecao.participacoes)}</p>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase">G+A proj.</p>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-2 text-center">
                        Quanto ele faria numa temporada de {nJogosProjecao} jogos, mantendo o ritmo atual de {mediasJogo.participacoesPorJogo.toFixed(2)} participação em gol por jogo (gols + assistências).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ===== DESENVOLVIMENTO: Físico + Maturação ===== */}
              {temDesenvolvimento && (
                <div className="rounded-2xl p-4 md:p-6 shadow-sm mb-4 md:mb-6" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #06b6d4, #0891b2)' }}>
                      <Ruler className="w-4 h-4 md:w-5 md:h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base md:text-lg font-semibold text-slate-100">Desenvolvimento do Atleta</h3>
                      <p className="text-xs text-slate-400 hidden sm:block">Índice de desenvolvimento, maturação e evolução física</p>
                    </div>
                  </div>

                  {/* Índice de Desenvolvimento (IDA) */}
                  <div className="mb-4">
                    <IndiceCard titulo="Índice de Desenvolvimento (IDA)" subtitulo="Nível técnico + trajetória + evolução física" indice={ida} cor="#06b6d4" info="Índice de Desenvolvimento (0–100): mede o potencial de evolução — nível técnico nas 20 dimensões, trajetória das avaliações e evolução física/maturação. Olha para onde o atleta pode chegar, não só o rendimento de hoje." />
                  </div>

                  {/* Card de Maturação */}
                  {perfilMaturacao && perfilMaturacao.classificacao !== 'sem_dados' && (
                    <div
                      className="rounded-xl p-3 md:p-4 mb-4"
                      style={{
                        backgroundColor: '#0f172a',
                        border: `1px solid ${perfilMaturacao.classificacao === 'precoce' ? '#f59e0b' : perfilMaturacao.classificacao === 'tardio' ? '#06b6d4' : '#22c55e'}55`,
                      }}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                        <span
                          className="text-xs md:text-sm font-bold px-2 py-1 rounded-lg self-start"
                          style={{
                            backgroundColor: perfilMaturacao.classificacao === 'precoce' ? 'rgba(245,158,11,0.15)' : perfilMaturacao.classificacao === 'tardio' ? 'rgba(6,182,212,0.15)' : 'rgba(34,197,94,0.15)',
                            color: perfilMaturacao.classificacao === 'precoce' ? '#fbbf24' : perfilMaturacao.classificacao === 'tardio' ? '#22d3ee' : '#4ade80',
                          }}
                        >
                          🧬 {perfilMaturacao.classificacaoLabel}
                        </span>
                        <div className="flex items-center gap-3 md:gap-5">
                          <div className="text-center">
                            <p className="text-base md:text-lg font-black text-slate-100">{perfilMaturacao.idadeCronologica?.toFixed(1) ?? '—'}</p>
                            <p className="text-[9px] md:text-[10px] text-slate-500 uppercase">Idade real</p>
                          </div>
                          <div className="text-center">
                            <p className="text-base md:text-lg font-black text-cyan-400">{perfilMaturacao.idadeBiologica?.toFixed(1) ?? '—'}</p>
                            <p className="text-[9px] md:text-[10px] text-slate-500 uppercase inline-flex items-center gap-1">Idade biológica<InfoTip text="Idade do corpo pela maturação (não a do documento). Estimada pelo método de Mirwald a partir de altura, altura sentado e peso. Dois atletas de 14 anos podem ter idades biológicas bem diferentes — por isso comparar só pela idade real engana." /></p>
                          </div>
                          <div className="text-center">
                            <p className={`text-base md:text-lg font-black ${(perfilMaturacao.diferenca ?? 0) >= 1 ? 'text-amber-400' : (perfilMaturacao.diferenca ?? 0) <= -1 ? 'text-cyan-400' : 'text-green-400'}`}>
                              {perfilMaturacao.diferenca != null ? `${perfilMaturacao.diferenca > 0 ? '+' : ''}${perfilMaturacao.diferenca.toFixed(1)}` : '—'}
                            </p>
                            <p className="text-[9px] md:text-[10px] text-slate-500 uppercase inline-flex items-center gap-1">Diferença<InfoTip text="Idade biológica menos a idade real. Positivo = maturação precoce (mais desenvolvido que a idade); negativo = tardio (o corpo ainda vai crescer). Ajuda a não confundir vantagem física passageira com talento — e a não descartar quem só está 'atrasado' na maturação." /></p>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] md:text-xs text-slate-400 leading-snug">{perfilMaturacao.descricao}</p>
                    </div>
                  )}

                  {/* Cards de evolução física */}
                  {(resumoFisicoData.length > 0 || imcSerie.valores.length > 0) && (
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 md:gap-3 mb-4">
                      {resumoFisicoData.map((r) => {
                        const corDelta = r.melhorou === null ? '#94a3b8' : r.melhorou ? '#4ade80' : '#f87171'
                        const seta = r.melhorou === null ? '' : r.melhorou ? '▲' : '▼'
                        const fmtNum = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
                        return (
                          <div key={r.key} className="rounded-xl p-2.5 md:p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                            <p className="text-[9px] md:text-[10px] text-slate-400 uppercase mb-1 truncate" title={r.label}>{r.label}</p>
                            <p className="text-base md:text-xl font-black text-slate-100">{fmtNum(r.ultimo)}<span className="text-[10px] text-slate-500 ml-0.5">{r.unidade}</span></p>
                            <p className="text-[10px] md:text-[11px] leading-snug" style={{ color: corDelta }}>
                              {r.melhorou === null ? '1ª medição' : `${seta} ${fmtNum(Math.abs(r.delta))} ${r.unidade} vs início`}
                            </p>
                          </div>
                        )
                      })}
                      {imcSerie.valores.length > 0 && (
                        <div className="rounded-xl p-2.5 md:p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                          <p className="text-[9px] md:text-[10px] text-slate-400 uppercase mb-1">IMC</p>
                          <p className="text-base md:text-xl font-black text-slate-100">{imcSerie.valores[imcSerie.valores.length - 1].toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</p>
                          <p className="text-[10px] md:text-[11px] text-slate-500 leading-snug">peso / altura²</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Gráfico de evolução física (selecionável) */}
                  {graficoFisico && (
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                        <p className="text-xs text-cyan-300 font-medium flex items-center gap-1">📈 Evolução física</p>
                        <select
                          value={metricaFisicaSel}
                          onChange={(e) => setMetricaFisicaSel(e.target.value)}
                          className="px-2 py-1 rounded-lg text-xs focus:outline-none"
                          style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
                        >
                          {metricasFisicasDisponiveis.map((m) => (
                            <option key={m.key as string} value={m.key as string}>{m.label}</option>
                          ))}
                        </select>
                      </div>
                      <p className="text-[10px] text-slate-500 mb-2">
                        {graficoFisico.metrica.descricao}
                        {graficoFisico.metrica.melhorQuando === 'menor' ? ' (linha caindo = melhorando)' : ' (linha subindo = melhorando)'}
                      </p>
                      <div style={{ height: '180px' }}>
                        <Line
                          data={graficoFisico.data}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            scales: {
                              y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(71, 85, 105, 0.3)' } },
                              x: { ticks: { color: '#e2e8f0', font: { size: 10 } }, grid: { display: false } },
                            },
                            plugins: {
                              legend: { display: false },
                              tooltip: { backgroundColor: '#0f172a', titleColor: '#06b6d4', bodyColor: '#ffffff', borderColor: '#06b6d4', borderWidth: 1, padding: 12 },
                            },
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Detalhes de Gols */}
              {golsDetalhes.corpo.total > 0 && (
                <div className="rounded-2xl p-3 md:p-4 shadow-sm mb-4 md:mb-6" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex items-center justify-between mb-3 md:mb-4">
                    <h3 className="text-sm font-semibold text-slate-100">Finalizacao</h3>
                    <span className="text-xs text-slate-400">Total: {golsDetalhes.corpo.total} gols</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Parte do Corpo */}
                    <div className="rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                      <p className="text-xs text-green-400 font-medium mb-2 text-center">Parte do Corpo</p>
                      <div style={{ height: '100px' }}>
                        <Doughnut
                          data={{
                            labels: ['Pe Direito', 'Pe Esquerdo', 'Cabeca'],
                            datasets: [{
                              data: [golsDetalhes.corpo.peDireito, golsDetalhes.corpo.peEsquerdo, golsDetalhes.corpo.cabeca],
                              backgroundColor: ['#22c55e', '#3b82f6', '#f59e0b'],
                              borderColor: '#0f172a',
                              borderWidth: 2
                            }]
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: {
                              legend: { display: false }
                            },
                            cutout: '50%'
                          }}
                        />
                      </div>
                      <div className="flex justify-center gap-3 mt-2 text-[10px] text-slate-300 flex-wrap">
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-green-500"></span>Dir: {golsDetalhes.corpo.peDireito}</span>
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-blue-500"></span>Esq: {golsDetalhes.corpo.peEsquerdo}</span>
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-amber-500"></span>Cab: {golsDetalhes.corpo.cabeca}</span>
                      </div>
                    </div>

                    {/* Zona */}
                    <div className="rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                      <p className="text-xs text-green-400 font-medium mb-2 text-center">Zona do Gol</p>
                      <div style={{ height: '100px' }}>
                        <Doughnut
                          data={{
                            labels: ['Dentro Area', 'Fora Area'],
                            datasets: [{
                              data: [golsDetalhes.zona.dentroArea, golsDetalhes.zona.foraArea],
                              backgroundColor: ['#8b5cf6', '#ec4899'],
                              borderColor: '#0f172a',
                              borderWidth: 2
                            }]
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: {
                              legend: { display: false }
                            },
                            cutout: '50%'
                          }}
                        />
                      </div>
                      <div className="flex justify-center gap-4 mt-2 text-[10px] text-slate-300">
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-violet-500"></span>Dentro: {golsDetalhes.zona.dentroArea}</span>
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-pink-500"></span>Fora: {golsDetalhes.zona.foraArea}</span>
                      </div>
                    </div>

                    {/* Tipo */}
                    <div className="rounded-xl p-3" style={{ backgroundColor: '#0f172a', border: '1px solid #475569' }}>
                      <p className="text-xs text-green-400 font-medium mb-2 text-center">Tipo de Gol</p>
                      <div style={{ height: '100px' }}>
                        <Doughnut
                          data={{
                            labels: ['Jogada', 'Penalti', 'Bola Parada', 'Contra-ataque'],
                            datasets: [{
                              data: [golsDetalhes.tipo.jogada, golsDetalhes.tipo.penalti, golsDetalhes.tipo.falta, golsDetalhes.tipo.contraAtaque],
                              backgroundColor: ['#06b6d4', '#ef4444', '#eab308', '#10b981'],
                              borderColor: '#0f172a',
                              borderWidth: 2
                            }]
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: {
                              legend: { display: false }
                            },
                            cutout: '50%'
                          }}
                        />
                      </div>
                      <div className="flex justify-center gap-2 mt-2 text-[10px] text-slate-300 flex-wrap">
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-cyan-500"></span>Jog: {golsDetalhes.tipo.jogada}</span>
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-red-500"></span>Pen: {golsDetalhes.tipo.penalti}</span>
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-yellow-500"></span>BP: {golsDetalhes.tipo.falta}</span>
                        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-emerald-500"></span>CA: {golsDetalhes.tipo.contraAtaque}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Detalhes da Avaliação */}
              {avaliacoes.length > 0 && (
                <div className="rounded-2xl p-4 md:p-6 shadow-sm" style={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 md:gap-4 mb-4">
                    <h3 className="text-base md:text-lg font-semibold text-slate-100">Detalhes da Avaliação</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-slate-400">Data:</span>
                      <select
                        value={avaliacaoIndex}
                        onChange={(e) => setAvaliacaoIndex(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg text-sm focus:outline-none"
                        style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
                      >
                        <option value={-1}>
                          {new Date(avaliacoes[avaliacoes.length - 1].data_avaliacao + 'T12:00:00').toLocaleDateString('pt-BR')} (Última)
                        </option>
                        {avaliacoes.slice(0, -1).reverse().map((av, idx) => {
                          const realIndex = avaliacoes.length - 2 - idx
                          return (
                            <option key={av.id} value={realIndex}>
                              {new Date(av.data_avaliacao + 'T12:00:00').toLocaleDateString('pt-BR')}
                            </option>
                          )
                        })}
                      </select>
                      {avaliacoes.length > 1 && (
                        <div className="flex gap-1 ml-2">
                          <button
                            onClick={() => setAvaliacaoIndex(prev => {
                              const currentIdx = prev === -1 ? avaliacoes.length - 1 : prev
                              return currentIdx > 0 ? currentIdx - 1 : currentIdx
                            })}
                            disabled={avaliacaoIndex === 0}
                            className="p-1.5 rounded-lg transition-colors disabled:opacity-30"
                            style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
                            title="Avaliação anterior"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                          </button>
                          <button
                            onClick={() => setAvaliacaoIndex(prev => {
                              const currentIdx = prev === -1 ? avaliacoes.length - 1 : prev
                              return currentIdx < avaliacoes.length - 1 ? currentIdx + 1 : -1
                            })}
                            disabled={avaliacaoIndex === -1}
                            className="p-1.5 rounded-lg transition-colors disabled:opacity-30"
                            style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#e2e8f0' }}
                            title="Próxima avaliação"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {avaliacaoSelecionada && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {avaliacaoSelecionada.pontos_fortes && (
                        <div>
                          <h4 className="text-sm font-medium text-green-400 mb-2">Pontos Fortes</h4>
                          <p className="text-sm text-slate-300 bg-green-900/30 p-3 rounded-xl border border-green-800/50">
                            {avaliacaoSelecionada.pontos_fortes}
                          </p>
                        </div>
                      )}
                      {avaliacaoSelecionada.pontos_desenvolver && (
                        <div>
                          <h4 className="text-sm font-medium text-orange-400 mb-2">Pontos a Desenvolver</h4>
                          <p className="text-sm text-slate-300 bg-orange-900/30 p-3 rounded-xl border border-orange-800/50">
                            {avaliacaoSelecionada.pontos_desenvolver}
                          </p>
                        </div>
                      )}
                      {avaliacaoSelecionada.observacoes && (
                        <div>
                          <h4 className="text-sm font-medium text-blue-400 mb-2">Observações</h4>
                          <p className="text-sm text-slate-300 bg-blue-900/30 p-3 rounded-xl border border-blue-800/50">
                            {avaliacaoSelecionada.observacoes}
                          </p>
                        </div>
                      )}
                      {!avaliacaoSelecionada.pontos_fortes && !avaliacaoSelecionada.pontos_desenvolver && !avaliacaoSelecionada.observacoes && (
                        <div className="col-span-full text-center py-4">
                          <p className="text-slate-500">Nenhuma observação registrada nesta avaliação</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
