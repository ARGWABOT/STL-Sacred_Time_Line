// Cómo terminó cada orden que la persona corrió desde un paso («Correr aquí»), guardado para la revisión siguiente (pedido
// pd_salida_guardada): su código y el final de su salida, con los secretos ya tapados (terminalOculta.ts › enmascarar). Vivía
// solo en la memoria del servidor, y las reglas dicen que el director la lee. Una línea JSON por corrida, en este
// computador y fuera de git (.estudio/corridas.jsonl), con su proyecto: al sacarlo del Studio se van con él (proyectos.ts ›
// HISTORIAS). La bandeja la muestra en su entrega, con cómo se marcó el paso.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const ARCHIVO_CORRIDAS = join('.estudio', 'corridas.jsonl');
/** Cuánto se guarda: de cada salida, el final (donde está lo que falló); de cada proyecto, sus últimas corridas. */
const SALIDA_GUARDADA = 20_000;
const CORRIDAS_POR_PROYECTO = 60;

export interface CorridaGuardada {
  id: string;
  proyecto: string;
  mision: string;
  /** El número del paso, desde 0. */
  paso: number;
  orden: string;
  codigo: number | null;
  salida: string;
  inicio: string;
  fin: string;
}

/** Las corridas guardadas, de la más vieja a la más nueva; una línea que no se entiende se salta. */
export function leerCorridas(raiz: string, proyecto?: string): CorridaGuardada[] {
  const archivo = join(raiz, ARCHIVO_CORRIDAS);
  if (!existsSync(archivo)) return [];
  return readFileSync(archivo, 'utf-8').split('\n').flatMap((l) => {
    try {
      const x = JSON.parse(l) as CorridaGuardada;
      return x && typeof x.mision === 'string' && Number.isInteger(x.paso) && (!proyecto || x.proyecto === proyecto) ? [x] : [];
    } catch {
      return [];
    }
  });
}

/** Guarda una corrida que terminó. De una vez, en un archivo nuevo que reemplaza al viejo: nunca queda a medio escribir. */
export function guardarCorrida(raiz: string, c: CorridaGuardada): void {
  const { id, proyecto, mision, paso, orden, codigo, salida, inicio, fin } = c;
  const nueva = { id, proyecto, mision, paso, orden, codigo, salida: salida.length > SALIDA_GUARDADA ? `…${salida.slice(-SALIDA_GUARDADA)}` : salida, inicio, fin };
  const todas = [...leerCorridas(raiz), nueva];
  const delProyecto = todas.filter((x) => x.proyecto === proyecto);
  const sobran = new Set(delProyecto.slice(0, Math.max(0, delProyecto.length - CORRIDAS_POR_PROYECTO)));
  const archivo = join(raiz, ARCHIVO_CORRIDAS);
  mkdirSync(join(raiz, '.estudio'), { recursive: true });
  writeFileSync(`${archivo}.nuevo`, todas.filter((x) => !sobran.has(x)).map((x) => `${JSON.stringify(x)}\n`).join(''), 'utf-8');
  renameSync(`${archivo}.nuevo`, archivo);
}

/**
 * Lo que la bandeja dice de las órdenes de una misión: de cada paso con orden, su última corrida (cómo terminó y las
 * últimas líneas de su salida) y cómo se marcó: solo, al terminar bien, o con «Done». Sin corridas guardadas, nada. Pura.
 */
export function corridasEnLaBandeja(corridas: readonly CorridaGuardada[], mision: string, marcas: { hechos: readonly number[]; solos?: readonly number[] }, lineas = 6): string[] {
  const suyas = corridas.filter((c) => c.mision === mision);
  return [...new Set(suyas.map((c) => c.paso))].sort((a, b) => a - b).flatMap((paso) => {
    const delPaso = suyas.filter((c) => c.paso === paso);
    const c = delPaso[delPaso.length - 1];
    const marca = !marcas.hechos.includes(paso) ? 'the step is not marked' : marcas.solos?.includes(paso) ? 'the step marked itself when it ended well' : 'the person marked the step («Done»)';
    const fin = c.codigo === 0 ? 'ended well (exit code 0)' : `failed (exit code ${c.codigo ?? 'none: it did not start or was cut'})`;
    const final = c.salida.replace(/\r\n?/g, '\n').trimEnd().split('\n').slice(-lineas);
    return [
      `- Step ${paso + 1} ran «${c.orden}» from the step${delPaso.length > 1 ? ` (${delPaso.length} times; the last one)` : ''}: ${fin}, ${c.fin}; ${marca}. Its saved output is the line «${c.id}» of ${ARCHIVO_CORRIDAS.replaceAll('\\', '/')}; it ends with:`,
      ...final.map((l) => `    ${l}`),
    ];
  });
}
