// Lo que oprime y escribe el guion de «Auto-run» (pedido pd_auto_qa, trozo 3; lo llama reproducirQa.ts). El objetivo se busca por
// su nombre a la vista en el árbol de accesibilidad del navegador, y la comparación se hace aquí: nada del guion se evalúa en
// la página (lo poco que se le pregunta es siempre la misma función fija). Los clics y las teclas son los del navegador, como
// los de una persona, y solo sobre lo que de verdad está a la vista, encendido y sin nada encima.
import { esCampoSecreto, FallaDelGuion, type ObjetivoQa } from '../../src/director/autoQa.ts';

export type OrdenDelNavegador = (metodo: string, params?: Record<string, unknown>) => Promise<any>;

/** Lo que se espera a que el objetivo aparezca, o a que termine de moverse. */
const ESPERA_MS = 3000;

const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const llano = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();

/** Los papeles de accesibilidad que valen como cada cosa; «texto» es el texto suelto. */
const PAPELES: Record<ObjetivoQa['que'], Set<string>> = {
  boton: new Set(['button', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'disclosuretriangle', 'popupbutton']),
  enlace: new Set(['link']),
  campo: new Set(['textbox', 'searchbox', 'combobox', 'spinbutton', 'checkbox', 'radio', 'switch', 'slider', 'listbox']),
  texto: new Set(['statictext']),
};
/** Donde se escribe: los demás campos (una casilla, una lista) se oprimen. */
const DE_ESCRIBIR = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton']);

interface NodoAx {
  nodeId: string;
  ignored?: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  properties?: { name: string; value?: { value?: unknown } }[];
  childIds?: string[];
  parentId?: string;
  backendDOMNodeId?: number;
}

interface Encontrado{ backendNodeId: number; papel: string; nombre: string; apagado: boolean }

/** Los que se llaman así, en el orden de la página: el nombre entero, sin contar mayúsculas ni espacios. Pura. */
function losQueSeLlaman(nodos: NodoAx[], en: ObjetivoQa): Encontrado[] {
  const porId = new Map(nodos.map((n) => [n.nodeId, n]));
  const salen: Encontrado[] = [];
  const vistos = new Set<string>();
  const recorrer = (n: NodoAx) => {
    if (vistos.has(n.nodeId)) return;
    vistos.add(n.nodeId);
    const papel = String(n.role?.value ?? '').toLowerCase();
    const nombre = String(n.name?.value ?? '');
    if (!n.ignored && n.backendDOMNodeId !== undefined && PAPELES[en.que].has(papel) && llano(nombre) === llano(en.nombre)) {
      salen.push({ backendNodeId: n.backendDOMNodeId, papel, nombre, apagado: n.properties?.some((p) => p.name === 'disabled' && p.value?.value === true) ?? false });
    }
    for (const id of n.childIds ?? []) {
      const hijo = porId.get(id);
      if (hijo) recorrer(hijo);
    }
  };
  for (const n of nodos) if (!n.parentId || !porId.has(n.parentId)) recorrer(n);
  return salen;
}

/** Cuál de los que se ven es el del guion, o por qué ninguno. Pura. */
function elDelGuion<T>(vistos: T[], en: ObjetivoQa): { uno: T } | { falla: FallaDelGuion } {
  const cual = { que: en.que, nombre: en.nombre };
  if (!vistos.length) return { falla: new FallaDelGuion('noEsta', cual) };
  if (en.numero === undefined) return vistos.length === 1 ? { uno: vistos[0] } : { falla: new FallaDelGuion('repetido', { ...cual, cuantos: vistos.length }) };
  return en.numero <= vistos.length ? { uno: vistos[en.numero - 1] } : { falla: new FallaDelGuion('numeroDeMas', { ...cual, numero: en.numero, cuantos: vistos.length }) };
}

/** Lo que la marca se deja ver en su punto antes de oprimir, para quien mira. */
const MARCA_MS = 400;

