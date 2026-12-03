// La página de la pestaña de QA, en el navegador (pd_pestana_qa; nmwplyqprtit, nmwpnvo38tit): «Tomar fotonota» congela la
// vista, deja rayarla en rojo mientras se graba lo que se dice (capturaQa.ts › fotonota) y manda al Buzón del proyecto
// el audio con sus fotos, ligado al paso que abrió la pestaña y a la página. Solo voz: la fotonota no lleva texto.
// Y «Auto-run» (pd_auto_qa, pd_auto_hazlo_tu): espera a que la página del marco cargue, empieza la corrida del paso, oculta, y
// dice en el director flotante en qué acción va (autoPanel.ts); al terminar da el veredicto y, si pasó y quedó guardada, cuenta
// 3, 2, 1 y se cierra sola, y el navegador muestra el Studio en la misión (pr_qa_close_after_pass).
import { fotonota, congelarVista } from './capturaQa';
import { enDatos } from './grabadora';
import { ponerIdioma, t as tx } from './textos';
import { esIdioma } from '../../src/director/idioma';
import type { AccionQa } from '../../src/director/autoQa';
import type { VistaDeAuto } from '../servidor/autoRun';
import { corridaAuto, cuentaParaCerrar, esperaDeLaPagina, fraseAuto, lineaDeAuto, panelAuto } from './autoPanel';
import { MARCA_CARGADA, RUTA_ATAJO_VIVO, RUTA_AUTO, RUTA_NOTA_QA, TIPO_FOTONOTA } from './qa';

const datos = JSON.parse(document.getElementById('qa-datos')?.textContent ?? '{}') as { proyecto: string; mision: string; paso: number; pasoTexto: string; auto?: AccionQa[]; local?: boolean };
const idioma = document.documentElement.lang;
if (esIdioma(idioma)) ponerIdioma(idioma);

const director = document.querySelector<HTMLElement>('[data-qa-director]')!;
const estado = director.querySelector<HTMLElement>('[data-qa-estado]')!;
const marco = document.querySelector<HTMLIFrameElement>('[data-qa-marco]');

/** La página de la aplicación donde está la persona (la del marco, si se deja leer). */
function pagina() {
  try {
    return marco?.contentWindow?.location.href ?? location.href;
  } catch {
    return marco?.src ?? location.href;
  }
}

director.querySelector('[data-qa-captura]')?.addEventListener('click', async () => {
  estado.textContent = '';
  const donde = pagina();
  // La ventana entera, con el contorno del teléfono o la tableta, y la nota dice cuál era (nmwppyi02tit); sin la línea del aviso
  const dispositivo = document.documentElement.getAttribute('data-qa-dispositivo') ?? 'escritorio';
  const aviso = document.querySelector<HTMLElement>('[data-qa-aviso]');
  const vista = await congelarVista(aviso ? [director, aviso] : [director]);
  if (!vista) return void (estado.textContent = tx('qa.capturaNo'));
  director.hidden = true;
  const mandada = await fotonota(vista, async ({ audio, fotos }) => {
    const adjuntos = await Promise.all(fotos.map(async (f) => ({ nombre: f.name, datos: await enDatos(f) })));
    const res = await fetch(RUTA_NOTA_QA, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proyecto: datos.proyecto, mision: datos.mision, paso: datos.paso, pagina: donde, dispositivo, texto: '', tipoNota: TIPO_FOTONOTA, audio, adjuntos }),
    }).catch(() => null);
    return !!res?.ok;
  });
  director.hidden = false;
  if (mandada) estado.textContent = tx('qa.enviada');
});

