// Las voces de Kokoro, locales y sin internet (tools/director/voz.py): lo puro, que usan el servidor
// (estudio/servidor/voz.ts) y la niebla de lectura (estudio/src/guiaLectura.ts). Nada de aquí toca el disco ni la red.
// Son las únicas voces del Studio (decisión del titular, 26 de octubre de 2026, nota de voz nmvpdu9zqtit: «nos quedamos con
// las voces de Kokoro, que serán las oficiales instalables con este»; las del sistema, que lee el navegador, y las demás
// se descartaron): sin una instalada, la niebla no lee y dice cómo instalarlas, nunca cae a otra voz en silencio.

/** Una voz de Kokoro instalada: `id` es `kokoro:<voz>`; `idioma`, el código corto (es, en). */
export type VozNatural = { id: string; nombre: string; idioma: string };

/**
 * Las voces del Studio, por idioma: tres, una femenina, una masculina y una neutra (nota de voz del titular nmvyq3g8atit, 1 de
 * noviembre de 2026; las de inglés, nmvzfsccjtit, 2 de noviembre, al oírlas). Las mismas de tools/director/voz.py › KOKORO_OFRECIDAS.
 */
export const VOCES_DEL_STUDIO: Record<string, readonly string[]> = {
  es: ['kokoro:ef_dora', 'kokoro:em_alex', 'kokoro:em_santa'],
  en: ['kokoro:af_sarah', 'kokoro:am_adam', 'kokoro:bm_george'],
};

/**
 * La voz con que llega el Studio, por idioma, la neutra de cada uno, de Kokoro (licencia Apache): Santa, la que eligió el
 * titular al oírlas el 26 de octubre de 2026 (misión t_elegir_voz_es), y George, la que eligió el 2 de noviembre
 * (t_elegir_voces_ingles). Quien elige otra de las tres en «Sonidos» la conserva.
 */
export const VOZ_NATURAL_POR_DEFECTO: Record<string, string> = {
  es: 'kokoro:em_santa',
  en: 'kokoro:bm_george',
};

/** ¿Es una de las tres que el Studio ofrece en ese idioma? Una guardada de cuando había más ya no lo es. Pura. */
const esDelStudio = (id: string | null | undefined, idioma: string): id is string => !!id && !!VOCES_DEL_STUDIO[idioma]?.includes(id);

/** Lo más largo que se lee de una vez con una voz (un bloque de la niebla cabe de sobra). */
export const MAX_TEXTO_VOZ = 6000;

const ID = /^kokoro:([A-Za-z0-9_.-]{1,80})$/;

/** ¿Este id es de una voz de Kokoro? Una voz del navegador o un id viejo de otro motor ya no lo es. */
export const esVozNatural = (id: string | null | undefined): id is string => !!id && ID.test(id);

/** El idioma de una voz por su id, sin consultar nada: Kokoro nombra `ef_dora` con la primera letra (e es español; a y b, inglés). null si no se reconoce. */
export function idiomaDeIdNatural(id: string | null | undefined): string | null {
  const m = id ? ID.exec(id) : null;
  if (!m) return null;
  return { e: 'es', a: 'en', b: 'en', f: 'fr', i: 'it', p: 'pt', j: 'ja', z: 'zh', h: 'hi' }[m[1][0]] ?? null;
}

/** El JSON que imprime `voz.py --lista`, o null si no lo es (basura delante, como un aviso de Python, no lo rompe). */
function datosDeLista(salida: string): { voces?: unknown; avisos?: unknown; falla?: unknown; detalle?: unknown } | null {
  try {
    return JSON.parse(salida.slice(salida.indexOf('{')));
  } catch {
    return null;
  }
}

