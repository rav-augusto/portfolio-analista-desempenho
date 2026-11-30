-- =============================================
-- OLHAR DA BASE - Nota do analista por lance
--
-- A ficha de avaliacao pede UMA media por dimensao para o jogo inteiro.
-- Tirar essa media de cabeca, depois do jogo, e' a tarefa que fazia tudo
-- cair em 3,0 — ninguem consegue lembrar de 16 lances e ponderar.
--
-- Julgar UMA jogada e' facil: "nesta, a tecnica foi 4". A media sai da
-- soma, nao da memoria. Esta coluna guarda esses julgamentos avulsos.
--
-- Fica separada de notas_sugeridas (que e' da IA) de proposito: a origem
-- da nota precisa sobreviver ate' o fim, senao ninguem mais consegue
-- distinguir o que o analista viu do que o modelo achou.
-- =============================================

-- [{ "dim": "tecnica", "nota": 4 }]
ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS notas_analista JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN lances_video.notas_analista IS
    'Notas que o analista deu neste lance. Tem precedencia sobre notas_sugeridas na agregacao.';
