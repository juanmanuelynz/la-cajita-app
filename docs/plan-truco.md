# Plan: Truco dentro de La Cajita

Una app hermana de truco argentino en **`/truco`**, adentro de La Cajita, con su
mismo look. Parte del artefacto "Truco argentino" (26/11/2026): motor de reglas
mano a mano sin flor, la máquina, lecciones, ejercicios y anotador. Acordado el
27/11/2026. **Hecho:** los 7 pasos (27/11/2026). Quedan los pendientes del final.

## Decisiones

### Cómo se entra y se sale

- En La Cajita, **Configuración (engranaje) → Ajustes** tiene un botón
  **"Quiero jugar Truco"** que lleva a `/truco`.
- En Truco, su propia **Configuración** tiene **"Quiero jugar Poker"** que
  vuelve a `/`.
- La app instalada **abre en la última que usaste** (cambiado el 27/11/2026;
  antes abría siempre en Poker): `lib/last-app.ts` guarda `la-cajita:app` y
  Poker, al abrir, manda a `/truco` si la última fue Truco. Los botones "Quiero
  jugar Truco / Poker" lo actualizan antes de navegar.
- En Poker → Configuración, arriba de las pestañas Ajustes / Torneo (siempre a la vista), una presentación
  de Truco con las cuatro bravas en abanico y "Quiero jugar Truco"
  (`components/truco/truco-promo.tsx`). En Truco → Ajustes, la presentación
  espejo para volver: los cuatro ases en abanico sobre el paño verde y "Quiero
  jugar Poker" (`components/poker-promo.tsx`). `AjustesCard` ya no tiene botón
  de cambiar de app. El logo del encabezado va en blanco (color del texto); en
  los splash, dorado.
- El encabezado de Truco dice **"La Cajita Truco"**.
- Es la misma PWA: un solo ícono instalado, el manifest y el service worker no
  cambian (el scope `/` ya cubre `/truco`).

### Quién entra

- **Admin e invitado** (las dos claves). El middleware ya deja pasar a
  cualquiera con sesión, así que no hace falta tocarlo. Todo lo de Truco corre
  en el celular salvo el progreso de Entrenar (abajo), que también puede
  grabar el invitado, igual que en el Entrenar de poker.

### Qué se guarda

- **Solo lo de Practicar** (los ejercicios) va a la base: una fila por
  respuesta, como `training_answers`.
- Tabla nueva **`truco_answers`**: id, player_id (→ players), quiz
  (`gana` | `envido` | `puntos`, validado con una lista única de ids),
  correct, local_date, created_at. Migración idempotente en
  `scripts/migrate.mjs` + archivo numerado `scripts/15-truco.sql`.
- Server Actions nuevas en `lib/database.ts`: `recordTrucoAnswer` (fire-and-
  forget, como `recordTrainingAnswer`) y `getTrucoProgress` (aciertos/total por
  ejercicio y racha). Las dos permitidas para admin e invitado.
- Hecho así (27/11/2026): lista de ids en `lib/truco/quiz-ids.ts`, ejercicios
  puros en `lib/truco/quizzes.ts` (tests en `tests/truco-quizzes.test.ts`),
  pantalla en `components/truco/practicar.tsx`. Se puede practicar sin elegir
  nombre (no se guarda). El selector "¿Quién entrena?" es el mismo de Entrenar
  (`PlayerDrawer` y `HIDDEN_TRAINEES`, exportados de `progress-panel.tsx`).
  Meta del día: 10 respuestas; nivel por aciertos con títulos que suben por la
  jerarquía (Cuatro de copa, Siete falso, Un tres, Siete de espada, Ancho de
  espada), en `lib/truco/training.ts`. Migración y consultas probadas contra
  un Postgres 16 local.
- **Son dos apps separadas:** el entrenamiento de Truco tiene su propio nivel,
  su meta diaria y su progreso; no suma ni resta nada al Entrenar de poker
  (ni a `levelFor`, ni a `DAILY_GOAL`, ni a Nano).
- **El jugador es el mismo que elegiste en Entrenar** (misma clave
  `la-cajita:entrenar:jugador`): no se vuelve a preguntar. Si no elegiste,
  se pide una vez con el mismo selector.
- La partida contra la máquina, el récord y el anotador quedan en
  localStorage (como en el artefacto), con claves `la-cajita:truco:*`.

