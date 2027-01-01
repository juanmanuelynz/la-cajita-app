// Lecciones de Aprender (Poker), en tres partes desde el 30/12/2026 (pedido:
// no mezclar luz con ciegas): lo básico (vale siempre), La Cajita (con luz) y
// Torneo (con ciegas). Las reglas generales son las de cualquier mesa de casino
// y las mismas que usa la Mesa de práctica (lib/poker/table.ts); lo propio de
// La Cajita (Manhattan, short deck) sale del evaluador, y las reglas con luz
// son las que confirmó el grupo el 28/11/2026. `id` es con lo que se guarda
// cada lección como leída: a una nueva, el número que sigue (el próximo es 23).

import type { ReactNode } from "react"
import type { Lesson } from "@/components/lessons-menu"
import { BANK_BY_FIELD, BANK_RULES } from "@/lib/poker/bankroll"
import { parseCards } from "@/lib/poker/cards"
import type { DrillId } from "@/lib/poker/drill-ids"
import { POSITION_INFO, type PositionName } from "@/lib/poker/positions"
import { GAMES, type Variant } from "@/lib/poker/variants"
import { cn } from "@/lib/utils"
import { HandRankings } from "./hand-rankings"
import { OmahaPrinciples } from "./omaha-principles"
import { CardRow } from "./playing-card"
import { ParFullRules } from "./par-full-rules"
import { PreflopRanges } from "./preflop"
import { TourneyRanges } from "./tourney-drill"