/** La lista que imprime `voz.py --lista`, ya validada: lo que no sea una voz de Kokoro o no tenga su forma se descarta, nunca falla. Pura. */
export function leerListaVoces(salida: string): VozNatural[] {
  const lista = datosDeLista(salida)?.voces;
  if (!Array.isArray(lista)) return [];
  const vistas = new Set<string>();
  const voces: VozNatural[] = [];
  for (const v of lista as Partial<VozNatural>[]) {
    if (!v || typeof v.id !== 'string' || !esVozNatural(v.id) || vistas.has(v.id)) continue;
    const idioma = typeof v.idioma === 'string' && v.idioma ? v.idioma.slice(0, 2).toLowerCase() : idiomaDeIdNatural(v.id);
    if (!idioma) continue;
    vistas.add(v.id);
    voces.push({ id: v.id, nombre: typeof v.nombre === 'string' && v.nombre ? v.nombre : v.id, idioma });
  }
  return voces;
}

/** Los avisos de `voz.py --lista` (por qué no hay voces: falta el paquete o el modelo). Pura. */
export function leerAvisosVoces(salida: string): string[] {
  const avisos = datosDeLista(salida)?.avisos;
  return Array.isArray(avisos) ? avisos.filter((a): a is string => typeof a === 'string' && !!a.trim()).map((a) => a.trim()) : [];
}

/**
 * Kokoro está instalado pero su modelo no abrió (voz.py › listar, `"falla": "no_abre"`), con la causa real de Python; null
 * si lo que pasa es otra cosa (falta el paquete o los archivos). Así el Studio nunca dice «no están instaladas» de unas
 * voces que sí lo están (nota del titular nmx5j1k6mtit). Pura.
 */
export function leerNoAbre(salida: string): { detalle: string } | null {
  const datos = datosDeLista(salida);
  if (datos?.falla !== 'no_abre') return null;
  return { detalle: typeof datos.detalle === 'string' ? datos.detalle.trim().slice(0, 300) : '' };
}

/** Lo que dice el servidor de un modelo que está pero no abrió: la causa y que «Comprobar de nuevo» reinicia las voces. Pura. */
export const motivoNoAbre = (detalle: string) =>
  `Las voces de Kokoro están instaladas, pero su modelo no se pudo abrir${detalle ? ` (${detalle})` : ''}.`;

/** La orden que instala Kokoro, desde la carpeta del Studio: la misma para cualquiera que lo instale, sin WSL (en Windows, en Git Bash). Pura. */
export const comoInstalarKokoro = (windows: boolean) =>
  `Se instalan, desde la carpeta del Studio${windows ? ', en Git Bash' : ''}, con: bash tools/entorno/instalar_voces.sh`;

/** Lo que se le dice a la persona cuando la lista de voces sale vacía: que Kokoro no está instalado, el detalle que dio Python y cómo instalarlo. Pura. */
export function motivoSinVoces(avisos: readonly string[], comoInstalar: string): string {
  const detalle = (avisos[0] ?? '').replace(/^Kokoro:\s*/i, '').replace(/\.$/, '');
  return `Las voces de Kokoro no están instaladas en este computador${detalle ? ` (${detalle})` : ''}. ${comoInstalar}`;
}

const palabras = (x: string) => new Set(x.split(' '));
/** Las palabras más comunes de cada idioma: las de todos los días, que no cambian con el tema. Ninguna está en dos listas. */
export const PALABRAS_ES = palabras('el la los las un una unos unas de del y o que en con por para como pero si se su sus lo al es son está están este esta esto hay más ya cada cuando donde porque sin sobre también entre hasta muy fue ser tiene hace');
export const PALABRAS_EN = palabras('the an of and or that in with by for as but if is are was were be been this these those it its on at to from you your we our they their which when where because without about also between until very has have had do does will can');
/** Las de otros idiomas parecidos: un francés o un portugués comparten palabras con el español, pero no son español. */
const PALABRAS_OTRAS = palabras('le les des est et dans pour une au aux ce je nous vous sur qui pas plus du um uma em não os são do da dos das');
/** Con menos palabras comunes que estas, el texto es muy corto o casi todo código: no se puede saber. */
const MIN_COMUNES = 8;

