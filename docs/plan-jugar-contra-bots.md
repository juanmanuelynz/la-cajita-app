# Plan: jugar contra bots

Jugar manos completas solo, contra bots, desde **Entrenar**. Acordado el
25/11/2026. **Todavía no hay código:** esto es lo que se va a construir.

Reemplaza como próximo paso a la mesa online entre el grupo
([plan-mesa-online.md](plan-mesa-online.md)), que queda **en pausa**: lo más
probable es jugar entre nosotros muy de vez en cuando, y para eso alcanza con
una app gratis de fichas de juguete (por ejemplo PokerNow, aunque no tiene
Manhattan y no confirmamos que tenga Short deck). Si el juego online prospera,
se retoma ese plan; el motor de la mano y los bots de acá se reutilizan tal cual.

## Por qué así

- **Corre todo en el celular, como Entrenar.** Sin servidor de mesa, sin PIN
  personal, sin roles, sin actualización en vivo y sin gastar horas de la base.
- **Se apoya en lo que ya hay:** el evaluador (`lib/poker/evaluator.ts`), la
  equity (`lib/poker/equity.ts`), los rangos de PokerStrategy
  (`lib/poker/preflop.ts`, `preflop-vs.ts`) y el diseño de mesa y cartas de
  Entrenar (`RingTable`, `PlayingCard`).
- **Lo que no tiene ninguna otra app:** Manhattan y Short deck con las reglas
  de la casa.

## Decisiones

### Dónde está

- En **Entrenar → Ejercicios**, una entrada nueva **"Mesa de práctica"** (se llamó "Jugar contra bots" hasta el 26/11/2026) arriba
  de todo el menú. Se abre en su propia pantalla con "Volver", y el "atrás" del
  celular la cierra (`useBackToClose`), igual que los ejercicios.

### Armar la mesa

- **Juego y mazo:** Hold'em u Omaha en Long o Short, y Manhattan en Long (en
  Short se sacó el 31/12/2026, a pedido). Dos modos:
  **fijo** (el mismo juego toda la sesión) o **se rota** (una ronda de cada
  juego).
- **Cuántos bots:** de 1 a 7 (mesa de hasta 8), según lo que entra en el mazo
  (cartas propias de todos + 5 de la mesa, sin quemar):

  | Mazo | Juego | Máximo |
  |---|---|---|
  | Long (52) | todos | 8 |
  | Short (36) | Hold'em | 8 |
  | Short (36) | Omaha | 7 |

  Al armar la mesa no deja poner más bots de los que entran; en modo "se rota"
  manda el juego más justo de la rotación. Se queman cartas solo cuando
  alcanzan (con los juegos de hoy, siempre).
- **Valor de la cajita** (arranca en $2.000).
- **Con luz o con ciegas:** con luz (arranca en $100), como en La Cajita; con
  ciegas (arrancan en $100 la chica y $200 la grande), sin luz. Todo en
  múltiplos de $100.

### Modo torneo (18/12/2026)

Pedido de Lomba: practicar una mesa final de torneo online (vos contra hasta 7
bots) con ciegas que suben, para entrenar cada cuánto entrar y cómo apostar
cuando las ciegas te comen.

- **"Tipo de mesa": Mesa de la casa / Torneo.** El torneo es siempre con
  ciegas y ante, sin recompra: el que se queda sin fichas queda afuera con su
  puesto (si caen dos en la misma mano, queda mejor el que tenía más). Termina
  para vos cuando quedás afuera o ganás; el resumen muestra los puestos.
- **Estructura copiada, no inventada:** GGPoker "PLO Bounty Hyper $10.80",
  sacada del lobby (pestaña Estructura) por Lomba el 18/12/2026: 28 niveles,
  10.000 fichas (100 BB), niveles de 3 minutos (`GG_PLO_HYPER` en
  `lib/poker/tournament.ts`). Allá es Omaha pot-limit; acá se juega sin
  límite, como en la casa, y la app lo dice. Segunda estructura: GGPoker
  "PLO-5 Speed Racer Bounty $5.40" (también del lobby, por Lomba): 10.000
  fichas (10 BB), nivel 1 de 20 minutos y después de 2; solo se vieron los
  niveles 1 a 7, así que después del 7 no sube más (`GG_SPEED_RACER`). Del
  Hyper también se vieron los niveles 58 a 64, pero faltan del 29 al 57: no
  se agregan hasta tenerlos (no se rellena el hueco).
- **Suben por manos o por minutos** (se elige al armar): cada X manos (6 por
  defecto, nuestro) o cada X minutos (3 por defecto, el del original). Por
  minutos el reloj corre aunque pienses o salgas de la app. El nivel cambia
  entre manos; después del 28 se queda en el 28.
