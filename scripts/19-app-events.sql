-- Qué hace cada uno adentro de la app, contado por día (no un registro de cada
-- toque): una fila por jugador, día (fecha del celular), app, tipo y detalle.
--   kind 'tab'        detail = pestaña (ranking, entrenar, anotar…)
--   kind 'lesson'     detail = número de lección (desde 0)
--   kind 'bot_table'  detail = nivel de los bots al abrir una Mesa de práctica
--   kind 'bot_hand'   detail = 'luz' | 'blinds' (una mano terminada en la Mesa)
--   kind 'truco_game' detail = 'gano' | 'perdio' (partida contra la máquina)
--   kind 'anotador'   detail = 'uso' (empezó a anotar) | 'partida' (alguien ganó)
-- Además, app_visits guarda el celular de cada entrada: si la app está
-- instalada y si es iPhone, Android o compu.
-- Solo el admin lo ve, en Configuración → Uso. Lo aplica scripts/migrate.mjs.

CREATE TABLE IF NOT EXISTS app_events (
  player_id  UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  event_date DATE NOT NULL,
  app        TEXT NOT NULL CHECK (app IN ('poker', 'truco')),
  kind       TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  count      INTEGER NOT NULL DEFAULT 1,
  last_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, event_date, app, kind, detail)
);
ALTER TABLE app_visits ADD COLUMN IF NOT EXISTS installed BOOLEAN;
ALTER TABLE app_visits ADD COLUMN IF NOT EXISTS platform TEXT;
