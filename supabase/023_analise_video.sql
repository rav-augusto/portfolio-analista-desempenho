-- =============================================
-- OLHAR DA BASE - Analise de Video por lance
--
-- O video NUNCA e' enviado: fica no aparelho do analista. O navegador
-- detecta os cortes, recorta os quadros e so' os quadros escolhidos vao
-- para a IA. Aqui guardamos apenas o roteiro (tempos, tipo, marcacoes)
-- e o resultado da leitura.
--
-- Cinco regras que sairam da analise manual do jogo Laranja Mecanica x
-- Danubio (07/08/2026) e que esta modelagem precisa sustentar:
--   1. corte detectado antes de tudo; nenhuma leitura atravessa corte
--   2. a IA precisa poder dizer "nao vi" em vez de preencher
--   3. o que o analista viu ao vivo entra em campo SEPARADO do medido
--   4. cada lance tem tipo; penalti nao soma com bola rolando
--   5. a identificacao do atleta e' por clique no quadro (x,y normalizado)
-- =============================================

CREATE TABLE IF NOT EXISTS analises_video (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    atleta_id UUID NOT NULL REFERENCES atletas(id) ON DELETE CASCADE,
    titulo VARCHAR(255) NOT NULL,
    adversario VARCHAR(255),
    data_jogo DATE,
    -- Identidade do arquivo local, para o analista reabrir a analise e o
    -- sistema conferir que e' o mesmo video. Nao e' caminho de disco: o
    -- navegador nao da' acesso a isso, e nao serviria em outra maquina.
    arquivo_nome VARCHAR(500),
    arquivo_tamanho BIGINT,
    duracao_s NUMERIC(8,2),
    -- Categoria do atleta NA DATA DO JOGO. Sem isso o benchmark escorrega
    -- de categoria sozinho quando o atleta faz aniversario.
    categoria VARCHAR(4),
    posicao VARCHAR(50),
    observacoes TEXT,
    criado_por UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analises_video_atleta ON analises_video(atleta_id);
CREATE INDEX IF NOT EXISTS idx_analises_video_criado_por ON analises_video(criado_por);

CREATE TABLE IF NOT EXISTS lances_video (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    analise_id UUID NOT NULL REFERENCES analises_video(id) ON DELETE CASCADE,
    ordem INTEGER NOT NULL,
    inicio_s NUMERIC(8,2) NOT NULL,
    fim_s NUMERIC(8,2) NOT NULL,

    -- REGRA 4: sem tipo, a agregacao soma penalti com bola rolando e a
    -- nota de finalizacao sai inflada sem ninguem perceber de onde veio.
    tipo VARCHAR(20) NOT NULL DEFAULT 'indefinido'
        CHECK (tipo IN ('bola_rolando','bola_parada','penalti','sem_bola','indefinido')),
    resultado VARCHAR(20)
        CHECK (resultado IS NULL OR resultado IN ('positivo','neutro','negativo')),

    -- REGRA 5: [{ t: segundos, x: 0..1, y: 0..1 }] - clique do analista em
    -- cima do quadro. Normalizado, entao independe do tamanho da tela.
    marcacoes JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- REGRA 3: as duas leituras ficam em colunas diferentes de proposito.
    -- Juntar as duas num campo so' perde a origem, e origem e' o que
    -- separa medicao de palpite.
    leitura_ia TEXT,
    leitura_analista TEXT,

    -- [{ dim: 'tecnica', nota: 4.0, confianca: 'alta'|'media'|'baixa',
    --    justificativa: '...' }]
    notas_sugeridas JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- REGRA 2: dimensoes que a IA explicitamente NAO conseguiu avaliar.
    -- Campo proprio para que "nao vi" seja um dado, nao uma ausencia.
    sem_base JSONB NOT NULL DEFAULT '[]'::jsonb,

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (analise_id, ordem)
);

CREATE INDEX IF NOT EXISTS idx_lances_video_analise ON lances_video(analise_id);

-- =============================================
-- ROW LEVEL SECURITY
-- Mesmo padrao de anotacoes_taticas: segue o clube do atleta, inclusive
-- para o papel professor. lances_video herda pela analise.
-- =============================================

ALTER TABLE analises_video ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "analises_video_select" ON analises_video;
CREATE POLICY "analises_video_select" ON analises_video FOR SELECT TO authenticated
USING (
    is_master() OR
    criado_por = auth.uid() OR
    atleta_id = get_user_atleta_id() OR
    EXISTS (
        SELECT 1 FROM atletas a WHERE a.id = analises_video.atleta_id
        AND (is_professor() AND a.clube_id = get_user_clube_id())
    )
);

DROP POLICY IF EXISTS "analises_video_insert" ON analises_video;
CREATE POLICY "analises_video_insert" ON analises_video FOR INSERT TO authenticated
WITH CHECK (
    is_master() OR is_analista() OR
    EXISTS (
        SELECT 1 FROM atletas a WHERE a.id = analises_video.atleta_id
        AND (is_professor() AND a.clube_id = get_user_clube_id())
    )
);

DROP POLICY IF EXISTS "analises_video_update" ON analises_video;
CREATE POLICY "analises_video_update" ON analises_video FOR UPDATE TO authenticated
USING (
    is_master() OR criado_por = auth.uid() OR
    EXISTS (
        SELECT 1 FROM atletas a WHERE a.id = analises_video.atleta_id
        AND (is_professor() AND a.clube_id = get_user_clube_id())
    )
);

DROP POLICY IF EXISTS "analises_video_delete" ON analises_video;
CREATE POLICY "analises_video_delete" ON analises_video FOR DELETE TO authenticated
USING (
    is_master() OR criado_por = auth.uid() OR
    EXISTS (
        SELECT 1 FROM atletas a WHERE a.id = analises_video.atleta_id
        AND (is_professor() AND a.clube_id = get_user_clube_id())
    )
);

ALTER TABLE lances_video ENABLE ROW LEVEL SECURITY;

-- O lance nao tem atleta_id proprio: quem manda e' a analise dona dele.
-- Repetir a regra aqui abriria espaco pra divergir das duas no futuro.
DROP POLICY IF EXISTS "lances_video_select" ON lances_video;
CREATE POLICY "lances_video_select" ON lances_video FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM analises_video av WHERE av.id = lances_video.analise_id));

