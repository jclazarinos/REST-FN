/**
 * RF-06 · El ÚNICO lugar que formatea fechas, horas y montos (ESLint prohíbe Intl y toLocale*String fuera de aquí).
 *
 * El backend guarda los instantes en UTC y trabaja con el día de Lima: la interfaz muestra SIEMPRE la hora de
 * America/Lima, aunque el equipo tenga otra zona configurada. Horas en 24 h ("20:30"): más cortas en una tablet y
 * iguales a como las envía Reservas. Montos en soles con 2 decimales ("S/ 1,234.50", el formato es-PE).
 */
const ZONA = 'America/Lima';
const IDIOMA = 'es-PE';

/** Entre "S/" y el monto va un espacio de no separación (U+00A0): un salto de línea nunca los separa. */
const soles = new Intl.NumberFormat(IDIOMA, {
  style: 'currency',
  currency: 'PEN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numero = new Intl.NumberFormat(IDIOMA, { maximumFractionDigits: 0 });
const cantidades = new Intl.NumberFormat(IDIOMA, { maximumFractionDigits: 3 });
const porcentaje = new Intl.NumberFormat(IDIOMA, {
  style: 'percent',
  maximumFractionDigits: 1,
});
const fecha = new Intl.DateTimeFormat(IDIOMA, {
  timeZone: ZONA,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const diaMes = new Intl.DateTimeFormat(IDIOMA, {
  timeZone: ZONA,
  day: '2-digit',
  month: '2-digit',
});
const hora = new Intl.DateTimeFormat(IDIOMA, {
  timeZone: ZONA,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const partesDelDia = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Un instante del backend (ISO 8601) o un Date. */
export type Instante = string | Date;

/** 12.5 → "S/ 12.50" · 1234.5 → "S/ 1,234.50" · -3 → "-S/ 3.00". */
export function formatearSoles(monto: number): string {
  return soles.format(monto);
}

/** Una cantidad entera: 1200 → "1,200". */
export function formatearNumero(cantidad: number): string {
  return numero.format(cantidad);
}

/** Una cantidad de insumo, con hasta 3 decimales: 0.5 → "0.5" · 5000 → "5,000". */
export function formatearCantidad(cantidad: number): string {
  return cantidades.format(cantidad);
}

/** Una fracción: 0.382 → "38.2%" · 1 → "100%". */
export function formatearPorcentaje(fraccion: number): string {
  return porcentaje.format(fraccion);
}

/** Instante → día en Lima: "18/12/2026". */
export function formatearFecha(instante: Instante): string {
  return fecha.format(aDate(instante));
}

/** Instante → día y mes en Lima, sin año: "18/12". */
export function formatearDiaMes(instante: Instante): string {
  return diaMes.format(aDate(instante));
}

/** Instante → hora en Lima, 24 h: "20:30". */
export function formatearHora(instante: Instante): string {
  return hora.format(aDate(instante));
}

/** Instante → "18/12/2026 20:30" en Lima. */
export function formatearFechaHora(instante: Instante): string {
  const d = aDate(instante);
  return `${fecha.format(d)} ${hora.format(d)}`;
}

/**
 * Un día sin hora (DateOnly del backend, p. ej. CartaDto.fecha "2026-12-20") → "20/12/2026".
 * NO pasa por Date: new Date("2026-12-20") es la medianoche UTC, que en Lima son las 19:00 del día ANTERIOR.
 */
export function formatearDia(dia: string): string {
  const [anio, mes, d] = partirDia(dia);
  return `${d}/${mes}/${anio}`;
}

/** El día de Lima de un instante, como lo esperan los endpoints con DateOnly: "2026-12-18". */
export function diaEnLima(instante: Instante): string {
  const partes = Object.fromEntries(
    partesDelDia.formatToParts(aDate(instante)).map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}`;
}

/** Hoy en Lima ("2026-12-18"), aunque en UTC ya sea mañana (de 19:00 a 23:59 en Lima). */
export function hoyEnLima(ahora: Date = new Date()): string {
  return diaEnLima(ahora);
}

/** ?fecha=AAAA-MM-DD válida y no futura (los pedidos no existen todavía); si no, hoy. */
export function leerFecha(valor: string | null, hoy: string): string {
  return valor && /^\d{4}-\d{2}-\d{2}$/.test(valor) && valor <= hoy ? valor : hoy;
}

/** ?fecha=AAAA-MM-DD que existe y es de este siglo, también futura (la agenda de reservas); si no, `siNo`. */
export function leerDia(valor: string | null, siNo: string): string {
  if (!valor || !/^20\d{2}-\d{2}-\d{2}$/.test(valor)) return siNo;
  const d = new Date(`${valor}T00:00:00Z`); // un 31 de febrero da una fecha inválida o se corre a marzo
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor) ? valor : siNo;
}

/** "2026-12-31" + 1 → "2027-01-01". Se cuenta en UTC: es un día, no un instante. */
export function sumarDias(dia: string, dias: number): string {
  const [anio, mes, d] = partirDia(dia).map(Number) as [number, number, number];
  return new Date(Date.UTC(anio, mes - 1, d + dias)).toISOString().slice(0, 10);
}

/** Un día y una hora de Lima ("2026-12-24", "20:30") como instante: Perú está en UTC−5 todo el año. */
export function instanteDeLima(dia: string, horaDelDia: string): Date {
  return new Date(`${dia}T${horaDelDia}:00-05:00`);
}

/** 1 → "1 persona" · 4 → "4 personas". */
export function contarPersonas(personas: number): string {
  return personas === 1 ? '1 persona' : `${personas} personas`;
}

/**
 * Los instantes del backend llevan zona ("…Z"). Si alguno llegara sin ella, se toma como UTC (así guarda el backend):
 * el navegador lo tomaría como hora local del equipo y la correría.
 */
function aDate(instante: Instante): Date {
  if (instante instanceof Date) return instante;
  const conZona = /(Z|[+-]\d{2}:?\d{2})$/i.test(instante) ? instante : `${instante}Z`;
  const d = new Date(conZona);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Instante inválido: "${instante}"`);
  return d;
}

function partirDia(dia: string): [string, string, string] {
  const [, anio, mes, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia) ?? [];
  if (!anio || !mes || !d) throw new RangeError(`Día inválido (se espera AAAA-MM-DD): "${dia}"`);
  return [anio, mes, d];
}
