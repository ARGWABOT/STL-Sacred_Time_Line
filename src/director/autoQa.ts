/**
 * El guion de «Auto-run» (pedido pd_auto_qa, nota nmwzmdf32tit; adelantado por nmx0tiv8utit): lo que el Studio hará por la
 * persona en la aplicación del proyecto, en la pestaña de QA, para comprobar un paso. Aquí, lo puro: el formato y su
 * validación; lo corre tools/director/reproducirQa.ts, con el botón «Auto-run» de la pestaña de QA, y lo que deja cada corrida
 * lo guarda corridasDeAuto.ts para que el director compare las capturas. Cómo se escribe: plan-formats.md › «The script of a step».
 *
 * Es una lista cerrada de acciones, sin código de ninguna clase: ir a una ruta de la misma aplicación, oprimir, escribir,
 * esperar y capturar. Lo que se oprime o se llena se dice por su nombre a la vista, nunca por un selector ni un guion de
 * página, y solo vale en un paso con su `atajo`, que siempre es una dirección de este computador, o cuyo botón lleva a una
 * página publicada del proyecto (`paginasPublicadas`, del plan; nota nmx3lzlirtit): ahí no hay puerta que abrir, no se sale de
 * su dirección y solo se mira y se oprime, porque lo que se escribe o se acepta en una página de internet llega a otros.
 */
import { esDireccionLocal, problemaDelAtajo, type AtajoDelPaso } from './atajo.ts';
import { esPaginaPublicada, type PaginaDelGuion } from './paginasPublicadas.ts';

/**
 * «Auto-run», solo en la copia de desarrollo (decisión nmxcmtpgutit y comentario nmxcm1aretit, 7 de diciembre de 2026: se
 * publica la 0.1.8 sin él hasta probarlo en otros proyectos). Fuera de ella no hay botón ni línea de veredicto, sus rutas
 * rehúsan y la bandeja no pide guiones; en ella, todo sigue como antes. Puro.
 */
export const autoRunEnEstaCopia = (copiaDeDesarrollo: boolean | undefined): boolean => copiaDeDesarrollo === true;

/** Lo que se oprime o se llena, como se ve en pantalla. `numero`: cuál, si hay varios con el mismo nombre (desde 1). */
export interface ObjetivoQa {
  que: 'boton' | 'enlace' | 'campo' | 'texto';
  nombre: string;
  numero?: number;
}

export type AccionQa =
  | { hace: 'ir'; ruta: string }
  /** `acepta`: si con ese clic la página pregunta («¿Seguro?»), se acepta; sin él, el guion se detiene (nmx0u7kqltit). */
  | { hace: 'clic'; en: ObjetivoQa; acepta?: true }
  | { hace: 'escribir'; en: ObjetivoQa; texto: string }
  | { hace: 'esperar'; ve: string; segundos?: number }
  | { hace: 'captura'; espera: string };

/** Las claves de cada acción: una que no está aquí no vale, así que no hay por dónde colar código. */
const CLAVES: Record<AccionQa['hace'], { pide: string[]; puede: string[] }> = {
  ir: { pide: ['ruta'], puede: [] },
  clic: { pide: ['en'], puede: ['acepta'] },
  escribir: { pide: ['en', 'texto'], puede: [] },
  esperar: { pide: ['ve'], puede: ['segundos'] },
  captura: { pide: ['espera'], puede: [] },
};
/**
 * Por qué se detuvo un guion: su código y sus datos, que la interfaz dice en su idioma (`qa.auto.falla.<código>`). Quien lo
 * corre nunca escribe la frase. `que` es uno de los de ObjetivoQa, que la interfaz también traduce.
 */
