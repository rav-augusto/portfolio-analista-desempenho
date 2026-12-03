-- =============================================
-- OLHAR DA BASE - Rastro do atleta dentro do lance
--
-- Por que existe: a marcacao do analista da' UMA posicao do atleta. A
-- IA recebe dez quadros do lance e, do segundo em diante, tem que
-- adivinhar qual dos seis jogadores de laranja e' o menino — e ela
-- mesma dizia que nao conseguia ("nao consigo distinguir o atleta entre
-- os varios jogadores de laranja na area"). Sem saber onde ele esta',
-- nao ha' o que pontuar: rastrear e' pre-requisito da nota.
--
-- O rastro e' derivado (video + marcacoes), mas e' caro de refazer —
-- sao dezenas de seeks e casamentos de template no navegador. Guardar
-- evita refazer a cada vez que o lance e' reaberto.
-- =============================================

-- [
--   { "t": 69.4, "x": 0.5512, "y": 0.4183, "conf": 1,     "ancora": true  },
--   { "t": 69.6, "x": 0.5570, "y": 0.4201, "conf": 0.812, "ancora": false }
-- ]
--
-- conf e' a correlacao do casamento, de -1 a 1. Abaixo de ~0,35 o ponto
-- e' chute, e tanto o desenho na tela quanto o aviso mandado pra IA
-- precisam dizer isso — um caminho inventado e' pior que buraco, porque
-- o analista acreditaria nele.
ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS rastro JSONB;

COMMENT ON COLUMN lances_video.rastro IS
    'Caminho do atleta dentro do lance: [{t,x,y,conf,ancora}]. Semi-automatico — as marcacoes do analista sao as ancoras de correcao.';
