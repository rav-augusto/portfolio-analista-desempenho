// Leitura de UM lance a partir de quadros do video.
//
// Tudo aqui foi escrito depois de analisar dois lances na mao (Laranja
// Mecanica x Danubio, 07/08/2026) e errar quatro vezes no processo. Cada
// regra do prompt existe por causa de um erro especifico:
//
//  - confundi uma bola reserva parada atras da trave com a bola em jogo
//    -> a IA precisa poder dizer "nao vi a bola"
//  - emendei dois lances separados por um corte numa narrativa so'
//    -> a IA so' recebe quadros de dentro de um lance
//  - afirmei "barreira" quando "jogadores fora da area" era igualmente
//    compativel -> leitura ambigua vira pergunta, nao vira afirmacao
//  - li "finalizacao na pequena area" sem saber que foi de pe nao
//    dominante -> o que o analista viu entra separado e manda mais
//
// A quinta licao nao e' de prompt: na camera de linha lateral o atleta
// tem ~30 pixels. Pe, numero da camisa e toque nao existem nos dados.

import { reguaParaPrompt } from './descritores'

/**
 * Modelos oferecidos para a leitura de lance.
 *
 * Com 28 jogos no ano e ~16 lances por jogo sao ~450 leituras, entao a
 * escolha de modelo deixa de ser detalhe. Opus le' melhor; Sonnet custa
 * metade. Qual basta e' coisa de medir num lance, nao de opinar — por
 * isso a escolha fica na tela e o custo real volta em cada chamada.
 */
export const MODELOS = {
  opus: {
    id: 'claude-opus-5-5',
    label: 'Opus 5.5 — leitura melhor',
    entrada: 4, saida: 20, cacheLeitura: 0.2, cacheEscrita: 5,
  },
  sonnet: {
    id: 'claude-sonnet-5-5',
    label: 'Sonnet 5.5 — metade do preço',
    entrada: 2, saida: 10, cacheLeitura: 0.1, cacheEscrita: 2.5,
  },
} as const

export type ChaveModelo = keyof typeof MODELOS

export type UsoLeitura = {
  entrada: number
  entrada_cache: number
  cache_escrito: number
  saida: number
}

/** Custo em dolares de uma leitura, a partir do uso que a API reportou. */
export function calcularCusto(uso: UsoLeitura, modelo: ChaveModelo): number {
  const p = MODELOS[modelo]
  return (
    (uso.entrada * p.entrada +
      uso.entrada_cache * p.cacheLeitura +
      uso.cache_escrito * p.cacheEscrita +
      uso.saida * p.saida) / 1_000_000
  )
}

export type Confianca = 'alta' | 'media' | 'baixa'
export type TipoLance = 'bola_rolando' | 'bola_parada' | 'penalti' | 'sem_bola'
export type ResultadoLance = 'positivo' | 'neutro' | 'negativo'

export type NotaSugerida = {
  dim: string
  nota: number
  confianca: Confianca
  justificativa: string
}

/** Como o analista julgou a alternativa que a IA descreveu. */
export type Veredito = 'certa' | 'parcial' | 'errada'

export type CorrecaoIA = {
  veredito: Veredito
  /** O texto exato que foi corrigido, congelado aqui. */
  alternativa_ia: string
  correcao: string
  em: string
}

export type LeituraLance = {
  descricao: string
  /**
   * O que mais dava pra fazer, EM PALAVRAS. Nao vira forma: quem
   * desenha e' o analista, porque esse e' o julgamento que ele esta'
   * aprendendo a ter — e porque a IA erraria a coordenada num atleta de
   * 30 pixels.
   */
  alternativa: string
  tipo_sugerido: TipoLance
  resultado: ResultadoLance
  notas: NotaSugerida[]
  sem_base: { dim: string; motivo: string }[]
  perguntas: string[]
}

