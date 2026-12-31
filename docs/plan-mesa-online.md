# Plan: mesa online

> **Retomado el 17/12/2026.** Estuvo en pausa desde el 25/11/2026; mientras
> tanto se hicieron la Mesa de práctica contra bots y el PIN personal, que eran
> la base de esto. Ver "Estado" abajo.

Plan de la **etapa 1** de la mesa online: jugar entre el grupo, cada uno desde
su celular, en la misma mano y al mismo tiempo. Acordado el 25/11/2026 y
ajustado el 17/12/2026.

## Estado (17/12/2026)

**La etapa 1 está hecha** (falta probarla entre el grupo con la base de verdad):

| Paso | Estado |
|---|---|
| 0. PIN personal y roles | Hecho el 10/12/2026, distinto a lo que decía este plan: el admin genera el PIN en Usuarios (no hay código de un solo uso) y el admin es `ADMIN_PLAYER` (ver `CLAUDE.md`, "Auth") |
| 1. Motor de la mano | `lib/poker/table.ts` (el de la Mesa de práctica), más sentarse (`addSeat`) y levantarse o saltearse manos (`setAway`) entre manos |
| 2. Base de datos | `online_tables` (`scripts/21-online-tables.sql` y `migrate.mjs`) |
| 3. Acciones del servidor | `lib/online-actions.ts`; la lógica pura de la mesa compartida en `lib/poker/online.ts` |
| 4. Bots | Los de la Mesa de práctica (`lib/poker/bot.ts`), jugando en el servidor |
| 5. Pantalla | `components/online/online-table.tsx`: Partidas → Online (lista y "Crear mesa"), aviso arriba de Partida y la mesa a pantalla completa |
| 6. Cierre | Sin bots se anota como suelta con `createMatch` |

Cómo funciona por dentro: no hay un proceso que corra solo en el servidor. La
mesa avanza cada vez que alguien la consulta (cada celular pregunta cada 1,5
segundos): juegan los bots que les toca (uno cada 1,2 s), al que se le acabaron
los 45 segundos se lo hace pasar o irse, y 6 segundos después de terminar una
mano se reparte la siguiente. Se graba solo si nadie cambió la mesa en el medio
(`version`). Probado con tests (`tests/online.test.ts`,
`tests/online-actions.test.ts`) y en el navegador con dos jugadores contra un
Postgres local.

Decisiones chicas tomadas al hacerlo (se pueden cambiar):

- **Al que no contesta a tiempo**, además de pasar o irse, se lo deja
  "salteándose" (como si hubiera tocado "Me salteo") hasta que toque "Vuelvo":
  así, si se le cortó la señal, la mesa no espera 45 segundos en cada mano.
- **Una mesa con solo bots no reparte**: hace falta al menos una persona que no
  se esté salteando.
- **Al cerrar**, los que estaban por sentarse y no llegaron a jugar no se
  anotan. Se anota con la fecha del celular de quien la cerró.
- El aviso y el puntito verde de "Online" se actualizan al abrir Partidas o al
  volver a la app (no cada tanto, para no despertar la base).

Agregado el 17/12/2026, a pedido:

- **Quién reparte:** el primero se sortea y después rota mano a mano.
- **Juego y mazo, cada uno fijo o cambiando:** al crear la mesa se elige el
  juego (Hold'em, Omaha, Manhattan o los tres) y el mazo (Long, Short o los
  dos). Si queda más de una combinación, se elige cómo cambia: **se rota** (una
  vuelta de la mesa con cada combinación; con los dos mazos, primero las Long y
  después las Short; Manhattan va solo en Long desde el 31/12/2026) o **elige el que reparte** antes de cada mano, entre esas
  combinaciones. Tiene 20 segundos (`CHOOSE_MS`); si no elige, se repite la
  anterior. Un bot que reparte elige al azar.
- **Etiqueta "Online"** en la lista de Sueltas para las que salieron de la mesa
  online (`online_tables.match_id`).