/**
 * El idioma de un texto, por la mayoría de sus palabras (pedido pd_voz_del_texto; t_decide_voz_sin_idioma): así un texto en
 * español con palabras como commit o push sigue siendo español de principio a fin. null si no se puede saber: muy corto,
 * casi todo código u otro idioma; entonces se lee con la voz del idioma de la interfaz. Pura.
 */
export function idiomaDeTexto(texto: string): 'es' | 'en' | null {
  const limpio = texto
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  const cuenta = { es: 0, en: 0, otras: 0 };
  for (const p of limpio.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (PALABRAS_ES.has(p)) cuenta.es++;
    else if (PALABRAS_EN.has(p)) cuenta.en++;
    else if (PALABRAS_OTRAS.has(p)) cuenta.otras++;
  }
  if (cuenta.es + cuenta.en < MIN_COMUNES) return null;
  const gana = cuenta.es >= cuenta.en ? 'es' : 'en';
  const otro = Math.max(gana === 'es' ? cuenta.en : cuenta.es, cuenta.otras);
  return cuenta[gana] > otro * 1.5 ? gana : null;
}

/**
 * El idioma de un documento, una vez por documento y nunca idea por idea (t_decide_voz_docs_viejos): el que dice el nombre
 * de su archivo (`.es.md`, `.en.md`) o el de la mayoría de sus palabras; null si no se puede saber. Pura.
 */
export const idiomaDeDocumento = (ruta: string, texto: string): 'es' | 'en' | null =>
  /\.es\.md$/i.test(ruta) ? 'es' : /\.en\.md$/i.test(ruta) ? 'en' : idiomaDeTexto(texto);

const IDIOMAS: Record<string, string> = { es: 'español', en: 'inglés', pt: 'portugués' };

/** Lo que dice el aviso de «sin voz»; `codigo` es el idioma de la lectura (`es`, `pt`). */
export interface FrasesSinVoz {
  mientras: string;
  comprobar: string;
  sinVozEnIdioma: (codigo: string) => string;
  noEncuentro: (codigo: string) => string;
}

/** Las frases en español, las de siempre; la página da las suyas en el idioma de la interfaz (guiaLectura.ts › frasesSinVoz). */
const FRASES_SIN_VOZ: FrasesSinVoz = {
  mientras: 'Mientras tanto, el director sigue sin voz, a su ritmo.',
  comprobar: 'Cuando termine de instalarse, oprime «Comprobar de nuevo».',
  sinVozEnIdioma: (codigo) => `Kokoro todavía no tiene una voz en ${IDIOMAS[codigo] ?? codigo} en el Studio, así que el director sigue sin voz, a su ritmo.`,
  noEncuentro: (codigo) => `No encuentro una voz de Kokoro en ${IDIOMAS[codigo] ?? codigo} instalada en este computador, así que el director sigue sin voz, a su ritmo.`,
};

/**
 * Por qué no hay voz para leer en este idioma, dicho para la persona, y que el director sigue a su ritmo. `instaladas` son
 * todas las voces que hay (de cualquier idioma); `motivo`, lo que dijo el servidor cuando no hay ninguna (ya trae cómo
 * instalarlas); `conBoton`, si el aviso trae «Comprobar de nuevo»; `frases`, en otro idioma que el español. Pura.
 */
export function sinVozPorque(idioma: string, instaladas: readonly VozNatural[], motivo: string, conBoton = false, frases: FrasesSinVoz = FRASES_SIN_VOZ): string {
  if (!instaladas.length) return `${motivo.trim()} ${frases.mientras}${conBoton ? ` ${frases.comprobar}` : ''}`;
  return VOZ_NATURAL_POR_DEFECTO[idioma] ? frases.noEncuentro(idioma) : frases.sinVozEnIdioma(idioma);
}