### Secciones de `/truco`

La misma barra flotante de abajo que Poker (`components/dock-nav.tsx`, la
comparten las dos), con **Anotar** como botón grande del centro, como
Partidas en Poker (decidido el 27/11/2026; antes decía `IconTabsList`
arriba). Orden: Jugar, Practicar, Anotar, Aprender, Ajustes (cambiado el 27/11/2026). Los íconos dicen
qué hace cada pestaña, como en Poker: gorro de graduado (Aprender), cerebro
(Practicar, el mismo de Entrenar), fósforo propio al centro
(`components/truco/fosforo-icon.tsx`, como la pica en Poker), espadas
cruzadas (Jugar) y engranaje (Ajustes). Las pantallas quedan montadas
al cambiar de pestaña, para no perder una partida, y la última pestaña se
recuerda en `la-cajita:truco:tab`.

| Pestaña | Qué tiene | Origen |
|---|---|---|
| Aprender | Las 8 lecciones (baraja, mano, jerarquía, envido, truco, partida, flor, señas) | artefacto, texto tal cual; desde el 15/12/2026 la de señas muestra cada seña con una cara animada y su carta, y suma "Cómo se pasan" |
| Practicar | Arriba "Contra la máquina" (lleva a Jugar) y "Practicar ahora" (10 preguntas mezcladas); después ¿Qué carta gana?, ¿Cuántos tantos?, ¿Cuántos puntos son? con escenas de cartas y estrella de dominado (13/12/2026) — con progreso en la base | artefacto + DB |
| Jugar | Mano a mano contra la máquina, a 15 o 30, sin flor, con el registro "Qué pasó en esta mano" | artefacto |
| Anotar | Anotador con fósforos, malas/buenas, pantalla siempre prendida (ver abajo) | artefacto, cambiado |
| Configuración | Ajustes (tema, sonidos — el mismo `AjustesCard`) + "Quiero jugar Poker" + salir | nuevo |

Fuera de esta versión: parejas 2 vs 2, jugar online. (La flor se sumó como
opción de Jugar el 27/11/2026, ver "Flor" abajo.)

### Anotador con fósforos

- Los puntos se anotan con **fósforos** dibujados (no palitos): de a 5, cuatro
  en cuadrado y el quinto cruzado en diagonal. A 30, las malas arriba y las
  buenas abajo, separadas por una línea.
- **Tocar** la columna de un equipo suma 1 fósforo.
- **Mantener apretado medio segundo** saca 1 fósforo y, si se sigue apretando,
  sigue sacando de a uno (cada ~0,5 s; cambiado el 10/12/2026 porque costaba
  borrar). Mientras se mantiene, el último fósforo se va apagando; si se suelta
  antes, no pasa nada. En Android vibra (`navigator.vibrate`); en iPhone no se
  puede. El dedo se puede correr hasta 24 px sin que cuente como scroll.
- **Botón "−1"** abajo de cada columna (agregado el 10/12/2026, pedido porque
  mantener apretado costaba): un toque saca un fósforo. **Sin botones de +N**:
  los puntos grandes (por ejemplo una falta envido) se suman tocando varias
  veces, como en la mesa de verdad.
- "Empezar de cero" queda a un costado, con confirmación (`AlertDialog`).
  "A 15 / A 30" y los nombres de los equipos se mantienen.
- Hecho así: lógica pura en `lib/truco/scorer.ts` (tests en
  `tests/truco-scorer.test.ts`), pantalla en `components/truco/anotador.tsx`,
  guardado en `la-cajita:truco:anotador`. Si se resta el punto que ganó la
  partida, se descuenta de "Partidas ganadas". Cambiar A 15 / A 30 con puntos
  pide confirmación.
- **Sonido por equipo y voz** (pedido el 27/11/2026, sale de mirar otras apps
  de anotador): al sumar, el primer equipo suena con un sacudón de la cajita de
  fósforos (`fosforoA`) y el segundo con el mismo más grave (`fosforoB`); restar
  suena a un fósforo que cae (`fosforoSaca`); ganar, `jingleMatch`. Todo
  respeta el silencio de Ajustes. Botón de **voz** (apagada de entrada, se
  recuerda en `la-cajita:truco:voz`): la voz del celular (Web Speech, es-AR)
  dice "Nosotros 12, Ellos 9." o "¡Ganó …!", una sola vez cuando se dejan de
  tocar puntos (`lib/truco/speech.ts`, `scoreSpeech` en `scorer.ts`).
