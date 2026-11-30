/**
 * Las páginas publicadas de un proyecto (nota nmx0u59nmtit: nada del Studio pertenece a un solo proyecto): las direcciones
 * https que el director anotó en su plan (`paginasPublicadas`), de cualquier proyecto que tenga una. Un paso cuyo botón
 * lleva a una de ellas abre en la pestaña de QA, como la aplicación local por su atajo. Antes solo abría así la página del
 * propio Studio, escrita en el código.
 */
import { esDireccionLocal } from './atajo.ts';

const MAX_PAGINAS = 5;

/** Con su ruta terminada en «/», para que «/app» no valga para «/apple». */
const conBarra = (ruta: string) => (ruta.endsWith('/') ? ruta : `${ruta}/`);

/** La página publicada del proyecto a la que pertenece una dirección (su origen y su ruta, o lo de dentro), o null. Pura. */
function basePublicada(url: string | undefined, paginas: readonly string[] | undefined): string | null {
  if (!url || !Array.isArray(paginas) || !URL.canParse(url)) return null;
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  return paginas.find((x) => URL.canParse(x) && new URL(x).origin === u.origin && conBarra(u.pathname).startsWith(conBarra(new URL(x).pathname))) ?? null;
}

/** ¿La dirección es de una de las páginas publicadas del proyecto? Pura. */
export const esPaginaPublicada = (url: string | undefined, paginas: readonly string[] | undefined): boolean => basePublicada(url, paginas) !== null;

/** Dónde corre el guion de un paso sin atajo: la página de su botón y la publicada (del plan) de la que no sale. */
export interface PaginaDelGuion {
  url: string;
  base: string;
}

/** La página publicada en la que corre el guion de un paso («Auto-run»): la de su botón, solo si no lleva un atajo. Pura. */
export function paginaDelGuion(paso: { atajo?: unknown; ir?: { url?: string } }, paginas: readonly string[] | undefined): PaginaDelGuion | undefined {
  const url = paso.atajo === undefined ? paso.ir?.url : undefined;
  const base = basePublicada(url, paginas);
  return url && base ? { url, base } : undefined;
}

/** Lo que le falta a la lista para valer, por entrada. Pura: la usa `validarPlan`. */
export function erroresDePaginasPublicadas(paginas: unknown): string[] {
  if (paginas === undefined) return [];
  if (!Array.isArray(paginas) || paginas.length > MAX_PAGINAS) return [`\`paginasPublicadas\` es una lista de hasta ${MAX_PAGINAS} direcciones https del proyecto.`];
  return paginas.flatMap((x) => {
    const u = typeof x === 'string' && URL.canParse(x) ? new URL(x) : null;
    return u && u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && !esDireccionLocal(u.href) ? [] : [`\`paginasPublicadas\` trae «${String(x)}», que no es una dirección https de una página publicada, sin parámetros ni ancla.`];
  });
}