const panel = document.querySelector<HTMLElement>('[data-qa-auto-panel]');
if (datos.auto && panel) {
  const acciones = datos.auto;
  const contenido = panel.querySelector<HTMLElement>('[data-qa-auto-contenido]')!;
  const deCual = new URLSearchParams({ proyecto: datos.proyecto, mision: datos.mision, paso: String(datos.paso) });
  const pedir = async (init?: RequestInit, desde?: number) => {
    const res = await fetch(init ? RUTA_AUTO : `${RUTA_AUTO}?${deCual}${desde === undefined ? '' : `&desde=${desde}`}`, init).catch(() => null);
    const j = await res?.json().catch(() => null);
    return res?.ok && j ? (j as { vista: VistaDeAuto | null }) : { error: String(j?.error ?? tx('qa.auto.sinRespuesta')) };
  };
  const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  let pintado = '';
  const poner = (html: string) => {
    if (pintado !== html) contenido.innerHTML = pintado = html;
  };
  // Corre oculto (pd_auto_hazlo_tu): la página se queda donde está y el director flotante dice en qué acción va. Al terminar, el
  // panel da el veredicto con «Volver a mi misión»; si pasó, ese botón toma el foco (un clic o Enter) y, si quedó guardada, la
  // pestaña cuenta 3, 2, 1 y se cierra: un clic del código no trae al frente la del Studio (notas nmx5im6e2tit y nmx5imgr4tit),
  // pero cerrar la que abrió el Studio sí la deja a la vista (pr_qa_close_after_pass). Cerrar el panel o tocar sus botones la para
  const progreso = (frase: string) => {
    if (estado.textContent !== frase) estado.textContent = frase;
  };
  const volverALaMision = () => director.querySelector<HTMLButtonElement>('[data-qa-volver]')?.click();
  const lineaDeCuenta = (frase: string) => {
    const p = contenido.querySelector<HTMLElement>('[data-qa-auto-cuenta]');
    if (p) p.textContent = frase;
  };
  const cuenta = cuentaParaCerrar({
    decir: (n) => lineaDeCuenta(tx('qa.auto.cierra', { n })),
    // El Studio va a la misión (el aviso de «Volver a mi misión») y la pestaña se cierra; si el navegador no la deja, lo dice
    cerrar: () => {
      volverALaMision();
      window.close();
      setTimeout(() => lineaDeCuenta(tx('qa.auto.noCerro')), 500);
    },
    pausa,
  });
  const pararCuenta = () => {
    if (cuenta.parar()) lineaDeCuenta(tx('qa.auto.vuelve'));
  };
  const corrida = corridaAuto({
    comoVa: (desde) => pedir(undefined, desde),
    // Solo cuál paso: el guion lo toma el servidor del plan
    empezar: () => pedir({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyecto: datos.proyecto, mision: datos.mision, paso: datos.paso }) }),
    pintar: (v: VistaDeAuto) => {
      if (v.corriendo) {
        panel.hidden = true;
        return progreso(lineaDeAuto(v, acciones));
      }
      progreso('');
      poner(panelAuto(v, acciones));
      panel.hidden = false;
    },
    decir: (frase, falla = true) => {
      if (!falla) {
        panel.hidden = true;
        return progreso(frase);
      }
      progreso('');
      poner(fraseAuto(frase));
      panel.hidden = false;
    },
    mostrar: () => {},
    pausa,
    listo: () => {
      contenido.querySelector<HTMLButtonElement>('[data-qa-auto-volver]')?.focus();
      void cuenta.empezar();
    },
  });
  const boton = director.querySelector<HTMLButtonElement>('[data-qa-auto]')!;
  boton.addEventListener('click', () => {
    pararCuenta();
    void corrida.oprimir();
  });
  panel.querySelector('[data-qa-auto-cerrar]')?.addEventListener('click', () => {
    pararCuenta();
    panel.hidden = true;
  });
  // Es el clic de la persona: con él, el navegador sí deja traer al frente la pestaña del Studio. Cualquier botón del panel
  // para la cuenta: la pestaña se queda abierta
  contenido.addEventListener('click', (e) => {
    const x = e.target as HTMLElement;
    if (x.closest('button')) pararCuenta();
    if (x.closest('[data-qa-auto-volver]')) volverALaMision();
  });
  // El botón espera a la página del marco, que se marca al cargar desde que se lee (qa.ts › MARCA_CARGADA), y a la aplicación
  // local; si el Studio no dice si vive (por un candado), el botón se activa y al oprimirlo lo dice en palabras
  const rotulo = boton.textContent ?? '';
  const espera = esperaDeLaPagina({
    responde: async () => {
      if (!datos.local) return true;
      const res = await fetch(`${RUTA_ATAJO_VIVO}?${deCual}`).catch(() => null);
      if (!res) return false;
      return (await res.json().catch(() => null))?.vivo !== false;
    },
    poner: (lista) => {
      boton.disabled = !lista;
      boton.textContent = lista ? rotulo : tx('qa.auto.esperaPagina');
    },
    pausa,
  });
  if (marco) {
    const mirarMarco = () => void espera.cambio(marco.hasAttribute(MARCA_CARGADA));
    new MutationObserver(mirarMarco).observe(marco, { attributes: true, attributeFilter: [MARCA_CARGADA] });
    mirarMarco();
  }
  void corrida.alCargar();
}