- **Fichas al arrancar:** por defecto 10.000 para todos, el stack inicial de
  los torneos copiados (pedido del 18/12/2026), y nivel inicial 1. Los
  escenarios nuestros (Parejos, Un bot grande, Vos corto, Vos grande) reparten
  alrededor de un promedio en fichas (10.000 por defecto) y cada asiento se
  puede cambiar; al lado se ve cuántas BB son en el nivel elegido.
- **Fichas y BB:** cada stack se ve en fichas y en ciegas grandes; los montos
  van sin "$" (`config.unit = "fichas"`).
- Ciegas y ante van de a 1 ficha (`chip: 1`), pero las apuestas que proponen
  los bots y los botones rápidos se redondean a la ciega chica (`betStep`).
- **Tarjetas de tiempo** de GGPoker (5 al arrancar, +1 en el nivel 21; Lomba
  cree que de 10 o 15 s): no están, porque la Mesa de práctica no tiene reloj
  por jugada.
- **Los bots juegan según las ciegas que quedan** (desde el 30/12/2026; todos
  menos Fácil, Hold'em Long, de 2 a 8 jugadores): si nadie entró, con menos de
  14 ciegas en juego van all-in o fold y con más suben al doble de la ciega o
  fold, con las mismas tablas de PokerStrategy que Posiciones
  (`tourneyDecision` en `bot.ts`). A quien abre lo leen con esas tablas
  (`keepFor`), así que pagan más un all-in de 5 ciegas que uno de 13; el Repaso
  de la mano también. Nuestro, sin fuente: resubir poniendo un tercio o más de
  lo que tienen es all-in. No cuentan premios ni burbuja (ICM). En Omaha y
  Short siguen con su cuenta de siempre.

  Medido con `scripts/lab/tourney-bots.ts` contra los bots de antes (Difícil,
  solo fichas, ciegas cada 100 manos): con 5 ciegas +9,4 ± 3,7; con 8, entre
  +1,3 y +3,6 en cuatro corridas de 6 (± 5) y +4,8 ± 4,6 de 8 jugadores; de 11 a
  50, parejo dentro del error, salvo 16 ciegas de 6 jugadores, que dio
  negativo en las cuatro corridas (−1,0 a −4,7, ± 5,5; de 8 jugadores, +5,4 ± 5,8).
  O sea: el cambio es sobre todo para que jueguen como enseña Posiciones, y
  los hace más fuertes con muy pocas ciegas.

#### Últimos 20 (29/12/2026)

Pedido en la noche de poker del 28/12: entrar a un torneo avanzado eligiendo
cuántos quedan, la velocidad y las fichas del promedio, del primero, del último
y las tuyas. Está en Entrenar → Torneo → Últimos 20
 (`lib/poker/field.ts`, tests en `tests/field.test.ts`).

- **Las otras mesas se juegan de verdad**, con el mismo motor y los mismos bots:
  una mano por cada mano tuya. Nada de "cae uno cada tantas manos" inventado.
  Sus bots simulan menos (`OTHER_TRIALS`) para no trabar el celular.
- **Fichas:** promedio, primero, último y vos dan exacto; el resto va
  escalonado entre el último y el primero (el escalonado es nuestro). Los
  números que vienen puestos también son nuestros, para editar: 20 BB de
  promedio en el Hyper (nivel 21) y 10 BB en el Speed Racer (nivel 7).
- **Mesas** de 6 (por defecto: entra entera en el celular y los rangos de
  PokerStrategy valen de 4 a 6) u 8. Se emparejan entre manos, nunca con más de
  uno de diferencia, y se desarma una cuando entran en menos.
- **Simplificaciones:** a vos no te cambian de mesa; todas las mesas juegan a la
  par; a quién mueven y a qué silla va es al azar.
- **Posiciones** (pedido el 29/12, en todo el modo torneo): cada lugar lleva su
  sigla (UTG, UTG+1, LJ, HJ, CO, BTN, SB, BB; nombres de Upswing Poker) y abajo
  de la mesa se ve la tuya y qué es cada una. En la mesa de la casa no van: ahí
  las habíamos sacado y no se usan (`lib/poker/positions.ts`).
- **Premios** (31/12/2026, también en la mesa final): las tablas de PokerStars que
  publica PokerStrategy (`lib/poker/payouts.ts`), no las del torneo de GGPoker. Va la
  más grande en la que todavía falta que se vaya alguien para cobrar (con 20, la de 180:
  cobran 18). El "Repaso de la mano" juzga contando los premios (ICM exacto, con las
  fichas de todas las mesas: `icmOne`). Los bots siguen contando solo fichas.
- **Arreglado el 31/12/2026:** el repaso sumaba al pozo las fichas que le sobraban al
  rival. Con 1.000 contra un all-in de 10.000 decía que alcanzaba con 8% y hace falta 45%.
  Los bots hacían la misma cuenta y con pocas fichas pagaban de más: arreglado el mismo
  día (`winnablePot`). Medido contra la versión anterior con fichas desparejas
  (`scripts/lab/bot-version.ts`), lo que gana de más cada 100 manos: en torneo, Fácil
  +2,2 ± 0,8 ciegas, Media 0,0 ± 2,0 y Difícil +1,3 ± 2,0 (14.000 repartos); con luz, Fácil
  +7,5 ± 1,8 luces, Media +1,9 ± 1,2 y Difícil +0,5 ± 2,5 (9.000). Cambia como mucho 3 de
  cada 100 manos, mucho menos que la distancia entre niveles, que no se volvió a medir.

#### Pendiente del modo torneo (al 19/12/2026)

Publicado en main el 18/12/2026. Le pedimos a Lomba (lo manda en capturas del
lobby de GGPoker, pestaña Estructura):

1. **Speed Racer después del nivel 7.** Hoy las ciegas se quedan en
   2.500/5.000 (ante 750). Agregarlos a `GG_SPEED_RACER.levels` tal cual.
2. **Hyper, niveles 29 al 57.** Tenemos 1 a 28 en `GG_PLO_HYPER` y, aparte,
   del 58 al 64 (abajo). No agregar el 58–64 hasta tener el 29–57: no se
   rellena el hueco.
3. **Tarjetas de tiempo:** cuántos segundos da cada una y cuánto tiempo hay
   para actuar antes de que empiecen a gastarse (Lomba: "15 o 10 s", sin
   confirmar; sin tarjetas, pasa o se va solo). Solo haría falta si sumamos un
   reloj por jugada (por ejemplo, en el modo por minutos).

Ya visto del Hyper, para cuando llegue lo que falta (ciegas · ante, 3 minutos
cada nivel; el 61 suma +1 tarjeta de tiempo):
58 2.000.000/4.000.000 · 500.000 — 59 2.500.000/5.000.000 · 600.000 —
60 3.000.000/6.000.000 · 750.000 — 61 4.000.000/8.000.000 · 1.000.000 —
62 5.000.000/10.000.000 · 1.250.000 — 63 6.000.000/12.000.000 · 1.500.000 —
64 8.000.000/16.000.000 · 2.000.000.

### Reglas

Las mismas que la mesa online:

- **Con luz** (reglas de la casa, confirmadas por el grupo el 28/11/2026): antes
  de repartir cada uno elige si entra; los que entran ponen la luz (igual para
  todos toda la noche) y solo ellos reciben cartas. En la mesa, botón «No
  entro» entre manos; los bots entran siempre. Sin ciegas; la apuesta mínima es
  la luz. Habla primero la mano (el primero a la izquierda del que reparte);
  desde el flop, el último que apostó o subió habla primero hasta que otro
  apueste o suba (si se fue o está all-in, el siguiente a su izquierda). Si
  nadie apostó, se puede pasar, también antes del flop.
- **Con ciegas:** la chica la pone el de la izquierda del que reparte y la
  grande el siguiente. Antes del flop habla primero el de la izquierda de la
  grande y la grande última (si nadie subió, puede pasar o subir). Después del
  flop, como con luz. Mano a mano, el que reparte pone la chica.
- **Sin límite.** La subida mínima es igual a la última subida.
- **All-in con pozos laterales.**
- **Juegos** con las reglas de la casa del evaluador. Manhattan se juega como
  Omaha (flop, turn y river), con 5 cartas propias de las que se usan 2 o 3.
- **Cajitas:** cada una suma su valor en fichas. Se puede pedir otra **entre
  manos** cuando te queda **una cuarta parte de la cajita o menos**; entra antes
  de la mano siguiente.
- **Quemar:** una carta antes del flop, del turn y del river, solo cuando
  alcanzan las cartas para los que juegan la mano. Los bots piden solos cuando se quedan sin fichas.
- **Sin reloj:** jugás a tu ritmo.

### Plata y progreso

- **Es de práctica:** no se anota como partida (ni suelta, ni ranking). Desde
  el 29/12/2026 se guarda cómo jugaste cada mano, sin cartas, para "Qué
  jugador sos" (ver abajo).
- La sesión se guarda en el celular (localStorage): si cerrás la app, al volver
  seguís en la misma mano.
- Al terminar, un resumen: manos jugadas, cajitas pedidas y cómo terminaste.

### Bots

- **Deciden igual en todos los juegos y calles, como "Con luz":** simulan su
  equity contra los que siguen en la mano (con cartas al azar: no ven las de
  nadie) y la comparan con lo que tienen que pagar (pot odds). Apuestan cuando
  están bastante por encima de lo que les toca, pagan si les alcanza y se
  retiran si no. Nunca se retiran si pueden pasar gratis.
- **Excepción: con ciegas, en Hold'em Long y de 4 a 6 jugadores**, antes del
  flop siguen los rangos de PokerStrategy que ya usa Entrenar: abrir si nadie
  entró, y con 6, pagar o resubir contra una subida y contestar a una resubida.
  Con 4 o 5 se sacan las primeras posiciones, como en Entrenar (adaptación
  nuestra). Los tamaños para resubir (3× la subida, 2,5× la resubida) son
  nuestros. Con luz los rangos no se usan: son para mesas con ciegas.
- Todo lo demás es lógica nuestra, sin fuente, medida con simulaciones (ver
  "Cuánto le gana cada nivel al otro"). Cada decisión dice de dónde sale
  (`source`). Hasta el 26/11/2026 los bots llevaban la etiqueta **Beta**; se
  sacó a pedido, con los niveles ya medidos.
- **Leen lo que apostás** (26/11/2026): quien apuesta o sube no tiene una mano
  cualquiera. Para cada rival, el bot achica sus manos posibles según lo que
  hizo en la mano (`keepFor`: subir antes del flop deja el 35% de arriba,
  pagar el 70%; después del flop apostar deja el 45% y pagar el 70%; lo de
  calles anteriores pesa a medias) y en la simulación le reparte solo manos de
  esa parte. "La parte de arriba" se mide antes del flop en Hold'em con la
  equity de cada mano contra 2 al azar (las mismas tablas del "¿Abrís?" Beta)
  y después del flop con la mano hecha que arma con la mesa. Una parte de las
  veces (`bluffMix`) igual le da una mano cualquiera, para contar bluffs y
  proyectos. En Omaha y Manhattan, antes del flop, no se achica (no hay tabla).
  Los factores son nuestros, sin fuente.
- **Piden otra cajita solo cuando se quedan sin fichas.**

### Niveles

Los rivales se eligen al armar la mesa: por defecto, **según tu nivel de
Entrenar** (la misma dificultad de los ejercicios: Fácil 1–3, Media 4–6,
Difícil 7 o más), y se puede cambiar. Cada nivel tiene sus apodos (personajes,
no gente del grupo); el nivel va en el id del asiento, así la mesa guardada
sabe cómo juega cada uno.

| Nivel | Cómo juega | La lección | Apodos |
|---|---|---|---|
| **Fácil** | Paga casi todo (hasta 8 puntos menos de lo que necesita), casi no bluffea (3%), no lee rangos ni sigue los de PokerStrategy, y se le lee el tamaño: chico con manos medias, grande con monstruos | Apostale tus buenas manos y no lo bluffees | El Turista, Doña Rosa, El Optimista, Pagador Serial, El Curioso, Tío Pocho, La Esperanza |
| **Media** | El bot de siempre, pero lee a medias lo que le apuestan; el tamaño sigue a la mano | — | El Contador, La Profe, El Ingeniero, Rulo, La Paciente, El Gringo, Toto |
| **Difícil** | Lee rangos completos, apuesta con proyectos en el flop y el turn, bluffea más con posición y apuesta lo mismo con valor y con bluff | No le podés leer la mano por el tamaño | La Calculadora, El Mudo, La Víbora, El Frío, Mister GTO, La Esfinge, El Relojero |
| **Nano** (final boss) | Difícil, y además **te estudia** en la mesa: si te vas mucho cuando te apuestan (más del 55%), te bluffea más seguido y más barato; si casi nunca te vas (menos del 30%), no te bluffea y te apuesta más fino y más grande con lo bueno; si te vio bluffear al mostrar en el river, te cree menos | Que no te lean: variá | Nano |

- **Nano se desbloquea en el nivel 9 (Leyenda):** al armar la mesa aparece
  "Desafiar a Nano" y se sienta con los demás bots. Antes no se muestra nada
  (es una sorpresa). Desde el 31/12/2026, al llegar a 9 sale un aviso que no dice
  quién es; con "Acepto el desafío" viene su intro y se sienta directo (`nano-unlock.tsx`): una vez por
  persona en cada celular, también para el que ya era 9. En un ejercicio espera a que se
  vea la respuesta; en el Desafío o en una mesa, a que termines. Al
  terminar la mesa se dice si le ganaste.
- Lo que Nano aprende de vos (`PlayerReads`) es solo lo que vería un jugador:
  lo que hiciste y las cartas que mostraste. Necesita 6 veces que te hayan
  apostado (y 3 apuestas tuyas en el river que se vieron) antes de sacar
  conclusiones. Se guarda con la mesa y se borra al armar otra.
- En "Ver cómo pensaron los bots", Nano dice cuándo te explotó ("te vio irte
  el 70% de las veces que te apostaron").
- **Para no ser previsibles:** bluffean a veces (solo contra 1 o 2), juegan
  lento una mano muy buena y el tamaño de la apuesta varía. Las frecuencias de
  cada nivel están en `BOT_PROFILES`.
- **Re-suben de bluff** (17/12/2026, pedido del grupo): cuando les apuestan
  después del flop, contra 1 o 2 y solo contra una apuesta sola (no entran en
  una guerra de subidas), a veces suben con una mano floja o con un proyecto en
  vez de irse o pagar: Fácil nunca, Media 4%, Difícil y Nano 6% (Difícil más
  con posición, Nano más contra quien se va mucho). No arriesgan más de la
  mitad de sus fichas y suben del mismo tamaño que con valor.
  Medido en mesas solo de bots (`scripts/lab`, 800 manos): de las subidas
  después del flop, entre 6% y 17% son de bluff.
- **Bluff en el river** (17/12/2026): medido en 800 manos de 6 bots, solo 3% a
  5% de sus apuestas en el river eran bluff, contra 25% a 33% que da la teoría
  de un solo river (`lib/poker/gto.ts`, B/(P+2B), con apuestas de medio pozo a
  pozo): una apuesta suya en el river casi siempre era una mano buena. Se
  subió **solo en Difícil y Nano** (`riverBluff`: de 12% a 75% de las veces
  que pueden bluffear ahí; Fácil y Media quedan igual, que no bluffeen es la
  lección de Fácil). Ahora ~14% de sus apuestas en el river son bluff. Más no
  se puede sin bluffear con manos que ganan solas al mostrar: aun bluffeando
  siempre que pueden, llegan a ~16% (tienen que tener una mano floja, que les
  hayan pasado y quedar contra 1 o 2). Medido con el laboratorio (4 semillas,
  1.500 manos): Difícil vs Media pasó de +27 a **+46** (3 de 4), y contra
  pagador / maníaco / miedoso queda +575 / +634 / +108; Nano vs Difícil +5 (2
  de 4) y Nano vs Media +14 (2 de 4, mucho ruido entre semillas).

### Cuánto le gana cada nivel al otro (medido)

`npx tsx scripts/lab/bot-levels.ts 1500 80 <semilla>` (unos 7 minutos por
semilla). Mesas de 6 solo de bots, 3 de cada tipo en asientos alternados, con
luz, 1.500 manos; se mide cuánto gana cada tipo en **luces cada 100 manos**.
Promedio de 4 semillas (1 a 4), Hold'em Long, 80 simulaciones por decisión.
Se volvió a medir el 17/12/2026 con la re-subida de bluff y casi no cambió:
Media vs Fácil +225 (4 de 4), Difícil vs Media +27 (3 de 4), Difícil vs Fácil
+259 (4 de 4), Nano vs Difícil −21 (1 de 4; una semilla da −83), Nano vs Media
+43 (4 de 4), y contra pagador / maníaco / miedoso Difícil +575 / +619 / +104
y Nano +763 / +665 / +110. La tabla de abajo es la medición anterior:

| Par | Gana el primero | Semillas a favor |
|---|---|---|
| Media nueva vs **el bot anterior** | +141 | 4 de 4 |
| Difícil vs el bot anterior | +143 | 4 de 4 |
| Fácil vs el bot anterior | −123 | 1 de 4 (es el más flojo, a propósito) |
| Media vs Fácil | +228 | 4 de 4 |
| Difícil vs Media | +32 | 3 de 4 (la otra, empate: −1,5) |
| Difícil vs Fácil | +264 | 4 de 4 |
| Nano vs Difícil | −6 | 2 de 4: contra quien no tiene tendencias marcadas juega igual que Difícil |
| Fácil vs azar / vs pagador | +368 / +572 | 4 de 4 |

Lo que agrega Nano se ve contra jugadores con tendencias (mismo método):

| Rival | Difícil | Nano |
|---|---|---|
| Pagador (paga todo) | +574 | **+758** (4 de 4 arriba) |
| Maníaco (apuesta el pozo con cualquier cosa) | +621 | +647 |
| Miedoso (se va el 70%) | +106 | +110 |

Omaha Long (1.000 manos) y Manhattan Short (800 manos, 60 simulaciones), 2
semillas: Media le gana a Fácil +180 y +243 (todas a favor); Difícil vs Media
da +36 en Omaha (2 de 2) y +12 en Manhattan (1 de 2: no alcanza para decir
que sea mejor ahí, y antes del flop en esos juegos no lee rangos).

"El bot anterior" es la versión del commit 9941a20, medida una vez con una
copia temporal (no quedó en el repo). Lo que se ajustó mirando estos números:
Difícil lee rangos completos (con lectura a medias perdía con Media: −31),
le da menos manos al azar a quien apuesta (12%) y sube con menos fuerza. Los
bots no se leen el tamaño entre ellos: lo de "apostar parejo" de Difícil no
se ve en estos números, es contra personas.

- **Son bots de práctica:** juegan razonable y cada nivel tiene sus agujeros a
  propósito. Un bot fuerte de verdad (que resuelva el juego) es otro proyecto.

### Para aprender (opcional, al final)

- **Repaso de la mano:** al terminar cada mano, ver en cada calle tu equity
  contra lo que pagaste, con el mismo lenguaje de "¿Call o fold?" (pot odds).

## Cómo se construye

En este orden. Cada paso se puede probar solo antes de seguir.

1. ✅ **Motor de la mano** (`lib/poker/table.ts`, con tests en
   `tests/table.test.ts`; hecho el 25/11/2026). Código puro:
   luz, orden de habla, el botón que rota, pasar, apostar, pagar, subir,
   retirarse, all-in, pozos laterales, reparto según el juego, quién gana y
   cajitas. Tests con manos armadas a mano: pozos laterales con tres all-in
   distintos, pozos repartidos, subida mínima, Short deck y pedir cajita.
   Es el mismo motor que usaría la mesa online si se retoma.
2. ✅ **Bots** (`lib/poker/bot.ts`, tests en `tests/bot.test.ts`; hecho el
   25/11/2026). Tests de sentido común: nunca se retira si puede pasar gratis,
   nunca se retira con la mejor mano posible, sus apuestas siempre son
   válidas y una mesa solo de bots juega manos enteras sin perder fichas.
3. ✅ **Pantalla** (`components/training/bot-table.tsx`; hecho el 25/11/2026): armar la mesa, la
   mesa ovalada con `RingTable` y las cartas de Entrenar, pozo, fichas de cada
   uno, quién habla, tus botones (pasar, pagar, subir con montos rápidos tipo
   medio pozo / pozo / all-in, retirarse) y la jugada de cada bot con una pausa
   corta para poder seguirla.
4. ✅ **Niveles, apodos y Nano** (26/11/2026): leer rangos, cuatro niveles
   según tu nivel de Entrenar, Nano que se adapta, y el estudio
   `scripts/lab/bot-levels.ts`. Tests en `tests/bot.test.ts`.
5. ✅ **Repaso de la mano** (26/11/2026; `lib/poker/review.ts`, tests en
   `tests/review.test.ts`): al terminar la mano, el botón "Repaso de la mano"
   muestra cada momento en que te apostaron: lo que pagabas, el pozo, la
   chance que necesitabas y la que tenías, y si pagar o irte estuvo bien (✓),
   mal (✗) o daba casi lo mismo (≈, menos de 3 puntos de diferencia). La
   chance se calcula con lo que sabías: contra las manos que podía tener cada
   rival según cómo apostó, leídas como las lee un bot Difícil. Si sus cartas
   se vieron al final, al lado va la chance real contra ellas, de dato. No
   cuenta lo que puedas ganar después (como "¿Call o fold?"). Se calcula al
   tocar el botón.
6. ✅ **Qué jugador sos** (29/12/2026; `lib/poker/player-type.ts`): tarjeta en
   Entrenar con tu tipo (roca, sólido, pagador, agresivo), tu error más
   repetido y ejercicios para trabajarlo, al lado de tu perfil de los torneos.
   Pide 60 manos sin contar torneos. "Muchas" o "pocas" manos es contra lo que
   juega un bot Difícil en la misma mesa. Medido con
   `scripts/lab/player-type.ts tipos` (900 manos, Hold'em Long de 5, con luz y
   con ciegas): Difícil y Media salen sólidos, Fácil y el que paga todo,
   pagadores; el que nunca apuesta, roca; el maníaco, agresivo. Con 60 manos el
   tipo coincide con el de las 900 entre 87% y 100% de las veces, salvo Fácil
   con ciegas (67%) y el maníaco con ciegas (80%), que quedan cerca del límite.
   Omaha, Manhattan y Short tienen su referencia, pero ahí no se midió cuánto
   acierta el tipo.
7. ✅ **Bots con personalidad** (29/12/2026; `lib/poker/bot-styles.ts`): el nivel
   dice qué tan bien juega y el estilo, contra qué falla te entrena. Se elige al
   armar la mesa (mezclados por defecto) y "Qué jugador sos" propone el tuyo.

   | Estilo | Qué hace | Qué se practica |
   |---|---|---|
   | El cobrador | Apuesta grande con lo bueno, casi no farolea | No pagar de más |
   | El apretador | Farolea seguido, también contra tres | No irse siempre |
   | El trampero | Pasa con manos muy buenas y después sube | No farolear de más |
   | El candado | Juega poco y se va fácil | Animarse a apostar |

   Medido con `scripts/lab/bot-styles.ts 4000` (Hold'em Long con luz, 5
   jugadores, nivel Media, 4.000 manos por caso). Luces cada 100 manos que saca
   un jugador con cada falla (± error estándar):

   | Jugador | Sin estilo | Cobrador | Apretador | Trampero | Candado |
   |---|---|---|---|---|---|
   | Paga todo | −728 ±32 | **−948 ±42** | −928 ±60 | −368 ±17 | −555 ±21 |
   | Se va 70% | −144 ±7 | −178 ±8 | **−169 ±8** | −90 ±6 | −124 ±6 |
   | Apuesta con todo | −567 ±47 | −609 ±53 | −622 ±68 | **−697 ±47** | −311 ±38 |

   Cada uno castiga su falla más que un bot sin estilo, pero no son exclusivos:
   el cobrador y el apretador castigan parecido al que paga todo y al que se va.
   Al candado se le gana apostando (−311 contra −567). Sus apuestas que no son
   por valor: cobrador 1%, apretador 29%, trampero 3%, candado 1%. El Repaso usa
   ese dato para juzgar tus pagos.

   En Omaha Short (mismas condiciones, `4000 media 60 omaha short`) se repite:

   | Jugador | Sin estilo | Cobrador | Apretador | Trampero | Candado |
   |---|---|---|---|---|---|
   | Paga todo | −623 ±37 | **−897 ±41** | −867 ±59 | −324 ±17 | −473 ±19 |
   | Se va 70% | −136 ±6 | −167 ±9 | **−179 ±9** | −77 ±6 | −113 ±6 |
   | Apuesta con todo | −508 ±56 | −578 ±67 | −601 ±91 | **−690 ±61** | −246 ±40 |

   Ahí el apretador farolea un poco más (36% de sus apuestas). Y contra cuatro
   tramperos un Difícil sale "agresivo" en "Qué jugador sos" en vez de "sólido":
   como nadie le apuesta, juega más manos.

   No se midió en Manhattan, Omaha Long, Hold'em Short, con ciegas ni en los
   otros niveles. En la mesa online los bots siguen sin estilo.

## La Cajita y Torneo por separado (30/12/2026)

Pedido del grupo: elegir tantas cosas confundía. Entrenar se parte en dos modos
(`lib/poker/modes.ts`) y cada uno tiene su mesa, con dos o tres decisiones a la
vista y el resto en "Más opciones":

- **Mesa de La Cajita:** siempre con luz. De fábrica rotan los cinco juegos (una
  vuelta de mesa cada uno, sin repetir el juego dos vueltas seguidas), o se fija
  juego o mazo. Ya no se arma una mesa por plata con ciegas (una que haya quedado
  abierta se puede seguir; el motor lo sigue soportando).
- **Mesa final y Últimos 20:** siempre torneo, un solo juego: Hold'em u Omaha, en
  Long o Short. Sin Manhattan ni rotación.
- Cada modo guarda su mesa, así que puede haber una de La Cajita y un torneo
  abiertos a la vez (`mesa` y `mesa-torneo`; un torneo guardado de antes se
  muda solo).

## Par o Full (31/12/2026)

Juego de la casa. Se juega dentro de la Mesa de La Cajita, a pedido del grupo
(31/12/2026; ese mismo día había salido con mesa aparte): entra en la rotación con
los demás juegos (tercero; `gameForHand`: desde el 31/12/2026 el juego cambia en
cada mano, a pedido, con un cartel al repartir y "Sigue: …" al terminar; la mesa
online sigue con una vuelta por juego). Los juegos se marcan con casillas, Par o Full
como uno más (31/12/2026, a pedido; antes era "Solo Par o Full" aparte): con varios van
cambiando y con uno es siempre ese (`lib/poker/table-games.ts`). Fichas, luz, cajitas y bots son los de la mesa. Con
Par o Full entran hasta 6. Una mesa ya abierta sigue con los juegos que tenía. No encontramos las
reglas publicadas: son las que dio el grupo el 30/12/2026. Motor en
`lib/poker/par-full.ts` (usa las apuestas y los pozos de `table.ts`), bots en
`lib/poker/par-full-bot.ts`, lo propio de la pantalla en `components/training/par-full-hand.tsx`,
reglas para leer en `components/training/par-full-rules.tsx` (la mesa y la lección
18), tests en `tests/par-full.test.ts`.

### Reglas confirmadas

- Mazo Long, con luz. En la mesa, una carta a la vista y tres tapadas.
- 2 cartas a cada uno y después de a una hasta las 5, con apuestas a las 2, 3 y 4.
  En esas vueltas habla primero el último que apostó.
- Con 5 cartas se abre **a par**, desde la mano: hace falta un par como la carta de la
  mesa o mejor (con un 9 alcanza un 9 en la mano; un doble par de 5 y 4 también
  sirve). Solo quien tiene apertura apuesta o sube; los demás pasan, pagan o se van.
- Se da vuelta el flop y habla el que abrió: **a full** se abre con full o mejor, o con
  proyecto de escalera de color al que le falta una.
- Cada uno cambia hasta 2 cartas y hay una última vuelta de apuestas, libre.
- Gana la mejor mano de 5 entre las 9 (5 propias y 4 de la mesa).
- Si nadie abre (a par o a full) se reparte de nuevo: sigue el pozo, sin otra luz, solo
  para los que seguían. Con todos all-in se dan las 5 de una y se arranca por el par.
- No se puede mentir con la apertura (pedido el 31/12/2026): al terminar la mano, o si
  hay que repartir de nuevo, los que abrieron muestran con qué, aunque se hayan ido
  todos. Se ven solo esas cartas, las que tenían al abrir (después pueden cambiarlas).

### Lo que decidimos nosotros

- La vuelta de las 5 cartas **es** la apertura a par (no hay otra antes).
- El que está all-in no puede apostar: si tiene apertura, se cuenta como abierta.
- Hasta 6 jugadores (5 cartas y 2 de cambio cada uno, más 4 de la mesa).
- El que tiene apertura puede pasar y subir después.
- No cuenta para la meta del día ni para "Qué jugador sos" (no hay referencia medida).
- Los bots de Difícil y Nano juegan estas manos como Media, y la personalidad de cada
  uno no cuenta acá (Nano tampoco aprende de estas manos).

### Los bots, medidos

`scripts/lab/par-full.ts`: mesas de 6, tres de cada nivel, cajita de 20 luces, cada
reparto jugado dos veces con los asientos al revés. En luces cada 100 manos.

- Media contra Fácil: +32 ± 24 (2.400 repartos: +31, +11 y +54). Gana, pero por poco.
- Difícil contra Media: −14 ± 41, +19 ± 42 y −17 ± 38 (330 repartos cada una). Probamos
  también que contara que los rivales cambian cartas, que creyera menos en las apuestas y
  que apostara más fino: siempre empate. Por eso en estas manos Difícil y Nano usan el perfil de Media.
- Se reparte de nuevo 1,5 veces por mano en promedio; con dos jugadores all-in puede
  hacer falta diez veces o más, así que ahí se reparte solo.

## Riesgos

- **Velocidad en el celular:** la equity de Manhattan contra varios rivales se
  calcula simulando manos y puede tardar. Hay que darle a cada bot un tope de
  simulaciones (como ya hace "Con luz": 1.200 en Manhattan) y, si igual se
  traba, pasar el cálculo a un Web Worker para que la pantalla no se congele.
- **Los bots se van a sentir "robots":** es esperable con reglas simples.
  Ajustar el azar después de probarlos, no antes.
- **Pozos laterales:** es la parte del motor más fácil de hacer mal; por eso
  va con los tests más cuidadosos.

## Intro de Nano

Desde el 31/12/2026, al armar una mesa con Nano (La Cajita, Mesa final o Últimos 20)
primero sale su intro, como la entrada del jefe en una máquina de los 80: entra al
salón en un solo tono de verde, se sienta, se prende la lámpara y aparece el color.
Se saltea con un toque, no se repite al retomar una mesa y respeta los sonidos
apagados y "reducir movimiento" (solo el cuadro final). La mano se reparte después.
La música es propia. El dibujo salió de una foto que no se publica.
