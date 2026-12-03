import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/supabase/server'
import {
  montarPromptLance,
  sistemaLeituraLance,
  parseLeitura,
  MODELOS,
  type ChaveModelo,
  type ContextoLance,
} from '@/lib/stats/ia-video'

export const runtime = 'nodejs'
// Visao e' mais lenta que texto puro. 300s e' o teto do plano Pro da
// Vercel; se a conta for Hobby isso cai pra 60s e a chamada morre com o
// custo ja' gasto — nesse caso baixe tambem MAX_QUADROS.
export const maxDuration = 300

/** Teto de quadros por lance. O cliente amostra o lance inteiro (~10
 *  quadros de campo aberto, mais o recorte ampliado de cada instante
 *  que o analista marcou), entao 16 cobre um lance longo com as 4
 *  marcacoes. Acima disso o retorno cai: os quadros ficam parecidos
 *  demais entre si e so sobra custo e latencia. */
const MAX_QUADROS = 16
/** ~1,4 MB por quadro em base64 ja' e' JPEG grande demais pro que a
 *  gente manda (recorte de 900px). Acima disso provavelmente e' engano. */
const MAX_BYTES_QUADRO = 1_400_000

type Corpo = {
  contexto: ContextoLance
  /** data URLs JPEG, em ordem cronologica. */
  quadros: string[]
  modelo?: ChaveModelo
}

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/

