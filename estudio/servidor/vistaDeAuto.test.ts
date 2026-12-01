// «Auto-run» corre oculto (pd_auto_hazlo_tu, nmx53fupltit, que deja atrás la vista en vivo de pr_auto_in_place): la pestaña de QA no
// tiene dónde mostrar la página del navegador aparte, su guion no pone ninguna, y el servidor no le pide al navegador que la
// transmita mientras corre. La página de la persona se queda donde está.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paginaQa } from '../src/qa.ts';

const textos = { paso: 'Step 1', nota: 'Note', captura: 'Photo note', volver: 'Back', plegar: 'Fold', desplegar: 'Unfold', mover: 'Drag', dispositivos: 'View as', escritorio: 'Desktop', tableta: 'Tablet', telefono: 'Phone', avisoDispositivo: 'Size', auto: 'Auto-run', autoAyuda: 'Plays', autoCerrar: 'Close' };

describe('sin vista en vivo mientras corre', () => {
  it('la pestaña no tiene vista ni imagen de la corrida, y lo que la pinta no pone ninguna', () => {
    const html = paginaQa({ puerta: '/vacia', idioma: 'en', rehusa: false, textos: { titulo: 'QA', rehusa: '', abrirAqui: '' }, director: { proyecto: 'p', mision: 'm', paso: 0, textos, auto: [{ hace: 'captura', espera: 'x' }] } });
    expect(html).toContain('data-qa-auto-panel');
    for (const x of ['qa-vista', '<img', 'qa-marca']) expect(html).not.toContain(x);
    const pagina = readFileSync(new URL('../src/qaPagina.ts', import.meta.url), 'utf8');
    for (const x of ['.src =', 'fotoDeAuto', 'v.foto', 'estiloDeLaMarca', 'v.marca', 'data-qa-vista']) expect(pagina).not.toContain(x);
    // Mientras corre, solo el director flotante dice en qué acción va
    expect(pagina).toContain('return progreso(lineaDeAuto(v, acciones));');
  });

  it('el servidor no le pide al navegador la página en vivo, ni dónde oprime', () => {
    const servidor = readFileSync(new URL('./autoRun.ts', import.meta.url), 'utf8');
    const llamada = servidor.slice(servidor.indexOf('await reproducirGuion('), servidor.indexOf('resultado = { ok: r.ok'));
    for (const x of ['alVer', 'alMedir', 'alOprimir', 'vista.foto', 'vista.marca']) expect(llamada).not.toContain(x);
    expect(llamada).toContain('alAvanzar');
  });
});
