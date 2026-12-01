// Grabar por voz en un campo de texto (nota del titular nmwzghctctit, 27 de noviembre de 2026: «el formulario de edición
// de meta también debería permitir grabación por voz… tanto la meta principal como donde se describe»). La misma
// grabadora y la misma transcripción que ya dictan el campo de «Cuéntame tu proyecto» (nuevo_proyecto.ts › armarDictado):
// al detenerla, lo dicho se transcribe en este computador y se suma al final del campo, y queda lista para grabar otra vez.
// La lleva cualquier formulario con un `[data-dictar="<nombre del campo>"]` junto a su área de texto: «La meta» (la escrita
// y las dos candidatas, vistaProyecto.ts) y «Editar la meta» (dialogoNota.ts, con `dictar` en el campo).
//
// Nada se entrega a medio dictar (nota de voz del titular nmx59d8ogtit, 1 de diciembre de 2026: «Confirmar la meta»
// siguió mientras se transcribían dos minutos de audio, la meta quedó sin ellos y el texto, que sí se transcribió, se
// perdió al repintarse la vista). Mientras un campo graba o se transcribe, los botones que envían su formulario esperan
// con su círculo (el mismo aviso que «Cuéntame tu proyecto»), y el envío lo rechaza (dictandoEn). Y lo que llega cuando
// su campo ya se repintó no se pierde: va al mismo campo de la vista nueva o, si no está a la vista, espera a que se pinte.
import { enDatos, Grabadora } from './grabadora';
import { avisoSinTranscribir, leerDictado, sumarAlCampo, type Dictar } from './nuevo_proyecto';
import { t } from './textos';

/** Lo que dicta ahora mismo, con su caja: mientras graba, lo que llega de fondo no repinta la vista. */
const vivas = new Map<Grabadora, HTMLElement>();
/** Las transcripciones en curso, cada una con la clave del formulario de su campo (claveDeFormulario). */
const enCurso = new Map<number, string>();
let vez = 0;
/** Lo que llegó cuando su campo ya no estaba a la vista: espera a ese mismo campo (`<clave>\n<campo>`). */
const sinCampo = new Map<string, string>();

/** Lo mismo, a la vista de las pruebas (dictadoCampo.test.ts): nadie más lo cambia. */
export const estadoDelDictado = { vivas, enCurso, sinCampo };

export const dictando = (): boolean => enCurso.size > 0 || [...vivas.keys()].some((g) => g.grabandoAhora);

type Formulario = { id?: string; dataset?: DOMStringMap; querySelector?: (s: string) => Element | null; contains?: (n: Node) => boolean } | null | undefined;

/**
 * Cómo se reconoce el mismo formulario después de un repintado: su id («La meta» escrita), la candidata que es, o el
 * título de su diálogo («Editar la meta»). Pura.
 */
export function claveDeFormulario(form: Formulario): string {
  if (!form) return '';
  if (form.id) return `#${form.id}`;
  if (form.dataset?.metaCandidato !== undefined) return `meta:${form.dataset.metaCandidato}`;
  const titulo = form.querySelector?.('h2')?.textContent?.trim();
  return titulo ? `dialogo:${titulo}` : 'formulario';
}

/** Si un campo de este formulario graba o se transcribe: entonces no se envía (nmx59d8ogtit). */
export function dictandoEn(form: Formulario): boolean {
  return !!esperaDe(form);
}

/** Por qué espera el formulario: un campo que se transcribe, uno que graba, o nada (''). */
function esperaDe(form: Formulario): '' | 'graba' | 'transcribe' {
  if (!form) return '';
  if ([...enCurso.values()].includes(claveDeFormulario(form))) return 'transcribe';
  return [...vivas].some(([g, caja]) => g.grabandoAhora && (caja.isConnected ?? true) && !!form.contains?.(caja)) ? 'graba' : '';
}

/** Lo que dice el envío rechazado y el botón que espera, en el idioma de la interfaz ('' si no espera). */
export function avisoDeDictado(form: Formulario): string {
  const e = esperaDe(form);
  return e === 'transcribe' ? t('nuevo.esperaTranscripcion') : e === 'graba' ? t('nuevo.esperaDictado') : '';
}

/**
 * Los botones que envían el formulario esperan mientras dicta, con su círculo y la razón al pasar el ratón, y vuelven
 * como estaban al terminar: solo los que puso a esperar el dictado (un botón apagado por otra razón sigue apagado).
 */
export function esperarDictadoEn(form: (Formulario & ParentNode) | null) {
  if (!form?.querySelectorAll) return;
  const espera = avisoDeDictado(form);
  form.querySelectorAll<HTMLButtonElement>('button[type="submit"]').forEach((b) => {
    const puesto = b.dataset.esperaDictado !== undefined;
    if (espera) {
      if (!puesto) b.dataset.esperaDictado = b.title ?? '';
      b.disabled = true;
      b.classList.add('esperando');
      b.setAttribute('aria-busy', 'true');
      b.title = espera;
    } else if (puesto) {
      const titulo = b.dataset.esperaDictado ?? '';
      delete b.dataset.esperaDictado;
      b.disabled = false;
      b.classList.remove('esperando');
      b.removeAttribute('aria-busy');
      if (titulo) b.title = titulo;
      else b.removeAttribute('title');
    }
  });
}

