// Los nombres de archivo que la persona lee, en el idioma de su interfaz (nombresDeArchivo.ts; nota de voz nmx3iefp4tit).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { archivosNombrados, nombresEnOtroIdioma, palabrasAjenas } from './nombresDeArchivo.ts';

type PlanDe = Parameters<typeof nombresEnOtroIdioma>[0];
const plan = (x: object = {}) => ({ respuestas: {}, mensaje: '', misiones: [], documentos: [], ...x }) as unknown as PlanDe;
const desde = '2026-11-30T00:00:00.000Z';
const doc = (ruta: string) => ({ ruta, titulo: 'A title', porQue: 'Why' });

describe('regla dura: los nombres de archivo, en el idioma de la interfaz (nmx3iefp4tit)', () => {
  it('con la interfaz en inglés, un nombre en español se delata; uno en inglés, un nombre propio o una sigla, no', () => {
    for (const mal of ['agente-comercial-robi.md', 'agente comercial.md', 'ruta-agente-comercial.md', 'refresco-datos-5.md', 'niebla-y-narrador-de-entrada.md', 'docs/director/diagnostico.md', 'mantenimiento.md', 'Reporte Ventas.pdf', 'plan.es.md', 'casosFijos.ts', 'auditoria-alumnos.md'])
      expect(palabrasAjenas(mal, 'en'), mal).not.toEqual([]);
    for (const bien of ['commercial-agent.md', 'robi-sales-agent.md', 'README.md', 'CLAUDE.md', 'review-cycle.md', 'todo.md', 'red-team.md', 'higgsfield.md', 'lms-launch.md', 'data-refresh-5.md', 'invoice.pdf', 'plan.en.md', 'route.md', 'diagnosis.md', 'maintenance.md', 'project-memory.md', 'sales-brief-2.docx', 'capture.png', 'hello-world.md', 'index.html'])
      expect(palabrasAjenas(bien, 'en'), bien).toEqual([]);
    // Los nombres del proyecto y de su equipo son propios, en el idioma que sean
    expect(palabrasAjenas('ventas-plan.md', 'en', ['Ventas Norte'])).toEqual([]);
  });

  it('con la interfaz en español, al revés', () => {
    for (const mal of ['commercial-agent.md', 'data-refresh-language.md', 'plan.en.md', 'maintenance.md']) expect(palabrasAjenas(mal, 'es'), mal).not.toEqual([]);
    for (const bien of ['agente-comercial-robi.md', 'diagnostico.md', 'ruta.md', 'gestion.md', 'README.md', 'login.md', 'marketing-web.md', 'plan.es.md', 'plan-lanzamiento.md', 'hotspot-sin-ia.md']) expect(palabrasAjenas(bien, 'es'), bien).toEqual([]);
    expect(palabrasAjenas('agente-comercial.md', undefined)).toEqual([]);
  });

  it('los archivos que nombra un texto: entre «» con espacios, sueltos y en código; ni direcciones ni bloques, ni código en su formato', () => {
    expect(archivosNombrados('There is an older file, «agente comercial.md», from 30 January.')).toEqual(['agente comercial.md']);
    expect(archivosNombrados('Open `agente-comercial.md` or docs/director/ruta.md, please.').sort()).toEqual(['agente-comercial.md', 'docs/director/ruta.md']);
    expect(archivosNombrados('See https://x.org/ruta.md and [the page](docs/ruta.md), or `bandeja.ts`.\n```\nruta.md\n```')).toEqual([]);
    expect(archivosNombrados('It ended. The plan is «Version 1.2» and nothing else.')).toEqual([]);
  });

  it('un documento nuevo con nombre en español no pasa; el que ya estaba guardado, sí, también sellado', () => {
    const p = plan({ documentos: [doc('docs/director/agente-comercial-robi.md'), doc('docs/director/ruta.md'), doc('docs/director/commercial-agent.md')] });
    const r = nombresEnOtroIdioma(p, { documentos: [doc('docs/director/ruta.md')] } as never, desde, 'en', () => undefined);
    expect(r.map((x) => x.donde)).toEqual(['documento docs/director/agente-comercial-robi.md']);
    expect(nombresEnOtroIdioma(p, null, desde, 'es', () => undefined).map((x) => x.donde)).toEqual(['documento docs/director/commercial-agent.md']);
    // La misma revisión aplica varios parches: el plan guardado es el del último cierre, nunca el del parche anterior
    const bandeja = readFileSync('tools/director/bandeja.ts', 'utf8');
    expect(bandeja).toContain('nombresEnOtroIdioma(r.plan, planGuardado(rutasDe(elegido).plan), r.plan.revisado');
    expect(bandeja).toContain('nombresEnOtroIdioma(plan, guardado, desde, idiomaDelProyecto(await leerLocal(raiz), elegido)');
    expect(bandeja.split('for (const f of nombresAjenos) console.error(`- ${f.donde}: ${f.problema}`);')).toHaveLength(3);
  });

  it('un texto que muestra un nombre en español no pasa: respuestas, mensaje, misiones y documentos nuevos', () => {
    const texto = 'There is also an older file in the repository, «agente comercial.md», never approved.';
    const p = plan({
      respuestas: { n1: { cuando: '2026-11-30T01:00:00.000Z', texto }, n0: { cuando: '2026-11-29T01:00:00.000Z', texto } },
      mensaje: texto,
      misiones: [{ id: 't_a', titulo: 'Read it', pasos: [{ texto: 'Read it', ir: { doc: 'repo:agente comercial.md', etiqueta: 'Open agente-comercial.md' } }], entrega: 'x' }, { id: 't_b', titulo: texto, pasos: [], entrega: 'x' }],
      revisiones: { t_b: { veredicto: 'aprobada' } },
      documentos: [doc('docs/director/commercial-agent.md')],
    });
    const r = nombresEnOtroIdioma(p, null, desde, 'en', () => texto);
    expect(r.map((x) => x.donde)).toEqual(['n1', 'mensaje', 'misión t_a', 'documento docs/director/commercial-agent.md']);
    expect(r[0].problema).toContain('di en inglés qué es ese archivo');
    // Dicho lo que es, con su botón, pasa aunque el botón lleve a ese archivo
    expect(nombresEnOtroIdioma(plan({ mensaje: 'The older notes on the commercial agent.', misiones: [{ id: 't_a', titulo: 'Read it', pasos: [{ texto: 'Read it', ir: { doc: 'repo:agente comercial.md', etiqueta: 'Open the older notes' }, terminal: 'cp ruta.md x' }], entrega: 'x' }] }), null, desde, 'en', () => undefined)).toEqual([]);
  });
});
