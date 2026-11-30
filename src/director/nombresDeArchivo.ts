// Los nombres de archivo que la persona lee, también en el idioma de su interfaz (nota de voz del titular nmx3iefp4tit, 30 de
// noviembre de 2026: con la interfaz en inglés, un documento del director se llamó «agente-comercial-robi.md» y citaba un
// archivo del repositorio por su nombre en español). textosEnOtroIdioma leía los textos y los documentos, pero un nombre de
// archivo es corto y no trae palabras comunes: ninguna ventana lo delataba. El idioma en que la persona habla en sus notas
// no cuenta: aquí solo entra el de la interfaz. Puro.
import { en } from '../../estudio/src/textos/en.ts';
import { es } from '../../estudio/src/textos/es.ts';
import type { Plan } from './director.ts';
import type { Idioma } from './idioma.ts';

const simple = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const lista = (x: string) => new Set(x.split(/\s+/).filter(Boolean));

/** Palabras que valen en los dos idiomas, o que en español se usan tal cual: no delatan a ninguno. */
const DE_LOS_DOS = lista(`
  actual base bola central chico global las late leas lee leer les leo lote los luego mal mil par pie plena pon posterior primer principal
  probable red sal sale salvo sea ser sin solar solo solos sonar son tan tal tape tome tone vale ven via villa vista zona agenda cargo
  capital cite clave cola come complete continue cede dado dele dime dio dos den don done era eres des del explore describe formula
  gaste haz largo limite manual marque marco mas mis nada modular norma once papel pare pase pause pixel planes plano plaza pose pule
  regular rueda sierra sole taller total toque trace tres unir venta versus todo corral cancel cases case color control criteria
  data extra footer header horizon hover icon internal interface baseline banner browser box bubble idea link million online or per
  photo photos portal prior queue server service session slope timeline wide zone animation no a van me use dates date actor animal
  visible error final general hotel material natural original personal popular radio similar simple social taxi video virtual
  web website blog email marketing software hardware backend frontend login dashboard roadmap checklist feedback plugin streaming
  podcast test tests brief sprint demo app apps bug bugs chat kit landing mockup script scripts prompt prompts token tokens
  readme license changelog contributing claude agents skill skills index main package install security code conduct config home
`);

/** Palabras con que un documento de trabajo suele llamarse y que las interfaces no dicen. Ninguna vale en el otro idioma. */
const MAS_ES = lista(`
  agente agentes comercial comerciales ruta rutas auditoria auditorias idioma idiomas linea lineas mision misiones peticion peticiones
  redundancia redundancias autorreparacion casos caso fijo fijos reales estacion estaciones estable estudio guia guias guiones licencia
  licencias limpieza limpiezas aplicada orden ordenes voz voces palabras recepcion analitica visitas contexto enfoque entrega funciones
  instalacion sueltas canal unico piensa encargo decoradas fondo historia reglas regla reserva revision revisiones sonido sonidos
  trabajo permiso permisos urgencia mantenimiento niebla narrador entrada salida puerta puertas asistente cursos curso alumnos alumno
  bloques bloque didacticos columna imagenes imagen confirmaciones consistencia encuadre equipo equipos eolico escenario escenarios
  estilos tablas tabla creditos lanzamiento lecciones leccion ancho memoria migrar modelo modelos personaje piezas pieza escenas
  prueba pruebas refresco datos dato fotos foto verificar interfaces empresas empresa cliente clientes pago pagos factura facturas
  presupuesto contrato contratos propuesta propuestas pedido pedidos informe informes resumen plan_de diseno desarrollo requisitos
  alcance objetivo objetivos riesgos riesgo decision_de decisiones ventas compras inventario usuario usuarios proyecto proyectos
  tarea tareas reporte reportes borrador borradores notas apuntes ideas_de copia respaldo seguridad calidad diagnostico planteamiento
  cuando donde como porque hacia primero primeros despues antes nuevo nueva nuevos nuevas viejo ultima ultimo lista correo correos
  mensaje mensajes archivo archivos carpeta documento documentos ensayo tesis capitulo capitulos bibliografia metodologia estrategia
  simplificar atajos recorrido pestana paquete problemas recuperacion mejora mejoras ajuste ajustes cambio cambios comparacion
`);
const MAS_EN = lista(`
  commercial agent audit audits language languages route routes draft drafts report reports summary budget invoice invoices customer
  customers sales purchase purchases requirements scope goals risk risks proposal proposals request requests review reviews
  maintenance diagnosis approach lessons lesson course courses student students image images block blocks column columns style styles
  table tables launch memory refresh rule rules step steps first second third next last new old how why what when where the of and for
  with without guide guides story stories quality security backup copy notes chapter chapters thesis essay strategy methodology
  meeting minutes schedule contract contracts payment payments user users task tasks project projects improvement improvements
`);

