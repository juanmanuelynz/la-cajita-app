# Motor de Entrenar

Guía del motor de póker que usa la pestaña **Entrenar**: qué hace cada parte, de
dónde salen los números y cómo agregar un ejercicio. Actualizada el 25/11/2026.

Todo el motor corre en el celular (son cuentas, no hay servidor de por medio).
Lo único que toca la base de datos es el progreso: cada respuesta y el resultado
del Desafío del día.

## Juegos y reglas de la casa

| Juego | Cartas propias | Cómo se arma la mano |
|---|---|---|
| Hold'em | 2 | Las 5 mejores entre tus 2 y las 5 de la mesa, como quieras |
| Omaha | 4 | Sí o sí 2 de tu mano y 3 de la mesa |
| Manhattan | 5 | 2 de tu mano con 3 de la mesa, o 3 de tu mano con 2 de la mesa |

Hold'em y Omaha se juegan con mazo **Long** (52 cartas) o **Short** (36, sin 2 a 5).
Manhattan va solo en Long: en Short se sacó el 31/12/2026, a pedido (`decksOf` /
`isOffered` en `variants.ts`; el motor lo sigue soportando para los desafíos
viejos y lo guardado).
Reglas de la casa en Short:

- El **color le gana al full**.
- La **escalera le gana al trío** (como en Long).
- La escalera más baja es **A-6-7-8-9**.

Están en `lib/poker/evaluator.ts` y los tests las verifican.

## Mapa de archivos