/**
 * Qué se pide al servidor para leer: la voz (debe ser de la lista de las instaladas) y el texto (con tope). Devuelve el
 * texto limpio o, si no se puede, el motivo para la persona. Pura.
 */
export function revisarPedidoDeVoz(voz: unknown, texto: unknown, instaladas: readonly VozNatural[]): { ok: true; voz: string; texto: string } | { ok: false; error: string } {
  if (typeof voz !== 'string' || !instaladas.some((v) => v.id === voz)) return { ok: false, error: 'Esa voz de Kokoro no está instalada en este computador.' };
  const limpio = typeof texto === 'string' ? texto.trim() : '';
  if (!limpio) return { ok: false, error: 'No hay texto que leer.' };
  if (limpio.length > MAX_TEXTO_VOZ) return { ok: false, error: `El texto mide ${limpio.length} caracteres y el tope para una voz es ${MAX_TEXTO_VOZ}.` };
  return { ok: true, voz, texto: limpio };
}

/**
 * Dónde termina una pregunta: un «?» (o varios, o «?!») con sus comillas o paréntesis de cierre, antes de un espacio o del
 * final del texto. Un «?» pegado a una letra o a un punto (`a?.b`, `/x?y=1`) no cierra nada.
 */
const FIN_DE_PREGUNTA = /\?[?!]*[)\]}"'”’»]*(?=\s|$)/g;

/**
 * Dónde termina una oración que no es pregunta, para hallar dónde empieza una pregunta que no trae «¿»: un punto, una
 * exclamación o unos puntos suspensivos con su espacio (no el punto de `2.0` ni de `voz.py`), o un salto de línea.
 */
const FIN_DE_ORACION = /[.!…][)\]}"'”’»]*\s+|\n\s*/g;

/** ¿Hay algo que decir en voz alta? Un trozo de pura puntuación o símbolos (un paréntesis, unos puntos suspensivos) no, y a Kokoro no se le pide leerlo solo. */
const SE_DICE = /[\p{L}\p{N}]/u;

/** Lo que abre una pregunta antes de su «¿»: comillas y paréntesis de apertura. */
const ABRE = '«“‘"\'([{';

/** Dónde empieza la pregunta que cierra el «?» de la posición `fin`: en su «¿» más cercano, si lo tiene desde `desde`; si no (el inglés), donde empieza su oración. */
function inicioDePregunta(texto: string, desde: number, fin: number): number {
  let abre = texto.lastIndexOf('¿', fin);
  if (abre >= desde) {
    // Las comillas o el paréntesis que abren la pregunta van con ella: un «» suelto al final de lo de antes, cortado en
    // su pausa, le llegaba solo a Kokoro y apagaba la voz (nota de voz del titular nmw4f8wietit)
    while (abre > desde && ABRE.includes(texto[abre - 1])) abre--;
    return abre;
  }
  let inicio = desde;
  for (const m of texto.slice(desde, fin).matchAll(FIN_DE_ORACION)) inicio = desde + m.index + m[0].length;
  return inicio;
}

/**
 * Parte un texto para que cada pregunta se lea aparte (pedido pd_voz_preguntas): Kokoro entona una pregunta cuando es una
 * llamada suya, con su «¿» y su «?», y la pierde en medio de un párrafo. Una pregunta es una oración que termina en «?»,
 * desde su «¿» o, si no lo trae (como en inglés), desde donde empieza la oración. Lo de antes, lo de entre dos preguntas y
 * lo de después son un fragmento cada uno, y juntos de nuevo dan el mismo texto salvo los espacios entre fragmentos. Un
 * texto sin preguntas, o que es una sola, queda entero y tal cual (`[texto]`): se lee como siempre, en una llamada. Lo que no
 * se puede decir solo (un paréntesis suelto, unos puntos suspensivos) se pega al fragmento de al lado. Pura.
 */