const palabrasDe = (dic: object): Set<string> => {
  const s = new Set<string>();
  const ver = (v: unknown): void => {
    if (typeof v === 'string') for (const m of simple(v).match(/[a-z]{3,}/g) ?? []) s.add(m);
    else if (v && typeof v === 'object') Object.values(v).forEach(ver);
  };
  ver(dic);
  return s;
};
let cache: Record<Idioma, Set<string>> | undefined;
/** Las palabras que solo son de cada idioma: las que dice una interfaz y la otra no, más las de arriba. */
function propias(): Record<Idioma, Set<string>> {
  if (cache) return cache;
  const [deEs, deEn] = [palabrasDe(es), palabrasDe(en)];
  const solo = (mias: Set<string>, otras: Set<string>, mas: Set<string>, masOtras: Set<string>) =>
    new Set([...[...mias].filter((w) => !otras.has(w) && !masOtras.has(w)), ...mas].filter((w) => !DE_LOS_DOS.has(w)));
  return (cache = { es: solo(deEs, deEn, MAS_ES, MAS_EN), en: solo(deEn, deEs, MAS_EN, MAS_ES) });
}
/** Los finales que solo son de un idioma. «gestion», «cuestion» y las demás en -stion también son español. */
const FINAL: Record<Idioma, RegExp> = { es: /.{3}(?:cion|ciones|siones|miento|mientos|idades|idad)$/, en: /.{3}(?:[^s]tions?|ments?|ness|ship)$/ };

/** Las palabras de un nombre de archivo, sin su carpeta, su extensión ni su marca de idioma, también partidas por sus mayúsculas. */
const palabrasDelNombre = (ruta: string): string[] => {
  const nombre = ruta.replace(/^repo:/, '').split(/[\\/]/).at(-1) ?? '';
  const sin = nombre.replace(/(\.[a-z0-9]{1,5}){1,2}$/i, '');
  return sin.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').split(/[^\p{L}]+/u).map(simple).filter((w) => w.length > 2);
};

/**
 * Las palabras de un nombre de archivo que son del otro idioma, no del de la interfaz; vacío si ninguna. Un nombre propio, una
 * sigla o una palabra que vale en los dos no cuenta; `nombresPropios`, los del proyecto y su equipo. Pura.
 */
export function palabrasAjenas(ruta: string, idioma: Idioma | undefined, nombresPropios: readonly string[] = []): string[] {
  if (idioma !== 'en' && idioma !== 'es') return [];
  const otro: Idioma = idioma === 'en' ? 'es' : 'en';
  const marca = /\.(es|en)\.[a-z0-9]+$/i.exec(ruta)?.[1].toLowerCase();
  if (marca === idioma) return [];
  if (marca === otro) return [`.${otro}`];
  const libres = new Set(nombresPropios.flatMap((n) => simple(n).split(/[^a-z]+/)));
  const p = propias();
  return palabrasDelNombre(ruta).filter((w) => !libres.has(w) && !DE_LOS_DOS.has(w) && !p[idioma].has(w) && (p[otro].has(w) || FINAL[otro].test(w)));
}

/** Extensiones de documento: su nombre nunca se muestra en otro idioma. Las de código solo pasan en su formato de código. */
const DOCUMENTO = 'md|markdown|txt|rtf|docx?|odt|pdf|xlsx?|ods|csv|pptx?|odp|png|jpe?g|svg';
const CODIGO = 'ts|tsx|js|jsx|mjs|cjs|py|php|rb|go|rs|java|kt|cs|c|cpp|h|css|scss|html?|vue|svelte|json|ya?ml|toml|sql|sh|ps1|bat';

