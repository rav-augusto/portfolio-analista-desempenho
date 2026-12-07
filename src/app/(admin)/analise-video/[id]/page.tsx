'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/hooks/useUser'
import { obterBenchmark } from '@/lib/stats/benchmark'
import { DIMS_20 } from '@/lib/stats/benchmark'
import {
  detectarCortes, segmentar, extrairQuadro, amostrarLance,
  montarCartaoDaDecisao,
  type ProgressoCortes, type Sensibilidade,
  MAX_RECORTES,
} from '@/lib/video/cortes'
import { lerProjetoMovavi, minutoDoJogo } from '@/lib/video/movavi'

/**
 * As colunas de um lance. Era a mesma lista gigante copiada em tres
 * selects; bastava uma coluna nova entrar em dois deles pra o lance
 * voltar do banco sem um campo, sem erro nenhum.
 */
const COLUNAS_LANCE =
  'id, ordem, inicio_s, fim_s, tempo_jogo_s, tipo, resultado, marcacoes, rastro, leitura_ia, alternativa_ia, correcao_ia, leitura_analista, notas_sugeridas, sem_base, decisao, desenho, notas_analista'
import {
  MODELOS, calcularCusto,
  type LeituraLance, type TipoLance, type ChaveModelo, type UsoLeitura,
} from '@/lib/stats/ia-video'
import { Fechamento } from '@/components/analise-video/Fechamento'
import { DecisaoEditor, DECISOES, type Decisao } from '@/components/analise-video/DecisaoEditor'
import { AlternativaIA } from '@/components/analise-video/AlternativaIA'
import { Ditado } from '@/components/analise-video/Ditado'
import { PerguntasIA } from '@/components/analise-video/PerguntasIA'
import { TiraDeQuadros } from '@/components/analise-video/TiraDeQuadros'
import { QuadroMarcavel } from '@/components/analise-video/QuadroMarcavel'
import { rastrearAtleta, posicaoEm, type PontoRastro } from '@/lib/video/rastreio'
import { NotasDoLance, PainelAoVivo, type NotaAnalista } from '@/components/analise-video/NotasDoLance'
import { agregar } from '@/lib/stats/agregacao'
import type { CorrecaoIA } from '@/lib/stats/ia-video'
import type { Forma } from '@/lib/desenho'
import {
  PageHeader, Card, Button, Select, Textarea, Spinner, Badge, Modal,
} from '@/components/app'
import {
  FileVideo, Scissors, Sparkles, Crosshair, Save, AlertTriangle, Trash2, ChevronLeft, Download, PencilRuler,
  Merge, X, Play, Route, Eraser,
  FileDown,
} from 'lucide-react'

type Marcacao = {
  t: number
  x: number
  y: number
  /** O que o analista anotou sobre ESTE instante do lance. */
  nota?: string
}

type Lance = {
  id: string
  ordem: number
  inicio_s: number
  fim_s: number
  /** Minuto do lance na PARTIDA original. So' existe se veio do .mepx. */
  tempo_jogo_s: number | null
  tipo: TipoLance | 'indefinido'
  resultado: 'positivo' | 'neutro' | 'negativo' | null
  marcacoes: Marcacao[]
  rastro: PontoRastro[] | null
  leitura_ia: string | null
  alternativa_ia: string | null
  correcao_ia: CorrecaoIA | null
  leitura_analista: string | null
  notas_sugeridas: LeituraLance['notas']
  sem_base: LeituraLance['sem_base']
  decisao: Decisao | null
  desenho: { t: number; formas: Forma[] } | null
  notas_analista: NotaAnalista[]
}

type Analise = {
  id: string
  titulo: string
  adversario: string | null
  data_jogo: string | null
  categoria: string | null
  posicao: string | null
  arquivo_nome: string | null
  arquivo_tamanho: number | null
  duracao_s: number | null
  criado_por: string | null
  atletas: { nome: string; altura: number | null } | { nome: string; altura: number | null }[] | null
}

const TIPOS: { v: TipoLance | 'indefinido'; label: string }[] = [
  { v: 'indefinido', label: 'A classificar' },
  { v: 'bola_rolando', label: 'Bola rolando' },
  { v: 'bola_parada', label: 'Bola parada' },
  { v: 'penalti', label: 'Pênalti' },
  { v: 'sem_bola', label: 'Movimentação sem bola' },
]

const mmss = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
const rotuloDim = (k: string) => DIMS_20.find(d => d.key === k)?.label ?? k

