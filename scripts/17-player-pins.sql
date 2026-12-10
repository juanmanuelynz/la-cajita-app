-- Cada jugador entra con su propio PIN (reemplaza al PIN compartido del grupo,
-- al de invitado y al de Truco). El admin sigue entrando con APP_PIN.
--   access:      'player' (jugador de torneo) | 'guest' (invitado) | NULL (no entra)
--   pin_hash:    HMAC del PIN con APP_SECRET (nunca el PIN); único, el login busca por esto
--   pin_version: sube al cambiar/resetear el PIN o el acceso, y cierra las sesiones viejas
-- En la base de producción lo aplica scripts/migrate.mjs.

ALTER TABLE players ADD COLUMN IF NOT EXISTS access TEXT CHECK (access IN ('player', 'guest'));
ALTER TABLE players ADD COLUMN IF NOT EXISTS pin_hash TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS pin_version INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS players_pin_hash ON players (pin_hash);