function Tip({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border-l-4 border-primary bg-primary/10 px-3 py-2 text-sm">{children}</p>
}

function Example({ hole, board, children }: { hole: string; board?: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl bg-muted p-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">Tu mano</div>
          <CardRow sort cards={parseCards(hole)} size="sm" className="flex-nowrap" />
        </div>
        {board && (
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">Mesa</div>
            <CardRow cards={parseCards(board)} size="sm" className="flex-nowrap" />
          </div>
        )}
      </div>
      <p className="text-sm">{children}</p>
    </div>
  )
}

const H = ({ children }: { children: ReactNode }) => <h4 className="pt-2 font-semibold">{children}</h4>
const List = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>
const Steps = ({ children }: { children: ReactNode }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>

/** Un ejercicio, o "La sequía" (el simulador de banca). */
export type LessonPractice = Exclude<DrillId, "preflopVs"> | "banca"

export interface PokerLesson extends Lesson {
  id: number
  /** Qué se abre en Entrenar para practicar lo de la lección. */
  practice?: { drill: LessonPractice; label: string }
}

export interface PokerPart {
  id: "basico" | "cajita" | "torneo"
  /** Botón para elegirla. */
  tab: string
  hint: string
  title: string
  subtitle: string
  lessons: PokerLesson[]
}

/** Las dos formas de jugar, comparadas (reglas de la casa y de la Mesa de práctica). */
const VERSUS: { what: string; luz: string; ciegas: string }[] = [
  { what: "Antes de repartir", luz: "Pone la luz cada uno que quiere entrar", ciegas: "Ponen dos: ciega chica y ciega grande (y a veces todos, el ante)" },
  { what: "Si no querés jugar", luz: "No entrás y no ponés nada", ciegas: "Te vas sin poner nada, salvo las ciegas cuando te tocan (y el ante)" },
  { what: "Antes del flop", luz: "Se puede pasar: la luz no es una apuesta", ciegas: "Hay que pagar la ciega grande, subir o irse" },
  { what: "Habla primero desde el flop", luz: "El último que apostó o subió", ciegas: "El primero a la izquierda del botón" },
  { what: "Apuesta mínima", luz: "La luz, igual toda la noche", ciegas: "La ciega grande, que va subiendo" },
  { what: "Sin fichas", luz: "Otra cajita, entre manos", ciegas: "Quedás afuera" },
]

/** `picker` es el selector de juego y mazo de Entrenar; `variant`, lo elegido. */
export function pokerLessons({ picker, variant }: { picker: ReactNode; variant: Variant }): PokerPart[] {
  return [
    {
      id: "basico",
      tab: "Lo básico",
      hint: "vale siempre",
      title: "Lo básico",
      subtitle: "Vale para La Cajita y para un torneo.",
      lessons: [
    {
      id: 0,
      title: "Las jugadas",
      summary: "De la escalera real a la carta alta",
      practice: { drill: "whoWins", label: "Practicar: ¿Quién gana?" },
      body: () => (
        <>
          <p>
            Gana la mejor combinación de <b>5 cartas</b>. Estas son, de la más fuerte a la más floja. Si dos tienen la
            misma jugada, gana la de cartas más altas (un par de K le gana a un par de 9) y, si siguen iguales, las
            cartas que acompañan.
          </p>
          {picker}
          <HandRankings variant={variant} />
        </>
      ),
    },
    {
      id: 1,
      title: "Long y Short",
      summary: "Mazo de 52 o de 36 cartas",
      practice: { drill: "compare", label: "Practicar: ¿Cuál es mejor?" },
      body: () => (
        <>
          <p>
            Cualquiera de los tres juegos se puede jugar con dos mazos:
          </p>
          <List>
            <li>
              <b>Long:</b> el mazo entero, 52 cartas.
            </li>
            <li>
              <b>Short:</b> 36 cartas, sin los 2, 3, 4 ni 5.
            </li>
          </List>
          <H>Lo que cambia en Short</H>
          <List>
            <li>
              El <b>color le gana al full</b>: con solo 9 cartas por palo, el color sale menos.
            </li>
            <li>
              La escalera más baja es <b>A-6-7-8-9</b> (el As hace de 5).
            </li>
            <li>
              En La Cajita la <b>escalera le gana a la pierna</b>, como en Long.
            </li>
          </List>
          <Example hole="As 8h" board="9h 6s 7h Kc Jc">
            Con el As y el 8 armás <b>A-6-7-8-9</b>: escalera al 9, la más baja de Short.
          </Example>
        </>
      ),
    },
    {
      id: 2,
      title: "Hold'em, Omaha y Manhattan",
      summary: "Cuántas cartas te tocan y cuántas usás",
      practice: { drill: "usable", label: "Practicar: ¿Qué tenés?" },
      body: () => (
        <>
          <p>
            Los tres se juegan igual: cartas propias boca abajo, cinco cartas comunitarias en la mesa y cuatro rondas de
            apuestas. Lo que cambia es cuántas cartas te tocan y <b>cuántas de ellas podés usar</b>.
          </p>
          <H>{GAMES.holdem.name}</H>
          <p>{GAMES.holdem.rule}</p>
          <Example hole="Ah Kh" board="Qh 7h 2h 9c 4s">
            Color al As con tus dos cartas y tres de la mesa. También podrías usar una sola tuya, o ninguna.
          </Example>
          <H>{GAMES.omaha.name}</H>
          <p>{GAMES.omaha.rule}</p>
          <Example hole="Ah Ks Qd Jc" board="Th 7h 2h 9h 4s">
            En la mesa hay cuatro corazones, pero vos tenés uno solo: <b>no hay color</b>. Tenés que usar dos tuyas, y
            con A-K… no ligás nada: As alto.
          </Example>
          <H>{GAMES.manhattan.name}</H>
          <p>{GAMES.manhattan.rule} Va solo con mazo Long.</p>
          <Example hole="9s 9d 9c Kh 2d" board="Ks 7h 3c Jd 4s">
            Usando tres tuyas (los tres 9) con dos de la mesa (K y J), tenés <b>pierna de 9</b>. Si solo pudieras usar
            dos tuyas, como en Omaha, lo mejor sería un par de K.
          </Example>
          <Tip>
            El error más común en Omaha y Manhattan es contar una jugada que usa una sola carta propia, o cuatro de la
            mesa.
          </Tip>
        </>
      ),
    },
    {
      id: 4,
      title: "Las rondas de apuestas",
      summary: "Antes del flop, flop, turn y river",
      body: () => (
        <>
          <H>Lo que podés hacer cuando te toca</H>
          <List>
            <li>
              <b>Pasar</b> (check): seguir sin poner nada. Solo si nadie apostó en esa ronda.
            </li>
            <li>
              <b>Apostar</b>: poner plata cuando nadie apostó todavía.
            </li>
            <li>
              <b>Pagar</b> (call): poner lo mismo que la apuesta más alta.
            </li>
            <li>
              <b>Subir</b> (raise): poner más que la apuesta más alta. Los demás tienen que pagar la diferencia, volver a
              subir o irse.
            </li>
            <li>
              <b>Irse</b> (fold): tirar tus cartas. Perdés lo que pusiste en esa mano.
            </li>
          </List>
          <H>Las cuatro rondas</H>
          <Steps>
            <li>
              <b>Antes del flop</b>, con tus cartas nomás.
            </li>
            <li>
              <b>Flop:</b> se dan vuelta 3 cartas en la mesa.
            </li>
            <li>
              <b>Turn:</b> la cuarta.
            </li>
            <li>
              <b>River:</b> la quinta y última.
            </li>
          </Steps>
          <p>
            Se habla siempre hacia la izquierda. <b>Quién habla primero</b> cambia si se juega con luz o con ciegas: está en
            cada parte. Hablar último es una ventaja: decidís sabiendo qué hicieron los demás.
          </p>
          <p>
            Una ronda termina cuando todos los que siguen pusieron lo mismo (o pasaron). Si en algún momento se fueron todos
            menos uno, ese gana el pozo sin mostrar.
          </p>
        </>
      ),
    },
    {
      id: 6,
      title: "All-in y pozo aparte",
      summary: "Cuando alguien no tiene fichas para pagar",
      body: () => (
        <>
          <p>
            Si te apuestan más de lo que tenés, podés pagar con todo lo que te queda: vas <b>all-in</b>. Nadie te puede
            sacar de la mano por falta de fichas, pero <b>solo jugás por lo que pusiste</b>.
          </p>
          <H>El pozo aparte</H>
          <p>Lo que los demás apuesten de más se arma en otro pozo, que se juegan solo entre ellos.</p>
          <div className="rounded-xl bg-muted p-3 text-sm">
            Ana va all-in con $500. Beto y Caro pagan $1.500 cada uno.
            <List>
              <li>
                <b>Pozo principal:</b> $500 de cada uno = $1.500. Lo pueden ganar los tres.
              </li>
              <li>
                <b>Pozo aparte:</b> los $1.000 de más de Beto y Caro = $2.000. Solo entre ellos dos.
              </li>
            </List>
            Si Ana tiene la mejor mano, gana el principal, y el aparte se lo lleva el mejor entre Beto y Caro.
          </div>
          <H>All-in que no alcanza a ser subida</H>
          <p>
            Si alguien va all-in por menos que una subida completa, los que ya habían hablado solo pueden pagar la
            diferencia: <b>no se reabre la subida</b> para ellos.
          </p>
        </>
      ),
    },
    {
      id: 7,
      title: "Mostrar las cartas",
      summary: "Quién muestra primero y cómo se reparte",
      practice: { drill: "whoWins", label: "Practicar: ¿Quién gana?" },
      body: () => (
        <>
          <p>
            Si después del river quedan dos o más en la mano, se muestran las cartas y gana la mejor jugada de 5 cartas,
            con las reglas de cada juego.
          </p>
          <H>Quién muestra primero</H>
          <List>
            <li>
              El que hizo la <b>última apuesta o subida</b> en el river.
            </li>
            <li>Si en el river pasaron todos, el primero a la izquierda del botón.</li>
            <li>
              Los demás muestran en orden; el que ve que perdió puede tirar sus cartas sin mostrarlas. Las que se
              muestran, hablan solas: aunque alguien diga mal su jugada, vale lo que está en la mesa.
            </li>
          </List>
          <H>Empates</H>
          <p>
            Si dos tienen exactamente la misma jugada de 5 cartas, se reparten el pozo. Los palos no desempatan. Si la
            plata no se puede dividir justo, la ficha que sobra va al primero de los ganadores a la izquierda del botón.
          </p>
          <Example hole="Ah Qd" board="Ks Kd 7c 7h 2s">
            Doble par K y 7 con As. Si el otro tiene A-J, también tiene K-K-7-7-A: <b>reparten</b>, la Q no cuenta
            porque ya son 5 cartas.
          </Example>
        </>
      ),
    },
    {
      id: 13,
      title: "Con luz o con ciegas",
      summary: "Las dos formas de jugar, lado a lado",
      body: () => (
        <>
          <p>
            Hasta acá todo vale siempre. Lo que cambia es <b>cómo se pone plata antes de ver las cartas</b>, y con eso cambia
            bastante el juego.
          </p>
          <div className="overflow-hidden rounded-xl border text-sm">
            <div className="grid grid-cols-2 bg-muted font-bold">
              <div className="p-2">La Cajita · luz</div>
              <div className="border-l p-2">Torneo · ciegas</div>
            </div>
            {VERSUS.map((v) => (
              <div key={v.what} className="border-t">
                <div className="px-2 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{v.what}</div>
                <div className="grid grid-cols-2">
                  <div className="px-2 pb-2">{v.luz}</div>
                  <div className="border-l px-2 pb-2">{v.ciegas}</div>
                </div>
              </div>
            ))}
          </div>
          <p>Cada una tiene su parte acá en Aprender: elegí La Cajita o Torneo arriba de todo.</p>
        </>
      ),
    },
      ],
    },
    {
      id: "cajita",
      tab: "La Cajita",
      hint: "con luz",
      title: "La Cajita, con luz",
      subtitle: "Cómo jugamos nosotros.",
      lessons: [
    {
      id: 9,
      title: "La luz",
      summary: "Quién entra a la mano y cuánto pone",
      body: () => (
        <>
          <p>
            En La Cajita no hay ciegas: se juega con <b>luz</b>. Las jugadas, cómo se arma la mano en cada juego, el
            all-in y mostrar las cartas son como en Lo básico.
          </p>
          <H>Cómo se pone</H>
          <List>
            <li>
              <b>Antes de repartir</b>, cada uno decide si entra a la mano. Los que entran ponen la luz; los que no,
              no reciben cartas.
            </li>
            <li>
              La luz es <b>la misma para todos durante toda la noche</b>.
            </li>
            <li>
              La luz va al pozo pero no es una apuesta: antes del flop <b>se puede pasar</b>.
            </li>
          </List>
        </>
      ),
    },
    {
      id: 11,
      title: "Quién habla primero",
      summary: "El que apuesta manda en la ronda siguiente",
      body: () => (
        <>
          <List>
            <li>
              Siempre arranca <b>la mano</b>: el primero a la izquierda del que reparte (entre los que entraron).
            </li>
            <li>
              Cuando alguien apuesta, en las rondas siguientes <b>habla primero él</b>, hasta que otro apueste o le
              suba: ahí pasa a hablar primero ese.
            </li>
            <li>Si el que tiene que hablar primero se fue o está all-in, habla el siguiente a su izquierda.</li>
          </List>
          <div className="rounded-xl bg-muted p-3 text-sm">
            Antes del flop pasan Ana y Beto, y Caro apuesta. En el flop habla primero <b>Caro</b>. Si en el flop pasan
            todos, en el turn sigue hablando primero Caro. Si en el turn Ana apuesta, en el river habla primero{" "}
            <b>Ana</b>.
          </div>
        </>
      ),
    },
    {
      id: 12,
      title: "Las apuestas y las cajitas",
      summary: "Mínimo, cajitas de más y cartas quemadas",
      body: () => (
        <>
          <H>Cuánto se apuesta</H>
          <List>
            <li>
              <b>Sin límite</b>, en los tres juegos.
            </li>
            <li>
              La apuesta mínima es <b>la luz</b>. Para subir, al menos lo mismo que la última subida.
            </li>
          </List>
          <H>Las cajitas</H>
          <List>
            <li>Cada uno arranca con una cajita de fichas.</li>
            <li>
              Otra cajita se pide <b>entre manos, nunca durante una</b>, y solo cuando te queda <b>un cuarto de la
              cajita o menos</b>.
            </li>
          </List>
          <H>Quemar cartas</H>
          <p>
            Se quema una carta antes del flop, del turn y del river.
          </p>
        </>
      ),
    },
    {
      id: 17,
      title: "¿Cuándo pagar?",
      summary: "La cuenta con las luces adentro del pozo",
      practice: { drill: "luz", label: "Practicar: Con luz" },
      body: () => (
        <>
          <p>
            Como todos los que entraron pusieron luz, <b>antes de la primera apuesta ya hay plata en el pozo</b>. Eso abarata
            pagar.
          </p>
          <H>La cuenta</H>
          <p>
            Dividí lo que te cuesta pagar por lo que va a quedar en el pozo después de que pagues. Si ganás más seguido que eso,
            conviene pagar.
          </p>
          <div className="rounded-xl bg-muted p-3 text-sm">
            Entran 5 con luz de $100: hay $500. Uno apuesta $300 y los demás se van. Pagar te cuesta $300 y el pozo queda en
            $1.100: 300 ÷ 1.100 = <b>27%</b>. Sin las luces, pagarías $300 para un pozo de $600: haría falta ganar el{" "}
            <b>50%</b>.
          </div>
          <Tip>
            Lo que ya pusiste no cuenta: la luz y lo que apostaste antes ya son del pozo. Mirá solo lo que te falta pagar.
          </Tip>
          <p>Si nadie apostó, nunca te vayas: pasar es gratis.</p>
        </>
      ),
    },
    {
      id: 18,
      title: "Par o Full",
      summary: "Abrir a par, abrir a full y cambiar cartas",
      body: () => (
        <>
          <ParFullRules />
          <Tip>
            Lo jugás contra bots en la <b>Mesa de La Cajita</b>: es uno de los juegos que van cambiando. Para jugar solo a este, dejalo
            como único marcado en Más opciones.
          </Tip>
        </>
      ),
    },
    ],
    },
    {
      id: "torneo",
      tab: "Torneo",
      hint: "con ciegas",
      title: "Torneo, con ciegas",
      subtitle: "Ciegas que suben, posiciones y pocas fichas.",
      lessons: [
    {
      id: 14,
      title: "Cómo es un torneo",
      summary: "Fichas, niveles y eliminación",
      body: () => (
        <>
          <List>
            <li>
              Todos arrancan con <b>las mismas fichas</b>. No son plata: no te podés levantar y cambiarlas.
            </li>
            <li>
              Las ciegas <b>suben por niveles</b>, cada tantos minutos. Con las mismas fichas, cada vez te alcanza para menos.
            </li>
            <li>
              El que se queda sin fichas <b>queda afuera</b> (algunos torneos dejan volver a entrar al principio).
            </li>
            <li>Cuando se va gente, las mesas se juntan, hasta que queda una sola: la mesa final.</li>
            <li>Se cobra según el puesto, no según las fichas.</li>
          </List>
          <H>Contá en ciegas, no en fichas</H>
          <p>
            Lo que importa es <b>cuántas ciegas grandes te quedan</b>. Con 20.000 fichas y la ciega grande en 1.000 tenés 20
            ciegas. Si sube a 2.000, sin perder una mano te quedan 10.
          </p>
          <Tip>
            Esperar siempre la mano perfecta sale caro: las ciegas y el ante te van comiendo. Por eso con pocas ciegas se juegan{" "}
            <b>más</b> manos, no menos.
          </Tip>
          <p>
            Lo podés practicar en Ejercicios: «Mesa final» y «Últimos 20».
          </p>
        </>
      ),
    },
    {
      id: 3,
      title: "El botón, las ciegas y el ante",
      summary: "Quién reparte y quién pone antes de ver las cartas",
      body: () => (
        <>
          <p>
            En cada mano, uno de la mesa es el que <b>reparte</b>: se lo marca con el <b>botón</b> (la ficha con la
            «D»). Después de cada mano el botón pasa al de su izquierda, así todos van rotando.
          </p>
          <H>Las ciegas</H>
          <p>Antes de repartir, los dos de la izquierda del botón ponen fichas sin ver sus cartas:</p>
          <List>
            <li>
              <b>Ciega chica:</b> el de la izquierda del botón. Suele ser la mitad de la grande.
            </li>
            <li>
              <b>Ciega grande:</b> el siguiente. Es la apuesta mínima de la mano.
            </li>
          </List>
          <p>
            Así siempre hay algo en el pozo para pelear. Como el botón rota, todos ponen las ciegas la misma cantidad de
            veces.
          </p>
          <H>El ante</H>
          <p>
            En muchos torneos, además, <b>cada uno</b> pone una ficha chica en todas las manos: el ante. Va al pozo y no
            cuenta como apuesta. Con ante hay más para ganar antes del flop, así que conviene pelear más manos.
          </p>
          <H>El reparto</H>
          <p>
            Se reparte de a una carta, empezando por la ciega chica y siguiendo hacia la izquierda, hasta que cada uno
            tiene las suyas (2 en Hold&apos;em, 4 en Omaha, 5 en Manhattan). Antes del flop, del turn y del river se
            «quema» una carta: se descarta boca abajo, para que nadie pueda ver la que viene.
          </p>
          <Tip>
            <b>Mano a mano</b> (quedan dos) cambia: el que tiene el botón pone la ciega chica y el otro la grande.
          </Tip>
        </>
      ),
    },
    {
      id: 15,
      title: "Las posiciones",
      summary: "UTG, HJ, CO, BTN… y quién habla primero",
      practice: { drill: "preflop", label: "Practicar: Posiciones" },
      body: () => (
        <>
          <p>
            Cada lugar tiene un nombre según lo lejos que está del botón. Es de lo más importante en un torneo: con la misma
            mano, en un lugar subís y en otro la tirás.
          </p>
          <ul className="space-y-2">
            {(Object.keys(POSITION_INFO) as PositionName[]).map((p) => (
              <li key={p} className="flex gap-2 text-sm">
                <b className={cn("h-5 w-14 shrink-0 rounded text-center text-xs leading-5", p === "BTN" ? "bg-amber-400 text-black" : "bg-muted")}>{p}</b>
                <span>
                  <b>{POSITION_INFO[p].name}.</b> <span className="text-muted-foreground">{POSITION_INFO[p].hint}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">Es una mesa de 8. Con 6 no están UTG+1 ni LJ.</p>
          <H>Quién habla primero</H>
          <List>
            <li>
              <b>Antes del flop:</b> UTG, el de la izquierda de la ciega grande. La grande habla última: si nadie subió, puede
              pasar o subir.
            </li>
            <li>
              <b>Desde el flop:</b> el primero que sigue en la mano a la izquierda del botón. El botón habla último.
            </li>
            <li>
              <b>Mano a mano:</b> el botón es la ciega chica. Antes del flop habla primero; desde el flop, último.
            </li>
          </List>
        </>
      ),
    },
    {
      id: 5,
      title: "Cuánto se puede apostar",
      summary: "Sin límite y límite del pozo",
      practice: { drill: "potOdds", label: "Practicar: ¿Call o fold?" },
      body: () => (
        <>
          <H>Sin límite (no limit)</H>
          <List>
            <li>
              La apuesta mínima es la <b>ciega grande</b>.
            </li>
            <li>
              Para subir tenés que subir <b>al menos lo mismo que la última subida</b>. Si apostaron 200 y otro subió a 600
              (subió 400), el siguiente tiene que subir a 1.000 o más.
            </li>
            <li>
              El máximo son todas tus fichas: el <b>all-in</b>.
            </li>
          </List>
          <H>Límite del pozo (pot limit)</H>
          <p>
            Igual que sin límite, pero lo más que podés subir es <b>lo que habría en el pozo después de pagar</b>. Si en
            el pozo hay 1.000 y te apuestan 500: pagás 500 (el pozo queda en 2.000) y podés subir 2.000 más, o sea a 2.500.
          </p>
          <Tip>
            En los casinos el Hold&apos;em se juega casi siempre sin límite y el Omaha casi siempre con límite del pozo.
            Acá, las mesas contra bots juegan todo sin límite.
          </Tip>
        </>
      ),
    },
    {
      id: 8,
      title: "Con qué manos entrar",
      summary: "Qué manos jugar antes del flop",
      practice: { drill: "preflop", label: "Practicar: Posiciones" },
      body: () => (
        <>
          <p>
            La mayoría de las manos se tiran antes del flop. Cuanto más cerca del botón estás, más manos podés jugar, porque
            quedan menos por hablar y después del flop decidís viendo lo que hicieron los demás.
          </p>
          <p>Con 15 ciegas o más, cuando todos los de antes hicieron fold, estas son las manos para subir.</p>
          {picker}
          {variant.game === "holdem" && variant.deck === "long" ? <TourneyRanges mode="raise" /> : <PreflopRanges variant={variant} />}
          <OmahaPrinciples variant={variant} />
        </>
      ),
    },
    {
      id: 16,
      title: "Pocas ciegas: all-in o fold",
      summary: "Qué hacer con menos de 14",
      practice: { drill: "preflop", label: "Practicar: Posiciones" },
      body: () => (
        <>
          <p>
            Con menos de 14 ciegas casi no queda lugar para subir chico y después irse: ya pusiste demasiado. Cuando te llega el
            turno y nadie entró, las opciones son <b>all-in o fold</b>.
          </p>
          <p>
            El all-in gana de dos maneras: porque se van todos y te llevás las ciegas y los antes, o porque te pagan y ganás la
            mano. Pagar un all-in es otra cosa: ahí solo ganás de la segunda, así que hace falta una mano mejor.
          </p>
          <TourneyRanges mode="push" />
          <Tip>
            Las tablas son para <b>Hold&apos;em Long</b> y con ante. Sin ante, la fuente dice de dividir los límites por 1,75:
            «menos de 14» pasa a ser «menos de 8». Para Omaha y Short no encontramos tablas publicadas.
          </Tip>
        </>
      ),
    },
    {
      id: 22,
      title: "Cuando otro entró antes",
      summary: "Pagar un all-in, pagar una subida o irte",
      practice: { drill: "callShove", label: "Practicar: ¿Pagás el all-in?" },
      body: () => (
        <>
          <p>
            Si otro ya subió o fue all-in hace falta una mano mejor que para abrir: él ya mostró fuerza y vos solo ganás si tenés la
            mejor o si lo hacés ir.
          </p>
          <H>Te va all-in: la cuenta</H>
          <Steps>
            <li>
              <b>Las fichas.</b> Lo que pagás, dividido por el pozo con tu pago incluido.
            </li>
            <li>
              <b>Los premios.</b> Sumá la ventaja extra: poca al principio, unos 9 puntos en la burbuja y casi 11 en la mesa final.
            </li>
            <li>
              <b>Los que faltan hablar.</b> Medio punto por cada uno: alguno puede pagar también.
            </li>
            <li>
              <b>Sus manos.</b> Mirá de qué lugar viene y cuántas ciegas tiene, y si tu mano gana más que ese número.
            </li>
          </Steps>
          <p>
            Ejemplo: van all-in 2.000 y el pozo es de 2.525. Por las fichas hace falta 44%. Con 5,5 por los premios y las dos ciegas
            por hablar, queda en 51%. Si va con una de cada seis manos, pagás solo con par de 8 o mejor, A-J del mismo palo o A-Q.
          </p>
          <H>Te suben chico</H>
          <List>
            <li>
              <b>Pagar</b> solo si cuesta hasta el 10% de tus fichas. Si es más, resubí o andate.
            </li>
            <li>
              <b>Resubir chico</b> solo si ponés hasta el 25% de tus fichas. Si es más, ya no te podés ir: all-in o fold.
            </li>
            <li>
              <b>Desde la ciega chica</b> evitá pagar: después del flop hablás primero. Resubí o andate.
            </li>
            <li>
              <b>Desde la ciega grande</b> podés pagar con más manos: ya pusiste una parte y no falta nadie.
            </li>
          </List>
          <Tip>
            Cuanto antes habló el que subió, mejor es su mano. Contra UTG se juega muy poco; contra el botón o la ciega chica, bastante
            más.
          </Tip>
          <p className="text-sm text-muted-foreground">
            La cuenta y las reglas son de PokerStrategy. Para el «te suben chico» no encontramos tablas completas de torneo, por eso no
            hay ejercicio.
          </p>
        </>
      ),
    },
    {
      id: 21,
      title: "La burbuja y los premios",
      summary: "Por qué cerca de cobrar se paga menos",
      practice: { drill: "bubble", label: "Practicar: La burbuja" },
      body: () => (
        <>
          <p>
            La <b>burbuja</b> es cuando falta que se vaya uno para que cobren todos los demás. Ahí cambia la pregunta: no es solo
            cuántas fichas podés ganar, sino cuánto premio ponés en riesgo.
          </p>
          <H>Las fichas que perdés valen más</H>
          <p>Quedan 3 y cobran 2: 70 para el primero y 30 para el segundo. Las ciegas son 25/50.</p>
          <List>
            <li>Vos tenés 200 fichas. Por los premios, valen 22,6.</li>
            <li>El que tiene 500 va all-in y sos la ciega grande. Si pagás y ganás, tus 400 fichas valen 38,3: ganás 15,7.</li>
            <li>Si perdés, quedás afuera sin cobrar: perdés los 22,6.</li>
          </List>
          <p>
            Contando fichas, para pagar alcanza con ganar 38 de cada 100 veces. Contando los premios hacen falta 47. Con las manos
            que quedan en el medio <b>es fold</b>.
          </p>
          <H>Según cuántas fichas tenés</H>
          <List>
            <li>
              <b>Muchas:</b> es tu momento. Los demás no quieren pagarte, así que podés subir y apretar con más manos. No te metas
              con el que puede pagarte con cualquier cosa.
            </li>
            <li>
              <b>Del medio:</b> cuidate. Sos el que más pierde si se cruza con uno grande y hay otros más cortos que pueden irse
              antes.
            </li>
            <li>
              <b>Pocas:</b> all-in o fold, y elegí contra quién. Es mejor contra otro corto que contra uno grande. Si las ciegas te
              están comiendo, a veces hay que jugársela antes de lo que dice la cuenta.
            </li>
          </List>
          <H>Contra quién importa tanto como con qué</H>
          <p>
            Quedan 5, cobran 4 y tenés 7.000 fichas. Para jugarte todo contra el que tiene 2.000 hace falta ganar 54 de cada 100
            veces. Contra el que tiene 10.000, hacen falta 76.
          </p>
          <Tip>
            Antes de pagar un all-in en la burbuja, mirá dos cosas: si el otro tiene más fichas que vos y si hay alguien por irse. Si
            las dos son sí, pagá solo con lo mejor.
          </Tip>
          <p className="text-sm text-muted-foreground">
            La cuenta se llama ICM. Los ejemplos son de GTO Wizard y PokerStrategy.
          </p>
        </>
      ),
    },
    {
      id: 19,
      title: "Cuidar la banca",
      summary: "Cuántas entradas tener y cuándo bajar",
      practice: { drill: "banca", label: "Probar: La sequía" },
      body: () => (
        <>
          <p>
            La <b>banca</b> es la plata que separás solo para jugar. Es plata que, si se pierde, no te cambia nada: nunca la del
            alquiler ni la de la comida. Una <b>entrada</b> es lo que sale anotarse a un torneo.
          </p>
          <H>Primero: ¿para qué jugás?</H>
          <List>
            <li>
              <b>Para divertirte.</b> No hace falta seguir una regla de banca. Antes de que empiece el mes decidí cuánto vas a
              gastar, dividilo por las veces que vas a jugar y anotate en torneos de ese precio. Si se terminó, hasta el mes que
              viene.
            </li>
            <li>
              <b>Para mejorar, con otro trabajo.</b> Seguí la regla de abajo. Si ya estás en los más baratos y no alcanza, pará y
              reponé el mes que viene.
            </li>
            <li>
              <b>Para vivir de esto.</b> La regla se cumple siempre, y las cuentas de la casa van aparte.
            </li>
          </List>
          <H>Se pierde casi siempre, aunque juegues bien</H>
          <p>
            En un torneo de 45 jugadores suelen cobrar 7. Si jugás igual que el resto, en 38 de cada 45 perdés la entrada, y 12
            torneos seguidos sin cobrar te pasan 13 de cada 100 veces. Lo que se gana viene junto, en unos pocos torneos.
          </p>
          <H>Contá en entradas, no en plata</H>
          <p>
            Con $1.200 tenés 24 entradas para torneos de $50, o 120 para torneos de $10. Es la misma plata, pero con 24 una mala
            racha normal te puede dejar sin nada.
          </p>
          <H>Cuántas entradas tener</H>
          <p>No hay un número único. Esto dicen las fuentes, para torneos:</p>
          <ul className="space-y-2">
            {BANK_RULES.map((r) => (
              <li key={r.source} className="flex gap-3 text-sm">
                <b className="w-20 shrink-0">{r.entries}</b>
                <span>
                  {r.source}. <span className="text-muted-foreground">{r.note[0].toUpperCase() + r.note.slice(1)}.</span>
                </span>
              </li>
            ))}
          </ul>
          <p>
            Cuantos más juegan, más larga puede ser la mala racha. Fabiano Ferreira lo separa así, para alguien que ya gana:
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 font-normal">Juegan</th>
                <th className="py-1 text-right font-normal">Entradas</th>
              </tr>
            </thead>
            <tbody>
              {BANK_BY_FIELD.map((r) => (
                <tr key={r.players} className="border-t">
                  <td className="py-1.5">{r.players}</td>
                  <td className="py-1.5 text-right font-semibold">{r.entries}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <H>Cuándo bajar y cuándo subir</H>
          <p>Con la regla de las 100, y contando el precio promedio de lo que jugás:</p>
          <List>
            <li>
              <b>Bajás</b> cuando te quedan 75 entradas. Con $1.000 jugás los de $10; si caés a $750, pasás a los de $5 y volvés a
              tener 150.
            </li>
            <li>
              <b>Subís</b> cuando tenés 100 entradas de los más caros y además venís ganando en los tuyos. A los de $20, con
              $2.000.
            </li>
          </List>
          <p>
            Bajar es parte del plan, no una vergüenza. Escribí tus dos números un día tranquilo: después de perder no se decide
            nada.
          </p>
          <Tip>
            La banca no te hace ganar. Si a la larga perdés, una más grande solo tarda más en terminarse. Sirve para que una mala
            racha no te saque del juego.
          </Tip>
        </>
      ),
    },
    {
      id: 20,
      title: "Errores con la banca",
      summary: "Los que funden al que juega bien",
      practice: { drill: "banca", label: "Probar: La sequía" },
      body: () => (
        <>
          <p>Leelos y contá cuántos hacés.</p>
          <H>Con la plata</H>
          <List>
            <li>
              <b>Jugar plata que te hace falta.</b> Si la vas a necesitar, no es banca.
            </li>
            <li>
              <b>No saber cuánto tenés ni anotar.</b> Sin anotar no sabés si ganás o perdés, ni qué te toca jugar.
            </li>
            <li>
              <b>Usar para torneos la cuenta de las mesas por plata.</b> Ahí 30 entradas pueden alcanzar; en un torneo grande, no.
              Si jugás a las dos cosas, una banca para cada una.
            </li>
            <li>
              <b>Copiar la regla de otro.</b> La del que vive de esto le saca la gracia al que juega para divertirse, y al revés
              funde al que se lo toma en serio.
            </li>
          </List>
          <H>Con el precio</H>
          <List>
            <li>
              <b>Jugar tan caro que da miedo.</b> Si no pagás una apuesta por lo que vale la entrada, es demasiado para vos.
            </li>
            <li>
              <b>No bajar cuando toca.</b> Llegaste a tu número: bajás, sin discutirlo.
            </li>
            <li>
              <b>Subir para recuperar.</b> Es el peor momento: estás enojado y con menos banca. Lo mismo depositar de madrugada para
              ir a buscar lo que perdiste.
            </li>
            <li>
              <b>Subir por entusiasmo.</b> Una buena semana no es ganarle a ese precio.
            </li>
          </List>
          <H>Con tu juego</H>
          <List>
            <li>
              <b>Creer que todo es mala suerte.</b> Las rachas existen, pero cuando bajás de precio revisá también tus manos. Si
              hiciste todo bien con la banca y seguís cayendo, el problema es el juego.
            </li>
          </List>
          <Tip>
            En la Mesa de práctica, el «Repaso de la mano» te muestra dónde pagaste o te fuiste de más.
          </Tip>
          <p className="text-sm text-muted-foreground">
            Basado en «Cómo no quebrar en el póker», de Fabiano Ferreira (YouTube), adaptado a torneos.
          </p>
        </>
      ),
    },
      ],
    },
  ]
}
