// «Auto-run» en el servidor del Studio (pedido pd_auto_qa, trozo 4; la ruta «/auto» de api.ts): corre el guion de un paso, que
// sale del plan y nunca de la petición, con los mismos candados que «/atajo» y «/qa», uno a la vez, y da lo que se ve mientras
// corre (la acción de ahora y la página) y su resultado. Lo muestra la pestaña de QA (qa.ts, qaPagina.ts, autoPanel.ts).
import { readFile } from 'node:fs/promises';
import { candadosDelAtajo, esPeticionLocal, type FallaDelCandado } from '../../src/director/atajo.ts';
import { fallaDe, problemaDelGuion } from '../../src/director/autoQa.ts';
import { reproducirGuion, type ResultadoDelGuion } from '../../tools/director/reproducirQa.ts';

/** Por qué no corre: uno de los candados del atajo, un paso sin guion que valga, u otro guion corriendo. */
export type FallaDeAuto = FallaDelCandado | 'sinGuion' | 'ocupado';

export interface PasoDeAuto { proyecto: string; mision: string; paso: number }

/** Lo que se ve de una corrida: en cuál acción va, la página (JPEG en base64) y, terminada, su resultado con las capturas (PNG). */
export interface VistaDeAuto {
  corriendo: boolean;
  accion: number;
  total: number;
  foto: string | null;
  resultado: { ok: boolean; falla?: ResultadoDelGuion['falla']; capturas: { accion: number; espera: string; imagen: string }[] } | null;
}

const mismo = (a: PasoDeAuto, b: PasoDeAuto) => a.proyecto === b.proyecto && a.mision === b.mision && a.paso === b.paso;

export class AutoRun {
  #de: PasoDeAuto | null = null;
  #vista: VistaDeAuto | null = null;

  /** Empieza, o dice por qué no. `interruptor`: si está el archivo que enciende la puerta del proyecto. */
  empezar(x: { de: PasoDeAuto; auto: unknown; atajo: unknown; direccion: string | undefined; interruptor: boolean; carpeta: string; navegador?: string | null }): FallaDeAuto | null {
    const falla = candadosDelAtajo({ atajo: x.atajo, direccion: x.direccion, interruptor: x.interruptor });
    if (falla) return falla;
    if (problemaDelGuion(x.auto, x.atajo)) return 'sinGuion';
    if (this.#vista?.corriendo) return 'ocupado';
    const vista: VistaDeAuto = { corriendo: true, accion: 0, total: (x.auto as unknown[]).length, foto: null, resultado: null };
    this.#de = x.de;
    this.#vista = vista;
    void this.#correr(vista, x);
    return null;
  }

  async #correr(vista: VistaDeAuto, x: { auto: unknown; atajo: unknown; carpeta: string; navegador?: string | null }) {
    try {
      const r = await reproducirGuion({
        guion: x.auto, atajo: x.atajo, carpeta: x.carpeta, conPuerta: true,
        ...(x.navegador !== undefined ? { navegador: x.navegador } : {}),
        alAvanzar: (p) => {
          vista.accion = p.accion;
          if (p.foto) vista.foto = p.foto;
        },
      });
      const capturas = [];
      for (const c of r.capturas) capturas.push({ accion: c.accion, espera: c.espera, imagen: (await readFile(c.archivo)).toString('base64') });
      vista.resultado = { ok: r.ok, capturas, ...(r.falla ? { falla: r.falla } : {}) };
    } catch (e) {
      vista.resultado = { ok: false, capturas: [], falla: fallaDe(e, vista.accion) };
    } finally {
      vista.corriendo = false;
    }
  }

  /** Cómo va la de ese paso, solo para este computador: null si la última fue de otro, o ninguna. */
  vista(de: PasoDeAuto, direccion: string | undefined): VistaDeAuto | null | 'deAfuera' {
    if (!esPeticionLocal(direccion)) return 'deAfuera';
    return this.#de && mismo(this.#de, de) ? this.#vista : null;
  }
}
