'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/hooks/useUser'
import { calcularCategoria } from '@/lib/stats/benchmark'
import { Plus, Trash2, Video, Film } from 'lucide-react'
import {
  PageHeader, Card, Button, Input, Select, EmptyState, Spinner, Modal, Badge,
} from '@/components/app'

type Analise = {
  id: string
  titulo: string
  adversario: string | null
  data_jogo: string | null
  categoria: string | null
  criado_por: string | null
  created_at: string
  atletas: { nome: string } | { nome: string }[] | null
  lances_video: { count: number }[]
}

type Atleta = {
  id: string
  nome: string
  posicao: string | null
  data_nascimento: string | null
  categoria: string | null
}

export default function AnaliseVideoPage() {
  const [analises, setAnalises] = useState<Analise[]>([])
  const [atletas, setAtletas] = useState<Atleta[]>([])
  const [loading, setLoading] = useState(true)
  const [novaAberta, setNovaAberta] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aExcluir, setAExcluir] = useState<Analise | null>(null)

  const [form, setForm] = useState({
    atleta_id: '', titulo: '', adversario: '', data_jogo: '', categoria: '',
  })

  const supabase = createClient()
  const router = useRouter()
  const { user: usuario, canCreate, canDelete } = useUser()

  useEffect(() => {
    void carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const carregar = async () => {
    const [a, at] = await Promise.all([
      supabase
        .from('analises_video')
        .select('id, titulo, adversario, data_jogo, categoria, criado_por, created_at, atletas(nome), lances_video(count)')
        .order('created_at', { ascending: false }),
      supabase
        .from('atletas')
        .select('id, nome, posicao, data_nascimento, categoria')
        .order('nome'),
    ])
    if (a.data) setAnalises(a.data as unknown as Analise[])
    if (at.data) setAtletas(at.data as Atleta[])
    setLoading(false)
  }

  const criar = async () => {
    setErro(null)
    if (!form.atleta_id || !form.titulo.trim()) {
      setErro('Escolha o atleta e dê um título à análise.')
      return
    }
    // Data obrigatoria: e' ela que define a categoria. Sem ela eu caia na
    // data de hoje e gravava a categoria errada em silencio — foi assim
    // que uma analise de agosto nasceu como U15 em vez de U14.
    if (!form.data_jogo) {
      setErro('Informe a data do jogo — é ela que define a categoria do atleta na época.')
      return
    }
    setSalvando(true)
    const atleta = atletas.find(a => a.id === form.atleta_id)

    // Congelada na criacao e nunca recalculada: senao o benchmark de uma
    // analise antiga sobe sozinho quando o atleta faz aniversario, e o
    // historico passa a mostrar regressao sem nenhum numero ter mudado.
    // Vem do campo da tela, que o analista ve' e pode corrigir.
    const categoria = form.categoria

    const { data, error } = await supabase
      .from('analises_video')
      .insert({
        atleta_id: form.atleta_id,
        titulo: form.titulo.trim(),
        adversario: form.adversario.trim() || null,
        data_jogo: form.data_jogo || null,
        categoria,
        posicao: atleta?.posicao ?? null,
        // Sem isso a linha nasce com criado_por NULL: a policy de SELECT
        // nao devolve nem o RETURNING do proprio insert, canEdit() nega
        // tudo e a analise fica inacessivel pra quem nao e' master.
        // Nenhuma tabela do projeto tem default pra essa coluna.
        criado_por: usuario?.id ?? null,
      })
      .select('id')
      .single()

    setSalvando(false)
    if (error || !data) {
      setErro(error?.message ?? 'Não foi possível criar a análise.')
      return
    }
    router.push(`/analise-video/${data.id}`)
  }

  const excluir = async () => {
    if (!aExcluir) return
    const { error } = await supabase.from('analises_video').delete().eq('id', aExcluir.id)
    if (!error) setAnalises(prev => prev.filter(a => a.id !== aExcluir.id))
    setAExcluir(null)
  }

  /** Sugestao para o campo da tela. O analista confere e pode trocar. */
  const sugerirCategoria = (atletaId: string, dataJogo: string): string => {
    if (!atletaId || !dataJogo) return ''
    const a = atletas.find(x => x.id === atletaId)
    return categoriaNaData(a?.data_nascimento ?? null, a?.categoria ?? null, dataJogo)
  }

  const nomeAtleta = (a: Analise['atletas']) => (Array.isArray(a) ? a[0]?.nome : a?.nome) ?? '—'
  const qtdLances = (a: Analise) => a.lances_video?.[0]?.count ?? 0

  return (
    <div>
      <PageHeader
        eyebrow="Devolutiva"
        title="Análise de Vídeo"
        description="O vídeo fica no seu aparelho. O sistema separa os lances, você aponta o atleta e a IA faz a leitura de cada um."
        actions={canCreate && (
          <Button onClick={() => setNovaAberta(true)}>
            <Plus className="w-4 h-4" /> Nova análise
          </Button>
        )}
      />

      {loading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : analises.length === 0 ? (
        <EmptyState
          icon={Video}
          title="Nenhuma análise de vídeo ainda"
          description="Crie uma análise, abra o vídeo do jogo e o sistema separa os lances pra você."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {analises.map(a => (
            <Card key={a.id} className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/analise-video/${a.id}`} className="min-w-0 flex-1 group">
                  <h3 className="font-semibold truncate group-hover:underline">{a.titulo}</h3>
                  <p className="text-sm text-muted mt-0.5 truncate">{nomeAtleta(a.atletas)}</p>
                </Link>
                {canDelete(a.criado_por) && (
                  <button
                    onClick={() => setAExcluir(a)}
                    className="text-faint hover:text-red-500 shrink-0"
                    aria-label={`Excluir análise ${a.titulo}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {a.categoria && <Badge>{a.categoria}</Badge>}
                <Badge>
                  <Film className="w-3 h-3 mr-1 inline" />
                  {qtdLances(a)} {qtdLances(a) === 1 ? 'lance' : 'lances'}
                </Badge>
                {a.adversario && <span className="text-xs text-faint truncate">x {a.adversario}</span>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={novaAberta} onClose={() => setNovaAberta(false)} title="Nova análise de vídeo">
        <div className="space-y-3">
          <Select
            label="Atleta"
            value={form.atleta_id}
            onChange={e => setForm(f => ({
              ...f,
              atleta_id: e.target.value,
              categoria: sugerirCategoria(e.target.value, f.data_jogo),
            }))}
          >
            <option value="">Selecione…</option>
            {atletas.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </Select>
          <Input
            label="Título"
            placeholder="Ex.: Laranja Mecânica x Danúbio"
            value={form.titulo}
            onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Adversário"
              value={form.adversario}
              onChange={e => setForm(f => ({ ...f, adversario: e.target.value }))}
            />
            <Input
              label="Data do jogo"
              type="date"
              value={form.data_jogo}
              onChange={e => setForm(f => ({
                ...f,
                data_jogo: e.target.value,
                categoria: sugerirCategoria(f.atleta_id, e.target.value),
              }))}
            />
          </div>
          <Select
            label="Categoria na época do jogo"
            value={form.categoria}
            onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))}
          >
            <option value="">Informe a data do jogo…</option>
            {['U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17'].map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <p className="text-xs text-faint">
            Calculada pela idade do atleta <strong>na data do jogo</strong>, não na de hoje — assim a comparação
            com o nível esperado não muda sozinha quando ele fizer aniversário. <strong>Confira antes de criar:</strong> se
            ele jogou numa categoria diferente da idade, corrija aqui.
          </p>
          {erro && <p className="text-sm text-red-500">{erro}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setNovaAberta(false)}>Cancelar</Button>
            <Button onClick={criar} disabled={salvando}>
              {salvando ? 'Criando…' : 'Criar e abrir'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!aExcluir} onClose={() => setAExcluir(null)} title="Excluir análise" size="sm">
        <p className="text-sm text-muted">
          Excluir <strong>{aExcluir?.titulo}</strong> e todos os lances dela? Não dá pra desfazer.
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="ghost" onClick={() => setAExcluir(null)}>Cancelar</Button>
          <Button variant="danger" onClick={excluir}>Excluir</Button>
        </div>
      </Modal>
    </div>
  )
}

/**
 * Categoria pela idade NA DATA DE REFERENCIA, nao na de hoje.
 *
 * `calcularCategoria` do benchmark.ts usa new Date() internamente. Aqui
 * a data do jogo e' que manda, entao a conta e' feita local e so' cai no
 * helper quando o atleta ja' tem categoria fixada no cadastro.
 */
function categoriaNaData(
  nascimento: string | null,
  categoriaCadastro: string | null,
  referencia: string
): string {
  // A data de nascimento manda. O campo `categoria` do cadastro reflete a
  // temporada corrente, entao usar ele para um jogo passado devolve a
  // categoria de hoje — foi o que fez um jogo de agosto sair como U15.
  // Ele so' entra como ultimo recurso, quando nao ha' data de nascimento.
  if (!nascimento) {
    return categoriaCadastro && /^U\d{2}$/.test(categoriaCadastro)
      ? categoriaCadastro
      : calcularCategoria(null, null)
  }
  const ref = new Date(referencia + 'T12:00:00')
  const nasc = new Date(nascimento + 'T12:00:00')
  let idade = ref.getFullYear() - nasc.getFullYear()
  const m = ref.getMonth() - nasc.getMonth()
  if (m < 0 || (m === 0 && ref.getDate() < nasc.getDate())) idade--
  if (idade <= 10) return 'U11'
  if (idade === 11) return 'U12'
  if (idade === 12) return 'U13'
  if (idade === 13) return 'U14'
  if (idade === 14) return 'U15'
  if (idade === 15) return 'U16'
  return 'U17'
}
