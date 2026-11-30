// Lo que se ve de «Auto-run» en la pestaña de QA (pedido pd_auto_qa, trozo 4; qaPagina.ts lo pinta y autoRun.ts lo corre), en el
// idioma de la interfaz y puro: la acción de ahora con su página mientras corre y, al terminar, sus capturas con lo que cada
// una debe mostrar, o por qué se detuvo. Quien corre el guion da un código y sus datos (autoQa.ts › FallaQa), y aquí se vuelve
// una frase; lo que es para el director (`detalle`, `problema`) no se muestra. Que termine no dice que esté bien: eso se mira
// en las capturas, y la persona dice ahí mismo si muestran lo que deben (trozo 5): eso no marca el paso, queda para la revisión.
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

/** Una imagen que dio el servidor; algo que no es base64 no se pinta. */
const imagen = (tipo: 'jpeg' | 'png', base64: string | null, alt: string) =>
  base64 && /^[A-Za-z0-9+/]+=*$/.test(base64) ? `<img src="data:image/${tipo};base64,${base64}" alt="${esc(alt)}" title="${esc(t('qa.auto.ampliar'))}">` : '';

/** Lo que la persona dice de las capturas, o por qué no hay qué decir (trozo 5). */
function confirmacion(r: NonNullable<VistaDeAuto['resultado']>): string {
  if (!r.id) return `<p class="qa-auto-falla">${esc(t('qa.auto.sinGuardar'))}</p>`;
  if (!r.ok) return `<p>${esc(t('qa.auto.alDirector'))}</p>`;
  const boton = (si: boolean) => `<button type="button" data-qa-auto-coincide="${si ? 'si' : 'no'}" aria-pressed="${r.coincide === si}">${esc(t(si ? 'qa.auto.si' : 'qa.auto.no'))}</button>`;
  const dicho = r.coincide === undefined ? '' : `<p>${esc(t(r.coincide ? 'qa.auto.dijoSi' : 'qa.auto.dijoNo'))}</p>`;
  return `<p>${esc(t('qa.auto.coinciden'))}</p><p class="qa-auto-responde">${boton(true)}${boton(false)}</p>${dicho}`;
}

/** El contenido del panel, según cómo va la corrida. `aviso`: por qué no se guardó lo que dijo la persona. */
export function panelAuto(v: VistaDeAuto, acciones: AccionQa[], aviso = ''): string {
  const cual = (n: number) => (acciones[n - 1] ? textoDeAccion(acciones[n - 1]) : '');
  if (v.corriendo || !v.resultado) {
    return `<p>${esc(v.accion ? t('qa.auto.accion', { n: v.accion, total: v.total, que: cual(v.accion) }) : t('qa.auto.abriendo'))}</p>${imagen('jpeg', v.foto, t('qa.auto.ahora'))}`;
  }
  const { falla, capturas } = v.resultado;
  const porque = falla ? textoDeFalla(falla) : '';
  const fin = !falla ? t('qa.auto.termino') : falla.accion ? t('qa.auto.detuvo', { n: falla.accion, total: v.total, que: cual(falla.accion), porque }) : t('qa.auto.noEmpezo', { porque });
  const quedo = falla ? imagen('jpeg', v.foto, t('qa.auto.quedo')) : '';
  return `<p${falla ? ' class="qa-auto-falla"' : ''}>${esc(fin)}</p>${quedo ? `<figure>${quedo}<figcaption>${esc(t('qa.auto.quedo'))}</figcaption></figure>` : ''}${capturas
    .map((c, i) => `<figure>${imagen('png', c.imagen, t('qa.auto.captura', { n: i + 1 }))}<figcaption>${esc(t('qa.auto.espera', { espera: c.espera }))}</figcaption></figure>`)
    .join('')}${confirmacion(v.resultado)}${aviso ? fraseAuto(aviso) : ''}<button type="button" data-qa-auto-otra>${esc(t('qa.auto.otraVez'))}</button>`;
}

/** Una frase sola en el panel: por qué no se pudo o, sin falla, qué pasa. */
export const fraseAuto = (frase: string, falla = true) => `<p${falla ? ' class="qa-auto-falla"' : ''}>${esc(frase)}</p>`;

/** Lo que responde el Studio, o la frase que dice por qué no. */
type Respuesta = { vista: VistaDeAuto | null } | { error: string };

/** Cada cuánto se pregunta cómo va, y cuántas veces seguidas sin respuesta antes de dejar de preguntar. */
const CADA_MS = 700;
const CADA_SIN_RESPUESTA_MS = 2000;
const SIN_RESPUESTA = 15;

/** La corrida del paso, vista desde la pestaña: empezarla, preguntar cómo va y mostrarla. Lo del navegador se lo dan. */
export function corridaAuto(o: {
  comoVa: () => Promise<Respuesta>; empezar: () => Promise<Respuesta>; confirmar: (id: string, coincide: boolean) => Promise<Respuesta>;
  pintar: (v: VistaDeAuto, aviso?: string) => void; decir: (frase: string, falla?: boolean) => void;
  aLaVista: () => boolean; mostrar: () => void; pausa: (ms: number) => Promise<unknown>;
}) {
  let vista: VistaDeAuto | null = null;
  let mirando = false;
  let pidiendo = false;
  const mirar = async () => {
    if (mirando) return;
    mirando = true;
    for (let fallas = 0; vista?.corriendo;) {
      await o.pausa(fallas ? CADA_SIN_RESPUESTA_MS : CADA_MS);
      const r = await o.comoVa();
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
  const correr = async () => {
    if (pidiendo || vista?.corriendo) return;
    pidiendo = true;
    o.mostrar();
    o.decir(t('qa.auto.abriendo'), false);
    const r = await o.empezar();
    pidiendo = false;
    vista = 'error' in r ? null : r.vista;
    if (!vista) return o.decir('error' in r ? r.error : t('qa.auto.yaNo'));
    o.pintar(vista);
    await mirar();
  };
  return {
    correr,
    /** Lo que dice de las capturas: se guarda, y si no se pudo se dice sin quitarlas de la vista. */
    async confirmar(coincide: boolean) {
      const de = vista;
      const id = de?.resultado?.id;
      if (!de || !id || pidiendo || de.resultado?.coincide === coincide) return;
      pidiendo = true;
      const r = await o.confirmar(id, coincide);
      pidiendo = false;
      if ('error' in r || !r.vista) return o.pintar(de, 'error' in r ? r.error : t('qa.auto.yaNo'));
      vista = r.vista;
      o.pintar(vista);
    },
    /** El botón: si hay una corrida o un resultado que se cerró, lo vuelve a mostrar; si no, corre. */
    async oprimir() {
      if (!vista || o.aLaVista()) return correr();
      o.mostrar();
      o.pintar(vista);
    },
    /** Al recargar la pestaña, una corrida en curso sigue a la vista, y el resultado de la última queda a un clic. */
    async alCargar() {
      const r = await o.comoVa();
      if ('error' in r || !r.vista || vista || pidiendo) return;
      vista = r.vista;
      if (!vista.corriendo) return;
      o.mostrar();
      o.pintar(vista);
      await mirar();
    },
  };
}
