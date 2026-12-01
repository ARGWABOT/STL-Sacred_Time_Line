// Lo que dejó cada corrida de «Auto-run» (pedido pd_auto_qa, trozo 5), para que el director compare sus capturas en la revisión
// (la persona no las revisa, nmx3p7n8btit): su guion, cómo terminó y cada captura con lo que debe mostrar. Vale para
// cualquier proyecto con guiones. En este computador y fuera de git, una carpeta por proyecto (.estudio/auto/<proyecto>/): su
// lista (corridas.jsonl) y una carpeta por corrida con sus imágenes, con tope; al sacar el proyecto del Studio se va entera
// (proyectos.ts › queSeBorra). Lo guarda estudio/servidor/autoRun.ts y lo dice la bandeja en la entrega de su misión.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AccionQa, FallaQa } from './autoQa.ts';

/** Cuántas corridas se guardan de cada proyecto: primero salen las que su mismo paso ya repitió. */
const CORRIDAS_POR_PROYECTO = 20;

export interface CorridaDeAuto {
  id: string;
  proyecto: string;
  mision: string;
  /** El número del paso, desde 0. */
  paso: number;
  guion: AccionQa[];
  inicio: string;
  /** Null mientras corre: si se queda así, el Studio se apagó a la mitad. */
  fin: string | null;
  ok: boolean;
  falla?: FallaQa;
  /** Los archivos, por su nombre dentro de la carpeta de la corrida. */
  capturas: { accion: number; espera: string; archivo: string }[];
  /** La página al detenerse, si falló y se alcanzó a ver. */
  quedo?: string;
  /** Solo en las corridas de antes del 30 de noviembre de 2026 (nmx3p7n8btit), cuando la persona confirmaba las capturas: se conserva y nadie la usa. */
  persona?: { cuando: string; coincide: boolean };
}

const limpio = (s: string) => s.replace(/[^\w.-]+/g, '_').replace(/^\.+/, '_') || '_';

/** La carpeta de las corridas de un proyecto. */
export const carpetaDeAuto = (raiz: string, proyecto: string): string => join(raiz, '.estudio', 'auto', limpio(proyecto));
/** La carpeta de las imágenes de una corrida. */
export const carpetaDeCorrida = (raiz: string, proyecto: string, id: string): string => join(carpetaDeAuto(raiz, proyecto), limpio(id));
const lista = (raiz: string, proyecto: string) => join(carpetaDeAuto(raiz, proyecto), 'corridas.jsonl');

/** Las corridas guardadas de un proyecto, de la más vieja a la más nueva; una línea que no se entiende se salta. */
export function leerAuto(raiz: string, proyecto: string): CorridaDeAuto[] {
  const archivo = lista(raiz, proyecto);
  if (!existsSync(archivo)) return [];
  return readFileSync(archivo, 'utf-8').split('\n').flatMap((l) => {
    try {
      const x = JSON.parse(l) as CorridaDeAuto;
      return x && typeof x.id === 'string' && typeof x.mision === 'string' && Number.isInteger(x.paso) && Array.isArray(x.capturas) && x.proyecto === proyecto ? [x] : [];
    } catch {
      return [];
    }
  });
}

/** Las que salen al pasar del tope: de la más vieja a la más nueva, primero las que su paso ya repitió. Pura. */
export function autoQueSobran(todas: readonly CorridaDeAuto[], tope = CORRIDAS_POR_PROYECTO): Set<string> {
  const ultima = new Map(todas.map((c) => [`${c.mision}#${c.paso}`, c.id]));
  const repetida = (c: CorridaDeAuto) => ultima.get(`${c.mision}#${c.paso}`) !== c.id;
  return new Set([...todas.filter(repetida), ...todas.filter((c) => !repetida(c))].slice(0, Math.max(0, todas.length - tope)).map((c) => c.id));
}

/**
 * Guarda una corrida, o la cambia si ya estaba, y saca las que sobran con sus imágenes. La lista, de una vez, en un archivo
 * nuevo que reemplaza al viejo: nunca queda a medio escribir.
 */
export function guardarAuto(raiz: string, c: CorridaDeAuto): void {
  const antes = leerAuto(raiz, c.proyecto);
  const todas = antes.some((x) => x.id === c.id) ? antes.map((x) => (x.id === c.id ? c : x)) : [...antes, c];
  const sobran = autoQueSobran(todas);
  const quedan = todas.filter((x) => !sobran.has(x.id));
  const carpeta = carpetaDeAuto(raiz, c.proyecto);
  const archivo = lista(raiz, c.proyecto);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(`${archivo}.nuevo`, quedan.map((x) => `${JSON.stringify(x)}\n`).join(''), 'utf-8');
  renameSync(`${archivo}.nuevo`, archivo);
  const conservar = new Set(quedan.map((x) => limpio(x.id)));
  for (const d of readdirSync(carpeta, { withFileTypes: true })) {
    if (d.isDirectory() && !conservar.has(d.name)) rmSync(join(carpeta, d.name), { recursive: true, force: true });
  }
}

