-- "Qué jugador sos" (Entrenar): una fila por mano terminada en la Mesa de
-- práctica, solo con lo que hizo la persona (ni cartas ni rivales). El id lo
-- pone el celular: si se reintenta sin señal no se duplica.
-- Lo usa lib/poker/player-type.ts. Lo aplica scripts/migrate.mjs.

CREATE TABLE IF NOT EXISTS practice_hands (
  id           UUID PRIMARY KEY,
  player_id    UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('luz', 'ciegas', 'torneo')),
  game         TEXT NOT NULL,
  deck         TEXT NOT NULL,
  players      INTEGER NOT NULL,
  played       BOOLEAN, -- NULL: nadie apostó
  raises       INTEGER NOT NULL,
  calls        INTEGER NOT NULL,
  judged_calls INTEGER NOT NULL,
  bad_calls    INTEGER NOT NULL,
  judged_folds INTEGER NOT NULL,
  bad_folds    INTEGER NOT NULL,
  local_date   DATE NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS practice_hands_player ON practice_hands (player_id, created_at DESC);
