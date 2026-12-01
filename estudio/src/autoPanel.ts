// Lo que se ve de «Auto-run» en la pestaña de QA (pedido pd_auto_qa, trozo 4; qaPagina.ts lo pinta y autoRun.ts lo corre), en el
// idioma de la interfaz y puro: mientras corre, en el lugar de la página, la del navegador aparte en vivo, con la marca de donde
// oprime y una línea con la acción de ahora (pr_auto_in_place); al terminar vuelve la página, y el panel dice que terminó o por qué
// se detuvo, con el botón que lleva a la misión. Quien corre el guion da un código y sus datos (autoQa.ts › FallaQa), y aquí se
// vuelve una frase; lo que es para el director (`detalle`, `problema`) no se muestra. La persona no revisa nada ahí: las
// capturas quedan guardadas y las compara el director en la revisión siguiente (pd_auto_audita, nmx3p7n8btit).
import type { AccionQa, FallaQa } from '../../src/director/autoQa';
import type { VistaDeAuto } from '../servidor/autoRun';
import { t } from './textos';

const ES_QUE = (x: unknown): x is 'boton' | 'enlace' | 'campo' | 'texto' => x === 'boton' || x === 'enlace' || x === 'campo' || x === 'texto';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** La frase de una falla, con su mayúscula. */
export function textoDeFalla(f: Pick<FallaQa, 'codigo' | 'datos'>): string {
  const datos = ES_QUE(f.datos.que) ? { ...f.datos, que: t(`qa.auto.que.${f.datos.que}`) } : f.datos;
  return conMayuscula(t(`qa.auto.falla.${f.codigo}`, datos));
}

/** Lo que hace una acción del guion, en palabras. */
export function textoDeAccion(a: AccionQa): string {
  if (a.hace === 'ir') return t('qa.auto.hace.ir', { ruta: a.ruta });
  if (a.hace === 'clic') return t('qa.auto.hace.clic', { que: t(`qa.auto.que.${a.en.que}`), nombre: a.en.nombre });
  if (a.hace === 'escribir') return t('qa.auto.hace.escribir', { texto: a.texto, nombre: a.en.nombre });
  if (a.hace === 'esperar') return t('qa.auto.hace.esperar', { ve: a.ve });
  return t('qa.auto.hace.captura');
}

/** La página que dio el servidor, para un `src`; algo que no es base64 no se pinta: null. */
export const fotoDeAuto = (base64: string | null): string | null => (base64 && /^[A-Za-z0-9+/]+=*$/.test(base64) ? `data:image/jpeg;base64,${base64}` : null);

/** La línea sobre la vista, mientras corre: en qué acción va y, si no es la vista que la persona eligió (`elegida`), en cuál corre. */
export function lineaDeAuto(v: Pick<VistaDeAuto, 'accion' | 'total' | 'dispositivo'>, acciones: AccionQa[], elegida: string): string {
  if (!v.accion) return t('qa.auto.abriendo');
  const que = acciones[v.accion - 1] ? ` · ${textoDeAccion(acciones[v.accion - 1])}` : '';
  const otra = v.dispositivo !== elegida ? ` · ${t('qa.auto.enVista', { dispositivo: t(`qa.dispEnNota.${v.dispositivo}`) })}` : '';
  return `${t('qa.auto.corre', { n: v.accion, total: v.total })}${que}${otra}`;
}

/**
 * Cómo se acomoda la vista en el lugar de la página: entera, lo más grande que quepa, con la proporción de la página del navegador
 * aparte; una tableta o un teléfono, nunca más allá de su tamaño real. El lugar es un contenedor CSS: sigue a la ventana solo.
 */
export function estiloDeLaVista(v: Pick<VistaDeAuto, 'tamano' | 'dispositivo'>): string {
  const { ancho, alto } = v.tamano ?? { ancho: 16, alto: 10 };
  const tope = v.dispositivo !== 'escritorio' && v.tamano ? `, ${ancho}px` : '';
  return `aspect-ratio:${ancho}/${alto};width:min(100cqw, calc(100cqh * ${ancho} / ${alto})${tope})`;
}

/** Dónde va la marca, en partes de la vista: cae sobre el punto oprimido a cualquier escala. Null sin marca, o si no está en ella. */
export function estiloDeLaMarca(marca: VistaDeAuto['marca']): string | null {
  const vale = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1;
  return marca && vale(marca.x) && vale(marca.y) ? `left:${marca.x * 100}%;top:${marca.y * 100}%` : null;
}