| Archivo | Qué hace |
|---|---|
| `lib/poker/cards.ts` | Cartas como números (`(rango − 2) × 4 + palo`), mazos, mezclar, semilla fija |
| `lib/poker/variants.ts` | Los 3 juegos y los 2 mazos |
| `lib/poker/evaluator.ts` | Puntaje de una mano de 5 cartas y mejor mano según el juego |
| `lib/poker/equity.ts` | Qué parte del pozo se lleva cada mano: exacta (recorre todas las mesas) o simulada; outs |
| `lib/poker/drills.ts` | Generadores de los ejercicios de cartas |
| `lib/poker/gto.ts` | Fórmulas del river: MDF, alfa, parte de bluffs |
| `lib/poker/table.ts` | Motor de una mano completa con las reglas de la casa (luz, sin límite, pozos laterales, cajitas) para "Mesa de práctica"; tests en `tests/table.test.ts` |
| `lib/poker/bot.ts` | Bots de "Mesa de práctica": equity simulada contra los que siguen (achicando las manos de quien apuesta) vs pot odds, con algo de azar (cuenta nuestra, sin fuente, medida con simulaciones; sin etiqueta Beta desde el 26/11/2026); cuatro niveles (Fácil, Media, Difícil y Nano, el final boss que se adapta a cómo jugás) con apodos; con ciegas en Hold'em Long de 4 a 6, antes del flop siguen los rangos de PokerStrategy (menos Fácil); en torneo, las tablas de `tourney.ts` según las ciegas que quedan (`tourneyDecision`); tests en `tests/bot.test.ts`, niveles medidos con `scripts/lab/bot-levels.ts` (resultados en `docs/plan-jugar-contra-bots.md`) |
| `lib/poker/bot-styles.ts` | Personalidades de los bots (cobrador, apretador, trampero, candado), encima del nivel; medidas con `scripts/lab/bot-styles.ts`; tests en `tests/bot-styles.test.ts` |
| `lib/poker/positions.ts` | Nombre y explicación de cada posición de la mesa, de 2 a 8 jugadores (Upswing Poker); se muestran solo en torneo. Tests en `tests/positions.test.ts` |
| `lib/poker/explain.ts` | Los "Ver por qué": qué carta decide, qué pasó con lo que elegiste, outs separados por jugada y la cuenta "de cada 10 veces" en pesos. Solo compara cartas o usa números del ejercicio. Tests en `tests/explain.test.ts` |
| `lib/poker/field.ts` | "Últimos 20 de un torneo": varias mesas a la vez; las otras las juegan bots con el mismo motor, una mano por cada mano tuya; puestos, mesas que se emparejan y se desarman, fichas de arranque a pedido. Tests en `tests/field.test.ts` |
| `lib/poker/daily-goal.ts` | Meta del día (20 puntos): 1 por respuesta y 1 por mano jugada en la Mesa de práctica, hasta 10; las manos cuentan para la racha de días pero no para el nivel |
| `lib/poker/player-type.ts` | "Qué jugador sos": tipo y error más repetido a partir de las manos de la Mesa de práctica, y qué ejercicios proponer (la elección es nuestra). Referencia medida en `player-type-data.ts` con `scripts/lab/player-type.ts`; tests en `tests/player-type.test.ts` |
| `lib/poker/review.ts` | Repaso de la mano de la Mesa de práctica: cada vez que te apostaron, pot odds contra tu chance (con lo que sabías, como lee un bot Difícil, y contra las cartas reales si se vieron); tests en `tests/review.test.ts` |
| `components/training/bot-table.tsx` | Pantalla de "Mesa de práctica": armado corto por modo (La Cajita con luz, o Torneo) y el resto en "Más opciones", Nano desde el nivel 9, la mesa con `RingTable` y tus botones; la mesa de cada modo (y lo que Nano aprendió de vos) se guarda en localStorage |
| `lib/poker/par-full.ts`, `lib/poker/par-full-bot.ts` y `components/training/par-full-hand.tsx` | Par o Full, un juego más de la Mesa de La Cajita (en la rotación o solo): aperturas a par y a full, cambio de hasta 2 cartas y volver a repartir, sobre las apuestas de `table.ts`; reglas del grupo y mediciones en `docs/plan-jugar-contra-bots.md`; tests en `tests/par-full.test.ts` |
| `lib/poker/ev.ts` | Ejercicios de valor esperado (¿Apostar o pasar?, Defender contra bluffs con chances, ¿All-in o fold?, ¿Qué le queda?) |
| `lib/poker/tourney.ts` | Posiciones en torneo: tablas de PokerStrategy para ir all-in y para subir, según lugar y ciegas (datos en `tourney-data.ts`, leídos del color de cada casilla de la fuente; no editar a mano). Tests en `tests/tourney.test.ts` |
| `lib/poker/icm.ts` + `lib/poker/bubble.ts` | "La burbuja": cuánto valen las fichas en premios (ICM) y si conviene pagar un all-in en la burbuja. Las chances contra cada rango están en `bubble-data.ts`, generado con `npx tsx scripts/gen-bubble-equity.ts` (no editar a mano; repetirlo si cambian las tablas de all-in). Tests en `tests/bubble.test.ts` |
| `lib/poker/call-shove.ts` | "¿Pagás el all-in?": la cuenta de PokerStrategy (fichas + premios + los que faltan hablar) en cuatro momentos de un torneo de 180. Tests en `tests/bubble.test.ts` |
| `lib/poker/payouts.ts` | Las tablas de premios (PokerStrategy), para La sequía, La burbuja y las mesas de torneo |
| `lib/poker/bankroll.ts` + `components/training/bank-simulator.tsx` | "La sequía" (solo Torneo): simula cientos de torneos y muestra cuánto baja la banca. Premios de PokerStrategy; no es un ejercicio y no guarda nada. Tests en `tests/bankroll.test.ts` |
| `components/training/poker-lessons.tsx` | Lecciones de Aprender en tres partes: Lo básico, La Cajita (con luz) y Torneo (con ciegas). Cada una con su `id` fijo |
| `lib/poker/preflop.ts` | Rangos de apertura con ciegas (PokerStrategy) |
| `lib/poker/preflop-vs.ts` + `preflop-vs-data.ts` | Pagar / resubir cuando te suben (PokerStrategy) |
| `lib/poker/preflop-beta.ts` + `preflop-beta-data.ts` | Apertura **Beta** para los juegos sin fuente |
| `lib/poker/difficulty.ts` | Dificultad según el nivel (Fácil 1–3, Media 4–6, Difícil 7+) |
| `lib/poker/drill-ids.ts` | La lista de ejercicios (la única) |
| `lib/poker/training.ts` | Nombres, consejos, Desafío del día, niveles, puntos débiles |
| `components/training/` | Las pantallas de cada ejercicio |
| `components/tabs/entrenar-tab.tsx` | El menú de ejercicios (grupos) y la pantalla de cada uno |
| `scripts/lab/` | Estudios: cuánto difieren los números entre juegos |
| `tests/poker.test.ts` | Tests del motor |

Todas las funciones del motor son puras y reciben el azar (`rng`) de afuera: con
la misma semilla dan siempre lo mismo. Así se testean y así todo el grupo recibe
el mismo Desafío.