export function partirPreguntas(texto: string): string[] {
  const tramos: [number, number][] = [];
  let desde = 0;
  for (const m of texto.matchAll(FIN_DE_PREGUNTA)) {
    const fin = m.index + m[0].length;
    const inicio = inicioDePregunta(texto, desde, m.index);
    tramos.push([desde, inicio], [inicio, fin]);
    desde = fin;
  }
  tramos.push([desde, texto.length]);
  const unidos: [number, number][] = [];
  for (const tramo of tramos) {
    const ultimo = unidos.at(-1);
    if (ultimo && !(SE_DICE.test(texto.slice(...tramo)) && SE_DICE.test(texto.slice(...ultimo)))) ultimo[1] = tramo[1];
    else unidos.push(tramo);
  }
  return unidos.length > 1 ? unidos.map(([a, b]) => texto.slice(a, b).trim()) : [texto];
}

/** Un WAV leído por dentro: su formato (`tipo` 1 es PCM) y sus muestras, sin copiarlas. */
type AudioWav = { tipo: number; canales: number; frecuencia: number; bits: number; muestras: Uint8Array };

/**
 * Lee un WAV por sus bloques (`RIFF`, `fmt ` y `data`; salta los demás, como `LIST`), sin suponer una cabecera de 44 bytes.
 * Si el bloque `data` dice más de lo que hay, toma lo que hay. null si no es un WAV o le falta su formato o sus muestras. Pura.
 */
function leerWav(wav: Uint8Array): AudioWav | null {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const marca = (en: number) => String.fromCharCode(...wav.subarray(en, en + 4));
  if (wav.length < 12 || marca(0) !== 'RIFF' || marca(8) !== 'WAVE') return null;
  let formato: Omit<AudioWav, 'muestras'> | null = null;
  for (let en = 12; en + 8 <= wav.length; ) {
    const id = marca(en);
    const largo = v.getUint32(en + 4, true);
    const cuerpo = en + 8;
    if (id === 'fmt ' && largo >= 16 && cuerpo + 16 <= wav.length) {
      formato = { tipo: v.getUint16(cuerpo, true), canales: v.getUint16(cuerpo + 2, true), frecuencia: v.getUint32(cuerpo + 4, true), bits: v.getUint16(cuerpo + 14, true) };
    } else if (id === 'data') {
      return formato && { ...formato, muestras: wav.subarray(cuerpo, Math.min(cuerpo + largo, wav.length)) };
    }
    en = cuerpo + largo + (largo % 2); // los bloques miden un número par de bytes: uno impar trae uno de relleno
  }
  return null;
}

/**
 * Arma un WAV con este formato y estas muestras, una parte tras otra (de muestras enteras, ya alineadas). La cabecera es
 * nueva, de 44 bytes, con los tamaños de `RIFF` y de `data` de lo armado. Pura.
 */
function armarWav({ tipo, canales, frecuencia, bits }: Omit<AudioWav, 'muestras'>, partes: readonly Uint8Array[]): Uint8Array {
  const marco = canales * (bits / 8);
  const total = partes.reduce((suma, p) => suma + p.length, 0);
  const armado = new Uint8Array(44 + total);
  const v = new DataView(armado.buffer);
  const poner = (en: number, marca: string) => [...marca].forEach((c, i) => (armado[en + i] = c.charCodeAt(0)));
  poner(0, 'RIFF');
  v.setUint32(4, 36 + total, true);
  poner(8, 'WAVE');
  poner(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, tipo, true);
  v.setUint16(22, canales, true);
  v.setUint32(24, frecuencia, true);
  v.setUint32(28, frecuencia * marco, true);
  v.setUint16(32, marco, true);
  v.setUint16(34, bits, true);
  poner(36, 'data');
  v.setUint32(40, total, true);
  let en = 44;
  for (const p of partes) {
    armado.set(p, en);
    en += p.length;
  }
  return armado;
}

