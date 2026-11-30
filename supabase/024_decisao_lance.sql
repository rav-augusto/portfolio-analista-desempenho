-- =============================================
-- OLHAR DA BASE - Camada de decisao no lance
--
-- Por que existe: os descritores de Inteligencia (e de Espaco sem Bola,
-- Mobilidade, Unidade Ofensiva) estao escritos em FREQUENCIA — "as vezes
-- erra", "na maioria das vezes acerta", "sempre decide certo". Para pousar
-- a nota e' preciso saber em quantas situacoes de decisao ele escolheu
-- bem. Nenhuma estatistica da ficha conta isso: nao existe campo
-- "decisoes certas". Por isso essas dimensoes ficavam presas em 3.
--
-- O desenho de "o que ele fez" x "o que daria pra fazer" e' ao mesmo
-- tempo a devolutiva para o atleta e a unidade contavel da decisao.
-- =============================================

-- boa / razoavel / ruim classificam a escolha; sem_decisao marca o lance
-- em que nao houve escolha a fazer (bola parada, lance sem opcao), para
-- que ele nao entre no denominador e empurre a taxa para baixo.
ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS decisao VARCHAR(20)
    CHECK (decisao IS NULL OR decisao IN ('boa','razoavel','ruim','sem_decisao'));

-- { "t": 73.1, "formas": [ { tipo, x1, y1, x2, y2, cor, camada } ] }
--
-- Guarda o INSTANTE e as formas, nao a imagem. O quadro se reproduz do
-- video pelo timestamp, entao o desenho nao depende de upload nem ocupa
-- storage — e continua valendo se o analista reabrir o mesmo arquivo.
-- Coordenadas em porcentagem (0-100), como no resto do motor de desenho.
ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS desenho JSONB;

COMMENT ON COLUMN lances_video.decisao IS
    'Qualidade da escolha no lance. sem_decisao fica fora do denominador da taxa.';
COMMENT ON COLUMN lances_video.desenho IS
    'Instante + formas em camadas feito/alternativa. A imagem vem do video pelo timestamp.';