/**
 * El veredicto de la última corrida de un paso, para la línea que lo dice bajo el paso de la misión (pd_auto_hazlo_tu,
 * nmx53fupltit): pasó, o dónde y por qué se detuvo. `total`: cuántas acciones tenía. Sin `falla`, la que se detuvo no dijo por qué.
 */
export interface VeredictoDeAuto { ok: boolean; total: number; fin: string; falla?: FallaQa }

/**
 * El veredicto de la última corrida de ese paso, o null: si nunca corrió, si la última quedó a la mitad (o sigue corriendo) o si
 * el guion del paso cambió después (`guion`, el de hoy en el plan): esa corrida ya no prueba el paso de ahora. Pura.
 */
export function veredictoDelPaso(corridas: readonly CorridaDeAuto[], mision: string, paso: number, guion: unknown): VeredictoDeAuto | null {
  const delPaso = corridas.filter((c) => c.mision === mision && c.paso === paso);
  const c = delPaso[delPaso.length - 1];
  if (!c?.fin || JSON.stringify(guion) !== JSON.stringify(c.guion)) return null;
  return { ok: c.ok, total: c.guion.length, fin: c.fin, ...(!c.ok && c.falla ? { falla: c.falla } : {}) };
}

/**
 * Lo que la bandeja dice de los guiones de una misión: de cada paso con guion (o que ya corrió uno), su última corrida: cómo
 * terminó y cada captura con lo que debe mostrar, para abrirla y compararla. Un guion que nunca
 * corrió, uno que se detuvo y uno que quedó a la mitad se dicen como son. `esta`: si el archivo sigue ahí.
 */
export function autoEnLaBandeja(corridas: readonly CorridaDeAuto[], m: { id: string; pasos: readonly unknown[] }, enDisco: (c: CorridaDeAuto, archivo: string) => string, esta: (ruta: string) => boolean = existsSync): string[] {
  const guionDe = (i: number) => {
    const p = m.pasos[i];
    return p && typeof p === 'object' && 'auto' in p && p.auto !== undefined ? p.auto : undefined;
  };
  const suyas = corridas.filter((c) => c.mision === m.id);
  const pasos = [...new Set([...m.pasos.keys()].filter((i) => guionDe(i) !== undefined).concat(suyas.map((c) => c.paso)))].sort((a, b) => a - b);
  return pasos.flatMap((i) => {
    const delPaso = suyas.filter((c) => c.paso === i);
    const c = delPaso[delPaso.length - 1];
    if (!c) return [`- Step ${i + 1} carries its script (Auto-run) and it never ran on this computer, so there are no captures: the step stands only on what the person says. Do not write that it was played.`];
    const veces = delPaso.length > 1 ? ` (${delPaso.length} runs kept; the last one)` : '';
    const otro = JSON.stringify(guionDe(i)) !== JSON.stringify(c.guion) ? ' The step’s script changed after that run: its captures are of the earlier one.' : '';
    const imagen = (archivo: string) => {
      const ruta = enDisco(c, archivo);
      return esta(ruta) ? ruta : `${ruta} (no longer on this computer: it cannot be compared)`;
    };
    const capturas = c.capturas.map((x) => `    Action ${x.accion}, it should show «${x.espera}»: ${imagen(x.archivo)}`);
    if (!c.fin) return [`- Step ${i + 1}: its script (Auto-run) started on ${c.inicio} and did not end${veces}: the Studio was turned off halfway. It proves nothing.${otro}`];
    if (!c.ok) {
      const donde = c.falla?.accion ? `stopped at action ${c.falla.accion} of ${c.guion.length}` : 'did not start';
      return [
        `- Step ${i + 1}: its script (Auto-run) ${donde}${veces}, ${c.fin}: ${c.falla ? `${c.falla.codigo} ${JSON.stringify(c.falla.datos)}` : 'without saying why'}. It is not a proof that the step works: find out whether the app fails or the script is wrong.${otro}`,
        ...capturas,
        ...(c.quedo ? [`    How the page was when it stopped: ${imagen(c.quedo)}`] : []),
      ];
    }
    return [
      `- Step ${i + 1} played its script (Auto-run) to the end${veces}, ${c.fin}. Its captures are yours to compare, never the person's. That it ended does not say that it is right: open each capture, compare it with what it should show and say in your review what you saw.${otro}`,
      ...capturas,
    ];
  });
}
