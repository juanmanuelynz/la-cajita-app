-- Mesa online (docs/plan-mesa-online.md): una fila por mesa. `state` es el
-- estado completo de lib/poker/online.ts (incluye el mazo y las cartas de
-- todos: nunca sale del servidor; a cada uno se le manda su vista).
-- `version` sube con cada cambio: se graba solo si nadie la cambió antes.
-- Al cerrar sin bots se anota como suelta (`match_id`).
-- Lo aplica scripts/migrate.mjs.

CREATE TABLE IF NOT EXISTS online_tables (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES players(id) ON DELETE SET NULL,
  state      JSONB NOT NULL,
  version    INTEGER NOT NULL DEFAULT 0,
  is_open    BOOLEAN NOT NULL DEFAULT TRUE,
  match_id   UUID REFERENCES matches(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS online_tables_open ON online_tables (is_open) WHERE is_open;