DROP POLICY IF EXISTS "lances_video_insert" ON lances_video;
CREATE POLICY "lances_video_insert" ON lances_video FOR INSERT TO authenticated
WITH CHECK (EXISTS (
    SELECT 1 FROM analises_video av WHERE av.id = lances_video.analise_id
    AND (is_master() OR av.criado_por = auth.uid() OR is_analista() OR
         EXISTS (SELECT 1 FROM atletas a WHERE a.id = av.atleta_id
                 AND is_professor() AND a.clube_id = get_user_clube_id()))
));

DROP POLICY IF EXISTS "lances_video_update" ON lances_video;
CREATE POLICY "lances_video_update" ON lances_video FOR UPDATE TO authenticated
USING (EXISTS (
    SELECT 1 FROM analises_video av WHERE av.id = lances_video.analise_id
    AND (is_master() OR av.criado_por = auth.uid() OR
         EXISTS (SELECT 1 FROM atletas a WHERE a.id = av.atleta_id
                 AND is_professor() AND a.clube_id = get_user_clube_id()))
));

DROP POLICY IF EXISTS "lances_video_delete" ON lances_video;
CREATE POLICY "lances_video_delete" ON lances_video FOR DELETE TO authenticated
USING (EXISTS (
    SELECT 1 FROM analises_video av WHERE av.id = lances_video.analise_id
    AND (is_master() OR av.criado_por = auth.uid() OR
         EXISTS (SELECT 1 FROM atletas a WHERE a.id = av.atleta_id
                 AND is_professor() AND a.clube_id = get_user_clube_id()))
));

DROP TRIGGER IF EXISTS analises_video_updated_at ON analises_video;
CREATE TRIGGER analises_video_updated_at
    BEFORE UPDATE ON analises_video
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS lances_video_updated_at ON lances_video;
CREATE TRIGGER lances_video_updated_at
    BEFORE UPDATE ON lances_video
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