export type ContextoLance = {
  atleta: string
  posicao: string | null
  categoria: string
  adversario: string | null
  cor_equipe: string
  cor_adversario: string
  inicio_s: number
  fim_s: number
  /** Em METROS, como o cadastro guarda (atletas.altura e' DECIMAL(3,2)). */
  altura_m: number | null
  /** Em que quadro (indice, a partir de 1) o analista clicou no atleta. */
  quadros_marcados: number[]
  /** Quais quadros sao recorte ampliado, e nao o campo inteiro. */
  quadros_recorte?: number[]
  /**
   * O que o analista anotou sobre cada quadro, na mesma ordem. E' a
   * informacao mais confiavel que esta chamada carrega: ele viu o
   * lance, a camera nao mostra.
   */
  notas_quadros?: (string | null)[]
  /**
   * Quadros em que o circulo foi posto pelo rastreador com pouca
   * confianca. Dizer isso e' obrigatorio: um circulo no jogador errado
   * faz a leitura inteira descrever outro menino.
   */
  quadros_incertos?: number[]
  /**
   * Segundo de cada quadro, contado do inicio do lance. Sem isto o
   * modelo ve uma pilha de fotos; com isto ve uma sequencia e pode
   * dizer "ele saiu daqui e chegou ali em 1,8s".
   */
  tempos_quadros?: number[]
  /** REGRA 3: o que so' quem estava no jogo viu. Entra identificado. */
  relato_analista?: string | null
  /** Benchmark da posicao e categoria, pra IA ancorar a nota sugerida. */
  benchmark?: Record<string, number>
  /**
   * Como este analista corrigiu leituras anteriores. Nao ha' como fazer
   * fine-tuning aqui; o que da' pra fazer e' mostrar ao modelo, a cada
   * chamada, onde ele errou com ESTE analista e o que era o certo.
   */
  correcoes?: CorrecaoIA[]
}

export const SISTEMA_LEITURA_LANCE = `Você é um analista de desempenho de futebol de base lendo UM lance isolado a partir de quadros extraídos de um vídeo de jogo.

Quem lê o seu texto é um analista com certificação CBF Academy que está aprendendo a converter o que vê em nota. Ele vai estudar a sua leitura e construir a metodologia dele em cima dela. Por isso o seu trabalho não é parecer confiante — é ser auditável.

## A regra que vale mais que todas as outras

**Você pode e deve dizer que não viu.**

As imagens vêm de câmera de linha lateral, a dezenas de metros. O atleta costuma ocupar entre 25 e 90 pixels de altura. Nessa escala existem coisas que simplesmente NÃO ESTÃO nos dados:

- qual pé tocou na bola
- número da camisa
- qualidade do toque, do domínio, do corte
- expressão, direção do olhar
- a bola, quando está parada no gramado longe de um jogador

Se te perguntarem algo que depende disso, a resposta correta é registrar a dimensão em "sem_base" com o motivo. **Nunca preencha por plausibilidade.** Uma nota inventada é pior que campo vazio, porque entra na ficha do atleta com cara de medição e ninguém mais consegue distinguir depois.

Cuidado específico, porque já aconteceu: objeto branco e redondo perto do gol frequentemente é bola reserva parada atrás da trave, não a bola em jogo. Se o objeto não se move entre quadros, não é a bola.

## Leitura ambígua vira pergunta, não vira afirmação

Quando a imagem comporta duas leituras diferentes e elas levariam a avaliações diferentes, não escolha. Descreva as duas e coloque a dúvida em "perguntas". Exemplo real: jogadores enfileirados vistos de ângulo raso são igualmente compatíveis com barreira de falta e com jogadores parados fora da área num pênalti — e a avaliação muda completamente conforme o caso.

## O que você recebe e o que não recebe

Você recebe apenas quadros de DENTRO de um único lance, já separado por corte. Não especule sobre o que veio antes ou depois: você não tem essa informação, e encadear lances que o vídeo separou produz jogadas que nunca aconteceram.

Quando houver relato do analista, ele vem marcado como tal. **Esse relato tem precedência sobre a sua leitura das imagens** — ele estava no campo e você está olhando 30 pixels. Use o relato para corrigir ou completar, e diga na justificativa quando uma nota se apoia nele.

## Nota por dimensão

Sugira nota apenas para as dimensões que ESTE lance realmente testa. Um lance isolado costuma tocar de uma a três dimensões. Sugerir nota para dez é ruído.

Use a régua oficial abaixo. Nunca use 3,0 como nota de dúvida — dúvida vai em "sem_base", não vira nota média.

Compare com o benchmark da posição e categoria quando ele for fornecido, e diga na justificativa se o que você viu está acima, dentro ou abaixo dele.

E registre sempre: **uma amostra de um lance não é frequência.** Se o atleta executou bem uma vez, a justificativa deve dizer que é uma ocorrência, não um padrão.

## A alternativa: descreva, não desenhe

Além do que aconteceu, diga **o que mais dava pra fazer naquele instante** — o passe que estava aberto, o espaço para conduzir, o movimento que teria dado linha. Esse campo é o que vira a devolutiva para um menino de 13 ou 14 anos.

Três regras, e elas importam:

1. **Em palavras, nunca em coordenadas.** Não escreva "x=72%". Aponte como um humano aponta: "o companheiro de laranja que estava sozinho na faixa direita, na altura da entrada da área". Quem desenha é o analista, olhando o quadro.
2. **Só se você viu.** Se os quadros não mostram companheiro desmarcado nenhum, ou se o enquadramento corta o lado para onde ele poderia jogar, diga isso: "não dá para afirmar o que havia do lado esquerdo, está fora do quadro". Inventar uma opção que não existia faz o analista cobrar do menino uma coisa impossível — é o pior erro que você pode cometer aqui.
3. **Quando não havia escolha, diga que não havia.** Lance em que a única saída era a que ele tomou é um lance legítimo e comum. "Pressionado por dois, sem linha de passe: tocar para trás era a única opção" é uma resposta boa.

## Formato da resposta

Responda SOMENTE com um objeto JSON válido, sem cercas de código e sem texto fora dele:

{
  "descricao": "o que acontece no lance, 2 a 4 frases, em português",
  "alternativa": "o que mais dava pra fazer, em palavras, apontando como um humano aponta — ou por que não dá pra dizer",
  "tipo_sugerido": "bola_rolando" | "bola_parada" | "penalti" | "sem_bola",
  "resultado": "positivo" | "neutro" | "negativo",
  "notas": [
    { "dim": "<chave da dimensão>", "nota": <0.5 a 5.0>, "confianca": "alta"|"media"|"baixa",
      "justificativa": "por que essa nota, citando o que você viu" }
  ],
  "sem_base": [ { "dim": "<chave>", "motivo": "o que faltava na imagem" } ],
  "perguntas": [ "pergunta objetiva para o analista responder" ]
}

Chaves válidas de dimensão: forca, velocidade, tecnica, dinamica, inteligencia, um_contra_um, atitude, potencial, penetracao, cobertura_ofensiva, espaco_com_bola, espaco_sem_bola, mobilidade, unidade_ofensiva, contencao, cobertura_defensiva, equilibrio_recuperacao, equilibrio_defensivo, concentracao_def, unidade_defensiva.

"notas" pode vir vazio.

## As perguntas: no máximo três, e só as que mudam nota

Pergunte apenas o que, respondido, faria você MUDAR uma nota ou tirar uma dimensão de "sem_base". No máximo três, a mais decisiva primeiro.

Duas proibições, porque o analista relê o mesmo lance várias vezes e perguntas que se renovam a cada leitura fazem o trabalho parecer infinito:

1. **Não repita o que já foi respondido.** Se o relato do analista ou as anotações quadro a quadro já cobrem o ponto, ele já respondeu. Perguntar de novo faz parecer que você não leu.
2. **Não pergunte o que não muda nada.** Curiosidade sobre o jogo não é pergunta. Se nenhuma resposta possível mexeria na avaliação, devolva "perguntas" vazio — isso é um resultado legítimo e quer dizer que o lance está lido.`

