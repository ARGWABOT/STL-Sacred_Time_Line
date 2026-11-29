// Las páginas publicadas de cualquier proyecto abren en su pestaña de QA (nmx0u59nmtit).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Plan } from './director';
import { erroresDePaginasPublicadas, esPaginaPublicada } from './paginasPublicadas';
import { aplicarParche } from './parche';

describe('las páginas publicadas de un proyecto', () => {
  const paginas = ['https://tienda.example.com/', 'https://ana.example.org/tesis'];
  it('las suyas y lo de dentro, nunca otra ni una parecida', () => {
    for (const x of ['https://tienda.example.com/', 'https://tienda.example.com/pedidos?a=1#b', 'https://ana.example.org/tesis', 'https://ana.example.org/tesis/cap-1']) expect(esPaginaPublicada(x, paginas), x).toBe(true);
    for (const x of ['http://tienda.example.com/', 'https://tienda.example.com.otro.net/', 'https://ana.example.org/tesis-2', 'https://ana.example.org/', 'https://x:y@tienda.example.com/', 'nada', undefined]) expect(esPaginaPublicada(x, paginas), String(x)).toBe(false);
    expect(esPaginaPublicada('https://tienda.example.com/', undefined)).toBe(false);
  });

  it('la lista vale solo con direcciones https sin parámetros', () => {
    expect(erroresDePaginasPublicadas(undefined)).toEqual([]);
    expect(erroresDePaginasPublicadas(paginas)).toEqual([]);
    for (const x of ['http://a.example.com/', 'https://localhost/', 'https://a.example.com/?x=1', 'nada', 7]) expect(erroresDePaginasPublicadas([x]), String(x)).toHaveLength(1);
    expect(erroresDePaginasPublicadas('https://a.example.com/')).toHaveLength(1);
  });

  it('el director las anota con un parche, y validarPlan las comprueba', () => {
    const plan = { fases: [], frentes: [], propuestas: [], misiones: [], respuestas: {} } as unknown as Plan;
    const r = aplicarParche(plan, { paginasPublicadas: paginas });
    expect(r.errores).toEqual([]);
    expect(r.plan.paginasPublicadas).toEqual(paginas);
  });

  it('la pestaña de QA no nombra la página de ningún proyecto: ni en la página, ni en el servidor, ni en el validador', () => {
    const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', '..', r), 'utf8');
    for (const r of ['estudio/src/qa.ts', 'estudio/servidor/api.ts', 'src/director/funciones.ts']) expect(leer(r), r).not.toMatch(/PAGINA_PUBLICA|esPaginaDelStudio|github\.io/);
    expect(leer('src/director/director.ts')).toContain('esPaginaPublicada(p.ir?.url, paginas)');
    expect(leer('estudio/src/app.ts')).toContain('esPaginaPublicada(destinoVigente(dest, d?.plan).url, d?.plan.paginasPublicadas)');
  });
});
