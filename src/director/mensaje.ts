// El mensaje del director («Comentarios del director», en «¿Dónde quedamos?»), en un solo lugar (propuesta aceptada
// pr_message_shown): su forma es { fecha, texto }, y un plan viejo puede traerlo como un texto suelto. Guardado así, el
// Studio lo mostraba vacío y las comprobaciones del cierre no lo veían, sin que nada avisara. Todo el que lo lee pasa por
// aquí, sin importar nada de afuera.

const hoyIso = () => new Date().toISOString().slice(0, 10);

/** El texto del mensaje, en cualquiera de sus dos formas; '' si no hay ninguno que se pueda leer. Pura. */
export function textoDelMensaje(mensaje: unknown): string {
  if (typeof mensaje === 'string') return mensaje;
  const texto = mensaje && typeof mensaje === 'object' ? (mensaje as { texto?: unknown }).texto : undefined;
  return typeof texto === 'string' ? texto : '';
}

/** Un mensaje que llegó como texto suelto, en su forma; cualquier otra cosa queda como está (el cierre la mira). */
export function mensajeEnForma<T>(mensaje: T, hoy: string = hoyIso()): T | { fecha: string; texto: string } {
  return typeof mensaje === 'string' ? { fecha: hoy, texto: mensaje.trim() } : mensaje;
}

/** Por qué el Studio no podría mostrar este mensaje, o null si sí. Pura. */
export function problemaDelMensaje(mensaje: unknown): string | null {
  if (mensaje === undefined || mensaje === null) return 'there is none';
  if (typeof mensaje !== 'string' && typeof (mensaje as { texto?: unknown }).texto !== 'string') return 'it has another form, without its text';
  return textoDelMensaje(mensaje).trim() ? null : 'its text is empty';
}

/** El mensaje con un aviso más al final, sin perder lo que decía. */
export function mensajeConAviso(mensaje: unknown, aviso: string, hoy: string = hoyIso()): { fecha: string; texto: string } {
  const fecha = mensaje && typeof mensaje === 'object' ? (mensaje as { fecha?: unknown }).fecha : undefined;
  return { fecha: typeof fecha === 'string' && fecha ? fecha : hoy, texto: [textoDelMensaje(mensaje).trim(), aviso].filter(Boolean).join('\n') };
}