/**
 * Une varios WAV en uno solo, sus muestras una tras otra, con el formato que comparten (PCM, y los mismos canales,
 * frecuencia y bits en todos: la voz de Kokoro de un mismo pedido). Con uno, lo devuelve tal cual. La cabecera es nueva, de
 * 44 bytes, con los tamaños de `RIFF` y de `data` de lo unido. null si no hay ninguno, si uno no es un WAV o si sus formatos
 * no coinciden, porque unirlos sería ruido. Pura.
 */
export function unirWavs(wavs: readonly Uint8Array[]): Uint8Array | null {
  if (wavs.length <= 1) return wavs[0] ?? null;
  const audios: AudioWav[] = [];
  for (const wav of wavs) {
    const audio = leerWav(wav);
    if (!audio) return null;
    audios.push(audio);
  }
  const { tipo, canales, frecuencia, bits } = audios[0];
  if (tipo !== 1 || !canales || !bits || bits % 8 || audios.some((a) => a.tipo !== tipo || a.canales !== canales || a.frecuencia !== frecuencia || a.bits !== bits)) return null;
  // Cada audio en muestras enteras: uno cortado a media muestra desalinearía los que le siguen
  const marco = canales * (bits / 8);
  return armarWav(audios[0], audios.map((a) => a.muestras.subarray(0, a.muestras.length - (a.muestras.length % marco))));
}

/** La voz de Kokoro que lee sin que la persona elija: la de por defecto del idioma si está instalada y, si no, la primera de ese idioma. null si no hay. Pura. */
export function vozPorDefecto(idioma: string, instaladas: readonly VozNatural[]): VozNatural | null {
  const del = instaladas.filter((v) => v.idioma === idioma);
  return del.find((v) => v.id === VOZ_NATURAL_POR_DEFECTO[idioma]) ?? del[0] ?? null;
}

/**
 * La voz de Kokoro que lee en este idioma, o null si no hay ninguna (entonces no se lee y se dice por qué: nunca otra voz).
 * `guardada` es lo que la persona eligió para el idioma (null si nada); `instaladas`, las que hay (null si aún no se sabe).
 * Una elegida que no es de las tres del Studio (el id de una voz del navegador o de otro motor, o una de las de Kokoro que ya
 * no se ofrecen, como Heart) o que ya no está instalada cae a la de por defecto del idioma. Mientras no se sabe qué hay
 * instalado, vale la elegida de este idioma o, sin elección, la de por defecto: el servidor comprueba al leer y dice si
 * falta. Pura.
 */
export function vozNaturalDe(idioma: string, guardada: string | null, instaladas: readonly VozNatural[] | null): VozNatural | null {
  const provisional = (id: string): VozNatural => ({ id, nombre: id.replace(/^kokoro:/, ''), idioma });
  if (instaladas === null) {
    if (esDelStudio(guardada, idioma)) return provisional(guardada);
    const defecto = VOZ_NATURAL_POR_DEFECTO[idioma];
    return defecto ? provisional(defecto) : null;
  }
  const ella = esDelStudio(guardada, idioma) ? instaladas.find((v) => v.id === guardada && v.idioma === idioma) : undefined;
  return ella ?? vozPorDefecto(idioma, instaladas);
}

/**
 * Cuándo empieza a decirse cada palabra de un texto leído en `duracion` segundos, repartido en proporción a los
 * caracteres que lleva delante (una voz no avisa de cada palabra). `palabras` son los [inicio, fin) de cada una
 * en el texto completo; `desde` es el primer carácter que se lee (el inicio de la primera palabra que se dice).
 * Devuelve un tiempo por palabra, empezando por 0. Pura.
 */