- "Empezar de cero" (27/11/2026) también borra las partidas ganadas si se
  elige "Borrar todo" (`resetAll`); "Solo los puntos" deja las ganadas. Se
  activa con puntos o con partidas ganadas.
- Descartado: historial de partidas (hoy se anota "nosotros y ellos" y listo).

### Look and feel

- Se tira el CSS del artefacto (paño verde, papel crema) y se usan los tokens
  de La Cajita (`--background`, `--card`, `--primary`…), shadcn (`Card`,
  `Button`, `AlertDialog`) y modo oscuro por defecto.
- **Paleta propia, no la de Poker**: **Oro y espada** (oro de principal
  sobre el azul de la espada, en oscuro y en claro), elegida el 27/11/2026
  entre tres probadas en la app (las otras: Naipe, bermellón y crema; Boliche,
  oro y granate). Va como clase `.truco` en `<html>` mientras estás en
  `/truco` (`hooks/use-truco-theme.ts`, tokens en `app/globals.css`).
- El dorso (`CardBack`, `.card-back-felt`) toma sus colores de variables
  (`--back-from`, `--back-to`, `--back-glow`, `--back-leaf`): en Poker sigue
  el paño verde, en Truco el color de la paleta, siempre con la hojita.
- **Cartas españolas** como componente React nuevo
  (`components/truco/spanish-card.tsx`), con el mismo marco y sombra que
  `PlayingCard` de Entrenar y el **dorso de La Cajita** (`CardBack`, azul de la paleta
  con la hoja) en lugar del rayado rojo. Los palos (oro, copa, espada, basto)
  se redibujan en SVG a partir de los del artefacto.
- La mesa contra la máquina usa el mismo lenguaje que la Mesa de práctica
  (paño, cartelitos, botones de respuesta de `drill-shell`), no `RingTable`
  (son dos lugares fijos: arriba la máquina, abajo vos).
- Confirmaciones ("Abandonar partida", "Empezar de cero" en el anotador) con
  `AlertDialog`, como en la Mesa de práctica (reemplaza el "tocá de nuevo").
- "Atrás" del celular: `useBackToClose` para salir de una partida o una
  lección sin salir de la app.

### Sonidos y animaciones

Con lo que ya hay en `public/sounds` y `lib/sounds.ts` (respeta el mute de
Ajustes):

- Repartir: `cardShuffle` + `cardDeal` por carta, con la animación de
  repartir de `hole-cards.tsx`.
- Tirar una carta: `cardDeal` y la carta vuela del lugar a la baza.
- Cantar (truco, envido, quiero): globo con un "pop" y `latchClick`.
- Sumar puntos: los fósforos del anotador (`fosforoA` vos, `fosforoB` la
  máquina), no fichas; ganar la partida: `jingleMatch`. (Cambiado el
  27/11/2026: el plan decía `chipsStack` y la celebración con fichas.)
- Error (tocar algo que no se puede): `error`.

Si falta algún sonido propio del truco (por ejemplo una voz), se busca uno CC0
y se suma a `CREDITS.txt`; no se inventa nada sin preguntar.

## Archivos

- `app/truco/page.tsx` — pantalla (client component), pestañas; `app/truco/layout.tsx` — título "La Cajita Truco".
- `components/dock-nav.tsx` — la barra de abajo, compartida con Poker.
- `components/ajustes-card.tsx` — prop `app` ("poker" | "truco") para el botón "Quiero jugar Truco / Poker".
- `lib/truco/engine.ts` — reglas (port del módulo `engine` del artefacto, a
  TypeScript, puro y con RNG sembrable).
- `lib/truco/ai.ts` — la máquina (`winChance`, `decide`).
- `lib/truco/quizzes.ts` — generadores de ejercicios (puros, sembrables).
- `components/truco/lessons.tsx` — contenido de las lecciones (es JSX con cartas, por eso va en components); `components/truco/aprender.tsx` — menú de lecciones (con las leídas, en `la-cajita:truco:lecciones-leidas`) y cada lección en su pantalla con "Volver".
- `components/truco/spanish-card.tsx` — `SpanishCard` (xs a xl), `SpanishCardBack` y `SuitPip`; `components/truco/fosforos.tsx` — los fósforos (ícono, lección y anotador).
- `lib/truco/quiz-ids.ts` — lista única de ids de ejercicios (la usan el
  validador del servidor y la UI).