/** Los archivos que un texto nombra: entre «», comillas o `código` (pueden llevar espacios) o sueltos. Las direcciones y los bloques de código no cuentan. */
export function archivosNombrados(texto: string): string[] {
  const limpio = texto
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, ' ')
    .replace(/https?:\/\/[^\s)>»"]+/g, ' ')
    .replace(/\]\([^)]*\)/g, '] ');
  const salida = new Set<string>();
  const entero = new RegExp(`^[^\\n]{1,80}\\.(?:${DOCUMENTO}|(${CODIGO}))$`, 'i');
  const sinCitas = limpio.replace(/«([^«»\n]{1,90})»|“([^“”\n]{1,90})”|"([^"\n]{1,90})"|`([^`\n]{1,90})`/g, (todo, a, b, c, d) => {
    const citado = String(a ?? b ?? c ?? d).trim();
    const m = entero.exec(citado);
    if (!m) return d === undefined ? todo : ' ';
    // El código que se nombra en su formato de código es justo lo que se explica (documents.md › «No code symbols that confuse»)
    if (!(d !== undefined && m[1])) salida.add(citado);
    return ' ';
  });
  for (const m of sinCitas.matchAll(new RegExp(`[\\p{L}\\d_][\\p{L}\\d_./\\\\-]*\\.(?:${DOCUMENTO}|${CODIGO})(?![\\p{L}\\d_])`, 'giu'))) salida.add(m[0]);
  return [...salida];
}

export interface FallaDeNombre { donde: string; problema: string }

/**
 * Lo que una revisión no puede dejar: un documento nuevo del director con su nombre en otro idioma, y un texto que la persona
 * lee (las respuestas de esta revisión, el mensaje, lo avanzado, las misiones abiertas y los documentos nuevos) que muestra el
 * nombre de un archivo en otro idioma. Un documento que ya estaba en el plan guardado se queda como está: los sellados no se
 * tocan. Lo que se copia o se corre tal cual (`terminal`, `copiar`) no se mira. Pura.
 */
export function nombresEnOtroIdioma(
  plan: Pick<Plan, 'respuestas' | 'mensaje'> & Partial<Pick<Plan, 'misiones' | 'revisiones' | 'resumen' | 'documentos'>>,
  guardado: Partial<Pick<Plan, 'documentos'>> | null,
  desde: string,
  idioma: Idioma | undefined,
  leer: (ruta: string) => string | undefined,
  nombresPropios: readonly string[] = [],
): FallaDeNombre[] {
  if (idioma !== 'en' && idioma !== 'es') return [];
  const nombre = idioma === 'en' ? 'inglés' : 'español';
  const fuera: FallaDeNombre[] = [];
  const revisar = (donde: string, textos: (string | undefined)[]) => {
    for (const archivo of new Set(textos.flatMap((t) => archivosNombrados(t ?? '')))) {
      const ajenas = palabrasAjenas(archivo, idioma, nombresPropios);
      if (ajenas.length) fuera.push({ donde, problema: `muestra el nombre de archivo «${archivo}», que no está en ${nombre} (${ajenas.join(', ')}): di en ${nombre} qué es ese archivo y, si hay que abrirlo, llévala con su botón` });
    }
  };
  for (const [id, r] of Object.entries(plan.respuestas ?? {})) {
    if (r && r.cuando >= desde) revisar(id, [r.texto, r.destino?.etiqueta, ...(r.partes ?? []).flatMap((p) => [p.texto, p.destino?.etiqueta])]);
  }
  const mensaje: unknown = plan.mensaje;
  revisar('mensaje', [typeof mensaje === 'string' ? mensaje : (mensaje as { texto?: string } | null | undefined)?.texto]);
  const resumen = plan.resumen;
  if (resumen && (resumen.fecha ?? '') >= desde) revisar('resumen', [...(resumen.avanzamos ?? []), resumen.quedamos, resumen.alerta]);
  for (const m of plan.misiones ?? []) {
    if (plan.revisiones?.[m.id]?.veredicto === 'aprobada') continue;
    const pasos = (m.pasos ?? []).flatMap((p) => (typeof p === 'string' ? [p] : [p.texto, p.ir?.etiqueta, ...(Array.isArray(p.detalle) ? p.detalle : []), ...(Array.isArray(p.opciones) ? p.opciones : [])]));
    revisar(`misión ${m.id}`, [m.titulo, ...pasos, m.entrega]);
  }
  const yaEstaban = new Set((guardado?.documentos ?? []).map((d) => d.ruta));
  for (const d of plan.documentos ?? []) {
    if (yaEstaban.has(d.ruta) || !d.ruta.startsWith('docs/')) continue;
    const ajenas = palabrasAjenas(d.ruta, idioma, nombresPropios);
    if (ajenas.length) fuera.push({ donde: `documento ${d.ruta}`, problema: `es un documento nuevo con su nombre en otro idioma (${ajenas.join(', ')}): con la interfaz en ${nombre}, también el nombre del archivo va en ${nombre}; renómbralo (git mv) y cambia su ruta en el plan` });
    revisar(`documento ${d.ruta}`, [d.titulo, d.porQue, leer(d.ruta)]);
  }
  return fuera;
}