export function momentosDePalabras(palabras: readonly [number, number][], desde: number, duracion: number, voz?: { texto: string; anclas: readonly AnclaDeVoz[] }): number[] {
  if (!palabras.length || !(duracion > 0)) return palabras.map(() => 0);
  if (voz) return momentosConAnclas(palabras, desde, duracion, voz.texto, voz.anclas);
  const fin = Math.max(palabras[palabras.length - 1][1] - desde, 1);
  return palabras.map(([inicio]) => (Math.max(0, inicio - desde) / fin) * duracion);
}

/**
 * Dónde empieza a decirse cada trozo del audio (nota de voz del titular nmwc99ql2tit, 11 de noviembre de 2026: en las rutas
 * de archivos el marcador se adelantaba a la voz y no volvía a alcanzarla). Kokoro dice cada trozo aparte, cortado en la
 * puntuación (voz.py › trozos_con_lugar), y el servidor sabe dónde empieza: `[carácter, segundo en que empieza a sonar,
 * segundo en que deja de sonar]`, con el carácter contado en el texto ya sin espacios al principio. Con eso, el reparto
 * de los tiempos vuelve a cero en cada trozo: un desfase de una ruta larga no pasa al trozo siguiente.
 */
export type AnclaDeVoz = [number, number, number];

/**
 * Lo que tarda en decirse cada carácter, en «letras»: un símbolo dentro de una palabra (`/`, `\`, el punto de `x.md`, `@`,
 * `:`…) se dice con su nombre («barra», «punto», «slash», «dot»), así que pesa como una palabra corta; una cifra se dice
 * con algo más de sílabas; lo demás, uno. El punto o la coma con un espacio detrás no se dicen: pesan uno. Pura.
 */
