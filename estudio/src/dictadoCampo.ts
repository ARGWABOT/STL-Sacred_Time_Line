// Grabar por voz en un campo de texto (nota del titular nmwzghctctit, 27 de noviembre de 2026: «el formulario de edición
// de meta también debería permitir grabación por voz… tanto la meta principal como donde se describe»). La misma
// grabadora y la misma transcripción que ya dictan el campo de «Cuéntame tu proyecto» (nuevo_proyecto.ts › armarDictado):
// al detenerla, lo dicho se transcribe en este computador y se suma al final del campo, y queda lista para grabar otra vez.
// La lleva cualquier formulario con un `[data-dictar="<nombre del campo>"]` junto a su área de texto: «La meta» (la escrita
// y las dos candidatas, vistaProyecto.ts) y «Editar la meta» (dialogoNota.ts, con `dictar` en el campo).
import { enDatos, Grabadora } from './grabadora';
import { avisoSinTranscribir, leerDictado, sumarAlCampo, type Dictar } from './nuevo_proyecto';
import { t } from './textos';

/** Lo que dicta ahora mismo (graba o transcribe): mientras tanto, lo que llega de fondo no repinta la vista. */
const vivas = new Set<Grabadora>();
let transcribiendo = 0;
export const dictando = (): boolean => transcribiendo > 0 || [...vivas].some((g) => g.estado === 'grabando');

/**
 * Arma la grabadora de cada `[data-dictar]` dentro de `raiz`; lo dicho va al área de texto de su mismo formulario con ese
 * nombre, y avisa con un evento «input» (así lo guarda el borrador de la meta, app.ts). Devuelve cómo soltarlas: al
 * repintar o al cerrar, el micrófono nunca queda encendido.
 */
export function armarDictados(raiz: ParentNode, dictar: Dictar): () => void {
  const propias = new Set<Grabadora>();
  let suelto = false;
  const armar = (caja: HTMLElement, aviso?: string) => {
    const g = new Grabadora(caja, true, false);
    propias.add(g);
    vivas.add(g);
    if (aviso) g.avisar(aviso);
    g.alDetener = (blob) => void (async () => {
      propias.delete(g);
      vivas.delete(g);
      await g.terminar();
      if (!caja.isConnected || suelto) return;
      caja.innerHTML = `<p class="transcripcion procesando" role="status">${t('nuevo.transcribiendo')}<span class="puntos" aria-hidden="true"><i></i><i></i><i></i></span></p>`;
      transcribiendo++;
      const r = await enDatos(blob).then(dictar).catch((e: unknown) => ({ error: e instanceof Error ? e.message : '' }));
      transcribiendo = Math.max(0, transcribiendo - 1);
      if (!caja.isConnected || suelto) return;
      const { texto, razon } = leerDictado(r);
      const campo = (caja.closest('form') ?? raiz).querySelector<HTMLTextAreaElement>(`textarea[name="${caja.dataset.dictar}"]`);
      if (texto && campo) {
        sumarAlCampo(campo, texto);
        campo.dispatchEvent(new Event('input', { bubbles: true }));
      }
      // Sin texto, el aviso dice la razón del servidor (nmws1h8yhtit)
      armar(caja, texto ? undefined : avisoSinTranscribir(razon));
      if (texto) campo?.focus();
    })();
  };
  raiz.querySelectorAll<HTMLElement>('[data-dictar]').forEach((c) => armar(c));
  return () => {
    suelto = true;
    for (const g of propias) {
      vivas.delete(g);
      void g.terminar();
    }
    propias.clear();
  };
}
