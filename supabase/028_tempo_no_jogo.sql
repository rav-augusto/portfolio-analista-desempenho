-- O minuto do lance NA PARTIDA ORIGINAL, nao no recorte.
--
-- Vem do projeto do Movavi (.mepx), campo sourcePosition: o lance que no
-- MP4 exportado esta' em 1:09 e' o minuto 65:35 do jogo de 75min. Nenhuma
-- deteccao automatica daria isso, porque a informacao nao esta' no MP4 —
-- ela some no momento em que o recorte e' exportado.
--
-- Serve pra situar o atleta e a familia ("segundo tempo, 20 minutos"), e
-- pra achar o lance no video original quando precisar reexportar melhor.

ALTER TABLE lances_video ADD COLUMN IF NOT EXISTS tempo_jogo_s NUMERIC;

COMMENT ON COLUMN lances_video.tempo_jogo_s IS
  'Segundos desde o inicio da partida original. Preenchido ao importar o projeto do Movavi; nulo quando os lances vieram da deteccao de cortes.';