- `components/truco/` — carta española, mesa, anotador, fósforos, lecciones,
  ejercicios.
- `tests/truco.test.ts` — Vitest: jerarquía (14 escalones), tantos de envido
  (casos de las lecciones: 33, 25, 6), valores de envido querido/no querido
  (tabla de la lección), truco/retruco/vale cuatro, pardas (los tres casos de
  la lección), "el envido va primero", falta envido, y un fuzz de partidas
  máquina contra máquina que termina siempre y nunca pasa del objetivo.
- `docs/plan-truco.md` (este) y una línea en `CLAUDE.md`.

## Pasos

1. Motor + tests (sin UI). Revisar contra las reglas de las lecciones; lo que
   no esté claro se pregunta antes de decidir.
2. Ruta `/truco` con pestañas vacías + botones "Quiero jugar Truco / Poker".
3. Carta española y Aprender.
4. Anotar.
5. Jugar contra la máquina (mesa, sonidos, animaciones).
6. Practicar + tabla `truco_answers` + progreso.
7. Probar en el celular (screenshots a 390 px) y actualizar `CLAUDE.md`.

Cada paso se sube por separado para poder probarlo.

## Preguntas resueltas (27/11/2026)

- Al abrir, la app instalada va siempre a Poker.
- Truco y Poker son apps separadas: cada entrenamiento tiene sus niveles
  propios.
- Encabezado: "La Cajita Truco".

## Reglas del motor que no estaban en las lecciones (27/11/2026)

- **Después de una baza parda tira primero el mano** (el artefacto hacía
  tirar al que había empezado la parda). La lección "Cómo es una mano" tiene
  que decirlo cuando se haga Aprender (paso 3).
- **Si te cantan envido podés subirlo** (real / falta) aunque ya hayas tirado
  tu primera carta; lo que no podés es cantarlo vos primero (el artefacto solo
  dejaba querer o no querer).
- **Irse al mazo** da solo lo que vale la mano, sin puntos de envido (como el
  artefacto).
- Sin cambios respecto del artefacto: no se canta envido después de tirar tu
  primera carta ni con un truco ya querido; al truco (no al retruco) se le
  puede contestar con envido.

El estado de la partida es un objeto plano (como `lib/poker/table.ts`): cada
acción devuelve uno nuevo y el azar entra por un `rng` (en el artefacto el
`rnd` vivía dentro del estado y no se podía guardar).

## Flor (27/11/2026)

Opción por partida en Jugar ("Sin flor / Con flor", guardada en
`la-cajita:truco:flor`; la partida guarda la suya en `GameState.flor`).
Reglas confirmadas (las fuentes no coinciden en los valores):

- Quien tiene flor la canta antes de tirar su primera carta (no puede hacer
  otra cosa antes; también para contestar un envido o un truco) y anula el
  envido de los dos. Si el otro no tiene flor, suma 3.
- Si los dos tienen, el otro contesta: "con flor me achico" (el primero suma 3),
  "contraflor" (querida: la mejor flor suma 6; no querida: el que la cantó suma
  4) o "contraflor al resto" (querida: lo que le falta al que va ganando; no
  querida: 4, como dice el reglamento bonaerense). Empate: gana el mano.
- Puntos de flor: 20 + las tres cartas (figuras 0), de 20 a 38.
- La máquina siempre canta su flor; con dos flores decide por sus puntos
  (`florDecision` en `lib/truco/ai.ts`, igual en los tres niveles). Sin flor,
  "media" sigue idéntica.
- La lección 7 cuenta estas reglas. Tests en `tests/truco.test.ts`.

## Ícono, logo y splash (27/11/2026)