export default function EditorAnaliseVideo() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const supabase = createClient()
  const { canEdit } = useUser()

  const videoRef = useRef<HTMLVideoElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const projetoRef = useRef<HTMLInputElement>(null)

  const [analise, setAnalise] = useState<Analise | null>(null)
  const [lances, setLances] = useState<Lance[]>([])
  const [carregando, setCarregando] = useState(true)

  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)

  const [detectando, setDetectando] = useState(false)
  const [importando, setImportando] = useState(false)
  const [progresso, setProgresso] = useState<ProgressoCortes | null>(null)

  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [aba, setAba] = useState<'lance' | 'fechamento'>('lance')
  const [confirmarRedeteccao, setConfirmarRedeteccao] = useState(false)
  // O .mepx escolhido, esperando confirmacao. Importar tambem apaga os
  // lances atuais, e eu tinha deixado isso sem aviso — um clique levaria
  // junto as marcacoes e as leituras ja' pagas da IA.
  const [projetoPendente, setProjetoPendente] = useState<File | null>(null)
  // Nao existe limiar que sirva pros dois casos (ver NIVEIS em
  // cortes.ts): quem decide se prefere corte a mais ou a menos e' quem
  // vai assistir, entao a escolha fica na tela.
  const [sensibilidade, setSensibilidade] = useState<Sensibilidade>('alta')
  const [juntando, setJuntando] = useState<Lance | null>(null)
  // A renumeracao sao N round-trips; sem trava, dois cliques seguidos
  // trabalham sobre o mesmo `lances` e colidem no UNIQUE (analise_id,
  // ordem) no meio do loop, deixando o banco meio renumerado.
  const [juntandoAgora, setJuntandoAgora] = useState(false)
  const [tempo, setTempo] = useState(0)
  const [analisando, setAnalisando] = useState(false)
  // Com o lance inteiro amostrado sao ~12 seeks antes da chamada. Sem
  // dizer em que pe' esta', o botao fica dez segundos parado em
  // "Lendo o lance" e parece travado.
  const [etapa, setEtapa] = useState<string | null>(null)
  const [rastreando, setRastreando] = useState<string | null>(null)
  const [baixando, setBaixando] = useState(false)
  const [quadroDecisao, setQuadroDecisao] = useState<string | null>(null)
  const [modelo, setModelo] = useState<ChaveModelo>("opus")
  // Custo real reportado pela API, nao estimativa: com ~450 leituras no
  // ano o analista precisa ver o numero antes de decidir a escala.
  const [ultimoCusto, setUltimoCusto] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState<string | null>(null)

  const atleta = useMemo(() => {
    const a = analise?.atletas
    return Array.isArray(a) ? a[0] : a
  }, [analise])

  const lance = useMemo(() => lances.find(l => l.id === selecionado) ?? null, [lances, selecionado])

  // canEdit do useUser e' uma funcao que recebe o dono da linha, nao um
  // booleano. Resolvo uma vez aqui pra nao espalhar a chamada.
  const podeEditar = canEdit(analise?.criado_por)
  const aoVivo = useMemo(
    () => agregar(
      lances.map(l => ({
        ordem: l.ordem,
        tipo: l.tipo,
        resultado: l.resultado,
        notas: l.notas_sugeridas ?? [],
        sem_base: l.sem_base ?? [],
        decisao: l.decisao,
        notas_analista: l.notas_analista ?? [],
      })),
      analise?.posicao ?? null,
      analise?.categoria ?? 'U17'
    ).dimensoes.filter(d => d.ocorrencias > 0),
    [lances, analise]
  )

  const lidos = lances.filter(l => l.leitura_ia).length
  const comRelato = lances.filter(l => l.leitura_analista?.trim()).length

  useEffect(() => {
    void carregar()
    return () => { abortRef.current?.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Libera o object URL quando trocar de arquivo ou sair da pagina, senao
  // o blob do video inteiro fica preso na memoria da aba.
  useEffect(() => {
    if (!videoUrl) return
    return () => URL.revokeObjectURL(videoUrl)
  }, [videoUrl])

  const carregar = async () => {
    const [a, l] = await Promise.all([
      supabase
        .from('analises_video')
        .select('id, titulo, adversario, data_jogo, categoria, posicao, arquivo_nome, arquivo_tamanho, duracao_s, criado_por, atletas(nome, altura)')
        .eq('id', id)
        .single(),
      supabase
        .from('lances_video')
        .select(COLUNAS_LANCE)
        .eq('analise_id', id)
        .order('ordem'),
    ])
    if (a.data) setAnalise(a.data as unknown as Analise)
    if (l.data) setLances(l.data as unknown as Lance[])
    setCarregando(false)
  }

  const abrirVideo = (f: File) => {
    setErro(null)
    if (analise?.arquivo_nome && analise.arquivo_nome !== f.name) {
      setErro(
        `Esta análise foi feita com "${analise.arquivo_nome}". Você abriu "${f.name}". ` +
        'Os tempos dos lances só batem se for o mesmo arquivo.'
      )
    }
    setArquivo(f)
    setVideoUrl(URL.createObjectURL(f))
  }

  const aoCarregarMetadata = async () => {
    const v = videoRef.current
    if (!v || !arquivo) return
    setDims({ w: v.videoWidth, h: v.videoHeight })
    if (podeEditar && (!analise?.arquivo_nome || analise.duracao_s == null)) {
      await supabase.from('analises_video').update({
        arquivo_nome: arquivo.name,
        arquivo_tamanho: arquivo.size,
        duracao_s: Number(v.duration.toFixed(2)),
      }).eq('id', id)
    }
  }

  const detectar = async () => {
    const v = videoRef.current
    if (!v) return
    setErro(null)
    setDetectando(true)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const eraPausado = v.paused
    // Com o video tocando, cada quadro amostrado avanca junto com a
    // reproducao e a diferenca medida vira "seek + playback" em vez de
    // corte. Isso levanta a mediana, o limiar adaptativo sobe e cortes
    // reais passam batido — o erro que esta feature existe pra evitar.
    v.pause()
    try {
      const cortes = await detectarCortes(v, {
        passo: 0.25,
        refinar: true,
        sensibilidade,
        sinal: ctrl.signal,
        onProgresso: setProgresso,
      })
      const segs = segmentar(cortes, v.duration)

      // Substitui o roteiro inteiro. Mesclar com o anterior parece mais
      // gentil, mas deixaria lances orfaos apontando pra tempos de uma
      // deteccao antiga — e e' impossivel saber qual dos dois vale.
      await supabase.from('lances_video').delete().eq('analise_id', id)
      const { data, error } = await supabase
        .from('lances_video')
        .insert(segs.map(s => ({
          analise_id: id,
          ordem: s.ordem,
          inicio_s: Number(s.inicio.toFixed(2)),
          fim_s: Number(s.fim.toFixed(2)),
        })))
        .select(COLUNAS_LANCE)
      if (error) throw new Error(error.message)
      setLances((data ?? []) as unknown as Lance[])
      setSelecionado(null)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        setErro(e instanceof Error ? e.message : 'Falha ao detectar os lances.')
      }
    } finally {
      setDetectando(false)
      setProgresso(null)
      abortRef.current = null
      if (!eraPausado) void v.play()
    }
  }

  /**
   * Os cortes vindos do projeto do Movavi, em vez de adivinhados.
   *
   * A deteccao por diferenca de quadro existe pra reconstruir uma
   * informacao que o analista JA TEM: ele marcou cada lance no Movavi
   * antes de exportar. No mesmo arquivo, a deteccao devolveu 31 lances
   * numa configuracao e 2 noutra; o projeto devolve os 16 exatos, sem
   * buraco e somando a duracao do MP4 no centesimo.
   */
  const importarProjeto = async (arquivo: File) => {
    setErro(null)
    setImportando(true)
    try {
      const p = await lerProjetoMovavi(arquivo)

      const v = videoRef.current
      if (v?.duration && Math.abs(v.duration - p.duracaoExportS) > 2) {
        throw new Error(
          `Este projeto soma ${p.duracaoExportS.toFixed(1)}s e o vídeo carregado tem ${v.duration.toFixed(1)}s. ` +
          'Parece ser o projeto de outro jogo — os lances cairiam nos tempos errados.',
        )
      }

      await supabase.from('lances_video').delete().eq('analise_id', id)
      const linhas = p.lances.map((l, i) => ({
        analise_id: id,
        ordem: i + 1,
        inicio_s: Number(l.inicio.toFixed(2)),
        fim_s: Number(l.fim.toFixed(2)),
        tempo_jogo_s: l.tempoJogo === null ? null : Number(l.tempoJogo.toFixed(2)),
      }))
      let r = await supabase.from('lances_video').insert(linhas).select(COLUNAS_LANCE)
      if (r.error && /tempo_jogo_s/.test(r.error.message)) {
        // Migration 028 ainda nao rodou: importa sem o minuto do jogo em
        // vez de falhar. Perder essa coluna e' bem menos grave do que
        // perder os 16 cortes certos.
        r = await supabase
          .from('lances_video')
          .insert(linhas.map(({ tempo_jogo_s: _ignorado, ...resto }) => resto))
          .select(COLUNAS_LANCE)
      }
      if (r.error) throw new Error(r.error.message)
      setLances((r.data ?? []) as unknown as Lance[])
      setSelecionado(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao ler o projeto do Movavi.')
    } finally {
      setImportando(false)
    }
  }

  const trocarCategoria = async (nova: string) => {
    setErro(null)
    const { error } = await supabase
      .from('analises_video')
      .update({ categoria: nova || null })
      .eq('id', id)
    if (error) setErro(error.message)
    else setAnalise(a => (a ? { ...a, categoria: nova || null } : a))
  }

  /**
   * Instante em que o play deve parar sozinho. So' e' preenchido por
   * "Ver este lance": com o play nativo, o video segue direto pro
   * proximo lance, que e' o certo quando ele quer ver a sequencia.
   */
  const pararEm = useRef<number | null>(null)

  const tocarLance = (l: Lance) => {
    const v = videoRef.current
    if (!v) return
    pararEm.current = l.fim_s
    v.currentTime = l.inicio_s + 0.05
    void v.play()
  }

  const irParaLance = (l: Lance) => {
    pararEm.current = null
    setSelecionado(l.id)
    setAba('lance')
    // O quadro e' de um lance so'; manter aberto mostraria o desenho
    // deste em cima da imagem do anterior.
    setQuadroDecisao(null)
    const v = videoRef.current
    if (v) { v.pause(); v.currentTime = l.inicio_s + 0.05 }
  }

  /**
   * Junta este lance ao anterior, apagando o corte entre os dois.
   *
   * A deteccao erra pra mais de proposito (sensibilidade alta): perder
   * um corte real emenda dois lances numa leitura so', que foi o erro
   * original desta feature. Corte sobrando e' barato — some com um
   * clique. Corte faltando so' se descobre assistindo tudo de novo.
   */
  const juntarComAnterior = async (l: Lance) => {
    const i = lances.findIndex(x => x.id === l.id)
    if (i <= 0 || juntandoAgora) return
    const ant = lances[i - 1]
    setErro(null)
    setJuntando(null)
    setJuntandoAgora(true)

    // Qualquer falha no meio deixa o banco a meio caminho. Em vez de
    // adivinhar o que foi escrito, recarrego: a tela volta a ser o que
    // o banco diz. Sem isso o lance apagado continua na lista e um
    // "Salvar" nele responde "Lance salvo." sem ter escrito nada —
    // supabase-js nao da' erro quando o update casa zero linhas.
    const falhou = async (msg: string) => {
      setErro(`${msg} — recarreguei a lista do banco pra não ficar desencontrada.`)
      await carregar()
      setJuntandoAgora(false)
    }

    try {
      // As marcacoes do lance apagado continuam valendo: os instantes
      // caem dentro da faixa do lance que sobra. Jogar fora seria
      // perder o trabalho mais caro da tela depois da leitura paga.
      const { error: e1 } = await supabase.from('lances_video').update({
        fim_s: l.fim_s,
        marcacoes: [...ant.marcacoes, ...l.marcacoes].sort((a, b) => a.t - b.t),
      }).eq('id', ant.id)
      if (e1) return await falhou(e1.message)

      const { error: e2 } = await supabase.from('lances_video').delete().eq('id', l.id)
      if (e2) return await falhou(e2.message)

      // Renumera em ordem crescente: (analise_id, ordem) e' unico, e o
      // lugar que acabou de vagar e' justamente o do proximo.
      for (const seg of lances.slice(i + 1)) {
        const { error } = await supabase
          .from('lances_video').update({ ordem: seg.ordem - 1 }).eq('id', seg.id)
        if (error) return await falhou(error.message)
      }

      setLances(prev => prev
        .filter(x => x.id !== l.id)
        .map(x =>
          x.id === ant.id
            ? { ...x, fim_s: l.fim_s, marcacoes: [...x.marcacoes, ...l.marcacoes].sort((a, b) => a.t - b.t) }
          : x.ordem > l.ordem ? { ...x, ordem: x.ordem - 1 }
          : x))
      if (selecionado === l.id) setSelecionado(ant.id)
      setJuntandoAgora(false)
    } catch (e) {
      await falhou(e instanceof Error ? e.message : 'Falha ao juntar os lances.')
    }
  }

  /**
   * Cria, arrasta e reordena as marcacoes do lance aberto. O QuadroMarcavel
   * devolve a lista inteira em vez de "adicionei uma": arrastar uma marca
   * velha e criar uma nova sao o mesmo gesto la' dentro.
   */
  const definirMarcacoes = useCallback((marcacoes: Marcacao[], firme?: boolean) => {
    if (!lance || !podeEditar) return
    setLances(prev => prev.map(l => (l.id === lance.id ? { ...l, marcacoes } : l)))
    // Soltou o arrasto ou apagou: grava. Apagar uma marca e ela voltar
    // no F5 porque faltou clicar em Salvar e' o tipo de coisa que faz o
    // analista achar que o botao nao funciona.
    if (firme) {
      void supabase.from('lances_video').update({ marcacoes }).eq('id', lance.id)
    }
  }, [lance, podeEditar, supabase])

  /**
   * Segue o atleta pelo lance inteiro a partir das marcacoes.
   *
   * As marcacoes deixam de ser "os quadros que a IA ve'" e viram ANCORAS
   * de correcao: o rastreador parte da primeira, e sempre que a linha do
   * tempo chega numa seguinte, a posicao e' forcada pra la' e o template
   * e' refeito. Errou no meio do lance? Marca o atleta naquele instante
   * e rastreia de novo — dali pra frente ele reaprende.
   */
  const rastrear = async () => {
    const v = videoRef.current
    if (!v || !lance) return
    if (!lance.marcacoes.length) {
      setErro('Marque o atleta ao menos uma vez antes de rastrear — ele precisa saber quem seguir.')
      return
    }
    setErro(null)
    setRastreando('Rastreando… 0%')
    const eraPausado = v.paused
    v.pause()
    try {
      const rastro = await rastrearAtleta(v, lance.inicio_s, lance.fim_s, lance.marcacoes, {
        aoProgredir: ({ feitos, total }) =>
          setRastreando(`Rastreando… ${Math.round((feitos / total) * 100)}%`),
      })
      atualizarLance({ rastro })
      // Salva na hora: refazer custa dezenas de seeks, e perder isso por
      // ter esquecido de clicar em Salvar seria cruel.
      const { error } = await supabase.from('lances_video').update({ rastro }).eq('id', lance.id)
      if (error) {
        setErro(`O rastro foi feito mas não salvou: ${error.message}`)
        return
      }
      const fracos = rastro.filter(r => !r.ancora && r.conf < 0.45).length
      setSalvo(
        fracos
          ? `Rastro de ${rastro.length} pontos — ${fracos} duvidosos (em vermelho no quadro). Marque o atleta onde ele errou e rastreie de novo.`
          : `Rastro de ${rastro.length} pontos, todos firmes.`
      )
      setTimeout(() => setSalvo(null), 9000)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao rastrear o atleta.')
    } finally {
      setRastreando(null)
      if (!eraPausado) void v.play()
    }
  }

  const limparRastro = async () => {
    if (!lance) return
    atualizarLance({ rastro: null })
    await supabase.from('lances_video').update({ rastro: null }).eq('id', lance.id)
  }

  const removerMarcacao = (i: number) => {
    if (!lance) return
    setLances(prev => prev.map(l =>
      l.id === lance.id ? { ...l, marcacoes: l.marcacoes.filter((_, k) => k !== i) } : l
    ))
  }

  const atualizarLance = (campos: Partial<Lance>) => {
    if (!lance) return
    setLances(prev => prev.map(l => (l.id === lance.id ? { ...l, ...campos } : l)))
  }

  const salvarLance = async () => {
    if (!lance) return
    setSalvo(null)
    const { error } = await supabase.from('lances_video').update({
      tipo: lance.tipo,
      resultado: lance.resultado,
      marcacoes: lance.marcacoes,
      rastro: lance.rastro,
      leitura_analista: lance.leitura_analista,
      correcao_ia: lance.correcao_ia,
      decisao: lance.decisao,
      desenho: lance.desenho,
      notas_analista: lance.notas_analista,
    }).eq('id', lance.id)
    setSalvo(error ? null : 'Lance salvo.')
    if (error) setErro(error.message)
    else setTimeout(() => setSalvo(null), 2500)
  }

  /**
   * Abre o quadro para desenhar a decisao. Usa o instante ja' salvo no
   * desenho, se houver — senao o analista reabriria o lance e veria o
   * traco em cima de outro momento do jogo.
   */
  const abrirDecisao = async () => {
    const v = videoRef.current
    if (!v || !lance) return
    setErro(null)
    const t = lance.desenho?.t ?? lance.marcacoes[0]?.t ?? v.currentTime
    const eraPausado = v.paused
    v.pause()
    try {
      const q = await extrairQuadro(v, t, { larguraMax: 1280 })
      setQuadroDecisao(q.dataUrl)
      if (!lance.desenho) atualizarLance({ desenho: { t: Number(t.toFixed(2)), formas: [] } })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao abrir o quadro.')
    } finally {
      if (!eraPausado) void v.play()
    }
  }

  /**
   * Baixa a devolutiva do lance: o quadro com o desenho por cima. Nao
   * chama a IA, nao custa.
   *
   * So' existe com desenho. A folha de quadros crus saiu daqui: um
   * quadro parado de um lance de nove segundos nao conta nada pro
   * menino, e um botao que entrega isso ensina que o produto e' fraco.
   */
  const baixarDevolutiva = async () => {
    const v = videoRef.current
    if (!v || !lance || !analise) return
    if (!lance.desenho?.formas.length) return
    setErro(null)
    setBaixando(true)
    const eraPausado = v.paused
    v.pause()
    try {
      const cartao = await montarCartaoDaDecisao(v, {
        t: lance.desenho.t,
        formas: lance.desenho.formas,
        titulo: `Lance ${lance.ordem} · ${mmss(lance.inicio_s)} – ${mmss(lance.fim_s)}`,
        subtitulo: [
          atleta?.nome,
          analise.posicao,
          analise.categoria,
          analise.adversario ? `x ${analise.adversario}` : null,
          TIPOS.find(t => t.v === lance.tipo)?.label,
        ].filter(Boolean).join(' · '),
        decisao: DECISOES.find(d => d.v === lance.decisao)?.label ?? null,
        nota: lance.leitura_analista,
      })
      const url = URL.createObjectURL(cartao)
      const a = document.createElement('a')
      a.href = url
      a.download = `devolutiva-lance-${String(lance.ordem).padStart(2, '0')}.png`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao gerar a imagem.')
    } finally {
      setBaixando(false)
      if (!eraPausado) void v.play()
    }
  }

  const analisar = async () => {
    const v = videoRef.current
    if (!v || !lance || !analise) return
    if (lance.marcacoes.length === 0) {
      setErro('Marque o atleta em pelo menos um instante antes de pedir a leitura — sem isso a IA não sabe qual jogador olhar.')
      return
    }
    setErro(null)
    setAnalisando(true)
    const eraPausado = v.paused
    v.pause()

    try {
      // O lance INTEIRO, nao so' os instantes marcados. Mandando so' as
      // marcacoes, a IA recebia duas fotos de uma jogada de nove segundos
      // e respondia a verdade — "uma posicao congelada nao mede
      // movimentacao". O clique do analista diz QUEM e' o atleta; quem
      // diz o que aconteceu e' a sequencia.
      const rastro = lance.rastro
      const amostra = await amostrarLance(v, lance.inicio_s, lance.fim_s, lance.marcacoes, {
        posicaoEm: rastro?.length ? t => posicaoEm(rastro, t) : undefined,
        aoProgredir: (feitos, total) => setEtapa(`Montando os quadros… ${feitos}/${total}`),
      })
      // Trava antes de gastar: se o seek nao andou, o canvas copiou o
      // mesmo quadro varias vezes e a leitura seria sobre uma jogada
      // congelada que nunca existiu. Foi a propria IA que percebeu isso
      // primeiro ("os quadros abertos parecem ser a mesma imagem
      // repetida") — e a leitura foi cobrada do mesmo jeito.
      const repetidos = amostra.filter(q => q.repetido).length
      if (repetidos > 0) {
        throw new Error(
          `${repetidos} dos quadros enviados saíram idênticos ao anterior — o vídeo não está ` +
          'avançando no seek, então a leitura seria sobre uma jogada parada. ' +
          'Converta o arquivo para MP4/H.264 com keyframe a cada segundo e tente de novo.',
        )
      }

      setEtapa('Lendo com a IA…')
      const quadros = amostra.map(q => q.dataUrl)
      const quadrosMarcados = amostra.flatMap((q, i) => (q.marcado && !q.recorte ? [i + 1] : []))
      const quadrosRecorte = amostra.flatMap((q, i) => (q.recorte ? [i + 1] : []))
      // Quadro com circulo posto pelo rastreador, nao pelo analista: a IA
      // precisa saber que ali pode ter errado o jogador.
      const quadrosAuto = amostra.flatMap((q, i) => (q.auto && (q.conf ?? 1) < 0.45 ? [i + 1] : []))
      const temposQuadros = amostra.map(q => q.t - lance.inicio_s)
      const notasQuadros = amostra.map(q => q.nota ?? null)

      // Teto de corpo de funcao serverless na Vercel e' 4,5 MB. Estourar
      // devolve uma pagina de erro da plataforma, nao JSON — o handler
      // nem roda, e a mensagem que chega no analista seria um erro de
      // parse. Melhor barrar aqui, com um texto que diz o que fazer.
      const bytes = quadros.reduce((s, q) => s + q.length, 0)
      if (bytes > 3_600_000) {
        throw new Error(
          `Os ${quadros.length} quadros somam ${(bytes / 1_048_576).toFixed(1)} MB e não cabem num envio. ` +
          'Marque menos instantes neste lance, ou recorte o lance mais curto.'
        )
      }

      const cat = analise.categoria ?? 'U17'
      const bench = obterBenchmark(analise.posicao, cat)

      const res = await fetch('/api/analise-lance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quadros,
          modelo,
          contexto: {
            atleta: atleta?.nome ?? 'Atleta',
            posicao: analise.posicao,
            categoria: cat,
            // atletas.altura e' DECIMAL(3,2), ou seja, metros.
            altura_m: atleta?.altura ?? null,
            adversario: analise.adversario,
            cor_equipe: 'laranja',
            cor_adversario: 'azul claro',
            inicio_s: lance.inicio_s,
            fim_s: lance.fim_s,
            quadros_marcados: quadrosMarcados,
            quadros_recorte: quadrosRecorte,
            quadros_incertos: quadrosAuto,
            tempos_quadros: temposQuadros,
            notas_quadros: notasQuadros,
            relato_analista: lance.leitura_analista,
            benchmark: bench,
            // As correcoes dos OUTROS lances deste trabalho. O lance
            // atual fica de fora: a correcao dele e' sobre a leitura
            // que esta chamada vai substituir, entao entraria como
            // exemplo de um texto que nao existe mais.
            correcoes: lances
              .filter(l => l.id !== lance.id && l.correcao_ia?.correcao)
              .map(l => l.correcao_ia!)
              .slice(-6),
          },
        }),
      })
      // Quando a plataforma rejeita antes do handler (corpo grande, timeout),
      // o corpo e' HTML. res.json() direto estouraria com "Unexpected token",
      // que nao diz nada pra quem esta' usando.
      const bruto = await res.text()
      let json: { leitura?: LeituraLance; error?: string; uso?: UsoLeitura; modelo?: ChaveModelo } = {}
      try { json = JSON.parse(bruto) } catch {
        throw new Error(
          res.ok
            ? 'A resposta veio num formato inesperado.'
            : `O servidor recusou a chamada (HTTP ${res.status}).`
        )
      }
      if (!res.ok || !json.leitura) throw new Error(json?.error ?? 'Falha na leitura.')

      if (json.uso) {
        const usd = calcularCusto(json.uso, json.modelo ?? modelo)
        setUltimoCusto(
          `US$ ${usd.toFixed(4)} neste lance · ${json.uso.entrada.toLocaleString('pt-BR')} de entrada, ` +
          `${json.uso.entrada_cache.toLocaleString('pt-BR')} de cache, ${json.uso.saida.toLocaleString('pt-BR')} de saída` +
          ` · 16 lances ≈ US$ ${(usd * 16).toFixed(2)} por jogo`
        )
      }

      const leitura = json.leitura
      const texto = montarTextoLeitura(leitura)
      const campos = {
        tipo: (lance.tipo === 'indefinido' ? leitura.tipo_sugerido : lance.tipo) as Lance['tipo'],
        resultado: lance.resultado ?? leitura.resultado,
        leitura_ia: texto,
        alternativa_ia: leitura.alternativa || null,
        notas_sugeridas: leitura.notas,
        sem_base: leitura.sem_base,
      }
      atualizarLance(campos)
      // Checar o erro aqui nao e' zelo: sem isso a leitura aparece na
      // tela, o analista acha que salvou, recarrega e ela sumiu — com a
      // chamada Opus+visao ja' paga.
      const { error: erroSalvar } = await supabase
        .from('lances_video')
        .update({ ...campos, marcacoes: lance.marcacoes })
        .eq('id', lance.id)
      if (erroSalvar) {
        setErro(`A leitura foi gerada mas não salvou: ${erroSalvar.message}. Copie o texto antes de sair da página.`)
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao analisar o lance.')
    } finally {
      setAnalisando(false)
      setEtapa(null)
      if (!eraPausado) void v.play()
    }
  }

  if (carregando) return <div className="flex justify-center py-16"><Spinner /></div>
  if (!analise) return <p className="text-muted">Análise não encontrada.</p>

  const pct = progresso ? Math.round((progresso.atual / Math.max(1, progresso.total)) * 100) : 0

  return (
    <div>
      <PageHeader
        eyebrow={atleta?.nome ?? 'Atleta'}
        title={analise.titulo}
        description={[
          analise.adversario ? `x ${analise.adversario}` : null,
          analise.categoria,
          analise.posicao,
        ].filter(Boolean).join(' · ')}
        actions={
          <Button variant="ghost" onClick={() => router.push('/analise-video')}>
            <ChevronLeft className="w-4 h-4" /> Voltar
          </Button>
        }
      />

      {/* Fixo na tela, nao no topo da pagina: "Ler com IA" fica uns mil
          pixels abaixo do cabecalho, e um aviso de erro fora da tela e
          indistinguivel de nada ter acontecido — foi assim que o 503 de
          "sem ANTHROPIC_API_KEY" chegou como "apertei e nao aconteceu nada". */}
      {erro && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-xl">
          <Card className="p-3 border-red-500/40 shadow-xl">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-500" />
              <p className="text-sm text-red-500 flex-1">{erro}</p>
              <button
                type="button"
                onClick={() => setErro(null)}
                aria-label="Fechar o aviso"
                className="shrink-0 text-faint hover:text-soft"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </Card>
        </div>
      )}

      {podeEditar && (
        <Card className="p-3 sm:p-4 mb-4">
          <div className="flex flex-wrap items-end gap-3">
            <Select
              label="Categoria na época do jogo"
              value={analise.categoria ?? ''}
              onChange={e => void trocarCategoria(e.target.value)}
            >
              <option value="">—</option>
              {['U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17'].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <p className="text-xs text-faint flex-1 min-w-[16rem]">
              É contra o nível esperado desta categoria que as notas são comparadas. Se estiver errada, a
              comparação inteira sai torta — e nada avisa.
            </p>
          </div>
        </Card>
      )}

      {!videoUrl ? (
        <Card className="p-6 sm:p-10 text-center">
          <FileVideo className="w-10 h-10 mx-auto text-faint" />
          <h3 className="font-semibold mt-3">Abra o vídeo do jogo</h3>
          <p className="text-sm text-muted mt-1 max-w-lg mx-auto">
            O arquivo fica no seu aparelho e <strong>não é enviado</strong>. O navegador separa os lances sozinho.
            Só os quadros que você escolher mandar pra leitura saem daqui.
          </p>
          {analise.arquivo_nome && (
            <p className="text-xs text-faint mt-2">Última vez você usou: {analise.arquivo_nome}</p>
          )}
          <label className="inline-block mt-4">
            <span className="sr-only">Escolher arquivo de vídeo</span>
            <input
              type="file"
              accept="video/*"
              className="block text-sm file:mr-3 file:px-4 file:py-2 file:rounded-lg file:border-0 file:bg-brand file:text-white file:cursor-pointer"
              onChange={e => { const f = e.target.files?.[0]; if (f) abrirVideo(f) }}
            />
          </label>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4">
          <div className="space-y-4">
            <Card className="p-3 sm:p-4">
              <QuadroMarcavel
                videoRef={videoRef}
                src={videoUrl}
                dims={dims}
                marcacoes={lance?.marcacoes ?? []}
                rastro={lance?.rastro ?? null}
                podeEditar={!!lance && podeEditar}
                onMarcacoes={definirMarcacoes}
                onLimparRastro={limparRastro}
                onLoadedMetadata={aoCarregarMetadata}
                onTempo={v => {
                  setTempo(v.currentTime)
                  if (pararEm.current !== null && v.currentTime >= pararEm.current) {
                    pararEm.current = null
                    v.pause()
                  }
                }}
              />

              {lance && (
                <div className="mt-3">
                  <TiraDeQuadros
                    /* A key amarra a tira AO LANCE. Sem ela, trocar de
                       lance mantinha os quadros, as marcas e as caixas do
                       lance anterior na tela: ele clicava no lance 1 e
                       continuava vendo o 10, sem nenhum aviso de que
                       estava trabalhando no lance errado. */
                    key={lance.id}
                    videoRef={videoRef}
                    inicio={lance.inicio_s}
                    fim={lance.fim_s}
                    marcacoes={lance.marcacoes}
                    onMarcacoes={definirMarcacoes}
                    podeEditar={podeEditar}
                  />
                </div>
              )}

              {lances.length > 0 && (
                <ReguaDeCortes
                  lances={lances}
                  tempo={tempo}
                  selecionado={selecionado}
                  onIr={id => {
                    const alvo = lances.find(l => l.id === id)
                    if (alvo) irParaLance(alvo)
                  }}
                />
              )}

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <Button
                  onClick={() => (lances.length > 0 ? setConfirmarRedeteccao(true) : void detectar())}
                  disabled={detectando || !podeEditar}
                >
                  <Scissors className="w-4 h-4" />
                  {lances.length ? 'Detectar lances de novo' : 'Detectar lances'}
                </Button>
                {podeEditar && !detectando && (
                  <>
                    <input
                      ref={projetoRef}
                      type="file"
                      accept=".mepx"
                      className="hidden"
                      onChange={e => {
                        const a = e.target.files?.[0]
                        e.target.value = ''
                        if (!a) return
                        if (lances.length) setProjetoPendente(a)
                        else void importarProjeto(a)
                      }}
                    />
                    <Button variant="ghost" onClick={() => projetoRef.current?.click()} disabled={importando}>
                      <FileDown className="w-4 h-4" />
                      {importando ? 'Lendo o projeto…' : 'Importar os cortes do Movavi'}
                    </Button>
                  </>
                )}
                {!detectando && podeEditar && (
                  <div className="w-auto shrink-0">
                  <Select
                    value={sensibilidade}
                    onChange={e => setSensibilidade(e.target.value as Sensibilidade)}
                    className="w-auto"
                    aria-label="Sensibilidade do corte"
                  >
                    <option value="alta">Achar todos os cortes (erra pra mais)</option>
                    <option value="media">Equilibrado</option>
                    <option value="baixa">Só os cortes óbvios</option>
                  </Select>
                  </div>
                )}
                {detectando && (
                  <>
                    <span className="text-sm text-muted">
                      {progresso?.fase === 'refinando' ? 'Ajustando os cortes' : 'Varrendo o vídeo'} — {pct}%
                    </span>
                    <Button variant="ghost" onClick={() => abortRef.current?.abort()}>Cancelar</Button>
                  </>
                )}
                {lance && (
                  <Button variant="ghost" onClick={() => tocarLance(lance)}>
                    <Play className="w-4 h-4" />
                    Ver o lance {lance.ordem} ({mmss(lance.inicio_s)} → {mmss(lance.fim_s)})
                    {lance.tempo_jogo_s != null && <> · {minutoDoJogo(lance.tempo_jogo_s)} do jogo</>}
                  </Button>
                )}
                {lance && (
                  <span className="text-sm text-muted flex items-center gap-1.5">
                    <Crosshair className="w-4 h-4" />
                    clique no atleta pra marcar
                  </span>
                )}
              </div>
              {detectando && (
                <div className="h-1.5 bg-surface-2 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} />
                </div>
              )}
            </Card>

            {lances.length > 0 && (
              <div className="flex gap-1 p-1 rounded-lg bg-surface-2 w-fit">
                {([['lance', 'Lance selecionado'], ['fechamento', 'Fechamento do jogo']] as const).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => setAba(v)}
                    className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                      aba === v ? 'bg-surface text-strong shadow-sm' : 'text-muted hover:text-strong'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {aba === 'lance' && lance && (
              <LanceEditor
                lance={lance}
                canEdit={podeEditar}
                analisando={analisando}
                etapa={etapa}
                rastreando={rastreando}
                onRastrear={rastrear}
                onLimparRastro={limparRastro}
                baixando={baixando}
                modelo={modelo}
                onModelo={setModelo}
                ultimoCusto={ultimoCusto}
                onBaixar={baixarDevolutiva}
                salvo={salvo}
                onCampo={atualizarLance}
                onRemoverMarcacao={removerMarcacao}
                onAnalisar={analisar}
                onSalvar={salvarLance}
              />
            )}

            {aba === 'lance' && lance && (
              <Card className="p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-semibold text-sm">Decisão do lance</h3>
                    <p className="text-xs text-faint mt-0.5">
                      O que ele fez e o que daria pra fazer, no mesmo quadro.
                    </p>
                  </div>
                  {podeEditar && (
                    <Button variant="ghost" onClick={abrirDecisao}>
                      <PencilRuler className="w-4 h-4" />
                      {quadroDecisao ? 'Trocar o quadro' : lance.desenho?.formas.length ? 'Abrir desenho' : 'Desenhar'}
                    </Button>
                  )}
                </div>

                <div className="mb-4 pb-4 border-b border-line">
                  <NotasDoLance
                    notas={lance.notas_analista ?? []}
                    onNotas={n => atualizarLance({ notas_analista: n })}
                    somenteLeitura={!podeEditar}
                  />
                </div>

                {/* Fica acima do quadro de proposito: ele le' a
                    alternativa e desenha ela logo abaixo, sem rolar. */}
                <AlternativaIA
                  alternativa={lance.alternativa_ia}
                  correcao={lance.correcao_ia}
                  onCorrecao={c => atualizarLance({ correcao_ia: c })}
                  somenteLeitura={!podeEditar}
                />
                {quadroDecisao ? (
                  <DecisaoEditor
                    quadro={quadroDecisao}
                    formas={lance.desenho?.formas ?? []}
                    onFormas={f => atualizarLance({
                      desenho: { t: lance.desenho?.t ?? lance.inicio_s, formas: f },
                    })}
                    decisao={lance.decisao}
                    onDecisao={d => atualizarLance({ decisao: d })}
                    somenteLeitura={!podeEditar}
                    marcacoes={lance.marcacoes}
                  />
                ) : (
                  <p className="text-sm text-muted">
                    Pause no instante da escolha e clique em <strong>Desenhar</strong>. O quadro vem do vídeo pelo
                    tempo — nada é enviado nem guardado como imagem, só as formas e o instante.
                    {lance.desenho?.formas.length ? ` Já há ${lance.desenho.formas.length} formas salvas neste lance.` : ''}
                  </p>
                )}
              </Card>
            )}

            {aba === 'lance' && !lance && lances.length > 0 && (
              <Card className="p-4">
                <p className="text-sm text-muted">Escolha um lance na lista ao lado para ler e marcar o atleta.</p>
              </Card>
            )}

            {aba === 'fechamento' && (
              <Fechamento
                lances={lances.map(l => ({
                  ordem: l.ordem,
                  tipo: l.tipo,
                  resultado: l.resultado,
                  decisao: l.decisao,
                  notas_analista: l.notas_analista ?? [],
                  notas: l.notas_sugeridas ?? [],
                  sem_base: l.sem_base ?? [],
                }))}
                posicao={analise.posicao}
                categoria={analise.categoria ?? 'U17'}
                nomeAtleta={atleta?.nome ?? 'Atleta'}
              />
            )}
          </div>

          <Card className="p-3 sm:p-4 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto">
            {/* Somando ao vivo: o analista ve' a media se formar enquanto
                pontua, em vez de descobrir o resultado so' no fim. */}
            <div className="mb-4 pb-4 border-b border-line">
              <h3 className="font-semibold text-sm mb-1">Notas até agora</h3>
              <p className="text-xs text-faint mb-2">nota · (lances) · esperado</p>
              <PainelAoVivo dimensoes={aoVivo} />
            </div>

            <h3 className="font-semibold text-sm mb-1">Lances</h3>
            <p className="text-xs text-faint mb-3">
              {lances.length
                ? `${lances.length} separados por corte. Nenhuma leitura atravessa corte.`
                : 'Rode a detecção pra separar os lances.'}
            </p>
            <div className="space-y-1.5">
              {lances.map((l, i) => (
                <div
                  key={l.id}
                  className={`relative rounded-lg border transition-colors ${
                    l.id === selecionado ? 'border-brand bg-brand/10' : 'border-transparent hover:bg-surface-2'
                  }`}
                >
                  <button onClick={() => irParaLance(l)} className="w-full text-left px-3 py-2">
                    <div className="flex items-center justify-between gap-2 pr-6">
                      <span className="text-sm font-medium">#{l.ordem}</span>
                      <span className="text-xs text-faint">{mmss(l.inicio_s)} – {mmss(l.fim_s)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <Badge>{TIPOS.find(t => t.v === l.tipo)?.label}</Badge>
                      {l.marcacoes.length > 0 && <Badge>{l.marcacoes.length} marca{l.marcacoes.length > 1 ? 's' : ''}</Badge>}
                      {l.leitura_ia && <Badge>lida</Badge>}
                      {(l.notas_analista?.length ?? 0) > 0 && (
                        <Badge variant="positive">{l.notas_analista.length} nota{l.notas_analista.length > 1 ? 's' : ''}</Badge>
                      )}
                    </div>
                  </button>
                  {i > 0 && podeEditar && (
                    <button
                      type="button"
                      onClick={() => setJuntando(l)}
                      disabled={juntandoAgora}
                      title="Não era corte — juntar com o lance de cima"
                      aria-label={`Juntar o lance ${l.ordem} com o anterior`}
                      className="absolute top-1.5 right-1.5 p-1 rounded text-faint hover:text-brand hover:bg-surface-2 disabled:opacity-40"
                    >
                      <Merge className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <Modal
        isOpen={confirmarRedeteccao || !!projetoPendente}
        onClose={() => { setConfirmarRedeteccao(false); setProjetoPendente(null) }}
        title={projetoPendente ? 'Trocar os lances pelos do projeto?' : 'Detectar os lances de novo?'}
        size="sm"
      >
        <p className="text-sm text-muted">
          Isso <strong>apaga os {lances.length} lances atuais</strong> e tudo que está neles
          {lidos > 0 && <> — incluindo <strong>{lidos} {lidos === 1 ? 'leitura já paga' : 'leituras já pagas'}</strong> da IA</>}
          {comRelato > 0 && <> e <strong>{comRelato} {comRelato === 1 ? 'anotação sua' : 'anotações suas'}</strong></>}
          . Não dá pra desfazer.
        </p>
        {projetoPendente && (
          <p className="text-sm text-muted mt-2">
            Os lances do projeto são os cortes que <strong>você mesmo marcou no Movavi</strong>, então os
            tempos mudam — o que hoje é o lance 22 vira outro número, e o trabalho feito nele não tem como
            ser reaproveitado no lance novo.
          </p>
        )}
        <div className="flex justify-end gap-2 mt-4">
          <Button
            variant="ghost"
            onClick={() => { setConfirmarRedeteccao(false); setProjetoPendente(null) }}
          >
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (projetoPendente) {
                const a = projetoPendente
                setProjetoPendente(null)
                void importarProjeto(a)
              } else {
                setConfirmarRedeteccao(false)
                void detectar()
              }
            }}
          >
            {projetoPendente ? 'Apagar e importar' : 'Apagar e detectar'}
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={!!juntando}
        onClose={() => setJuntando(null)}
        title="Juntar com o lance de cima?"
        size="sm"
      >
        {juntando && (
          <>
            <p className="text-sm text-muted">
              O corte em <strong>{mmss(juntando.inicio_s)}</strong> some e os dois viram um lance só
              {(() => {
                const perde: string[] = []
                if (juntando.leitura_ia) perde.push('a leitura da IA (já paga)')
                if (juntando.leitura_analista) perde.push('o que você escreveu')
                if (juntando.notas_analista?.length) perde.push(`${juntando.notas_analista.length} nota(s) sua(s)`)
                if (juntando.desenho?.formas.length) perde.push('o desenho')
                if (juntando.correcao_ia?.correcao) perde.push('a correção que você escreveu pra IA')
                if (juntando.tipo !== 'indefinido' || juntando.resultado) perde.push('o tipo/resultado que você classificou')
                return perde.length
                  ? <> — e <strong>você perde {perde.join(', ')}</strong> deste lance.</>
                  : <>. Este lance ainda não tem leitura nem nota, então nada se perde.</>
              })()}
            </p>
            {juntando.marcacoes.length > 0 && (
              <p className="text-xs text-faint mt-2">
                As {juntando.marcacoes.length} marcações do atleta vão junto pro lance de cima — os
                instantes continuam dentro da faixa.
              </p>
            )}
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="ghost" onClick={() => setJuntando(null)}>Cancelar</Button>
              <Button disabled={juntandoAgora} onClick={() => void juntarComAnterior(juntando)}>
                {juntandoAgora ? 'Juntando…' : 'Juntar'}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}

/**
 * Regua de cortes: o video inteiro numa barra, um bloco por lance.
 *
 * Existe porque a lista lateral diz "0:31,4 – 2:09,3" e isso nao diz
 * nada sobre ONDE o corte caiu. Vendo os blocos lado a lado da' pra
 * perceber de relance que um lance de 1:38 e' corte faltando, sem
 * precisar assistir pra descobrir.
 */
function ReguaDeCortes({
  lances, tempo, selecionado, onIr,
}: {
  lances: { id: string; ordem: number; inicio_s: number; fim_s: number }[]
  tempo: number
  selecionado: string | null
  onIr: (id: string) => void
}) {
  const dur = lances[lances.length - 1]?.fim_s ?? 0
  if (dur <= 0) return null
  const pct = (t: number) => `${Math.max(0, Math.min(100, (t / dur) * 100))}%`

  return (
    <div className="mt-3">
      <div className="relative h-7 rounded-md overflow-hidden bg-surface select-none">
        {lances.map(l => (
          <button
            key={l.id}
            type="button"
            onClick={() => onIr(l.id)}
            title={`Lance ${l.ordem} — ${mmss(l.inicio_s)} a ${mmss(l.fim_s)}`}
            aria-label={`Ir para o lance ${l.ordem}`}
            className={`absolute top-0 bottom-0 overflow-hidden border-r border-line text-[10px] leading-7 tabular-nums transition-colors ${
              l.id === selecionado
                ? 'bg-brand/70 text-app font-semibold'
                : 'bg-surface-2 text-faint hover:bg-brand/20'
            }`}
            style={{ left: pct(l.inicio_s), width: pct(l.fim_s - l.inicio_s) }}
          >
            {l.ordem}
          </button>
        ))}
        <div
          className="absolute top-0 bottom-0 w-[3px] bg-strong pointer-events-none"
          style={{ left: pct(tempo) }}
        />
      </div>
      <p className="text-xs text-faint mt-1">
        Um bloco por lance; a linha clara é onde o vídeo está. Clique num bloco pra pular pro corte.
      </p>
    </div>
  )
}

function LanceEditor({
  lance, canEdit, analisando, etapa, baixando, salvo, modelo, onModelo, ultimoCusto,
  rastreando, onRastrear, onLimparRastro,
  onCampo, onRemoverMarcacao, onAnalisar, onSalvar, onBaixar,
}: {
  lance: Lance
  canEdit: boolean
  analisando: boolean
  etapa: string | null
  rastreando: string | null
  onRastrear: () => void
  onLimparRastro: () => void
  baixando: boolean
  onBaixar: () => void
  modelo: ChaveModelo
  onModelo: (m: ChaveModelo) => void
  ultimoCusto: string | null
  salvo: string | null
  onCampo: (c: Partial<Lance>) => void
  onRemoverMarcacao: (i: number) => void
  onAnalisar: () => void
  onSalvar: () => void
}) {
  // Com desenho o botao baixa a devolutiva; sem desenho, a folha de
  // quadros crus. Sao usos diferentes do mesmo gesto, nao dois botoes.
  const temDesenho = !!lance.desenho?.formas.length
  const temRastro = !!lance.rastro?.length
  const duvidosos = lance.rastro?.filter(r => !r.ancora && r.conf < 0.45).length ?? 0
  return (
    <Card className="p-3 sm:p-4 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label="Tipo do lance"
          value={lance.tipo}
          onChange={e => onCampo({ tipo: e.target.value as Lance['tipo'] })}
          disabled={!canEdit}
        >
          {TIPOS.map(t => <option key={t.v} value={t.v}>{t.label}</option>)}
        </Select>
        <Select
          label="Resultado"
          value={lance.resultado ?? ''}
          onChange={e => onCampo({ resultado: (e.target.value || null) as Lance['resultado'] })}
          disabled={!canEdit}
        >
          <option value="">—</option>
          <option value="positivo">Positivo</option>
          <option value="neutro">Neutro</option>
          <option value="negativo">Negativo</option>
        </Select>
      </div>
      <p className="text-xs text-faint -mt-2">
        Pênalti e bola parada ficam em linhas separadas na soma final. Sem isso, um gol de 11m infla a nota
        de Finalização junto com os de bola rolando.
      </p>

      <div>
        <h4 className="text-sm font-semibold mb-1.5">Onde está o atleta</h4>
        {lance.marcacoes.length === 0 ? (
          <p className="text-xs text-muted">
            Abra o lance em quadros, logo abaixo do vídeo: o detector acha os jogadores e você diz qual é ele.
            Uma marca já basta — a partir dela o botão “Seguir o atleta nos outros quadros” preenche o resto.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {lance.marcacoes.map((m, i) => (
              <span
                key={i}
                className={`inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-md ${
                  i < MAX_RECORTES ? 'bg-surface-2' : 'bg-surface-2'
                }`}
                title={i < MAX_RECORTES ? 'Vai com recorte ampliado' : 'Vai como círculo no quadro inteiro'}
              >
                {mmss(m.t)}
                {canEdit && (
                  <button onClick={() => onRemoverMarcacao(i)} aria-label={`Remover marca em ${mmss(m.t)}`}>
                    <Trash2 className="w-3 h-3 text-faint hover:text-red-500" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        {lance.marcacoes.length > MAX_RECORTES && (
          <p className="text-xs text-faint mt-1.5">
            Todas as marcas vão para a leitura, cada uma pondo o círculo no seu quadro. As {MAX_RECORTES} primeiras
            ganham <strong className="text-soft">também</strong> um recorte ampliado do atleta — esse é que custa
            um quadro a mais cada um, por isso o limite.
          </p>
        )}

        {canEdit && (
          <div className="mt-2.5 pt-2.5 border-t border-line">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                onClick={onRastrear}
                disabled={!!rastreando || !lance.marcacoes.length}
                title={
                  lance.marcacoes.length
                    ? 'Segue o atleta quadro a quadro pelo lance inteiro'
                    : 'Marque o atleta primeiro — ele precisa saber quem seguir'
                }
              >
                <Route className="w-4 h-4" />
                {rastreando ?? (temRastro ? 'Rastrear de novo' : 'Rastrear o atleta')}
              </Button>
              {temRastro && (
                <button
                  type="button"
                  onClick={onLimparRastro}
                  disabled={!!rastreando}
                  className="inline-flex items-center gap-1.5 text-xs text-faint hover:text-red-500"
                >
                  <Eraser className="w-3.5 h-3.5" /> Limpar o rastro
                </button>
              )}
            </div>
            <p className="text-xs text-faint mt-1.5">
              {temRastro ? (
                <>
                  <strong className="text-soft">{lance.rastro!.length} pontos</strong>
                  {duvidosos > 0 ? (
                    <> · <span className="text-caution">{duvidosos} duvidosos</span>, em vermelho no quadro.
                      Marque o atleta onde ele se perdeu e rastreie de novo: a marca vira ponto de correção.</>
                  ) : (
                    <> · o caminho dele aparece no quadro. Agora a IA sabe quem é ele em todos os quadros do lance.</>
                  )}
                </>
              ) : (
                <>
                  Atalho antigo, de antes do detector: casa pedaços de imagem quadro a quadro, sem saber o que é
                  jogador. Erra quando ele encosta em outro atleta. Prefira o
                  <strong className="text-soft"> “Seguir o atleta nos outros quadros”</strong>, na tira de quadros
                  abaixo do vídeo — ali quem decide é o detector. Este aqui só ajuda a preencher instantes entre
                  os dez quadros amostrados.
                </>
              )}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Select
          label="Modelo da leitura"
          value={modelo}
          onChange={e => onModelo(e.target.value as ChaveModelo)}
          disabled={!canEdit}
        >
          {(Object.keys(MODELOS) as ChaveModelo[]).map(k => (
            <option key={k} value={k}>{MODELOS[k].label}</option>
          ))}
        </Select>
      </div>
      <p className="text-xs text-faint -mt-2">
        Qual deles basta é coisa de medir, não de opinar: leia o mesmo lance nos dois e compare as leituras.
        A diferença de preço é de metade.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onAnalisar} disabled={analisando || !canEdit}>
          <Sparkles className="w-4 h-4" />
          {analisando ? (etapa ?? 'Lendo o lance…') : lance.leitura_ia ? 'Ler de novo' : 'Ler com IA'}
        </Button>
        <Button
          variant="ghost"
          onClick={onBaixar}
          disabled={baixando || !temDesenho}
          title={temDesenho ? undefined : 'Desenhe a decisão primeiro — é o desenho que vira a devolutiva'}
        >
          <Download className="w-4 h-4" />
          {baixando ? 'Gerando…' : 'Baixar a devolutiva'}
        </Button>
        <Button variant="ghost" onClick={onSalvar} disabled={!canEdit}>
          <Save className="w-4 h-4" /> Salvar
        </Button>
        {salvo && <span className="text-xs text-green-500">{salvo}</span>}
      </div>
      <p className="text-xs text-faint -mt-2">
        <strong>Baixar a devolutiva</strong> gera o quadro com o seu desenho por cima, a legenda cheio/tracejado, o
        veredito e a sua observação — é essa imagem que o menino olha e entende sozinho. Não usa IA, não custa.
        {!temDesenho && (
          <> Fica disponível depois que você <strong className="text-soft">desenhar a decisão</strong> neste lance.</>
        )}
      </p>

      {lance.leitura_ia && (
        <div className="rounded-lg bg-surface-2 p-3">
          <h4 className="text-sm font-semibold mb-1.5">Leitura da IA</h4>
          <p className="text-sm whitespace-pre-wrap">{lance.leitura_ia}</p>
        </div>
      )}

      <PerguntasIA
        leitura={lance.leitura_ia}
        relato={lance.leitura_analista ?? ''}
        onRelato={t => onCampo({ leitura_analista: t })}
        disabled={!canEdit}
      />

      {lance.notas_sugeridas?.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold mb-1.5">Nota sugerida</h4>
          <div className="space-y-1.5">
            {lance.notas_sugeridas.map((n, i) => (
              <div key={i} className="text-sm flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
                <span className="font-medium shrink-0">{rotuloDim(n.dim)} {n.nota.toFixed(1)}</span>
                <Badge>{n.confianca}</Badge>
                <span className="text-muted">{n.justificativa}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-faint mt-2">
            Um lance é uma ocorrência, não uma frequência. A nota do jogo só fecha depois de contar em quantas
            situações parecidas ele fez o mesmo — incluindo as que deram errado.
          </p>
        </div>
      )}

      {lance.sem_base?.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold mb-1.5">Sem base para avaliar</h4>
          <ul className="text-sm text-muted space-y-1">
            {lance.sem_base.map((s, i) => (
              <li key={i}>• <strong>{rotuloDim(s.dim)}</strong> — {s.motivo}</li>
            ))}
          </ul>
          <p className="text-xs text-faint mt-2">
            Campo vazio por falta de imagem é informação, não falha. É aqui que entra o que só você viu.
          </p>
        </div>
      )}

      <Textarea
        label="O que só você viu"
        placeholder="Ex.: dominou com a direita e bateu de esquerda, que não é o pé dominante."
        rows={3}
        value={lance.leitura_analista ?? ''}
        onChange={e => onCampo({ leitura_analista: e.target.value })}
        disabled={!canEdit}
      />
      {canEdit && (
        <div className="-mt-2">
          <Ditado
            valor={lance.leitura_analista ?? ''}
            onTexto={t => onCampo({ leitura_analista: t })}
          />
        </div>
      )}
      <p className="text-xs text-faint -mt-2">
        Na câmera de linha lateral o atleta tem umas 30 linhas de pixel: qual pé tocou, número da camisa e
        qualidade do toque não existem na imagem — e nenhuma IA tira de lá o que não foi filmado. Isso aqui
        não é observação extra: é a informação principal. Com ela, a leitura deixa de devolver “sem base” e
        passa a pontuar; sem ela, a IA só descreve vulto.
      </p>
    </Card>
  )
}

function montarTextoLeitura(l: LeituraLance): string {
  const partes = [l.descricao.trim()]
  if (l.perguntas.length) {
    partes.push('\nPerguntas pra você:\n' + l.perguntas.map(p => `• ${p}`).join('\n'))
  }
  return partes.join('\n')
}
