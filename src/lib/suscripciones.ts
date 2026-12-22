// Fechas del calendario de suscripciones (funciones puras).

const dos = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-01" desplazado `n` meses. */
export function moverMes(mesISO: string, n: number): string {
  const [y, m] = mesISO.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

export function diasDelMes(mesISO: string): number {
  const [y, m] = mesISO.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Fecha de cobro dentro del mes (día 31 en un mes de 30 cae el 30). */
export function fechaCobro(mesISO: string, dia: number): string {
  return `${mesISO.slice(0, 8)}${dos(Math.min(dia, diasDelMes(mesISO)))}`;
}

/** Celdas del mes, semana de lunes a domingo; null = fuera del mes. */
export function celdasMes(mesISO: string): (number | null)[] {
  const [y, m] = mesISO.split("-").map(Number);
  const corrimiento = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const celdas: (number | null)[] = Array(corrimiento).fill(null);
  for (let d = 1; d <= diasDelMes(mesISO); d++) celdas.push(d);
  while (celdas.length % 7 !== 0) celdas.push(null);
  return celdas;
}
