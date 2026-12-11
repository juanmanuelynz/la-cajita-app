-- Uso de la app: una fila por jugador, día (fecha del celular) y app.
-- Se graba al abrir Poker o Truco y al volver a la app después de un rato
-- (ver hooks/use-record-visit.ts); `visits` cuenta esas entradas del día.
-- Solo el admin lo ve, en Configuración → Ajustes → Uso.
-- En la base de producción lo aplica scripts/migrate.mjs.

CREATE TABLE IF NOT EXISTS app_visits (
  player_id  UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  visit_date DATE NOT NULL,
  app        TEXT NOT NULL CHECK (app IN ('poker', 'truco')),
  visits     INTEGER NOT NULL DEFAULT 1,
  first_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, visit_date, app)
);
CREATE INDEX IF NOT EXISTS app_visits_date ON app_visits (visit_date);
