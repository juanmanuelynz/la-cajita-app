-- App con la que entra cada usuario al poner su PIN: 'poker' o 'truco'.
-- NULL = sin elegir: entra a la que muestre la pantalla del PIN (como siempre).
-- Lo elige el admin en Configuración → Ajustes → Usuarios; después la app
-- recuerda la última que se usó en cada celular.
-- Lo aplica scripts/migrate.mjs.

ALTER TABLE players ADD COLUMN IF NOT EXISTS home_app TEXT CHECK (home_app IN ('poker', 'truco'));