## Los ejercicios y de dónde salen sus números

Nivel de confianza (el mismo del [playbook](playbook-daily-dose-gto.md)):

- **Exacto**: cuenta o fórmula sin error.
- **Simulado**: miles de manos al azar; error de 1 a 2 puntos.
- **Fuente**: copiado de una fuente publicada; los tests verifican que coincida.
- **Beta**: inferido por nosotros, con la etiqueta Beta en la app.

| Ejercicio (id) | Grupo | Juegos | Números | Desafío |
|---|---|---|---|---|
| ¿Qué tenés? (`usable`) | Leer la mano | Todos | Exacto | Sí |
| ¿Quién gana? (`whoWins`) | Leer la mano | Todos | Exacto | Sí |
| ¿Cuál es mejor? (`compare`) | Leer la mano | Todos | Simulado | Sí |
| Con luz (`luz`) | Antes del flop (La Cajita) | Todos | Simulado (la cuenta de pagar es exacta). Sin apuesta, 5% de las veces | Sí |
| Posiciones (`preflop`, antes "Abrir (ciegas)") | Antes del flop (Torneo) | Hold'em Long: torneo con ante, all-in o fold con menos de 14 ciegas y subir o fold con 15 o más; el resto: Beta | Fuente / Beta | Hasta 12/12 |
| ¿Pagás el all-in? (`callShove`) | Torneo | Solo Hold'em Long | Fuente; tu chance: simulado | No |
| La burbuja (`bubble`) | Torneo | Solo Hold'em Long | Premios (ICM): exacto; tu chance: simulado; las manos del all-in: fuente | No |
| Te suben / Te resuben (`preflopVs`) | Antes del flop (escondido) | Solo Hold'em Long | Fuente | No |
| Outs (`outs`) | Pagar o no | Todos | Exacto | Sí |
| ¿Call o fold? (`potOdds`) | Pagar o no | Todos | Exacto | Sí |
| ¿All-in o fold? (`shove`) | Pagar o no (escondido) | Igual en todos | Exacto (contado en 10 all-ins) | No (Beta) |
| GTO river (`gto`) | Cuentas GTO (escondido) | Igual en todos | Exacto | Del 25/11 al 12/12 |
| ¿Apostar o pasar? (`betOrCheck`) | Cuentas GTO (escondido) | Igual en todos | Exacto (contado en 10 manos) | No (Beta) |
| Bluffs con chances (`semiBluff`) | Cuentas GTO (escondido) | Igual en todos | Exacto (de 100 manos, solo river) | No (Beta) |
| ¿Qué le queda? (`callDown`) | Cuentas GTO (escondido) | Igual en todos | De 100 manos, redondeando cada calle (±1) | No (Beta) |

**Escondidos** (13/12/2026, había demasiados): `HIDDEN_DRILLS` en
`lib/poker/drill-ids.ts`. No se borró nada: no aparecen en el menú (los grupos
que quedan vacíos tampoco), ni en "Lo que más fallás", ni en el Desafío desde
el 13/12 (`HIDDEN_OUT_OF_DAILY_FROM`; ese día ya había empezado, por eso `DAILY_REDRAWN`); el progreso guardado queda.
**Posiciones** (`preflop`) volvió al menú el 29/12/2026 con las siglas de la mesa de torneo; no al Desafío, que
mezcla juegos, y en Entrenar ahora sale solo en Hold'em Long (el único con fuente). Para volver a
mostrar uno: sacarlo de `HIDDEN_DRILLS` y, si tiene que volver al Desafío,
hacerlo desde una fecha nueva (como `GTO_IN_DAILY_FROM`).

**La Cajita o Torneo** (30/12/2026, `lib/poker/modes.ts`, tests en
`tests/modes.test.ts`): el selector de arriba de todo decide juegos, ejercicios,
mesa y lecciones, y queda guardado en el celular. La Cajita: con luz, los tres
juegos; Torneo: con ciegas, Hold'em y Omaha (los dos en Long y Short). El menú
sale de `MODES[modo].drills`: un ejercicio nuevo se suma ahí. En los ejercicios
los juegos vienen mezclados (cambian en cada pregunta, escritos en el paño) y el
botón "Mezclado" deja elegir uno solo; Posiciones es siempre Hold'em Long. El
Desafío, el nivel, el progreso y "Lo que más fallás" son comunes a los dos.

