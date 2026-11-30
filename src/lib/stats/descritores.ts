// Descritores de nota (1-5) das 20 dimensoes — FONTE UNICA.
// Gerado a partir do conteudo que vivia hardcoded em (admin)/guia-avaliacao/page.tsx.
// Usado em DOIS lugares: a tela do Guia de Avaliacao e o prompt da analise por IA.
// Mudar um descritor aqui muda os dois — e' de proposito: a regua do analista e a
// regua da IA tem que ser a mesma, senao a nota de um nao e' comparavel com a do outro.

export type NivelDescritor = {
  nota: 1 | 2 | 3 | 4 | 5
  rotulo: string
  descricao: string
}

export type DimensaoDescritor = {
  key: string
  grupo: 'CBF' | 'OFE' | 'DEF'
  label: string
  emoji: string
  cor: 'amber' | 'green' | 'red'
  descricao: string
  niveis: NivelDescritor[]
  avisoIdade: string
}

export const DESCRITORES: DimensaoDescritor[] = [
  {
    "key": "forca",
    "grupo": "CBF",
    "label": "Força",
    "emoji": "💪",
    "cor": "amber",
    "descricao": "Capacidade física de disputar bolas, manter posição corporal, resistir a cargas e proteger a bola",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Evita qualquer contato físico. Perde todas as divididas. Não consegue manter posição. Cai facilmente. Fisicamente muito inferior aos demais."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Perde maioria das divididas. É deslocado com facilidade. Tem dificuldade em proteger a bola. Evita contato quando possível."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Disputa bem quando bem posicionado. Ganha algumas divididas e perde outras. Consegue manter a bola em situações normais. Não se destaca nem compromete."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Vence a maioria dos duelos físicos. Consegue proteger a bola sob pressão. Raramente é deslocado. Ganha divididas contra adversários do mesmo porte."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Domina fisicamente todos os duelos. Nunca é deslocado. Protege a bola com o corpo de forma natural. Ganha divididas aéreas e terrestres com facilidade. Impõe respeito físico aos adversários."
      }
    ],
    "avisoIdade": "U11-U13 não supervalorize - diferenças físicas são muito influenciadas pela maturação. U15+ a força se torna mais relevante e estável."
  },
  {
    "key": "velocidade",
    "grupo": "CBF",
    "label": "Velocidade",
    "emoji": "⚡",
    "cor": "amber",
    "descricao": "Rapidez em sprints, capacidade de aceleração, mudanças de direção e velocidade de reação",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Sempre o mais lento. Nunca ganha corridas. Chega atrasado em quase todas as jogadas. A lentidão compromete claramente o desempenho."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Perde maioria das corridas. Demora para acelerar. Chega atrasado em várias jogadas. Compensa tentando antecipar."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Velocidade normal para a categoria. Acompanha o ritmo do jogo. Ganha algumas corridas, perde outras. Não é lento nem rápido."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Ganha maioria das corridas. Boa aceleração inicial. Consegue recuperar em contra-ataques. Raramente é \"comido\" nas costas."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Explosão impressionante. Ganha todas as corridas. Muda de direção sem perder velocidade. Reage instantaneamente. É o mais rápido do time com folga."
      }
    ],
    "avisoIdade": "U11-U13 velocidade pode mudar muito com maturação. O menino lento pode ficar rápido. Não descarte por isso."
  },
  {
    "key": "tecnica",
    "grupo": "CBF",
    "label": "Técnica",
    "emoji": "🎯",
    "cor": "amber",
    "descricao": "Domínio de bola, qualidade de passes, dribles, condução, primeiro toque e finalização",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Não consegue dominar a bola direito. Perde a bola em quase todos os toques. Passes sempre errados. Não tenta driblar. Técnica compromete completamente o jogo."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Dificuldade no domínio mesmo em situações normais. Erra passes simples. Não consegue driblar. Primeiro toque geralmente ruim. Quase não usa o pé não-dominante."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Bom com pé dominante apenas. Domina em situações normais, pode errar sob pressão. Passes curtos geralmente certos. Tenta dribles mas nem sempre funciona."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Muito bom com pé dominante, usa o outro quando necessário. Domina bem sob pressão normal. Passes geralmente precisos. Consegue driblar em situações favoráveis."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Excelente com ambos os pés. Domina em qualquer situação, mesmo sob pressão intensa. Passes precisos de curta e longa distância. Dribles efetivos. Primeiro toque sempre limpo e orientado."
      }
    ],
    "avisoIdade": "U11-U12 é a \"Idade de Ouro\" - técnica aprendida aqui fica para sempre. Valorize muito quem tem boa técnica nessa idade."
  },
  {
    "key": "dinamica",
    "grupo": "CBF",
    "label": "Dinâmica",
    "emoji": "🔄",
    "cor": "amber",
    "descricao": "Movimentação constante, cobertura de espaços, capacidade de transição e intensidade de jogo",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Estático. Espera a bola chegar nele. Não cobre ninguém. Não faz transição. Zero intensidade. Parece que não quer jogar. Anda em vez de correr."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Pouco movimento. Fica parado esperando a bola. Não faz coberturas. Demora nas transições. Intensidade baixa. \"Some\" do jogo por períodos."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Movimenta-se quando necessário. Participa do jogo normalmente. Faz algumas coberturas. Transições em velocidade normal. Tem momentos de mais e menos intensidade."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Movimenta-se muito bem. Faz coberturas e apoios constantes. Transições rápidas. Mantém intensidade na maior parte do jogo. Raramente para."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Está SEMPRE em movimento. Cobre muito campo em ataque e defesa. Nunca para. Faz transições instantâneas. Parece estar em todo lugar. Intensidade do início ao fim."
      }
    ],
    "avisoIdade": "Importante desde U11. Indica atitude e entendimento do jogo. Dinâmica baixa pode ser preguiça ou falta de entendimento tático."
  },
  {
    "key": "inteligencia",
    "grupo": "CBF",
    "label": "Inteligência",
    "emoji": "🧠",
    "cor": "amber",
    "descricao": "Leitura de jogo, tomada de decisão rápida, antecipação de jogadas e visão de jogo",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Não entende o jogo. Sempre faz a escolha errada. Zero antecipação. Parece perdido em campo. Não sabe o que fazer com a bola. Decisões comprometem o time."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Decisões ruins frequentes. Não vê opções óbvias. Demora muito para decidir. Faz a jogada errada mesmo com tempo. Não antecipa nada."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Decisões razoáveis. Às vezes erra a leitura. Demora um pouco para decidir. Entende o básico do jogo. Algumas boas jogadas, alguns erros de escolha."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boas decisões na maioria das vezes. Lê bem o jogo. Antecipa situações simples. Olha antes de receber. Escolhe bem entre opções disponíveis."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Sempre decide certo e rápido. Antecipa jogadas antes dos outros. \"Escaneia\" o campo constantemente. Vê passes que ninguém vê. Entende o jogo profundamente. Raramente é surpreendido."
      }
    ],
    "avisoIdade": "DIFERENCIAL em todas as idades. Inteligência é muito difícil de ensinar. U13+ começa a ser decisiva. Valorize muito quem tem."
  },
  {
    "key": "um_contra_um",
    "grupo": "CBF",
    "label": "1 contra 1",
    "emoji": "⚔️",
    "cor": "amber",
    "descricao": "Capacidade de vencer duelos individuais no ataque (dribles, fintas) e na defesa (desarmes, bloqueios)",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Evita todos os duelos. Quando obrigado, sempre perde. Zero tentativa de drible. Na defesa é sempre passado. Medo do confronto. Foge da bola quando pressionado."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Perde maioria dos duelos. Evita confronto direto quando pode. Dribles não funcionam. Na defesa é facilmente passado. Prefere passar a bola a tentar."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Ganha alguns, perde outros. Equilibrado nos duelos. Tenta mas nem sempre consegue. Não é ponto forte nem fraco."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Ganha maioria dos duelos. Dribla bem em situações favoráveis. Defende bem 1v1. Não evita confronto. Geralmente sai vencedor."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Vence quase todos os duelos. No ataque: dribles efetivos, passa pelo marcador com facilidade. Na defesa: desarma, intercepta, bloqueia. Não tem medo do duelo. É decisivo."
      }
    ],
    "avisoIdade": "U11-U13 valorize a TENTATIVA, mesmo que erre. U15+ valorize a EFETIVIDADE. Quem tenta desde cedo evolui mais."
  },
  {
    "key": "atitude",
    "grupo": "CBF",
    "label": "Atitude",
    "emoji": "🔥",
    "cor": "amber",
    "descricao": "Mentalidade competitiva, comprometimento, resiliência, liderança e comunicação em campo",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Desiste ao primeiro sinal de dificuldade. Reclama de tudo. Se esconde do jogo. Zero comunicação. Culpa os outros. Não aceita feedback. Atitude prejudica o time."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Desanima fácil quando o time está perdendo. Reclama de decisões. Não aceita bem correção. Foge de responsabilidade. \"Some\" em momentos difíceis."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Comprometido normalmente. Compete quando está bem. Ocasionalmente reclama ou desanima. Foco razoável. Faz o que é pedido."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Muito comprometido. Não desiste. Compete bem. Comunica quando necessário. Mantém foco no jogo todo. Aceita correção e tenta melhorar. Bom profissionalismo."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Líder nato. Nunca desiste, independente do placar. Puxa o time com voz e exemplo. Comunica constantemente. Quer a bola nos momentos difíceis. Compete até o final. Inspira os companheiros."
      }
    ],
    "avisoIdade": "FUNDAMENTAL em todas as idades. É o maior preditor de evolução futura. Atleta com atitude evolui; sem atitude, estagna. Observe em momentos de adversidade."
  },
  {
    "key": "potencial",
    "grupo": "CBF",
    "label": "Potencial",
    "emoji": "⭐",
    "cor": "amber",
    "descricao": "Projeção de evolução futura baseada em margem de crescimento, características e capacidade de aprendizado",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Baixo potencial visível. Não aprende mesmo com repetição. Teto já alcançado. Características muito limitantes. Projeção muito difícil para níveis superiores."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Potencial limitado. Demora para aprender. Pouca margem de evolução visível. Características físicas podem ser limitantes. Teto parece próximo."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Potencial normal. Evolui em ritmo esperado. Aprende com repetição. Margem de crescimento mediana. Pode ou não chegar ao profissional - depende muito de trabalho."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Bom potencial. Aprende rápido. Boa margem de evolução. Características adequadas. Evolui bem com treino. Projeção positiva."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Altíssimo potencial. Aprende MUITO rápido (1 correção e já muda). Margem enorme de crescimento. Características físicas favoráveis. Inteligência acima da média. Perfil de profissional."
      }
    ],
    "avisoIdade": "Mais importante em U11-U15. Em U17+ o atleta já \"é o que é\" em grande parte. Cuidado para não confundir maturação precoce com potencial real."
  },
  {
    "key": "penetracao",
    "grupo": "OFE",
    "label": "Penetração",
    "emoji": "🎯",
    "cor": "green",
    "descricao": "Capacidade de atacar espaços, progredir com bola em direção ao gol e finalizar jogadas",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Nunca busca profundidade. Sempre joga para trás. Não conduz, não finaliza. Zero ameaça. Comportamento totalmente passivo no ataque."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Raramente busca profundidade. Prefere jogar para trás ou para o lado. Não arrisca condução. Evita finalizar. Pouca ameaça ofensiva."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Progride quando tem espaço claro. Ataca às vezes, mas não é constante. Conduz em situações favoráveis. Finalização irregular."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Busca profundidade com frequência. Ataca bem os espaços quando identifica. Conduz com objetividade. Finaliza adequadamente. Ameaça constante."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Ataca espaços com precisão e timing perfeito. Sempre busca a profundidade. Conduz em velocidade e finaliza com qualidade. Desequilibra defesas. É referência ofensiva do time."
      }
    ],
    "avisoIdade": "U11-U13 valorize a INTENÇÃO de atacar, mesmo que erre. U15+ exija também a efetividade. Atacantes devem ter nota alta aqui."
  },
  {
    "key": "cobertura_ofensiva",
    "grupo": "OFE",
    "label": "Cobertura Ofensiva",
    "emoji": "🤝",
    "cor": "green",
    "descricao": "Apoio aos companheiros no ataque, oferecendo opções de passe e criando linhas de passe",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Nunca se oferece. Deixa companheiros sozinhos sempre. Zero apoio. Fica parado esperando a bola chegar nele. Não entende o conceito de apoio."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Raramente se aproxima para apoiar. Deixa companheiros sem opção frequentemente. Timing ruim. Fica longe da jogada."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Oferece apoio adequado em situações normais. Às vezes chega atrasado. Cria opções quando percebe a necessidade. Inconsistente."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Oferece apoio com frequência. Bom timing de aproximação. Cria opções em momentos importantes. Raramente deixa companheiro sem saída."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Sempre oferece opção de passe. Timing perfeito de aproximação. Cria linha de passe antes do companheiro precisar. Nunca deixa o portador da bola sozinho. Facilita a vida de todos."
      }
    ],
    "avisoIdade": "Fundamental desde U11. Indica entendimento coletivo do jogo. Meias e volantes devem ter nota alta aqui."
  },
  {
    "key": "espaco_com_bola",
    "grupo": "OFE",
    "label": "Espaço com Bola",
    "emoji": "⚽",
    "cor": "green",
    "descricao": "Qualidade na posse de bola, criação de jogadas, manutenção da bola e criação de espaços",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Perde bola em quase todos os toques. Zero criatividade. Não consegue manter posse nem sem marcação. Entrega a bola para o adversário constantemente."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Perde a bola com facilidade. Não cria jogadas. Sem criatividade. Não consegue manter posse sob qualquer pressão."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Boa manutenção em situações normais. Cria algumas jogadas. Perde a bola sob pressão intensa. Abre espaços ocasionalmente."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Mantém bem a posse. Cria jogadas com frequência. Protege a bola sob pressão normal. Abre espaços para si e para companheiros."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Cria jogadas do nada. Mantém posse sob pressão intensa. Abre espaços com conduções e passes. Dita o ritmo do jogo. Criativo e efetivo. Diferencial técnico."
      }
    ],
    "avisoIdade": "Meias e atacantes devem ter nota alta. Zagueiros podem ter nota mais baixa sem ser problema. U11-U13 é idade de ouro para desenvolver isso."
  },
  {
    "key": "espaco_sem_bola",
    "grupo": "OFE",
    "label": "Espaço sem Bola",
    "emoji": "👟",
    "cor": "green",
    "descricao": "Movimentação inteligente para receber, criar linhas de passe e desmarques",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Estático. Espera a bola chegar nele. Zero movimentação. Sempre na sombra. Não entende o conceito de criar espaço. Prejudica a equipe."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Pouca movimentação. Fica na sombra do marcador. Não cria linhas de passe. Desmarques ineficazes. Fácil de marcar."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Se movimenta quando percebe espaço. Alguns desmarques funcionam. Às vezes fica parado demais. Movimentação inconsistente."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boa movimentação. Cria linhas de passe com frequência. Desmarques efetivos. Entende os espaços. Facilita o jogo dos companheiros."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Movimentação constante e inteligente. Sempre criando linhas de passe. Desmarques perfeitos. Aparece nos espaços certos nos momentos certos. Difícil de marcar."
      }
    ],
    "avisoIdade": "Fundamental para meias e atacantes. Indica inteligência tática. U13+ essa dimensão se torna cada vez mais importante."
  },
  {
    "key": "mobilidade",
    "grupo": "OFE",
    "label": "Mobilidade",
    "emoji": "🔀",
    "cor": "green",
    "descricao": "Capacidade de trocar posições, surpreender e desorganizar defesas adversárias",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Sempre na mesma posição. Zero mobilidade. Totalmente previsível. Não entende o conceito de troca. Muito fácil de marcar."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Raramente troca de posição. Previsível. Sempre no mesmo lugar. Fácil de anular taticamente."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Algumas trocas de posição efetivas. Às vezes surpreende. Entende o básico de mobilidade. Inconsistente nas trocas."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Troca posições com frequência. Surpreende em alguns momentos. Entende quando trocar. Causa confusão na defesa adversária."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Imprevisível. Troca de posição com inteligência e timing. Desorganiza defesas. Aparece em posições inesperadas. Dificulta marcação. Joga em múltiplas posições naturalmente."
      }
    ],
    "avisoIdade": "Diferencial em meias e atacantes modernos. U15+ torna-se cada vez mais importante. Jogadores \"inteligentes\" têm nota alta aqui."
  },
  {
    "key": "unidade_ofensiva",
    "grupo": "OFE",
    "label": "Unidade Ofensiva",
    "emoji": "🔗",
    "cor": "green",
    "descricao": "Conexão com o coletivo no ataque, sincronismo com companheiros e combinações",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Joga sozinho. Zero combinação. Não se conecta com ninguém. Parece estar em outro jogo. Prejudica o coletivo ofensivo."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Pouca conexão com companheiros. Combinações falham frequentemente. Fora de sincronismo. Joga mais individual que coletivo."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Participa das jogadas coletivas. Algumas combinações funcionam. Sincronismo irregular. Às vezes conecta, às vezes não."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Combina bem. Bom sincronismo. Participa das jogadas coletivas com qualidade. Entende o movimento dos companheiros."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Joga junto naturalmente. Combinações perfeitas. Sincronismo total com companheiros. Entende o jogo coletivo profundamente. Melhora o time todo quando joga."
      }
    ],
    "avisoIdade": "Importante em todas as idades. Indica maturidade tática. Jogadores \"egoístas\" têm nota baixa aqui. U13+ essa dimensão é fundamental."
  },
  {
    "key": "contencao",
    "grupo": "DEF",
    "label": "Contenção",
    "emoji": "🛡️",
    "cor": "red",
    "descricao": "Capacidade de marcar, pressionar o portador da bola e retardar ataques adversários",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Não marca. Dá todo espaço ao adversário. Zero pressão. Adversário faz o que quer quando ele está marcando. Compromete a defesa."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Marca de longe. Dá muito espaço ao adversário. Pouca pressão. Raramente recupera bola por marcação. Passivo na contenção."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Marca adequadamente em situações normais. Faz pressão quando orientado. Às vezes dá espaço demais. Contenção inconsistente."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boa pressão. Marca de perto na maioria das situações. Recupera bolas com frequência. Retarda ataques adequadamente."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Pressão intensa e inteligente. Recupera bolas por pressão constante. Marca apertado sem cometer faltas. Retarda ataques com eficiência. Dificulta qualquer saída de bola adversária."
      }
    ],
    "avisoIdade": "Fundamental desde U11. Indica comprometimento defensivo. Volantes e zagueiros devem ter nota alta aqui. Atacantes também precisam marcar no futebol moderno."
  },
  {
    "key": "cobertura_defensiva",
    "grupo": "DEF",
    "label": "Cobertura Defensiva",
    "emoji": "🤝",
    "cor": "red",
    "descricao": "Apoio aos companheiros na defesa, cobertura de espaços vulneráveis e dobras de marcação",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Nunca dá cobertura. Sempre deixa companheiros sozinhos. Zero noção de ajuda defensiva. Não entende o conceito. Time sofre gols por falta de cobertura dele."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Raramente dá cobertura. Deixa companheiro sozinho com frequência. Não faz dobras. Mal posicionado para ajudar."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Cobre quando necessário. Às vezes chega atrasado. Algumas dobras funcionam. Cobertura inconsistente."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boa cobertura na maioria das situações. Faz dobras quando necessário. Posicionamento adequado. Raramente deixa companheiro sozinho."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Sempre dá cobertura. Posicionamento perfeito. Antecipa quando o companheiro vai ser driblado. Faz dobras no momento certo. Nunca deixa espaço nas costas do marcador."
      }
    ],
    "avisoIdade": "Fundamental para zagueiros e volantes. Indica inteligência tática defensiva. U13+ essa dimensão é essencial para jogadores de defesa."
  },
  {
    "key": "equilibrio_recuperacao",
    "grupo": "DEF",
    "label": "Equilíbrio Recuperação",
    "emoji": "🔄",
    "cor": "red",
    "descricao": "Recomposição rápida após perda de bola, transição defensiva e reação à perda",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Não volta. Zero transição defensiva. Não reage à perda. Anda enquanto o time corre. Responsável direto por contra-ataques sofridos. Prejudica gravemente a equipe."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Demora para voltar. Reação lenta à perda. Fica parado reclamando em vez de correr. Time sofre contra-ataques por causa dele."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Volta na maioria das vezes. Às vezes demora para reagir. Transição em velocidade normal. Inconsistente na recuperação."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boa transição. Volta na grande maioria das vezes. Reage rápido à perda. Raramente é pego fora de posição."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Transição imediata. Sempre volta correndo. Reage à perda instantaneamente. Primeiro a pressionar após perda. Time nunca sofre contra-ataque por culpa dele."
      }
    ],
    "avisoIdade": "FUNDAMENTAL em todas as idades e posições. Indica atitude e comprometimento. Jogadores \"preguiçosos\" têm nota baixa aqui. Diferencial para meias e atacantes."
  },
  {
    "key": "equilibrio_defensivo",
    "grupo": "DEF",
    "label": "Equilíbrio Defensivo",
    "emoji": "⚖️",
    "cor": "red",
    "descricao": "Posicionamento correto, organização tática, compactação e distâncias entre linhas",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Sempre mal posicionado. Cria buracos enormes. Zero noção de equilíbrio. Desorganiza a defesa do time. Time sofre gols por erros de posicionamento dele."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Mal posicionado com frequência. Cria buracos na defesa. Não entende distâncias. Não compacta. Adversários exploram seu posicionamento."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Posicionamento adequado na maioria. Às vezes fica longe demais ou perto demais. Entende o básico de compactação. Alguns erros de posição."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Bom posicionamento na maioria das situações. Entende as distâncias. Compacta adequadamente. Poucos erros de posição."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Sempre bem posicionado. Organiza a linha. Mantém distâncias certas. Compacta quando necessário. Lê o jogo defensivamente. Raramente é pego fora de posição."
      }
    ],
    "avisoIdade": "Essencial para zagueiros e laterais. Indica inteligência tática. U13+ começa a ser diferencial importante. Jogadores \"inteligentes\" têm nota alta aqui."
  },
  {
    "key": "concentracao_def",
    "grupo": "DEF",
    "label": "Concentração",
    "emoji": "🎯",
    "cor": "red",
    "descricao": "Atenção constante, antecipação de jogadas e capacidade de interceptar passes",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Completamente desatento. Sempre pego de surpresa. Zero antecipação. \"Dorme\" em campo. Time sofre gols por desatenção dele. Não pode jogar em posições de responsabilidade."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Desatento com frequência. Pego de surpresa várias vezes. Não antecipa. Perde concentração fácil. Erros por falta de atenção."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Mantém foco na maioria do jogo. Algumas antecipações. Às vezes é pego desatento. Concentração inconsistente. Erros pontuais de atenção."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boa concentração. Antecipa situações simples. Intercepta alguns passes. Mantém foco na maior parte do jogo. Raramente é surpreendido."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Sempre atento. Antecipa jogadas antes dos outros. Intercepta passes com frequência. Nunca é pego de surpresa. Concentrado do início ao fim. Lê o jogo defensivamente."
      }
    ],
    "avisoIdade": "Crítico para zagueiros e goleiros. Indica maturidade. U15+ a concentração se torna cada vez mais importante. Erros de concentração custam gols."
  },
  {
    "key": "unidade_defensiva",
    "grupo": "DEF",
    "label": "Unidade Defensiva",
    "emoji": "🔗",
    "cor": "red",
    "descricao": "Conexão com o coletivo na defesa, comunicação, coesão e trabalho em equipe defensivo",
    "niveis": [
      {
        "nota": 1,
        "rotulo": "Muito abaixo - Deficiência clara",
        "descricao": "Defende sozinho sempre. Zero comunicação. Fora do sistema. Não se conecta com ninguém. Desorganiza a defesa. Time fica vulnerável quando ele está em campo."
      },
      {
        "nota": 2,
        "rotulo": "Abaixo - Precisa desenvolver",
        "descricao": "Pouca comunicação. Defende mais sozinho que junto. Fora do sistema às vezes. Pouca conexão com companheiros na defesa."
      },
      {
        "nota": 3,
        "rotulo": "Na média - Adequado para idade",
        "descricao": "Participa da organização defensiva. Alguma comunicação. Às vezes defende sozinho. Conexão inconsistente com o grupo."
      },
      {
        "nota": 4,
        "rotulo": "Acima da média - Destaque positivo",
        "descricao": "Boa comunicação. Defende bem junto. Entende o sistema defensivo. Conectado com companheiros. Participa da organização."
      },
      {
        "nota": 5,
        "rotulo": "Excelente - Diferencial claro",
        "descricao": "Comunica constantemente. Organiza a defesa. Defende junto com os companheiros. Coeso no sistema. Entende o jogo coletivo defensivo profundamente. Líder defensivo."
      }
    ],
    "avisoIdade": "Fundamental para zagueiros e volantes. Indica maturidade e liderança. Zagueiro central precisa ter nota alta aqui. U15+ essa dimensão define carreiras."
  }
]

export const descritorPorKey = (key: string): DimensaoDescritor | undefined =>
  DESCRITORES.find(d => d.key === key)

// Monta o trecho de regua para injetar no prompt da IA.
// Passar so' as dimensoes relevantes mantem o prompt enxuto.
export function reguaParaPrompt(keys?: string[]): string {
  const alvo = keys?.length ? DESCRITORES.filter(d => keys.includes(d.key)) : DESCRITORES
  return alvo.map(d => {
    const niveis = d.niveis.map(n => `  ${n.nota} (${n.rotulo}): ${n.descricao}`).join('\n')
    const aviso = d.avisoIdade ? `\n  ATENCAO POR IDADE: ${d.avisoIdade}` : ''
    return `${d.label} [${d.grupo}] — ${d.descricao}\n${niveis}${aviso}`
  }).join('\n\n')
}