export async function POST(req: NextRequest) {
  // Mesma trava da rota /api/analise-ia: o middleware so' cobre paginas,
  // nao /api. Sem isso qualquer um dispara Opus com visao na nossa conta.
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  // Estar logado nao basta aqui. Esta chamada e' Opus 5.5 com ate' 8
  // imagens — ordens de grandeza mais cara que a de texto puro de
  // /api/analise-ia. Um login de atleta (que so' deveria viver no portal)
  // nao tem uso legitimo nesta rota, e o contexto todo vem do cliente,
  // entao nao ha' nada que limite o gasto alem do papel.
  const { data: perfil } = await supabase
    .from('usuarios')
    .select('role')
    .eq('id', user.id)
    .single()
  if (perfil?.role !== 'master' && perfil?.role !== 'analista') {
    return NextResponse.json({ error: 'Seu perfil não tem acesso à leitura de lance.' }, { status: 403 })
  }

  // A Vercel guarda o valor exatamente como foi colado. Um espaco ou uma
  // quebra de linha invisivel no fim vira 401 "invalid x-api-key", e como
  // o campo e' do tipo Secret nao da' pra conferir o que esta' la'.
  const apiKeyBruto = process.env.ANTHROPIC_API_KEY
  const apiKey = apiKeyBruto?.trim()
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Análise por IA não configurada. Adicione ANTHROPIC_API_KEY nas variáveis de ambiente da Vercel.' },
      { status: 503 }
    )
  }

  let corpo: Corpo
  try {
    corpo = (await req.json()) as Corpo
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  }

  const { contexto, quadros } = corpo
  const modelo: ChaveModelo = corpo.modelo === 'sonnet' ? 'sonnet' : 'opus'
  if (!contexto?.atleta || !Array.isArray(quadros) || quadros.length === 0) {
    return NextResponse.json({ error: 'Envie ao menos um quadro e o contexto do lance.' }, { status: 400 })
  }
  if (quadros.length > MAX_QUADROS) {
    return NextResponse.json(
      { error: `Máximo de ${MAX_QUADROS} quadros por lance (recebidos ${quadros.length}).` },
      { status: 400 }
    )
  }

  const imagens: Anthropic.ImageBlockParam[] = []
  for (let i = 0; i < quadros.length; i++) {
    const m = DATA_URL.exec(quadros[i] ?? '')
    if (!m) {
      return NextResponse.json({ error: `Quadro ${i + 1} não é uma imagem válida.` }, { status: 400 })
    }
    if (m[2].length > MAX_BYTES_QUADRO) {
      return NextResponse.json({ error: `Quadro ${i + 1} é grande demais.` }, { status: 413 })
    }
    imagens.push({
      type: 'image',
      source: { type: 'base64', media_type: `image/${m[1]}` as 'image/jpeg', data: m[2] },
    })
  }

  // Hoje isso sempre resolve pras 20 chaves, porque obterBenchmark()
  // devolve todas — ou seja, nao encolhe nada. Fica como gancho: quando
  // houver recorte de dimensoes por posicao, passa a valer. Nao vale
  // "otimizar" aqui mandando menos: a regua inteira e' o que mantem o
  // prefixo do prompt identico entre lances e, portanto, em cache.
  const dimsDoContexto = contexto.benchmark ? Object.keys(contexto.benchmark) : undefined

  const client = new Anthropic({ apiKey })

  try {
    const resposta = await client.messages.create({
      model: MODELOS[modelo].id,
      max_tokens: 4000,
      output_config: { effort: 'medium' },
      // A regua e' byte-a-byte igual entre lances do mesmo jogo, entao do
      // segundo lance em diante ela custa ~10% da entrada. Numa analise de
      // 16 lances isso e' a maior economia disponivel.
      system: [
        {
          type: 'text',
          text: sistemaLeituraLance(dimsDoContexto),
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content: [
            ...imagens,
            { type: 'text', text: montarPromptLance(contexto, quadros.length) },
          ],
        },
      ],
    })

    const texto = resposta.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map(b => b.text)
      .join('\n')
      .trim()

    const leitura = parseLeitura(texto)
    if (!leitura) {
      // Devolve o texto cru junto: sem isso o analista fica sem nada e
      // sem saber por que, tendo pago a chamada do mesmo jeito.
      return NextResponse.json(
        { error: 'A IA não devolveu a leitura no formato esperado.', bruto: texto.slice(0, 2000) },
        { status: 502 }
      )
    }

    return NextResponse.json({
      leitura,
      modelo,
      uso: {
        entrada: resposta.usage.input_tokens,
        entrada_cache: resposta.usage.cache_read_input_tokens ?? 0,
        cache_escrito: resposta.usage.cache_creation_input_tokens ?? 0,
        saida: resposta.usage.output_tokens,
      },
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Erro ao gerar leitura.'
    // 401 aqui e' quase sempre valor colado errado na variavel de ambiente,
    // e o campo e' Secret: ninguem, nem o dono da conta, consegue olhar o
    // que esta' gravado. Entao a rota descreve o FORMATO do que recebeu —
    // tamanho e prefixo nao sao segredo, e sao justamente o que separa
    // "chave truncada na colagem" de "chave errada".
    if (msg.includes('401') || msg.includes('authentication_error')) {
      return NextResponse.json(
        { error: `Falha na IA: ${msg} — ${diagnosticoDaChave(apiKeyBruto)}` },
        { status: 502 }
      )
    }
    return NextResponse.json({ error: `Falha na IA: ${msg}` }, { status: 502 })
  }
}

/**
 * Descreve a chave sem revelar nenhum caractere dela: so' o bastante pra
 * distinguir valor truncado de valor errado.
 */
function diagnosticoDaChave(bruto: string | undefined): string {
  if (!bruto) return 'e a ANTHROPIC_API_KEY chegou vazia nesta função.'
  const limpo = bruto.trim()
  const notas: string[] = [`tem ${limpo.length} caracteres`]
  if (!limpo.startsWith('sk-ant-')) {
    notas.push('NÃO começa com sk-ant- (valor errado no campo)')
  } else {
    notas.push(`começa com ${limpo.slice(0, 11)}`)
  }
  if (limpo.length !== bruto.length) notas.push('veio com espaço ou quebra de linha nas pontas (removidos agora)')
  const temBranco = [...limpo].some(c => c.trim() === '')
  if (temBranco) notas.push('tem espaço ou quebra de linha NO MEIO do valor')
  return (
    `a chave que chegou nesta função ${notas.join(', ')}. ` +
    'Uma chave inteira tem por volta de 108 caracteres: bem menos que isso quer dizer que foi cortada na colagem.'
  )
}