**Menú** (`components/tabs/entrenar-tab.tsx`): arriba, lo que más se ve: el
Desafío del día (tarjeta dorada) y, en "Jugar", la mesa del modo (tarjeta
grande; en Torneo, también Últimos 20); debajo, **Entrenar ahora** (`quickSession(modo)`: 10 preguntas al azar de los ejercicios y juegos del modo, sin repetir ejercicio dos veces seguidas, con tu dificultad). Cada tarjeta tiene una mini escena con cartas de verdad
(`components/training/drill-scenes.tsx`; al agregar un ejercicio, sumarle su
escena en `DrillScene`) y una estrella dorada cuando está **dominado**
(`isMastered`: 50 respuestas o más con 80% o más de aciertos).

Fuentes:

- **PokerStrategy.com**, "Open Raising Charts" y "Open Pushing Charts" (torneo con ante): Posiciones en Hold'em Long.
- **PokerStrategy.com**, lecciones de 6-max: rangos de apertura y de pagar o
  resubir. Los tests verifican cada rango contra la cantidad de combinaciones
  que publica la fuente. Para mesas de 4 y 5 jugadores la adaptación es nuestra
  (se sacan los primeros lugares) y la app lo dice.
- **¿Pagás el all-in?** (31/12/2026, lección 22): el método y los números, de
  [Calling and Isolating All-Ins Charts](https://www.pokerstrategy.com/strategy/sit-and-go/preflop-strategy-calling-isolating-all-ins-charts/);
  los tests lo comparan con sus dos tablas (con cuántas manos va all-in cada lugar y con
  cuántas se paga). Ahí el torneo de 180 paga 27 puestos; la tabla de premios de las mesas,
  de otra lección de la misma fuente, paga 18. "Te suben chico" no tiene ejercicio: solo
  hay tablas sueltas; en la lección van las reglas publicadas (10% para pagar, 25% para resubir).
- **La burbuja** (31/12/2026, lección 21): el modelo y los premios, de
  [PokerStrategy](https://www.pokerstrategy.com/strategy/sit-and-go/chip-value-independent-icm-model/);
  la cuenta de pagar, de [GTO Wizard](https://blog.gtowizard.com/icm-basics/); torneos,
  ciegas y ventaja extra, de
  [Bubble Strategy (3)](https://www.pokerstrategy.com/strategy/sit-and-go/bubble-strategy-multitable-sngs-1/).
  Los tests verifican los ejemplos de los tres. Con qué manos va all-in el otro sale de las
  tablas de Posiciones, que no cuentan la burbuja (la app lo dice). Solo torneos en los que
  la burbuja se juega en una mesa (18, 27 y 45): con más mesas la cuenta no es exacta.
  Nuestro: las fichas de cada uno, al azar, y que siempre sos la ciega grande.
- **Banca** (lecciones "Cuidar la banca" y "Errores con la banca", y "La sequía", 31/12/2026): premios de
  PokerStars según [PokerStrategy](https://www.pokerstrategy.com/strategy/mtt/1820/);
  cuántas entradas tener, de PokerStrategy
  ([100](https://www.pokerstrategy.com/strategy/mtt/mtt-bankroll-management/),
  [150](https://www.pokerstrategy.com/strategy/mtt/tournament-career-poker-tips/)) y
  [Upswing](https://upswingpoker.com/poker-bankroll-management-strategy-2018/) (150 a 300).
  La idea, la comisión de 10%, la ganancia de 20%, las entradas según cuántos juegan,
  bajar con 75 y los errores (lección 20) salen del
  [video de Fabiano Ferreira](https://www.youtube.com/watch?v=iTBxDU72yXE), con nuestras
  palabras. Afuera quedó lo de cash: su escalera y el "tiro" de 5 entradas. En mesas de 9
  difieren: él dice 30 entradas y Upswing 60. Nuestro: que jugar mejor sube por igual la chance de cada puesto
  que cobra. El test lo compara con la
  [simulación que publica PokerStrategy](https://www.pokerstrategy.com/news/content/116522/).
- **"Daily Dose of GTO"** (GTO Wizard): ideas de los ejercicios de valor
  esperado. Solo usamos la matemática; los tests verifican los ejemplos del
  libro. Detalle en el [playbook](playbook-daily-dose-gto.md).
- **Beta**: equity de cada mano contra 2 manos al azar, generada con
  `npx tsx scripts/gen-preflop-beta.ts` (no editar los datos a mano).

Regla del proyecto: **no se inventan números**. Lo que se lleva de Hold'em a
otro juego tiene que tener el error medido (`scripts/lab/`) o la etiqueta Beta.

## El Desafío del día

- 10 preguntas iguales para todo el grupo: salen de una semilla armada con la
  fecha (`dailyChallenge` en `training.ts`).
- Sortea ejercicio, juego y mazo. Nunca usa la dificultad por nivel.
- **Los días pasados tienen que dar siempre las mismas preguntas** (se pueden
  volver a ver). Por eso cada ejercicio nuevo entra desde una fecha
  (`GTO_IN_DAILY_FROM`) y va **al
  final** de la lista de ejercicios. Usar una fecha que todavía no llegó (mañana
  o después), así nadie lo jugó con otras preguntas.
- Lo mismo si cambian los juegos (`MANHATTAN_LONG_FROM`, desde el 31/12/2026) o un generador: `LUZ_FREE_FROM` y, desde el 31/12/2026,
  `USABLE_PLACES_FROM` (en ¿Qué tenés? la correcta caía tercera más del 80% de
  las veces; ahora `makeUsable` sortea el lugar y `makeUsableBefore` queda para
  los días viejos).
- Los ejercicios en `BETA_DRILLS` (hoy los cuatro de valor esperado) no entran
  nunca; en el menú llevan la etiqueta Beta.

## Cómo agregar un ejercicio

TypeScript y los tests avisan si falta alguno de los pasos marcados con ✔︎.

1. **Generador**: una función `make…(variant, rng)` pura, en `lib/poker/` (en
   `drills.ts` si usa cartas, en `ev.ts` si es una cuenta). La plata siempre en
   múltiplos de $100.
2. **Lista**: agregar el id **al final** de `DRILL_IDS` en
   `lib/poker/drill-ids.ts`. Si vale igual en todos los juegos, sumarlo también
   a `GAME_FREE_DRILLS` (no muestra el selector de juego ni usa dificultad,
   salvo ¿All-in o fold? y ¿Apostar o pasar?, que sí la usan: ver `NO_DIFFICULTY`). La
   validación del servidor y la dificultad leen de acá.
3. **En `training.ts`**:
   - ✔︎ Nombre en `DRILL_NAMES` y consejo en `DRILL_TIPS`.
   - ✔︎ Generador en `MAKERS`.
   - Tipo en `DailyQuestion`.
   - Fecha de entrada al Desafío (constante `…_IN_DAILY_FROM` y filtro en
     `dailyDrills`), o sacarlo del Desafío como `preflopVs`.
   - Calle: en `FIXED_STREET` si es siempre la misma; si no, en `answerContext`.
4. **Pantalla**: el componente en `components/training/`, con `useDrill` y
   `DrillShell` (`drill-shell.tsx`).
5. **Menú**: la tarjeta en `GROUPS` y la línea que lo muestra, en
   `components/tabs/entrenar-tab.tsx`.
6. ✔︎ **Desafío**: el `case` en `Question` de `components/training/daily-challenge.tsx`.
7. **Tests** en `tests/poker.test.ts`:
   - Las opciones son distintas y la respuesta está entre ellas.
   - Si viene de una fuente, sus ejemplos dan.
   - El Desafío de los días anteriores no cambia.
8. Correr `npm test`, `npm run lint` y mirarlo en el celular.

## Laboratorio

`scripts/lab/` tiene estudios que se pueden repetir (semilla fija) para saber
cuánto se puede confiar en llevar un número de Hold'em a nuestros juegos.
Resultados y cómo leerlos en el [playbook](playbook-daily-dose-gto.md) (sección "Laboratorio").

| Script | Qué mide | Tipo |
|---|---|---|
| `holdem-transfer.ts` | Error de usar la equity de Hold'em en Omaha y Manhattan | Simulado |
| `flop-textures.ts` | Qué flops salen más en Long y en Short | Exacto |
| `blockers.ts` | Cuánto bloquea tener una carta clave, por juego | Exacto |
| `multiway.ts` | Qué manos ganan con 4 jugadores, por juego | Simulado |

Se corren con `npx tsx scripts/lab/<script>.ts`.
