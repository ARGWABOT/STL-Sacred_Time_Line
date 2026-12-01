// «Auto-run» en el servidor del Studio (pedido pd_auto_qa; la ruta «/auto» de api.ts): corre el guion de un paso, que
// sale del plan y nunca de la petición, con los mismos candados que «/atajo» y «/qa», uno a la vez, y da lo que se ve mientras
// corre (la acción de ahora y la página, en vivo y con la marca de donde oprime: pr_auto_in_place) y su resultado. Lo muestra la
// pestaña de QA en el lugar de la página (qa.ts, qaPagina.ts, autoPanel.ts). Cada
// corrida queda guardada con sus capturas para la revisión (trozo 5: corridasDeAuto.ts), donde las compara el director.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { candadosDelAtajo, esPeticionLocal, type DispositivoQa, type FallaDelCandado } from '../../src/director/atajo.ts';
import { fallaDe, problemaDelGuion, type AccionQa, type FallaQa } from '../../src/director/autoQa.ts';
import { carpetaDeCorrida, guardarAuto, type CorridaDeAuto } from '../../src/director/corridasDeAuto.ts';
import type { PaginaDelGuion } from '../../src/director/paginasPublicadas.ts';
import { reproducirGuion, type ResultadoDelGuion } from '../../tools/director/reproducirQa.ts';
import { enmascarar } from './terminalOculta.ts';

/** Por qué no corre: uno de los candados del atajo, un paso sin guion que valga, u otro guion corriendo. */
export type FallaDeAuto = FallaDelCandado | 'sinGuion' | 'ocupado';

export interface PasoDeAuto { proyecto: string; mision: string; paso: number }

/**
 * Lo que se ve de una corrida: en cuál acción va, la página (JPEG en base64), en vivo mientras corre y, terminada, cómo le fue. Sus
 * capturas no van a la pestaña: las compara el director (nmx3p7n8btit). `id`: con él quedó guardada para la revisión; sin él, no se
 * pudo guardar. `marca`: dónde oprime la acción de ahora, como parte del ancho y del alto de la página a la vista (de 0 a 1).
 * `tamano`: el de esa página. `dispositivo`: la vista en que corre. `n`: crece con cada cambio, para preguntar por lo que sigue.
 */
export interface VistaDeAuto {
  corriendo: boolean;
  accion: number;
  total: number;
  foto: string | null;
  resultado: { ok: boolean; falla?: ResultadoDelGuion['falla']; id?: string } | null;
  marca: { x: number; y: number } | null;
  tamano: { ancho: number; alto: number } | null;
  dispositivo: DispositivoQa;
  n: number;
}

/**
 * `pagina`: la publicada en la que corre un paso sin atajo, sacada del plan (paginaDelGuion); ahí no hay puerta que abrir.
 * `pantalla`: la de la tableta o el teléfono que nombra el paso, también del plan; sin ella, la de siempre.
 */
interface Pedido { de: PasoDeAuto; auto: unknown; atajo: unknown; pagina?: PaginaDelGuion | undefined; direccion: string | undefined; interruptor: boolean; raiz: string; navegador?: string | null; pantalla?: { dispositivo: DispositivoQa; ancho: number; alto: number } | undefined }

/** Lo que espera una pregunta por lo que sigue antes de responder que no hay nada nuevo, y cada cuánto mira. */
const ESPERA_MS = 1000;
const MIRAR_MS = 25;

const mismo = (a: PasoDeAuto, b: PasoDeAuto) => a.proyecto === b.proyecto && a.mision === b.mision && a.paso === b.paso;
const ahora = () => new Date().toISOString();
/** Lo que se guarda de una falla, sin secretos a la vista: puede citar lo que decía la página. */
const tapada = (f: FallaQa): FallaQa => ({ ...f, datos: Object.fromEntries(Object.entries(f.datos).map(([k, v]) => [k, typeof v === 'string' ? enmascarar(v) : v])) });

export class AutoRun {
  #de: PasoDeAuto | null = null;
  #vista: VistaDeAuto | null = null;
  #n = 0;

