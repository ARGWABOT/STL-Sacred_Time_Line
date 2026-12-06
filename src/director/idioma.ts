// El idioma de la interfaz (pedido pd_idiomas): se guarda en la configuración de este computador, fuera de git
// (t_decide_idioma_guardado), y desde la nota nmxcf7prftit, por proyecto: cada uno guarda el suyo con su id, y el que no
// tiene se queda con el general. Puro: lo usan el servidor, la bandeja y la página.

export const IDIOMAS = ['es', 'en'] as const;
export type Idioma = (typeof IDIOMAS)[number];

export const esIdioma = (x: unknown): x is Idioma => IDIOMAS.includes(x as Idioma);

/** La primera vez, el del navegador: en español si está en español, en inglés en cualquier otro caso (pd_idiomas). */
export const idiomaDelNavegador = (lengua: string | undefined): Idioma => (/^es\b/i.test(lengua ?? '') ? 'es' : 'en');

/** Lo de este computador que decide el idioma: el general, el de cada proyecto (por su id) y el proyecto activo. */
export interface IdiomasGuardados {
  idioma?: Idioma;
  idiomas?: Record<string, Idioma>;
  activo?: string | null;
}

/**
 * El idioma de un proyecto (nmxcf7prftit): el suyo, si lo eligió; si no, el general. Sin decir cuál, el del activo. Sin
 * ninguno guardado, undefined (quien lo usa pone el suyo por defecto). Puro.
 */
export function idiomaDelProyecto(l: IdiomasGuardados, proyecto?: string | null): Idioma | undefined {
  const id = proyecto ?? l.activo;
  const propio = id ? l.idiomas?.[id] : undefined;
  return esIdioma(propio) ? propio : l.idioma;
}

/** Los idiomas de cada proyecto, solo los válidos y con un id que no esté vacío. Puro. */
export const idiomasNormales = (x: unknown): Record<string, Idioma> =>
  Object.fromEntries(Object.entries(x && typeof x === 'object' && !Array.isArray(x) ? x : {}).filter(([k, v]) => !!k && esIdioma(v))) as Record<string, Idioma>;