- **Mesas abandonadas:** cada persona puede tener una sola mesa abierta (si
  toca "Crear mesa" teniendo una, vuelve a esa), y una mesa sin ningún cambio
  en 12 horas se cierra sola la próxima vez que alguien mira la lista (si no
  hubo bots se anota como suelta, con la fecha del último movimiento).

**Pendiente:**

- Ver en el panel de Neon cuántas horas de base usa la app antes de jugar
  seguido (ver Riesgos).

## Decisiones

### Dónde está

- Pestaña nueva **Partidas → Online**, al lado de Partida y Sueltas (desde el 17/12/2026 el historial del torneo está adentro de Partida, abajo).
  La ven todos (admin, jugadores e invitados).
- Cuando hay una mesa abierta: un puntito verde en la pestaña "Online" y un aviso
  arriba de "Partida" ("Hay una mesa online abierta (3/8) · Sentarme").

### Quién juega

- **Cualquiera puede crear una mesa y jugar**, invitados incluidos.
- **Hasta 8 lugares**, contando los bots (menos si el juego no da: 7 en
  Omaha Short).
- **Se entra y se sale entre manos** (17/12/2026): la mesa arranca con 2 o más
  y cualquiera se sienta o se levanta entre una mano y otra, como en la mesa
  real. El que se levanta conserva sus fichas; si vuelve, sigue con ellas.
- **La arranca el que la creó** (18/12/2026): con 2 o más sentados (bots
  incluidos) le aparece "Arrancar" y la primera mano se reparte recién cuando
  lo toca. Antes arrancaba sola, y al agregar un bot estando solo ya repartía
  sin preguntar. Las mesas creadas antes de este cambio siguen arrancando solas.
- **Botón "Me salteo"** (17/12/2026): un interruptor que dejás prendido;
  mientras está prendido no entrás a las manos que vienen (no ponés luz ni
  ciegas). Por defecto entrás a todas. No hay espera antes de cada mano.
- Cada uno se sienta como sí mismo gracias a su **PIN personal**.
  Así nadie puede sentarse como otro y ver sus cartas.
- Puede sentarse cualquier jugador, esté o no en la lista del torneo (como en
  una suelta).

### PIN personal y roles

**Ya está hecho** (10/12/2026): cada uno entra con su PIN y la app sabe quién
es, así que en la mesa se sienta como él sin pedir nada más. Roles: admin,
jugador de torneo e invitado (ver `CLAUDE.md`, "Auth"). Como la mesa online
termina en una suelta, **los tres pueden crear mesas y jugar**.

### Reglas de juego

- **Luz o ciegas, se elige al crear la mesa** (17/12/2026; antes era solo
  luz). Por defecto luz, que arranca en $100. Son las mismas reglas de la casa
  de la Mesa de práctica (`lib/poker/table.ts`): con luz habla primero la mano
  y en las calles siguientes el último que apostó; si nadie apostó, se puede
  pasar.
- **Sin límite.** La subida mínima es igual a la última subida.
- **All-in con pozos laterales.**
- **Juegos:** Hold'em, Omaha, Manhattan y Short deck, con las reglas de la casa
  que ya están en el evaluador de Entrenar (`lib/poker/evaluator.ts`).
  Manhattan se juega como Omaha (flop, turn y river), con 5 cartas propias de
  las que se usan 2 o 3.
- **Quién reparte:** el primero se sortea; después rota mano a mano.
- **Quién elige el juego:** al crear la mesa se elige uno de tres modos:
  - **fijo** toda la noche, con juego y mazo elegidos al crearla;
  - **se rota**, una ronda de cada juego;
  - **elige el que reparte** en cada mano.
- **Tiempo para hablar:** 45 segundos. Si no contestás, pasás si se puede y,
  si no, te retirás. El reloj lo lleva el servidor, para que no dependa del
  celular del que tarda.

### Cajitas

- **El valor de la cajita se elige al crear la mesa** y arranca en $2.000.
- Cada cajita suma su valor en fichas.
- Se puede **pedir otra cuando te queda una cuarta parte de la cajita o menos**
  (con cajitas de $2.000, $500). Entra antes de la mano siguiente.

### Resultados