  /** Empieza, o dice por qué no. `interruptor`: si está el archivo que enciende la puerta del proyecto. */
  empezar(x: Pedido): FallaDeAuto | null {
    const pagina = x.atajo === undefined ? x.pagina : undefined;
    const falla = pagina ? (esPeticionLocal(x.direccion) ? null : 'deAfuera') : candadosDelAtajo({ atajo: x.atajo, direccion: x.direccion, interruptor: x.interruptor });
    if (falla) return falla;
    if (problemaDelGuion(x.auto, x.atajo, pagina)) return 'sinGuion';
    if (this.#vista?.corriendo) return 'ocupado';
    const vista: VistaDeAuto = { corriendo: true, accion: 0, total: (x.auto as unknown[]).length, foto: null, resultado: null, marca: null, tamano: null, dispositivo: x.pantalla?.dispositivo ?? 'escritorio', n: 1 };
    this.#de = x.de;
    this.#vista = vista;
    void this.#correr(vista, x);
    return null;
  }

  async #correr(vista: VistaDeAuto, x: Pedido) {
    const corrida: CorridaDeAuto = { ...x.de, id: `a${Date.now().toString(36)}-${++this.#n}`, guion: x.auto as AccionQa[], inicio: ahora(), fin: null, ok: false, capturas: [] };
    const carpeta = carpetaDeCorrida(x.raiz, x.de.proyecto, corrida.id);
    /** La guarda; que no se pueda no detiene la corrida, y el panel lo dice. */
    const guardar = () => {
      try {
        guardarAuto(x.raiz, corrida);
        return true;
      } catch {
        return false;
      }
    };
    let resultado: NonNullable<VistaDeAuto['resultado']>;
    try {
      // Desde que empieza: si el Studio se apaga a la mitad, la revisión lo sabe
      guardar();
      const r = await reproducirGuion({
        guion: x.auto, carpeta, ...(x.atajo === undefined && x.pagina ? { pagina: x.pagina } : { atajo: x.atajo, conPuerta: true }),
        ...(x.navegador !== undefined ? { navegador: x.navegador } : {}),
        ...(x.pantalla ? { pantalla: { ancho: x.pantalla.ancho, alto: x.pantalla.alto } } : {}),
        alAvanzar: (p) => {
          // La marca es de la acción que oprime: con la siguiente se va
          if (vista.accion !== p.accion) vista.marca = null;
          vista.accion = p.accion;
          if (p.foto) vista.foto = p.foto;
          vista.n++;
        },
        alMedir: (tamano) => {
          vista.tamano = tamano;
          vista.n++;
        },
        alVer: (foto) => {
          vista.foto = foto;
          vista.n++;
        },
        alOprimir: (marca) => {
          vista.marca = marca;
          vista.n++;
        },
      });
      resultado = { ok: r.ok, ...(r.falla ? { falla: r.falla } : {}) };
      corrida.capturas = r.capturas.map((c) => ({ accion: c.accion, espera: c.espera, archivo: c.archivo.slice(carpeta.length + 1) }));
      if (!r.ok && vista.foto) {
        await writeFile(join(carpeta, 'al-detenerse.jpg'), Buffer.from(vista.foto, 'base64')).then(() => (corrida.quedo = 'al-detenerse.jpg')).catch(() => {});
      }
    } catch (e) {
      resultado = { ok: false, falla: fallaDe(e, vista.accion) };
    }
    corrida.ok = resultado.ok;
    if (resultado.falla) corrida.falla = tapada(resultado.falla);
    corrida.fin = ahora();
    if (guardar()) resultado.id = corrida.id;
    vista.resultado = resultado;
    vista.marca = null;
    vista.corriendo = false;
    vista.n++;
  }

  /** Cómo va la de ese paso, solo para este computador: null si la última fue de otro, o ninguna. */
  vista(de: PasoDeAuto, direccion: string | undefined): VistaDeAuto | null | 'deAfuera' {
    if (!esPeticionLocal(direccion)) return 'deAfuera';
    return this.#de && mismo(this.#de, de) ? this.#vista : null;
  }

  /**
   * Lo que sigue a lo que la pestaña ya vio (`desde`): responde apenas cambia, o sin foto si en un momento no cambió nada. Sin
   * `desde` (la pestaña acaba de cargar), lo de ahora.
   */
  async siguiente(de: PasoDeAuto, direccion: string | undefined, desde: number | null): Promise<VistaDeAuto | null | 'deAfuera'> {
    const hasta = Date.now() + ESPERA_MS;
    for (;;) {
      const v = this.vista(de, direccion);
      if (v === null || v === 'deAfuera') return v;
      if (desde === null || v.n !== desde || !v.corriendo) return { ...v };
      if (Date.now() >= hasta) return { ...v, foto: null };
      await new Promise((ok) => setTimeout(ok, MIRAR_MS));
    }
  }
}
