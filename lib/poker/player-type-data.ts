// Generado por scripts/lab/player-type.ts (ref 160 80): no editar a mano.
// Bots Difícil en mesas alternadas con bots Media. Por cantidad de jugadores (2, 3, 4…): [parte de las
// manos que juega, parte de las veces que pone fichas apostando o subiendo].
export const PLAYER_TYPE_REF: Record<string, readonly (readonly [number, number])[]> = {
  "luz:holdem:long": [[0.76, 0.82], [0.61, 0.70], [0.56, 0.63], [0.41, 0.60], [0.36, 0.63]],
  "luz:holdem:short": [[0.80, 0.79], [0.59, 0.68], [0.59, 0.62], [0.45, 0.60], [0.37, 0.63]],
  "luz:omaha:long": [[0.84, 0.79], [0.67, 0.69], [0.64, 0.56], [0.47, 0.57], [0.36, 0.56]],
  "luz:omaha:short": [[0.86, 0.82], [0.66, 0.64], [0.63, 0.63], [0.51, 0.50], [0.36, 0.51]],
  "luz:manhattan:long": [[0.81, 0.77], [0.64, 0.66], [0.62, 0.64], [0.47, 0.54], [0.38, 0.59]],
  "luz:manhattan:short": [[0.80, 0.77], [0.68, 0.65], [0.68, 0.64], [0.51, 0.52]],
  "ciegas:holdem:long": [[0.88, 0.56], [0.63, 0.48], [0.51, 0.62], [0.35, 0.60], [0.25, 0.61]],
  "ciegas:holdem:short": [[0.92, 0.53], [0.66, 0.49], [0.50, 0.45], [0.39, 0.50], [0.33, 0.49]],
  "ciegas:omaha:long": [[0.93, 0.55], [0.62, 0.49], [0.48, 0.49], [0.40, 0.49], [0.33, 0.50]],
  "ciegas:omaha:short": [[0.97, 0.53], [0.65, 0.48], [0.51, 0.49], [0.38, 0.46], [0.33, 0.49]],
  "ciegas:manhattan:long": [[0.87, 0.52], [0.64, 0.50], [0.49, 0.49], [0.41, 0.44], [0.34, 0.47]],
  "ciegas:manhattan:short": [[0.90, 0.50], [0.66, 0.52], [0.50, 0.45], [0.40, 0.47]],
}