export const FALLAS_QA = [
  'guionInvalido', 'sinNavegador', 'navegadorNoArranca', 'navegadorSeDetuvo', 'puertaNoAbre', 'saleDeLaApp', 'otraVentana', 'pregunto',
  'noAbre', 'noTerminaDeCargar', 'noSeVio', 'noEsta', 'repetido', 'numeroDeMas', 'desactivado', 'fueraDeVista', 'tapado',
  'campoSecreto', 'noSeEscribe', 'otroFoco',
] as const;
export type CodigoDeFalla = (typeof FALLAS_QA)[number];
export type DatosDeFalla = Record<string, string | number>;
/** `accion`: la que falló, contada desde 1; 0, si no llegó a la primera. */
export interface FallaQa { accion: number; codigo: CodigoDeFalla; datos: DatosDeFalla }

/** Lo que lanza quien corre el guion cuando se detiene. */
export class FallaDelGuion extends Error {
  codigo: CodigoDeFalla;
  datos: DatosDeFalla;
  constructor(codigo: CodigoDeFalla, datos: DatosDeFalla = {}) {
    super(codigo);
    this.codigo = codigo;
    this.datos = datos;
  }
}

/** Lo que falló, con su código: lo que no lanzó el guion es que el navegador se detuvo, con lo que dijo. Pura. */
export const fallaDe = (e: unknown, accion: number): FallaQa =>
  e instanceof FallaDelGuion ? { accion, codigo: e.codigo, datos: e.datos } : { accion, codigo: 'navegadorSeDetuvo', datos: { detalle: e instanceof Error ? e.message : String(e) } };

const OBJETIVOS = ['boton', 'enlace', 'campo', 'texto'];

/** Lo más que lleva un guion y cada texto suyo: más largo, es otra misión. */
const MAX_ACCIONES = 20;
const MAX_TEXTO = 200;
const MAX_SEGUNDOS = 30;

/** Lo que nunca se escribe en un guion: queda en el plan, que va en git (el titular lo confirmó, nota nmx0z2es7tit). */
const CAMPO_SECRETO = /passw|contrase|\bclave\b|\bsecret|\btoken\b|\bapi.?key\b|\bpin\b|\bcv[vc]\b|tarjeta de cr|credit.?card|card.?num|n[uú]mero de (?:la )?tarjeta/i;

/**
 * Si un campo de la página guarda una clave o una tarjeta, diga lo que diga su nombre: por su tipo, por su autocompletado o
 * por cómo se llama por dentro. `atributos`: los de su elemento, en pares (`['type', 'password', …]`), como los da el navegador.
 */