/** El contenido del panel, cuando la corrida terminó o se detuvo: solo cómo le fue (la página ya volvió a su lugar). */
export function panelAuto(v: VistaDeAuto, acciones: AccionQa[]): string {
  if (v.corriendo || !v.resultado) return '';
  const cual = (n: number) => (acciones[n - 1] ? textoDeAccion(acciones[n - 1]) : '');
  const { falla, id } = v.resultado;
  const porque = falla ? textoDeFalla(falla) : '';
  const fin = !falla ? t('qa.auto.termino') : falla.accion ? t('qa.auto.detuvo', { n: falla.accion, total: v.total, que: cual(falla.accion), porque }) : t('qa.auto.noEmpezo', { porque });
  // Qué hace el director con ella; si no quedó guardada, no la verá, y se dice
  const sigue = id ? `<p>${esc(t(falla ? 'qa.auto.alDirector' : 'qa.auto.compara'))}</p>` : fraseAuto(t('qa.auto.sinGuardar'));
  return `${fraseAuto(fin, !!falla)}${sigue}<button type="button" data-qa-auto-volver>${esc(t('qa.volver'))}</button>`;
}

/** Una frase sola en el panel: por qué no se pudo o, sin falla, qué pasa. */
export const fraseAuto = (frase: string, falla = true) => `<p${falla ? ' class="qa-auto-falla"' : ''}>${esc(frase)}</p>`;

/** Cada cuánto se vuelve a mirar si la aplicación local responde, mientras el botón espera. */
const CADA_APP_MS = 2000;

/**
 * El botón «Auto-run» espera a la página (nmx3p7n8btit): solo se activa cuando la del marco cargó y, si es la aplicación local,
 * cuando además responde; mientras tanto dice que espera. Cada carga nueva (cambiar de dispositivo) vuelve a esperar.
 * `responde`: si la aplicación local responde. `poner`: activa o desactiva el botón. Lo del navegador se lo dan.
 */
export function esperaDeLaPagina(o: { responde: () => Promise<boolean>; poner: (lista: boolean) => void; pausa: (ms: number) => Promise<unknown> }) {
  let turno = 0;
  return {
    /** La página del marco cargó, o empezó a cargar otra vez. */
    async cambio(cargada: boolean) {
      const mio = ++turno;
      o.poner(false);
      if (!cargada) return;
      while (!(await o.responde())) {
        await o.pausa(CADA_APP_MS);
        if (mio !== turno) return;
      }
      if (mio === turno) o.poner(true);
    },
  };
}

/** Lo que responde el Studio, o la frase que dice por qué no. */
type Respuesta = { vista: VistaDeAuto | null } | { error: string };

/**
 * Lo que se deja entre una pregunta y la siguiente (el Studio responde apenas hay algo nuevo: autoRun.ts › siguiente), y cuántas
 * veces seguidas sin respuesta antes de dejar de preguntar.
 */
const CADA_MS = 30;
const CADA_SIN_RESPUESTA_MS = 2000;
const SIN_RESPUESTA = 15;

/** La corrida del paso, vista desde la pestaña: empezarla, preguntar cómo va y mostrarla. Lo del navegador se lo dan. */
export function corridaAuto(o: {
  /** `desde`: lo último que se vio (VistaDeAuto.n); sin él, lo de ahora. */
  comoVa: (desde?: number) => Promise<Respuesta>; empezar: () => Promise<Respuesta>;
  pintar: (v: VistaDeAuto) => void; decir: (frase: string, falla?: boolean) => void;
  mostrar: () => void; pausa: (ms: number) => Promise<unknown>;
}) {
  let vista: VistaDeAuto | null = null;
  let mirando = false;
  let pidiendo = false;
  const mirar = async () => {
    if (mirando) return;
    mirando = true;
    for (let fallas = 0; vista?.corriendo;) {
      await o.pausa(fallas ? CADA_SIN_RESPUESTA_MS : CADA_MS);
      const r = await o.comoVa(vista.n);
      if ('error' in r) {
        o.decir(r.error);
        if (++fallas >= SIN_RESPUESTA) vista = null;
      } else if (!r.vista) {
        vista = null;
        o.decir(t('qa.auto.yaNo'));
      } else {
        fallas = 0;
        vista = r.vista;
        o.pintar(vista);
      }
    }
    mirando = false;
  };
  return {
    /** El botón: corre siempre, de una vez; si ya hay una corriendo y se cerró su panel, la vuelve a mostrar. */
    async oprimir() {
      if (pidiendo) return;
      o.mostrar();
      if (vista?.corriendo) return o.pintar(vista);
      pidiendo = true;
      o.decir(t('qa.auto.abriendo'), false);
      const r = await o.empezar();
      pidiendo = false;
      vista = 'error' in r ? null : r.vista;
      if (!vista) return o.decir('error' in r ? r.error : t('qa.auto.yaNo'));
      o.pintar(vista);
      await mirar();
    },
    /** Al recargar la pestaña, una corrida en curso sigue a la vista; una que ya terminó no se vuelve a mostrar. */
    async alCargar() {
      const r = await o.comoVa();
      if ('error' in r || !r.vista?.corriendo || vista || pidiendo) return;
      vista = r.vista;
      o.mostrar();
      o.pintar(vista);
      await mirar();
    },
  };
}
