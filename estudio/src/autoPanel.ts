// Lo que se ve de «Auto-run» en la pestaña de QA (pedido pd_auto_qa, trozo 4; qaPagina.ts lo pinta y autoRun.ts lo corre), en el
// idioma de la interfaz y puro. Es el «hazlo tú» de la prueba (pd_auto_hazlo_tu, nmx53fupltit): corre oculto, la página se queda
// y el director flotante dice solo en qué acción va; al final, el veredicto: pasó, con la cuenta 3, 2, 1 que vuelve sola a la
// misión, o dónde y por qué se detuvo, con el botón. Quien corre el guion da un código y sus datos (autoQa.ts › FallaQa), y aquí se
// vuelve una frase; lo que es para el director (`detalle`, `problema`) no se muestra. La persona no revisa nada ahí: las
// capturas quedan guardadas y las compara el director en la revisión siguiente (pd_auto_audita, nmx3p7n8btit).
import type { AccionQa, FallaQa } from '../../src/director/autoQa';
import type { VeredictoDeAuto } from '../../src/director/corridasDeAuto';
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

/**
 * Lo que dice el director flotante mientras corre, sin vista en vivo (pd_auto_hazlo_tu, nmx53fupltit): en qué acción va y qué hace,
 * en palabras. La página de la persona se queda donde está.
 */
export function lineaDeAuto(v: Pick<VistaDeAuto, 'accion' | 'total'>, acciones: AccionQa[]): string {
  if (!v.accion) return t('qa.auto.abriendo');
  const que = acciones[v.accion - 1] ? ` · ${textoDeAccion(acciones[v.accion - 1])}` : '';
  return `${t('qa.auto.corre', { n: v.accion, total: v.total })}${que}`;
}

/** Desde cuánto cuenta antes de volver sola a la misión, tras una prueba que pasó. */
const CUENTA_DESDE = 3;

/** La línea de la cuenta, cuando va en `n`: «3», luego «3, 2», luego «3, 2, 1». */
export function textoDeCuenta(n: number): string {
  const cuenta = Array.from({ length: CUENTA_DESDE - Math.max(1, Math.min(CUENTA_DESDE, n)) + 1 }, (_, i) => CUENTA_DESDE - i).join(', ');
  return t('qa.auto.cuenta', { cuenta });
}

/** Si la corrida pasó y quedó guardada: entonces vuelve sola a la misión, con su cuenta; si se detuvo, no. */
export const paso = (v: VistaDeAuto | null): boolean => !!v && !v.corriendo && !!v.resultado?.ok && !!v.resultado.id;

/**
 * El veredicto, cuando la corrida terminó o se detuvo (pd_auto_hazlo_tu): pasó, es decir, cada acción y cada «esperar» encontró lo
 * que debía, con la cuenta para volver sola; o dónde y por qué se detuvo, con el botón a la misión. Y lo que queda para el director.
 */
export function panelAuto(v: VistaDeAuto, acciones: AccionQa[]): string {
  if (v.corriendo || !v.resultado) return '';
  const cual = (n: number) => (acciones[n - 1] ? textoDeAccion(acciones[n - 1]) : '');
  const { falla, id } = v.resultado;
  const porque = falla ? textoDeFalla(falla) : '';
  const volver = `<button type="button" data-qa-auto-volver>${esc(t('qa.volver'))}</button>`;
  if (!falla && v.resultado.ok) {
    const veredicto = `<p class="qa-auto-bien">${esc(t('qa.auto.paso'))}</p>`;
    // Sin guardar, el director no la verá ni el paso dirá su veredicto: no vuelve sola
    if (!id) return `${veredicto}${fraseAuto(t('qa.auto.sinGuardar'))}${volver}`;
    return `${veredicto}<p>${esc(t('qa.auto.compara'))}</p><p class="qa-auto-cuenta" data-qa-auto-cuenta>${esc(textoDeCuenta(CUENTA_DESDE))}</p>${volver}`;
  }
  const fin = falla?.accion ? t('qa.auto.detuvo', { n: falla.accion, total: v.total, que: cual(falla.accion), porque }) : t('qa.auto.noEmpezo', { porque });
  const sigue = id ? `<p>${esc(t('qa.auto.alDirector'))}</p>` : fraseAuto(t('qa.auto.sinGuardar'));
  return `${fraseAuto(fin)}${sigue}${volver}`;
}

/**
 * La línea bajo el paso de la misión con el veredicto de su última corrida (pd_auto_hazlo_tu): pasó, o dónde y por qué se detuvo,
 * para que la persona marque el paso confiando en ella o haga la prueba a mano. Sin corrida que valga, nada.
 */
export function lineaDelVeredicto(v: VeredictoDeAuto | null, acciones: readonly AccionQa[]): string {
  if (!v) return '';
  if (v.ok) return t('qa.auto.veredicto.paso');
  const porque = v.falla ? textoDeFalla(v.falla) : '';
  const n = v.falla?.accion ?? 0;
  const que = n && acciones[n - 1] ? textoDeAccion(acciones[n - 1]) : '';
  return (n ? t('qa.auto.veredicto.detuvo', { n, total: v.total, que, porque }) : t('qa.auto.veredicto.noEmpezo', { porque })).trim();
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

/** Lo que dura cada número de la cuenta. */
const CUENTA_MS = 1000;

/**
 * La corrida del paso, vista desde la pestaña: empezarla, preguntar cómo va y mostrarla. Lo del navegador se lo dan. Si pasó, cuenta
 * 3, 2, 1 (`cuenta`) y oprime «Volver a mi misión» sola (`volver`); si se detuvo, no cuenta y el botón se queda (pd_auto_hazlo_tu).
 */
export function corridaAuto(o: {
  /** `desde`: lo último que se vio (VistaDeAuto.n); sin él, lo de ahora. */
  comoVa: (desde?: number) => Promise<Respuesta>; empezar: () => Promise<Respuesta>;
  pintar: (v: VistaDeAuto) => void; decir: (frase: string, falla?: boolean) => void;
  mostrar: () => void; pausa: (ms: number) => Promise<unknown>;
  cuenta?: (n: number) => void; volver?: () => void;
}) {
  let vista: VistaDeAuto | null = null;
  let mirando = false;
  let pidiendo = false;
  let turnoDeCuenta = 0;
  /** Tras una corrida que pasó: 3, 2, 1 y de vuelta a la misión, salvo que algo la pare en medio. */
  const contar = async () => {
    if (!paso(vista)) return;
    const mio = ++turnoDeCuenta;
    for (let n = CUENTA_DESDE; n >= 1; n--) {
      o.cuenta?.(n);
      await o.pausa(CUENTA_MS);
      if (mio !== turnoDeCuenta) return;
    }
    o.volver?.();
  };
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
      turnoDeCuenta++;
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
      await contar();
    },
    /** La persona cerró el panel: la cuenta se detiene y se queda donde está. */
    pararCuenta() {
      turnoDeCuenta++;
    },
    /** Al recargar la pestaña, una corrida en curso sigue a la vista; una que ya terminó no se vuelve a mostrar. */
    async alCargar() {
      const r = await o.comoVa();
      if ('error' in r || !r.vista?.corriendo || vista || pidiendo) return;
      vista = r.vista;
      o.mostrar();
      o.pintar(vista);
      await mirar();
      await contar();
    },
  };
}