/** El área de texto de un campo dentro de su formulario. */
const areaDe = (raiz: ParentNode | null | undefined, campo: string) => raiz?.querySelector<HTMLTextAreaElement>(`textarea[name="${campo}"]`) ?? null;

/** Suma lo dicho al campo y lo avisa con «input» (así lo guarda el borrador de la meta, app.ts). */
function ponerEnCampo(campo: HTMLTextAreaElement, texto: string) {
  sumarAlCampo(campo, texto);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
}

/** A la vista: en la página y, si está en un diálogo, con el diálogo abierto (uno cerrado ya no se envía). */
function aLaVista(form: HTMLFormElement | null): form is HTMLFormElement {
  if (!form?.isConnected) return false;
  const dlg = form.closest('dialog');
  return !dlg || dlg.open;
}

/** El formulario de la vista con esa clave, entre los que hay en `raiz` (el mismo, repintado). */
function formularioCon(raiz: ParentNode, clave: string): HTMLFormElement | null {
  return [...raiz.querySelectorAll<HTMLFormElement>('form')].find((f) => claveDeFormulario(f) === clave) ?? null;
}

/**
 * Arma la grabadora de cada `[data-dictar]` dentro de `raiz`; lo dicho va al área de texto de su mismo formulario con ese
 * nombre, y avisa con un evento «input» (así lo guarda el borrador de la meta, app.ts). Devuelve cómo soltarlas: al
 * repintar o al cerrar, el micrófono nunca queda encendido; lo que ya se estaba transcribiendo sigue y llega igual.
 */
export function armarDictados(raiz: ParentNode, dictar: Dictar): () => void {
  const propias = new Set<Grabadora>();
  let suelto = false;
  const armar = (caja: HTMLElement, aviso?: string) => {
    const g = new Grabadora(caja, true, false);
    const form = (caja.closest('form') ?? null) as HTMLFormElement | null;
    propias.add(g);
    vivas.set(g, caja);
    g.alCambiar = () => esperarDictadoEn(form);
    if (aviso) g.avisar(aviso);
    g.alDetener = (blob) => void (async () => {
      propias.delete(g);
      vivas.delete(g);
      await g.terminar();
      const campo = caja.dataset.dictar ?? '';
      const clave = claveDeFormulario(form);
      const esta = ++vez;
      enCurso.set(esta, clave);
      if (caja.isConnected) caja.innerHTML = `<p class="transcripcion procesando" role="status">${t('nuevo.transcribiendo')}<span class="puntos" aria-hidden="true"><i></i><i></i><i></i></span></p>`;
      esperarDictadoEn(form);
      const r = await enDatos(blob).then(dictar).catch((e: unknown) => ({ error: e instanceof Error ? e.message : '' }));
      enCurso.delete(esta);
      const { texto, razon } = leerDictado(r);
      // El mismo campo: el de antes si sigue a la vista; si no, el del formulario repintado (en la página o en su diálogo)
      const actual = aLaVista(form) ? form : formularioCon(document, clave);
      const area = aLaVista(actual) ? areaDe(actual, campo) : null;
      if (texto && area) ponerEnCampo(area, texto);
      // Sin campo a la vista, espera a que ese formulario se pinte otra vez (nunca se pierde: nmx59d8ogtit)
      else if (texto) sinCampo.set(`${clave}\n${campo}`, [sinCampo.get(`${clave}\n${campo}`), texto].filter(Boolean).join('\n\n'));
      esperarDictadoEn(actual);
      if (!caja.isConnected || suelto) return;
      // Sin texto, el aviso dice la razón del servidor (nmws1h8yhtit)
      armar(caja, texto ? undefined : avisoSinTranscribir(razon));
      if (texto) area?.focus();
    })();
  };
  raiz.querySelectorAll<HTMLElement>('[data-dictar]').forEach((c) => armar(c));
  // Lo que llegó mientras este formulario no estaba a la vista, a su campo; y sus botones, esperando si aún se transcribe
  raiz.querySelectorAll<HTMLFormElement>('form').forEach((f) => {
    const clave = claveDeFormulario(f);
    for (const [k, texto] of [...sinCampo]) {
      const [deClave, campo] = k.split('\n');
      const area = deClave === clave ? areaDe(f, campo) : null;
      if (!area) continue;
      sinCampo.delete(k);
      ponerEnCampo(area, texto);
    }
    esperarDictadoEn(f);
  });
  return () => {
    suelto = true;
    for (const g of propias) {
      vivas.delete(g);
      void g.terminar();
    }
    propias.clear();
  };
}
