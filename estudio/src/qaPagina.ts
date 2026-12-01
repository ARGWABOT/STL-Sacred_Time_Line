// La página de la pestaña de QA, en el navegador (pd_pestana_qa; nmwplyqprtit, nmwpnvo38tit): «Tomar fotonota» congela la
// vista, deja rayarla en rojo mientras se graba lo que se dice (capturaQa.ts › fotonota) y manda al Buzón del proyecto
// el audio con sus fotos, ligado al paso que abrió la pestaña y a la página. Solo voz: la fotonota no lleva texto.
// Y «Auto-run» (pd_auto_qa): espera a que la página del marco cargue, empieza la corrida del paso, pregunta cómo va y la muestra
// en vivo en el lugar de la página (autoPanel.ts); al terminar, la página vuelve y el botón de su panel lleva a la misión.
import { fotonota, congelarVista } from './capturaQa';
import { enDatos } from './grabadora';
import { ponerIdioma, t as tx } from './textos';
import { esIdioma } from '../../src/director/idioma';
import type { AccionQa } from '../../src/director/autoQa';
import type { VistaDeAuto } from '../servidor/autoRun';
import { corridaAuto, esperaDeLaPagina, estiloDeLaMarca, estiloDeLaVista, fotoDeAuto, fraseAuto, lineaDeAuto, panelAuto } from './autoPanel';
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
  // Mientras corre, la vista en vivo ocupa el lugar de la página (pr_auto_in_place); cerrarla no detiene la corrida, y el botón la
  // vuelve a mostrar. Al terminar, o si algo falla, la página vuelve y el panel lo dice
  const vista = document.querySelector<HTMLElement>('[data-qa-vista]')!;
  const linea = vista.querySelector<HTMLElement>('[data-qa-vista-linea]')!;
  const lienzo = vista.querySelector<HTMLElement>('[data-qa-vista-lienzo]')!;
  const foto = vista.querySelector<HTMLImageElement>('[data-qa-vista-foto]')!;
  const marca = vista.querySelector<HTMLElement>('[data-qa-vista-marca]')!;
  let cerrada = false;
  const escribir = (frase: string) => {
    if (linea.textContent !== frase) linea.textContent = frase;
  };
  const mostrarVista = (v: VistaDeAuto) => {
    panel.hidden = true;
    vista.hidden = cerrada;
    escribir(lineaDeAuto(v, acciones, document.documentElement.getAttribute('data-qa-dispositivo') ?? 'escritorio'));
    const src = fotoDeAuto(v.foto);
    // Sin foto nueva queda la que estaba
    if (src) foto.src = src;
    vista.classList.toggle('con-foto', foto.hasAttribute('src'));
    vista.classList.toggle('aparato', v.dispositivo !== 'escritorio');
    const estilo = estiloDeLaVista(v);
    if (lienzo.getAttribute('style') !== estilo) lienzo.setAttribute('style', estilo);
    const donde = estiloDeLaMarca(v.marca);
    marca.hidden = !donde;
    if (donde && marca.getAttribute('style') !== donde) marca.setAttribute('style', donde);
  };
  const volverALaPagina = () => {
    vista.hidden = true;
    vista.classList.remove('con-foto');
    foto.removeAttribute('src');
    marca.hidden = true;
  };
  const corrida = corridaAuto({
    comoVa: (desde) => pedir(undefined, desde),
    // Solo cuál paso: el guion lo toma el servidor del plan
    empezar: () => pedir({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyecto: datos.proyecto, mision: datos.mision, paso: datos.paso }) }),
    pintar: (v) => {
      if (v.corriendo) return mostrarVista(v);
      volverALaPagina();
      poner(panelAuto(v, acciones));
      panel.hidden = false;
    },
    decir: (frase, falla = true) => {
      if (!falla) {
        panel.hidden = true;
        vista.hidden = cerrada;
        return escribir(frase);
      }
      volverALaPagina();
      poner(fraseAuto(frase));
      panel.hidden = false;
    },
    mostrar: () => (cerrada = false),
    pausa,
  });
  const boton = director.querySelector<HTMLButtonElement>('[data-qa-auto]')!;
  boton.addEventListener('click', () => void corrida.oprimir());
  panel.querySelector('[data-qa-auto-cerrar]')?.addEventListener('click', () => (panel.hidden = true));
  vista.querySelector('[data-qa-vista-cerrar]')?.addEventListener('click', () => {
    cerrada = true;
    vista.hidden = true;
  });
  contenido.addEventListener('click', (e) => {
    const x = e.target as HTMLElement;
    if (x.closest('[data-qa-auto-volver]')) director.querySelector<HTMLButtonElement>('[data-qa-volver]')?.click();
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
