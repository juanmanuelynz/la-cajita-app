// Las reglas de Par o Full (del grupo, 30/12/2026): las usan la mesa ("Cómo se
// juega") y la lección de Aprender.

import { parseCards } from "@/lib/poker/cards"
import { CardBack, CardRow } from "./playing-card"

const H = ({ children }: { children: string }) => <h4 className="pt-1 font-semibold">{children}</h4>

export function ParFullRules() {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-col items-center gap-1.5 rounded-xl bg-muted p-3">
        <CardRow cards={parseCards("9h")} size="sm" />
        <div className="flex gap-1">
          <CardBack size="sm" />
          <CardBack size="sm" />
          <CardBack size="sm" />
        </div>
        <p className="text-xs text-muted-foreground">Una carta a la vista y tres tapadas</p>
      </div>
      <H>1. Las cartas</H>
      <p>
        Todos ponen luz. Se reparten <b>2 cartas</b> y después de a una hasta las <b>5</b>. Con 2, 3 y 4 cartas hay una vuelta de
        apuestas: habla primero la mano o el último que apostó.
      </p>
      <H>2. Abrir a par</H>
      <p>
        Con 5 cartas, desde la mano, se dice si se abre. Para apostar o subir hace falta <b>un par como la carta de la mesa, o
        mejor</b>. Con un 9 en la mesa sirve tener un 9, un par de 10 o más, o un doble par. El que no tiene puede pasar, pagar o
        irse, pero <b>no subir</b>.
      </p>
      <H>3. Abrir a full</H>
      <p>
        Se dan vuelta las tres tapadas y habla el que abrió a par. Ahora hace falta <b>full o mejor</b>, o{" "}
        <b>proyecto de escalera de color</b> (que te falte una).
      </p>
      <H>4. El cambio y el final</H>
      <p>
        Cada uno cambia <b>hasta 2 cartas</b> de su mano. Después hay una última vuelta, donde cualquiera puede apostar. Gana la{" "}
        <b>mejor mano de 5 entre las 9</b>: tus 5 y las 4 de la mesa, combinadas como quieras.
      </p>
      <H>No se miente con la apertura</H>
      <p>
        Cuando termina la mano, el que abrió <b>muestra con qué abrió</b>, aunque se hayan ido todos. Muestra solo esas cartas.
      </p>
      <H>Si nadie abre</H>
      <p>
        A par o a full, <b>se reparte de nuevo</b>: el pozo queda, no se pone otra luz y juegan solo los que seguían. Si están todos
        all-in, se dan las 5 cartas de una y se arranca por el par.
      </p>
    </div>
  )
}