- **Ícono** nuevo "A · Ficha con hojita" (elegido entre tres): la ficha de La
  Cajita con la hoja al centro sobre paño verde, sin texto y dentro de la zona
  segura de Android (`public/favicon.svg` es la fuente; PNG de 512, 192, 180
  para iPhone y 32). El fondo de apertura de Android (`background_color` del
  manifest) es el verde del paño.
  Los de iPhone (180) y Android (192 y 512) llevan la ficha 1,32 veces más
  grande (28/11/2026, a pedido); en Android sigue entrando en la zona segura
  (radio 198 de 512, la zona segura es 205). Se generan de `favicon.svg`
  envolviendo todo menos el fondo en
  `<g transform="translate(256 256) scale(1.32) translate(-256 -256)">`.
  Desde el 10/12/2026 `favicon.svg` ya lleva ese `<g>` (el favicon de la
  pestaña es igual al ícono instalado) y `favicon.png` (32) sale de él.
  `ICON_VERSION` pasó a "3" para que los iPhone que ya la tenían la vuelvan a
  agregar.
- **Logo** "LA CAJITA" (`components/logo-type.tsx`, clase `.logo-type`):
  Bebas Neue con aire entre letras, en dorado. En los dos encabezados; Truco ya no
  dice "Truco" y sus palos van en dos tintas (espada y basto claros, copa y oro
  dorados), como ♠♥♦♣ en Poker.
- **Splash** de Poker "S2": paño verde de borde a borde con la ficha del ícono
  girando. **Splash de Truco** propio (paño azul, las bravas que se abren en
  abanico) cuando la app arranca en Truco: una cookie `la_cajita_app` le avisa
  al middleware que abra "/" directo en /truco, así no se ve el de Poker. Al
  pasar de una app a la otra se muestra el splash de la que llega (en los dos
  sentidos, a pedido el 27/11/2026).

## Paso 7 (27/11/2026)

Revisado a 390 px en oscuro y en claro con el build de producción: nada se
sale de la pantalla y no hay errores. La mesa de Jugar se achicó (cartas de la
máquina y de las bazas en `sm`, las tuyas en `lg`) para que todos los botones
entren arriba de la barra sin scrollear. `CLAUDE.md` tiene la sección Truco.

## Pendientes (27/11/2026)

- **Las figuras (10, 11, 12) no se distinguen como figuras.** Se sacó la
  palabra ("Caballo" chocaba con el índice) y por ahora quedan solo con el
  número; no convence, hay que buscar una forma mejor (por ejemplo un dibujo
  de la figura).
- **Sonidos propios de Truco.** Los de `public/sounds` son casi todos de fichas
  de poker. El anotador ya tiene los suyos (fósforos, Freesound CC0, ver
  `CREDITS.txt`); para Jugar faltan los de cartas españolas y cantos: buscar
  CC0 en Freesound (las vistas previas se bajan sin cuenta) y sumarlos a
  `CREDITS.txt`; nada inventado sin preguntar. Los "Sonidos y animaciones" de
  arriba que usan fichas (`chipsStack`) hay que cambiarlos.
- **Para Jugar (paso 5), pedido el 27/11/2026** tras mirar otras apps:
  estadísticas contra la máquina (hechas: `lib/truco/play-stats.ts`, se
  guardan en `la-cajita:truco:estadisticas`) y rivales con niveles o
  personalidad (hecho: tres niveles, ver abajo). La flor como opción, más
  adelante.

## Niveles de la máquina (27/11/2026)

En `lib/truco/ai.ts` (`BOT_LEVELS`), se eligen en Jugar antes de repartir
(`la-cajita:truco:nivel`; la partida guardada recuerda el suyo en
`la-cajita:truco:nivel-partida`). Reglas nuestras, sin fuente:

- **Fácil**: no miente, quiere casi todo y tira primero su mejor carta.
- **Media**: la máquina del artefacto, sin cambios (los tests lo cuidan).
- **Difícil**: elige cada carta simulando el resto de la mano (`play:
  "search"`), usa los tantos que dijo el rival para descartar manos
  imposibles, quiere el truco desde 36% de chances y canta desde 60%.

Medido con `npx tsx scripts/lab/truco-levels.ts 400 2026` (partidas a 30,
400 por par, alternando quién es mano):

| Par | Gana el primero |
|---|---|
| media vs fácil | 78.8% ± 4.0 |
| difícil vs media | 60.0% ± 4.8 |
| difícil vs fácil | 89.8% ± 3.0 |
| fácil / media / difícil vs azar | 80.3% / 90.5% / 94.3% |

Probado antes de elegir (otra semilla, 300-400 partidas contra media): sin la
simulación de cartas, difícil no se separaba de media (49-55%).
