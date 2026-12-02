-- =============================================
-- OLHAR DA BASE - Alternativa descrita pela IA + correcao do analista
--
-- Por que existe: a camada "o que daria pra fazer" e' o julgamento que o
-- analista esta' justamente aprendendo a ter. Se a IA DESENHA essa
-- camada, a devolutiva sai mais rapida e o olho dele para de treinar —
-- e ainda por cima ela erraria a coordenada, porque o atleta tem ~30
-- pixels de altura na camera de linha lateral.
--
-- Entao a divisao e' esta: a IA DESCREVE a alternativa em palavras, com
-- referencias que um humano segue ("o lateral que subiu pela direita"),
-- e o analista DESENHA. Ao desenhar, ele diz se a leitura estava certa,
-- parcial ou errada, e escreve a versao correta.
--
-- Essa correcao nao e' so' registro: ela volta no prompt das proximas
-- leituras. E' o unico jeito honesto de "treinar" o modelo dentro de um
-- produto assim — nao ha' fine-tuning, ha' o historico de como ESTE
-- analista corrige, entrando como exemplo nas leituras seguintes.
-- =============================================

-- Texto livre: a alternativa que a IA enxergou neste lance. Sobrescrita
-- a cada nova leitura, como leitura_ia.
ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS alternativa_ia TEXT;

-- {
--   "veredito": "certa" | "parcial" | "errada",
--   "alternativa_ia": "o texto exato que ele estava corrigindo",
--   "correcao": "o que de fato dava pra fazer",
--   "em": "2026-12-02T14:03:00.000Z"
-- }
--
-- Guarda DENTRO de si o texto corrigido, e nao so' um ponteiro para
-- alternativa_ia: reler o lance sobrescreve aquela coluna, e a correcao
-- passaria a apontar para uma frase que nunca foi corrigida — virando
-- exemplo errado no prompt seguinte, que e' pior que exemplo nenhum.
ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS correcao_ia JSONB;

COMMENT ON COLUMN lances_video.alternativa_ia IS
    'O que a IA diz que daria pra fazer, em palavras. Quem desenha e o analista.';
COMMENT ON COLUMN lances_video.correcao_ia IS
    'Veredito do analista sobre a alternativa da IA + a versao correta. Volta no prompt das proximas leituras.';
