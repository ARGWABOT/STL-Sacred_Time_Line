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

/** ¿La dirección es de una de las páginas publicadas del proyecto (su origen y su ruta, o lo de dentro)? Pura. */
export function esPaginaPublicada(url: string | undefined, paginas: readonly string[] | undefined): boolean {
  if (!url || !Array.isArray(paginas) || !URL.canParse(url)) return false;
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  return paginas.some((x) => URL.canParse(x) && new URL(x).origin === u.origin && conBarra(u.pathname).startsWith(conBarra(new URL(x).pathname)));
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
