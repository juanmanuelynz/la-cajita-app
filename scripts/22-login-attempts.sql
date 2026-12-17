-- Bloqueo por PINs equivocados: una fila por conexión (IP). Con 10 PINs
-- equivocados en 15 minutos, esa conexión no puede probar más por 15 minutos.
-- Al entrar bien se borra la fila. Lo usa app/login/actions.ts.
-- Lo aplica scripts/migrate.mjs.

CREATE TABLE IF NOT EXISTS login_attempts (
  ip           TEXT PRIMARY KEY,
  failures     INTEGER NOT NULL DEFAULT 0,
  first_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);