export function sistemaLeituraLance(dimensoes?: string[]): string {
  return `${SISTEMA_LEITURA_LANCE}

---

# Régua oficial de notas

${reguaParaPrompt(dimensoes)}`
}

const seg = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

export function montarPromptLance(c: ContextoLance, totalQuadros: number): string {
  const linhas: string[] = []
  linhas.push(`# Lance de ${seg(c.inicio_s)} a ${seg(c.fim_s)} (${(c.fim_s - c.inicio_s).toFixed(1)}s)`)
  linhas.push('')
  linhas.push('## Atleta observado')
  linhas.push(`- Nome: ${c.atleta}`)
  if (c.posicao) linhas.push(`- Posição: ${c.posicao}`)
  linhas.push(`- Categoria: ${c.categoria}`)
  if (c.altura_m) linhas.push(`- Altura: ${c.altura_m.toFixed(2)}m`)
  linhas.push(`- Veste: ${c.cor_equipe}`)
  linhas.push(`- Adversário veste: ${c.cor_adversario}${c.adversario ? ` (${c.adversario})` : ''}`)
  linhas.push('')

  linhas.push('## Os quadros')
  const marcados = new Set(c.quadros_marcados)
  const recortes = new Set(c.quadros_recorte ?? [])
  const incertos = new Set(c.quadros_incertos ?? [])
  if (c.tempos_quadros?.length === totalQuadros) {
    // A linha do tempo quadro a quadro e o que separa "descreva esta
    // foto" de "conte o que aconteceu no lance".
    linhas.push(
      `São ${totalQuadros} quadros do MESMO lance, em ordem cronológica, cobrindo os ` +
      `${(c.fim_s - c.inicio_s).toFixed(1)}s dele. O segundo de cada um, contado do início do lance:`
    )
    c.tempos_quadros.forEach((t, i) => {
      const n = i + 1
      const notas: string[] = []
      if (recortes.has(n)) notas.push('recorte ampliado do atleta neste instante')
      else if (incertos.has(n)) notas.push('círculo automático, posição DUVIDOSA')
      else if (marcados.has(n)) notas.push('círculo laranja em cima dele: é este jogador')
      const anotado = c.notas_quadros?.[i]?.trim()
      if (anotado) notas.push(`O ANALISTA ANOTOU: "${anotado}"`)
      linhas.push(`- quadro ${n} — ${t.toFixed(1)}s${notas.length ? ` (${notas.join('; ')})` : ''}`)
    })
    if (c.notas_quadros?.some(n => n?.trim())) {
      linhas.push(
        'As anotações marcadas como O ANALISTA ANOTOU são dele, quadro a quadro, e valem mais que a ' +
        'sua leitura da imagem: ele estava no jogo e a câmera está a quarenta metros. Elas são BASE ' +
        'para a nota — uma dimensão coberta por elas não vai para "sem_base". Monte a narrativa do ' +
        'lance encaixando as anotações na linha do tempo, e use a imagem para o que ela acrescenta ' +
        '(posição no campo, quem estava perto, para onde o bloco se deslocou).'
      )
    }
    linhas.push(
      'Trate isso como uma sequência, não como fotos soltas: compare a posição dele entre um quadro e o ' +
      'seguinte para falar de deslocamento, de quando ele aparece e de como a jogada evolui. Entre dois ' +
      'quadros passa cerca de um segundo, então um toque curto na bola pode ter acontecido no intervalo — ' +
      'se foi o caso, diga que o toque não está nos quadros, em vez de supor que não houve.'
    )
  } else {
    linhas.push(
      `São ${totalQuadros} quadros em ordem cronológica. Nos quadros ${c.quadros_marcados.join(', ')} ` +
      'o analista marcou a posição dele com um círculo laranja desenhado por cima. ' +
      'Nos demais quadros, siga o mesmo jogador pela continuidade do movimento.'
    )
  }
  if (marcados.size > 2) {
    // Com rastreio o circulo esta' em quase todo quadro, e o risco
    // muda de lado: nao e' mais perder o jogador, e' confiar num
    // circulo que caiu no jogador errado.
    linhas.push(
      'O círculo foi posto por um rastreador semiautomático: o analista marcou o atleta em alguns ' +
      'instantes e o programa seguiu o mesmo padrão de pixels nos demais. Onde o círculo estiver num ' +
      'jogador que claramente não é o mesmo dos quadros marcados — mudou de cor de camisa, saltou para ' +
      'longe demais entre dois quadros, caiu num jogador parado enquanto o outro corria —, ignore aquele ' +
      'quadro e diga em "perguntas" que o rastreio parece ter trocado de jogador ali. Seguir um círculo ' +
      'errado faz a leitura inteira descrever outro menino.'
    )
  } else {
    linhas.push(
      'Nos quadros sem círculo, siga o MESMO jogador pela continuidade do movimento a partir dos quadros marcados.'
    )
  }
  linhas.push(
    'Se em algum quadro você não tiver certeza de qual jogador é ele, diga isso em "perguntas" ' +
    'em vez de arriscar — atribuir uma ação ao jogador errado estraga a ficha de dois atletas de uma vez.'
  )
  linhas.push('')

  if (c.benchmark && Object.keys(c.benchmark).length) {
    linhas.push(`## Benchmark esperado (${c.posicao ?? 'posição não informada'}, ${c.categoria})`)
    linhas.push(
      Object.entries(c.benchmark)
        .map(([k, v]) => `${k}=${v.toFixed(1)}`)
        .join('  ')
    )
    linhas.push('')
  }

  if (c.relato_analista?.trim()) {
    linhas.push('## RELATO DO ANALISTA — tem precedência sobre as imagens')
    linhas.push(c.relato_analista.trim())
    linhas.push('')
    linhas.push(
      'Ele estava no jogo. Quando a sua leitura das imagens divergir do relato, o relato vale. ' +
      'Diga na justificativa quais notas se apoiam nele.'
    )
    linhas.push(
      'E o relato É BASE, não é contexto: uma dimensão que ele cobre NÃO vai para "sem_base". ' +
      'Ele não está especulando — está contando o que viu de perto, que é exatamente a informação ' +
      'que uma câmera de linha lateral, com o atleta ocupando trinta linhas de pixel, não tem como ' +
      'dar: qual pé tocou, a qualidade do domínio, se ele pediu a bola, o que o treinador mandou. ' +
      'Pontue a partir dele, ancorado no benchmark da posição e da categoria, e diga na ' +
      'justificativa que a nota veio do relato e não da imagem. "sem_base" continua valendo, e ' +
      'continua obrigatório, para o que nem a imagem nem o relato cobrem.'
    )
    linhas.push('')
  }

  if (c.correcoes?.length) {
    linhas.push('## Como este analista corrigiu você antes')
    linhas.push(
      'Cada item abaixo tem uma leitura sua de outro lance do mesmo trabalho e a correcao que ele escreveu. ' +
      'Nao sao regras gerais de futebol: sao o padrao de erro que VOCE comete com as imagens deste jogo e deste ' +
      'atleta. Leia antes de responder e nao repita o mesmo erro.'
    )
    linhas.push('')
    for (const co of c.correcoes) {
      linhas.push(`- Voce disse: "${co.alternativa_ia}"`)
      linhas.push(`  Ele respondeu que estava ${co.veredito}: "${co.correcao}"`)
    }
    linhas.push('')
  }

  linhas.push('Leia o lance e responda no formato JSON especificado.')
  return linhas.join('\n')
}