export function esCampoSecreto(nombre: string, atributos: string[]): boolean {
  const a = new Map<string, string>();
  for (let i = 0; i + 1 < atributos.length; i += 2) a.set(atributos[i].toLowerCase(), atributos[i + 1]);
  if ((a.get('type') ?? '').trim().toLowerCase() === 'password') return true;
  if (/(?:^|\s)(?:cc-[a-z-]+|(?:current|new)-password|one-time-code)(?:\s|$)/i.test(a.get('autocomplete') ?? '')) return true;
  // «card-number», «card_number» y «cardNumber» se leen como «card number»
  const palabras = (x: string) => x.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_.[\]]+/g, ' ');
  return [nombre, ...['name', 'id', 'placeholder', 'aria-label', 'title'].map((k) => palabras(a.get(k) ?? ''))].some((x) => CAMPO_SECRETO.test(x));
}
/** Código disfrazado de texto. */
const CODIGO = /javascript:|data:text|<\s*\/?\s*[a-z!]|\$\{|=>|\bfunction\s*\(|\b(?:document|window)\./i;

const frase = (x: unknown): x is string => typeof x === 'string' && !!x.trim() && x.length <= MAX_TEXTO && !/[\r\n]/.test(x);

function problemaDelTexto(x: unknown, clave: string): string | null {
  if (!frase(x)) return `su \`${clave}\` no es una frase de una línea, de 1 a ${MAX_TEXTO} caracteres`;
  return CODIGO.test(x) ? `su \`${clave}\` lleva código: un guion solo dice lo que se ve y lo que se hace` : null;
}

function problemaDelObjetivo(en: unknown): string | null {
  if (!en || typeof en !== 'object' || Array.isArray(en)) return 'su `en` no es { que, nombre, numero? }';
  const o = en as Record<string, unknown>;
  const sobra = Object.keys(o).find((k) => !['que', 'nombre', 'numero'].includes(k));
  if (sobra) return `su \`en\` lleva «${sobra}», que no existe`;
  if (typeof o.que !== 'string' || !OBJETIVOS.includes(o.que)) return `su \`en.que\` no es uno de ${OBJETIVOS.map((x) => `«${x}»`).join(', ')}`;
  if (o.numero !== undefined && (!Number.isInteger(o.numero) || Number(o.numero) < 1 || Number(o.numero) > 50)) return 'su `en.numero` no es un entero de 1 a 50';
  return problemaDelTexto(o.nombre, 'en.nombre');
}

/** Lo que le falta a una ruta de una página publicada: ser de su mismo origen y de dentro de ella. */
function problemaDeLaRuta(ruta: string, pagina: PaginaDelGuion): string | null {
  if (!ruta.startsWith('/') || /^\/[/\\]/.test(ruta) || /[\\\s]/.test(ruta)) return 'su `ruta` no es una ruta de la página publicada';
  const u = new URL(ruta, pagina.base);
  let camino = u.pathname;
  try {
    camino = decodeURIComponent(camino);
  } catch {
    return 'su `ruta` no se puede leer';
  }
  return !esPaginaPublicada(u.href, [pagina.base]) || camino.split(/[/\\]/).includes('..') ? 'su `ruta` sale de la página publicada del paso' : null;
}

function problemaDeLaAccion(a: unknown, atajo: AtajoDelPaso, pagina?: PaginaDelGuion): string | null {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return 'no es un objeto con su `hace`';
  const x = a as Record<string, unknown>;
  if (typeof x.hace !== 'string' || !Object.hasOwn(CLAVES, x.hace)) return `su \`hace\` no es una de ${Object.keys(CLAVES).map((k) => `«${k}»`).join(', ')}`;
  const { pide, puede } = CLAVES[x.hace as AccionQa['hace']];
  const falta = pide.find((k) => x[k] === undefined);
  if (falta) return `le falta \`${falta}\``;
  const sobra = Object.keys(x).find((k) => k !== 'hace' && !pide.includes(k) && !puede.includes(k));
  if (sobra) return `lleva «${sobra}», que no es de «${x.hace}»`;
  for (const k of ['ruta', 'texto', 've', 'espera']) {
    const p = x[k] === undefined ? null : problemaDelTexto(x[k], k);
    if (p) return p;
  }
  if (x.en !== undefined) {
    const p = problemaDelObjetivo(x.en);
    if (p) return p;
  }
  if (x.acepta !== undefined && x.acepta !== true) return 'su `acepta` no es `true`: sin él, una pregunta de la página no se acepta';
  if (pagina) {
    if (x.hace === 'escribir') return 'escribe en una página publicada: ahí solo se mira y se oprime, porque lo que se escribe llega a otros';
    if (x.acepta !== undefined) return 'acepta una pregunta de una página publicada: contestarla es de la persona';
    if (x.hace === 'ir') return problemaDeLaRuta(String(x.ruta), pagina);
  } else if (x.hace === 'ir') {
    // Solo una ruta de la misma aplicación, y nunca la de la puerta: abrir o cerrar la sesión es del Studio
    const ruta = String(x.ruta);
    if (!ruta.startsWith('/') || /^\/[/\\]/.test(ruta) || /[\\\s]/.test(ruta)) return 'su `ruta` no es una ruta de la aplicación del atajo («/pedidos»)';
    const u = new URL(ruta, atajo.url);
    if (u.origin !== new URL(atajo.url).origin || !esDireccionLocal(u.href)) return 'su `ruta` sale de la aplicación del atajo';
    let camino = u.pathname;
    try {
      camino = decodeURIComponent(camino);
    } catch {
      return 'su `ruta` no se puede leer';
    }
    if (/^\/+__stl(?:\/|$)/i.test(camino)) return 'su `ruta` es la de la puerta: la sesión la abre y la cierra el Studio';
  }
  if (x.hace === 'escribir') {
    const en = x.en as ObjetivoQa;
    if (en.que !== 'campo') return 'escribe en algo que no es un «campo»';
    if (CAMPO_SECRETO.test(en.nombre)) return 'escribe en un campo secreto: un guion queda en el plan y nunca lleva una clave';
  }
  if (x.segundos !== undefined && (!Number.isInteger(x.segundos) || Number(x.segundos) < 1 || Number(x.segundos) > MAX_SEGUNDOS)) return `sus \`segundos\` no son un entero de 1 a ${MAX_SEGUNDOS}`;
  return null;
}

/** Desde cuándo vale la regla de abajo en el validador (una misión cuenta por su `vigente`): lo escrito antes es historia. */
export const CAPTURAS_DEL_DIRECTOR_DESDE = '2026-11-30T20:10:00.000Z';

const PIDE_MIRARLAS = /(?<!director\s)(?<![\p{L}\d])(?:compare|check|confirm|review|look\s+at|say\s+(?:whether|if)|compara|confirma|revisa|comprueba|mira|di\s+si)(?![\p{L}\d])[^.;:!?]{0,40}?(?<![\p{L}\d])(?:captures|screenshots|capturas)(?![\p{L}\d])/iu;

/**
 * ¿Un paso con su guion le pide a la persona revisar las capturas de «Auto-run»? (nmx3p7n8btit, 30 de noviembre de 2026: quien
 * audita es el director.) Lo dicho entre «» es de la aplicación y no cuenta. Pura: la usa `validarPlan`.
 */
export function pideRevisarCapturas(p: { texto?: unknown; detalle?: unknown; opciones?: unknown }): boolean {
  const frases = (x: unknown) => (Array.isArray(x) ? x : [x]).filter((f): f is string => typeof f === 'string').map((f) => f.replace(/«[^»]*»/g, '«»'));
  return [...frases(p.texto), ...frases(p.detalle)].some((f) => PIDE_MIRARLAS.test(f)) || frases(p.opciones).some((f) => /(?<![\p{L}\d])(?:captures|screenshots|capturas)(?![\p{L}\d])/iu.test(f));
}

/** Lo que le falta al guion de un paso para valer, o null; `pagina`, la publicada de su botón (paginaDelGuion). Pura: la usa `validarPlan`. */
export function problemaDelGuion(auto: unknown, atajo: unknown, pagina?: PaginaDelGuion): string | null {
  const sinLugar = pagina ? atajo !== undefined || !esPaginaPublicada(pagina.url, [pagina.base]) : !!problemaDelAtajo(atajo);
  if (sinLugar) return 'va sin un `atajo` que valga ni un botón a una de sus `paginasPublicadas`: solo corre en la aplicación del proyecto, en este computador, o en esa página';
  if (!Array.isArray(auto) || !auto.length) return 'no es una lista de acciones';
  if (auto.length > MAX_ACCIONES) return `trae ${auto.length} acciones: son de 1 a ${MAX_ACCIONES}`;
  for (const [i, a] of auto.entries()) {
    const p = problemaDeLaAccion(a, atajo as AtajoDelPaso, pagina);
    if (p) return `su acción ${i + 1} ${p}`;
  }
  // Sin una captura al final nadie ve cómo quedó
  if ((auto[auto.length - 1] as AccionQa).hace !== 'captura') return 'no termina con una «captura», que dice lo que se espera ver';
  return null;
}
