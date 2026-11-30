import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/supabase/server'
import {
  montarPromptAnalise,
  sistemaAnaliseComRegua,
  SISTEMA_ANALISE_PORTAL,
  type DadosAnaliseIA,
} from '@/lib/stats/ia'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  // Exige usuario autenticado. Esta rota NAO passa pelo middleware (ele so' cobre
  // paginas, nao /api), entao sem esta checagem qualquer um na internet dispara
  // uma chamada Opus na nossa conta. Achado do olhar-revisor-codigo.
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Análise por IA não configurada. Adicione a variável ANTHROPIC_API_KEY nas variáveis de ambiente da Vercel.' },
      { status: 503 }
    )
  }

  let dados: DadosAnaliseIA & { publico?: 'tecnico' | 'portal' }
  try {
    dados = (await req.json()) as DadosAnaliseIA & { publico?: 'tecnico' | 'portal' }
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  }

  // O portal do atleta recebe outro parecer: mesma leitura, sem nota crua por
  // dimensao. Quem le' ali e' o menino e os pais, nao a comissao tecnica.
  const paraPortal = dados.publico === 'portal'

  if (!dados?.nome) {
    return NextResponse.json({ error: 'Atleta sem dados suficientes para análise.' }, { status: 400 })
  }

  const client = new Anthropic({ apiKey })

  try {
    const response = await client.messages.create({
      // Opus 5.5: a analise agora sugere nota por dimensao usando a regua oficial —
      // isso exige leitura cuidadosa, nao so' resumo de numeros. Vale o modelo melhor:
      // sao poucas chamadas por atleta e o custo por analise fica em centavos.
      model: 'claude-opus-5-5',
      // max_tokens e effort calibrados para caber no maxDuration=60 da Vercel.
      // O parecer tem ~600 palavras (~900 tokens); o resto do orcamento e' folga
      // para o raciocinio interno, que no Opus 5.5 e' sempre ligado.
      // effort 'high' + 16k estourava os 60s: a funcao morria e o custo ia junto.
      max_tokens: 6000,
      output_config: { effort: 'medium' },
      // No parecer tecnico a regua (~6.6k tokens) e' byte-a-byte igual em toda
      // chamada, entao vai em cache: da segunda analise em diante ela custa ~10%
      // do preco de entrada. O prompt do portal e' curto e nao precisa de regua.
      system: [
        {
          type: 'text',
          text: paraPortal ? SISTEMA_ANALISE_PORTAL : sistemaAnaliseComRegua(),
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: montarPromptAnalise(dados) }],
    })

    const texto = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map(b => b.text)
      .join('\n')
      .trim()

    if (!texto) {
      return NextResponse.json({ error: 'A IA não retornou uma análise. Tente novamente.' }, { status: 502 })
    }

    return NextResponse.json({ analise: texto })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Erro ao gerar análise.'
    return NextResponse.json({ error: `Falha na IA: ${msg}` }, { status: 502 })
  }
}