/** `sigue`: se detiene si la página salió de la aplicación (lanza). `alOprimir`: el punto, como parte de la página a la vista. */
export function actuar(orden: OrdenDelNavegador, sigue: () => void, alOprimir?: (p: { x: number; y: number }) => void) {
  /** Un clic o una tecla. Si con él la página se detuvo (una ventana nueva la deja esperando), no espera su respuesta. */
  const tocar = async (metodo: string, params: Record<string, unknown>) => {
    let listo = false;
    const dado = orden(metodo, params).finally(() => (listo = true));
    dado.catch(() => {});
    const vigia = (async () => {
      while (!listo) {
        sigue();
        await pausa(50);
      }
    })();
    vigia.catch(() => {});
    await Promise.race([dado, vigia]);
    await dado;
  };
  /** Una función fija sobre un elemento de la página. */
  const preguntar = async (backendNodeId: number, functionDeclaration: string) => {
    const { object } = await orden('DOM.resolveNode', { backendNodeId });
    const r = await orden('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration, returnByValue: true });
    return r.result?.value;
  };
  const seVe = (n: Encontrado) =>
    preguntar(n.backendNodeId, 'function(){const e=this.nodeType===1?this:this.parentElement;if(!e||!e.isConnected||!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;const r=e.getBoundingClientRect();return r.width>1&&r.height>1}').catch(() => false);

  const buscar = async (en: ObjetivoQa): Promise<Encontrado> => {
    const hasta = Date.now() + ESPERA_MS;
    for (;;) {
      const { nodes } = await orden('Accessibility.getFullAXTree');
      sigue();
      const vistos: Encontrado[] = [];
      for (const n of losQueSeLlaman(nodes, en)) if (await seVe(n)) vistos.push(n);
      const r = elDelGuion(vistos, en);
      if ('uno' in r && !r.uno.apagado) return r.uno;
      if (Date.now() >= hasta) throw 'falla' in r ? r.falla : new FallaDelGuion('desactivado', { que: en.que, nombre: en.nombre });
      await pausa(150);
    }
  };

  /** El centro de su parte a la vista, ya quieta, o null si no tiene. */
  const centro = async (n: Encontrado): Promise<{ x: number; y: number } | null> => {
    await orden('DOM.scrollIntoViewIfNeeded', { backendNodeId: n.backendNodeId }).catch(() => {});
    const hasta = Date.now() + ESPERA_MS;
    let antes = '';
    for (;;) {
      const r = await orden('DOM.getContentQuads', { backendNodeId: n.backendNodeId }).catch(() => ({ quads: [] }));
      const q = (r.quads as number[][]).find((c) => Math.abs((c[2] - c[0]) * (c[5] - c[1])) > 1);
      if (!q) return null;
      if (q.join() === antes) return { x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4 };
      if (Date.now() >= hasta) return null;
      antes = q.join();
      await pausa(60);
    }
  };

  const oprimirlo = async (n: Encontrado, en: ObjetivoQa) => {
    const cual = { que: en.que, nombre: en.nombre };
    const marcar = (q: { x: number; y: number } | null, w: { clientWidth: number; clientHeight: number }) => {
      if (q && q.x >= 0 && q.y >= 0 && q.x < w.clientWidth && q.y < w.clientHeight) alOprimir?.({ x: q.x / w.clientWidth, y: q.y / w.clientHeight });
    };
    if (alOprimir) {
      // La marca se ve un momento antes del clic; después se vuelve a mirar todo, así que los candados valen al oprimir
      const antes = await centro(n);
      marcar(antes, (await orden('Page.getLayoutMetrics')).cssLayoutViewport);
      await pausa(MARCA_MS);
      sigue();
    }
    const p = await centro(n);
    // Después de centro, que pudo bajar la página: pageX y pageY son los de ahora
    const { cssLayoutViewport: v } = await orden('Page.getLayoutMetrics');
    if (!p || p.x < 0 || p.y < 0 || p.x >= v.clientWidth || p.y >= v.clientHeight) throw new FallaDelGuion('fueraDeVista', cual);
    // Lo que de verdad recibe el clic en ese punto: el objetivo o algo de adentro (de un texto, el elemento que lo lleva)
    const dado = await orden('DOM.getNodeForLocation', { x: Math.floor(p.x + v.pageX), y: Math.floor(p.y + v.pageY), includeUserAgentShadowDOM: true });
    const { node: arbol } = await orden('DOM.describeNode', { backendNodeId: n.backendNodeId, depth: -1, pierce: true });
    const suyos = new Set<number>();
    const juntar = (x: any) => {
      suyos.add(x.backendNodeId);
      for (const h of [...(x.children ?? []), ...(x.shadowRoots ?? []), ...(x.pseudoElements ?? [])]) juntar(h);
    };
    juntar(arbol);
    if (!suyos.has(dado.backendNodeId)) {
      const { node: encima } = await orden('DOM.describeNode', { backendNodeId: dado.backendNodeId, depth: 1 });
      if (!(en.que === 'texto' && (encima.children ?? []).some((h: any) => suyos.has(h.backendNodeId)))) throw new FallaDelGuion('tapado', cual);
    }
    sigue();
    marcar(p, v);
    const raton =(type: string, extra: Record<string, unknown> = {}) => tocar('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, ...extra });
    await raton('mouseMoved');
    await raton('mousePressed', { button: 'left', buttons: 1, clickCount: 1 });
    await raton('mouseReleased', { button: 'left', clickCount: 1 });
  };

  /** El elemento que recibe las teclas en este momento. */
  const enFoco = async (): Promise<number | null> => {
    const r = await orden('Runtime.evaluate', { expression: '(()=>{let e=document.activeElement;while(e&&e.shadowRoot&&e.shadowRoot.activeElement)e=e.shadowRoot.activeElement;return e})()' });
    if (!r.result?.objectId) return null;
    return (await orden('DOM.describeNode', { objectId: r.result.objectId })).node.backendNodeId;
  };

  return {
    async oprimir(en: ObjetivoQa) {
      await oprimirlo(await buscar(en), en);
    },
    /** Escribe en el campo, en lugar de lo que tuviera. Antes de cada tecla comprueba que siga en ese campo y que no sea secreto. */
    async escribir(en: ObjetivoQa, texto: string) {
      const n = await buscar(en);
      const sinSecreto = async () => {
        const { node } = await orden('DOM.describeNode', { backendNodeId: n.backendNodeId });
        if (esCampoSecreto(n.nombre, node.attributes ?? [])) throw new FallaDelGuion('campoSecreto', { nombre: en.nombre });
      };
      await sinSecreto();
      if (!DE_ESCRIBIR.has(n.papel)) throw new FallaDelGuion('noSeEscribe', { nombre: en.nombre });
      await oprimirlo(n, en);
      const enSuSitio = async () => {
        sigue();
        if ((await enFoco()) !== n.backendNodeId) throw new FallaDelGuion('otroFoco', { nombre: en.nombre });
        await sinSecreto();
      };
      await enSuSitio();
      await tocar('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2, commands: ['selectAll'] });
      await tocar('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 });
      for (const letra of texto) {
        await enSuSitio();
        await tocar('Input.dispatchKeyEvent', { type: 'keyDown', key: letra, text: letra, unmodifiedText: letra });
        await tocar('Input.dispatchKeyEvent', { type: 'keyUp', key: letra });
      }
      sigue();
    },
  };
}