- **Sin bots:** al cerrar la mesa se anota sola como **suelta**, con las
  cajitas pedidas y las fichas finales de cada uno. Igual que las sueltas,
  **queda fuera del torneo**: sin torneo, 0 puntos y fuera del ranking, de las
  estadísticas y del histórico. Se puede jugar aunque no haya un torneo abierto.
- En la lista de Sueltas lleva una etiqueta **"Online"**.
- **Con bots, la partida no se anota.** Se descartó repartir lo que gana o
  pierde un bot porque se presta a discusiones.

### Bots

- Sirven para completar la mesa cuando son pocos.
- **Los agrega y los saca el que creó la mesa** (17/12/2026), al crearla y
  entre manos, y elige el nivel: Fácil, Media o Difícil. **Nano no entra
  online** (es el final boss de la Mesa de práctica y aprende de un solo
  jugador).
- Son los mismos bots de la Mesa de práctica (`lib/poker/bot.ts`), que juegan
  en el servidor cuando les toca.

## Cómo se construye

En este orden. Cada paso se puede probar por separado antes de seguir.

0. ~~PIN personal y rol jugador~~ **hecho** (10/12/2026).
1. ~~Motor de la mano~~ **hecho**; sentarse y levantarse entre manos, el
   17/12/2026.
2. **Base de datos** (`scripts/21-online-tables.sql` y `scripts/migrate.mjs`):
   tabla `online_tables` con el estado de la mesa en JSONB (el mazo y las
   cartas de los demás nunca salen del servidor), quién la creó, si está
   abierta y un número de versión.
3. **Acciones del servidor** (`lib/online-table.ts`, nuevo): crear mesa,
   sentarse con PIN, actuar, pedir cajita, cerrar y "ver la mesa".
   - "Ver la mesa" le devuelve a cada uno **solo sus cartas**. Las de los demás
     aparecen recién si se muestran al final.
   - Las cartas se mezclan con azar seguro del servidor (`crypto`), no con el
     azar de Entrenar.
   - Cada acción manda la versión de la mesa: si no coincide, se rechaza (un
     doble toque no cuenta dos veces).
   - Cada acción decide qué rol puede llamarla, como pide `CLAUDE.md`.
4. ~~Bots~~ **hechos**; falta que jueguen en el servidor cuando les toca.
5. **Pantalla** (`components/online/`, nuevo): la mesa ovalada reutilizando
   `RingTable` y `PlayingCard` de Entrenar; pozo, fichas, quién habla, el reloj
   y los botones. El celular pregunta por cambios cada 1,5 segundos.
6. **Cierre y registro:** sin bots, crea la suelta con lo mismo que usa hoy
   "Registrar partida" (`registerActiveMatch`).

## Riesgos

- **Adivinar un PIN:** con 6 dígitos son un millón de combinaciones. El login
  ya tarda medio segundo por intento y, desde el 17/12/2026, con 10 PIN
  equivocados en 15 minutos desde la misma conexión, esa conexión queda
  bloqueada 15 minutos (`login_attempts`).
- **Costo de la base (Neon, plan gratis):** mientras se juega, la base no se
  duerme. Una noche de 4 horas gasta unas 4 de las ~100 horas de cómputo
  gratis por mes. Antes de abrirla al grupo hay que ver en el panel de Neon cuánto usa la app
  hoy (desde acá no se puede ver).
- **Demora:** preguntando cada 1,5 segundos, entre que alguien juega y los
  demás lo ven puede pasar hasta eso. Para poker alcanza. Si molesta, más
  adelante se puede pasar a WebSockets: Vercel los soporta desde 2026, pero la
  conexión se corta a los ~5 minutos y no está claro si ya salió de beta.
- **Desconexiones:** si a alguien se le corta, la mesa sigue y el reloj lo hace
  pasar o retirarse. Al volver a abrir la app retoma su asiento.

## Fuera de la etapa 1

- Modo **por turnos**, sin apuro, con aviso al celular cuando te toca. Usa el
  mismo motor; en iPhone las notificaciones andan en la app instalada desde
  iOS 16.4.
- Chat o reacciones.
- Estadísticas de las mesas online.