export const PESO_SIMBOLO = 5;
const SIMBOLO_DICHO = /[/\\._:@#%&=+*<>|~]/;
export function pesoDeCaracter(texto: string, i: number): number {
  const c = texto[i];
  if (/\d/.test(c)) return 1.5;
  if (SIMBOLO_DICHO.test(c) && i + 1 < texto.length && !/\s/.test(texto[i + 1])) return PESO_SIMBOLO;
  return 1;
}

/**
 * Los momentos de las palabras con los trozos del audio: cada palabra cae dentro del trozo que la contiene, repartida entre
 * su inicio y su final según lo que pesan los caracteres que tiene delante en ese trozo (pesoDeCaracter). Sin anclas, el
 * texto entero es un trozo, de 0 a `duracion`, con los mismos pesos. Pura.
 */
function momentosConAnclas(palabras: readonly [number, number][], desde: number, duracion: number, texto: string, anclas: readonly AnclaDeVoz[]): number[] {
  const delante = texto.length - texto.trimStart().length;
  const finTexto = texto.trimEnd().length;
  const acumulado = new Float64Array(texto.length + 1);
  for (let i = 0; i < texto.length; i++) acumulado[i + 1] = acumulado[i] + pesoDeCaracter(texto, i);
  const tramos = anclas.length
    ? [...anclas].sort((a, b) => a[0] - b[0]).map(([c, a, b]) => ({ c: Math.min(c + delante, finTexto), a: Math.min(Math.max(0, a), duracion), b: Math.min(Math.max(a, b), duracion) }))
    : [{ c: desde, a: 0, b: duracion }];
  return palabras.map(([inicio]) => {
    let k = 0;
    while (k + 1 < tramos.length && tramos[k + 1].c <= inicio) k++;
    const t = tramos[k];
    // El trozo va hasta donde empieza el siguiente, sin los espacios de su final
    let hasta = k + 1 < tramos.length ? tramos[k + 1].c : finTexto;
    while (hasta > t.c && /\s/.test(texto[hasta - 1])) hasta--;
    const total = acumulado[hasta] - acumulado[t.c];
    const antes = acumulado[Math.max(t.c, Math.min(inicio, hasta))] - acumulado[t.c];
    return t.a + (total > 0 ? antes / total : 0) * (t.b - t.a);
  });
}

/** El bloque del WAV donde viajan las anclas, guardado con el audio (en la caché del servidor) y quitado al mandarlo. */
const BLOQUE_ANCLAS = 'stla';

/** El mismo WAV con sus anclas en un bloque propio, al final (leerWav y los navegadores saltan los bloques que no conocen). Pura. */
export function ponerAnclasEnWav(wav: Uint8Array, anclas: readonly AnclaDeVoz[]): Uint8Array {
  if (!anclas.length || wav.length < 12) return wav;
  const datos = new TextEncoder().encode(JSON.stringify(anclas));
  const relleno = datos.length % 2;
  const junto = new Uint8Array(wav.length + 8 + datos.length + relleno);
  junto.set(wav, 0);
  const v = new DataView(junto.buffer);
  [...BLOQUE_ANCLAS].forEach((c, i) => (junto[wav.length + i] = c.charCodeAt(0)));
  v.setUint32(wav.length + 4, datos.length, true);
  junto.set(datos, wav.length + 8);
  v.setUint32(4, junto.length - 8, true);
  return junto;
}

/** Saca del WAV su bloque de anclas: el audio sin él y las anclas (vacías si no las trae). Pura. */
export function sacarAnclasDeWav(wav: Uint8Array): { wav: Uint8Array; anclas: AnclaDeVoz[] } {
  if (wav.length < 12) return { wav, anclas: [] };
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const marca = (en: number) => String.fromCharCode(...wav.subarray(en, en + 4));
  if (marca(0) !== 'RIFF' || marca(8) !== 'WAVE') return { wav, anclas: [] };
  for (let en = 12; en + 8 <= wav.length; ) {
    const largo = v.getUint32(en + 4, true);
    const sigue = en + 8 + largo + (largo % 2);
    if (marca(en) === BLOQUE_ANCLAS) {
      let anclas: AnclaDeVoz[] = [];
      try {
        const leidas: unknown = JSON.parse(new TextDecoder().decode(wav.subarray(en + 8, en + 8 + largo)));
        if (Array.isArray(leidas)) anclas = leidas.filter((a): a is AnclaDeVoz => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x)));
      } catch {
        // un bloque roto: el audio sale igual, sin anclas
      }
      const sin = new Uint8Array(wav.length - (Math.min(sigue, wav.length) - en));
      sin.set(wav.subarray(0, en), 0);
      sin.set(wav.subarray(Math.min(sigue, wav.length)), en);
      new DataView(sin.buffer).setUint32(4, sin.length - 8, true);
      return { wav: sin, anclas };
    }
    en = sigue;
  }
  return { wav, anclas: [] };
}

/** Las anclas que trae la cabecera del audio (estudio/servidor/voz.ts › CABECERA_ANCLAS); vacías si no vienen o no se leen. Pura. */
export function anclasDeCabecera(x: string | null | undefined): AnclaDeVoz[] {
  try {
    const leidas: unknown = JSON.parse(x || '[]');
    return Array.isArray(leidas) ? leidas.filter((a): a is AnclaDeVoz => Array.isArray(a) && a.length === 3 && a.every((n) => typeof n === 'number' && Number.isFinite(n))) : [];
  } catch {
    return [];
  }
}

/** Los segundos que dura un WAV (0 si no se puede leer). Pura. */
export function duracionDeWav(wav: Uint8Array): number {
  const a = leerWav(wav);
  if (!a || !a.frecuencia || !a.canales || !a.bits) return 0;
  return a.muestras.length / (a.frecuencia * a.canales * (a.bits / 8));
}

/** La palabra que se está diciendo en el segundo `t`: la última cuyo momento ya llegó (-1 si ninguna). Pura. */
export function palabraAlMomento(momentos: readonly number[], t: number): number {
  let i = -1;
  for (let k = 0; k < momentos.length && momentos[k] <= t; k++) i = k;
  return i;
}