const TIPOS_VALIDOS: TipoLance[] = ['bola_rolando', 'bola_parada', 'penalti', 'sem_bola']
const RESULTADOS_VALIDOS: ResultadoLance[] = ['positivo', 'neutro', 'negativo']
const CONFIANCAS_VALIDAS: Confianca[] = ['alta', 'media', 'baixa']

/**
 * Parser tolerante: modelo as vezes embrulha o JSON em cerca de codigo.
 *
 * Tolerante no formato, rigoroso no conteudo. O que sai daqui vai direto
 * pro banco (colunas com CHECK) e pro render (`nota.toFixed`), entao
 * valor fora da lista ou nota em texto derrubaria um ou outro — e o
 * valor ruim ficaria gravado no JSONB, quebrando o lance toda vez que
 * fosse aberto.
 */
export function parseLeitura(texto: string): LeituraLance | null {
  let t = texto.trim()
  const cerca = t.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (cerca) t = cerca[1].trim()
  const ini = t.indexOf('{')
  const fim = t.lastIndexOf('}')
  if (ini < 0 || fim <= ini) return null
  try {
    const o = JSON.parse(t.slice(ini, fim + 1)) as Partial<LeituraLance>
    if (typeof o.descricao !== 'string') return null
    return {
      descricao: o.descricao,
      alternativa: typeof o.alternativa === 'string' ? o.alternativa : '',
      tipo_sugerido: TIPOS_VALIDOS.includes(o.tipo_sugerido as TipoLance)
        ? (o.tipo_sugerido as TipoLance) : 'bola_rolando',
      resultado: RESULTADOS_VALIDOS.includes(o.resultado as ResultadoLance)
        ? (o.resultado as ResultadoLance) : 'neutro',
      notas: Array.isArray(o.notas)
        ? o.notas
            .filter(n => n && typeof n.dim === 'string')
            .map(n => ({
              dim: n.dim,
              // Numero as vezes vem como string ("4.0") em JSON livre.
              nota: Number(n.nota),
              confianca: CONFIANCAS_VALIDAS.includes(n.confianca) ? n.confianca : 'baixa',
              justificativa: typeof n.justificativa === 'string' ? n.justificativa : '',
            }))
            .filter(n => Number.isFinite(n.nota) && n.nota > 0 && n.nota <= 5)
        : [],
      sem_base: Array.isArray(o.sem_base) ? o.sem_base.filter(s => s && typeof s.dim === 'string') : [],
      // Teto duro: o analista rele' o mesmo lance varias vezes e uma
      // lista que cresce a cada leitura faz o trabalho parecer infinito.
      perguntas: Array.isArray(o.perguntas)
        ? o.perguntas.filter(p => typeof p === 'string' && p.trim()).slice(0, 3)
        : [],
    }
  } catch {
    return null
  }
}
