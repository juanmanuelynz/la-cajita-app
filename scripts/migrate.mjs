// Migraciones idempotentes que corren en cada build de Vercel, antes de
// `next build` (ver vercel.json). Así el schema siempre está al día cuando
// sale el código nuevo, sin tener que correr psql a mano.
//
// Reglas: cada sentencia tiene que ser idempotente (IF NOT EXISTS, etc.) y
// compatible con el código anterior, porque corre antes de publicar el deploy.
// Si algo falla, el build se corta y producción queda como estaba.

import { neon } from "@neondatabase/serverless"

const MIGRATIONS = [
  // 12-casual-matches.sql: partidas sueltas (no suman al torneo).
  "ALTER TABLE matches ADD COLUMN IF NOT EXISTS is_casual BOOLEAN NOT NULL DEFAULT false",
  "ALTER TABLE active_matches ADD COLUMN IF NOT EXISTS is_casual BOOLEAN NOT NULL DEFAULT false",
  // 13-training.sql: progreso de la pestaña Entrenar y Desafío del día.
  `CREATE TABLE IF NOT EXISTS training_answers (
    id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    player_id  UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    drill      TEXT NOT NULL,
    game       TEXT NOT NULL,
    deck       TEXT NOT NULL,
    correct    BOOLEAN NOT NULL,
    local_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS training_answers_player_date ON training_answers (player_id, local_date)",
  `CREATE TABLE IF NOT EXISTS training_daily (
    player_id      UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    challenge_date DATE NOT NULL,
    score          INTEGER NOT NULL,
    total          INTEGER NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (player_id, challenge_date)
  )`,
  // 14-training-street-seat.sql: calle y lugar de cada respuesta (nullables).
  "ALTER TABLE training_answers ADD COLUMN IF NOT EXISTS street TEXT",
  "ALTER TABLE training_answers ADD COLUMN IF NOT EXISTS seat TEXT",
  // 15-truco.sql: progreso de Practicar en La Cajita Truco.
  `CREATE TABLE IF NOT EXISTS truco_answers (
    id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    player_id  UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    quiz       TEXT NOT NULL,
    correct    BOOLEAN NOT NULL,
    local_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS truco_answers_player_date ON truco_answers (player_id, local_date)",
  // 16-truco-only-players.sql: jugadores anotados desde Truco (no se ven en
  // Poker). La primera vez marca a los que solo practicaron Truco y nunca
  // hicieron nada en Poker; después ya no toca a nadie.
  `DO $$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns WHERE table_name = 'players' AND column_name = 'truco_only'
    ) THEN
      ALTER TABLE players ADD COLUMN truco_only BOOLEAN NOT NULL DEFAULT false;
      UPDATE players p SET truco_only = true
      WHERE EXISTS (SELECT 1 FROM truco_answers WHERE player_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM tournament_players WHERE player_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM match_players WHERE player_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM training_answers WHERE player_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM training_daily WHERE player_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM active_matches WHERE players::text LIKE '%' || p.id::text || '%');
    END IF;
  END $$`,
  // 17-player-pins.sql: cada jugador entra con su propio PIN.
  "ALTER TABLE players ADD COLUMN IF NOT EXISTS access TEXT CHECK (access IN ('player', 'guest'))",
  "ALTER TABLE players ADD COLUMN IF NOT EXISTS pin_hash TEXT",
  "ALTER TABLE players ADD COLUMN IF NOT EXISTS pin_version INTEGER NOT NULL DEFAULT 0",
  "CREATE UNIQUE INDEX IF NOT EXISTS players_pin_hash ON players (pin_hash)",
  // 18-app-visits.sql: cuánto se usa la app (una fila por jugador, día y app).
  `CREATE TABLE IF NOT EXISTS app_visits (
    player_id  UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    visit_date DATE NOT NULL,
    app        TEXT NOT NULL CHECK (app IN ('poker', 'truco')),
    visits     INTEGER NOT NULL DEFAULT 1,
    first_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (player_id, visit_date, app)
  )`,
  "CREATE INDEX IF NOT EXISTS app_visits_date ON app_visits (visit_date)",
  // 19-app-events.sql: qué hace cada uno adentro (pestañas, lecciones, mesa,
  // truco, anotador), contado por día, y el celular de cada entrada.
  `CREATE TABLE IF NOT EXISTS app_events (
    player_id  UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    event_date DATE NOT NULL,
    app        TEXT NOT NULL CHECK (app IN ('poker', 'truco')),
    kind       TEXT NOT NULL,
    detail     TEXT NOT NULL DEFAULT '',
    count      INTEGER NOT NULL DEFAULT 1,
    last_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (player_id, event_date, app, kind, detail)
  )`,
  "ALTER TABLE app_visits ADD COLUMN IF NOT EXISTS installed BOOLEAN",
  "ALTER TABLE app_visits ADD COLUMN IF NOT EXISTS platform TEXT",
  // 20-home-app.sql: con qué app entra cada usuario al poner su PIN.
  "ALTER TABLE players ADD COLUMN IF NOT EXISTS home_app TEXT CHECK (home_app IN ('poker', 'truco'))",
  // 21-online-tables.sql: mesa online entre el grupo.
  `CREATE TABLE IF NOT EXISTS online_tables (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES players(id) ON DELETE SET NULL,
    state      JSONB NOT NULL,
    version    INTEGER NOT NULL DEFAULT 0,
    is_open    BOOLEAN NOT NULL DEFAULT TRUE,
    match_id   UUID REFERENCES matches(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS online_tables_open ON online_tables (is_open) WHERE is_open",
  // 22-login-attempts.sql: bloqueo por PINs equivocados.
  `CREATE TABLE IF NOT EXISTS login_attempts (
    ip           TEXT PRIMARY KEY,
    failures     INTEGER NOT NULL DEFAULT 0,
    first_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_until TIMESTAMPTZ
  )`,
  // 23-practice-hands.sql: manos de la Mesa de práctica (Qué jugador sos).
  `CREATE TABLE IF NOT EXISTS practice_hands (
    id           UUID PRIMARY KEY,
    player_id    UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL CHECK (kind IN ('luz', 'ciegas', 'torneo')),
    game         TEXT NOT NULL,
    deck         TEXT NOT NULL,
    players      INTEGER NOT NULL,
    played       BOOLEAN,
    raises       INTEGER NOT NULL,
    calls        INTEGER NOT NULL,
    judged_calls INTEGER NOT NULL,
    bad_calls    INTEGER NOT NULL,
    judged_folds INTEGER NOT NULL,
    bad_folds    INTEGER NOT NULL,
    local_date   DATE NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS practice_hands_player ON practice_hands (player_id, created_at DESC)",
]

const url = process.env.DATABASE_URL
if (!url) {
  if (process.env.VERCEL) {
    console.error("[migrate] DATABASE_URL no está definida en Vercel")
    process.exit(1)
  }
  console.log("[migrate] sin DATABASE_URL (build local): salteo migraciones")
  process.exit(0)
}

const sql = neon(url)
for (const statement of MIGRATIONS) {
  await sql.query(statement)
  console.log(`[migrate] ok: ${statement}`)
}
