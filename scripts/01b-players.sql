-- Jugadores y las columnas de match_players / matches que usa la app.
-- En producción la tabla players vino del Supabase original (pg_dump) y nunca
-- tuvo script: sin esto, una base nueva falla desde 05 ("players does not
-- exist", "mp.player_id does not exist"). Va entre 01 y 02 para que los
-- scripts numerados alcancen para arrancar una base desde cero.
-- Idempotente: en una base que ya lo tiene no cambia nada.

CREATE TABLE IF NOT EXISTS players (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name       VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE match_players ADD COLUMN IF NOT EXISTS player_id UUID REFERENCES players(id);
ALTER TABLE match_players ADD COLUMN IF NOT EXISTS points INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_match_players_player_id ON match_players(player_id);

-- La app identifica al jugador por player_id; el nombre de 01 queda opcional.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'match_players' AND column_name = 'player_name'
  ) THEN
    ALTER TABLE match_players ALTER COLUMN player_name DROP NOT NULL;
  END IF;
END $$;

ALTER TABLE matches ADD COLUMN IF NOT EXISTS player_count INTEGER;
