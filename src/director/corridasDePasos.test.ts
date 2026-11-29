// La salida guardada de las órdenes de los pasos (pd_salida_guardada).
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ARCHIVO_CORRIDAS, corridasEnLaBandeja, guardarCorrida, leerCorridas, type CorridaGuardada } from './corridasDePasos';

const raices: string[] = [];
const raizNueva = () => { const r = mkdtempSync(join(tmpdir(), 'stl-corridas-')); raices.push(r); return r; };
afterAll(() => { for (const r of raices) rmSync(r, { recursive: true, force: true }); });
const corrida = (x: Partial<CorridaGuardada> = {}): CorridaGuardada => ({ id: 'c1-x', proyecto: 'tienda', mision: 't_a', paso: 0, orden: 'npm test', codigo: 0, salida: 'ok\n', inicio: '2026-11-28T20:00:00.000Z', fin: '2026-11-28T20:01:00.000Z', ...x });

describe('la salida guardada de las órdenes de los pasos', () => {
  it('una que terminó bien y una que falló siguen ahí después de apagar el servidor, cada una con su proyecto', () => {
    const raiz = raizNueva();
    expect(leerCorridas(raiz)).toEqual([]);
    guardarCorrida(raiz, corrida());
    guardarCorrida(raiz, corrida({ id: 'c2-x', paso: 1, codigo: 1, salida: 'Error\n' }));
    guardarCorrida(raiz, corrida({ id: 'c3-x', proyecto: 'taller' }));
    // Leída de cero, como otro proceso
    expect(leerCorridas(raiz, 'tienda').map((c) => [c.id, c.codigo])).toEqual([['c1-x', 0], ['c2-x', 1]]);
    // Una línea rota no tapa las demás
    appendFileSync(join(raiz, ARCHIVO_CORRIDAS), '{roto\n');
    expect(leerCorridas(raiz)).toHaveLength(3);
  });

  it('con tope: el final de cada salida y las últimas de cada proyecto', () => {
    const raiz = raizNueva();
    guardarCorrida(raiz, corrida({ id: 'otro', proyecto: 'taller' }));
    for (let i = 0; i < 65; i++) guardarCorrida(raiz, corrida({ id: `c${i}`, salida: i === 64 ? `${'x'.repeat(50_000)}FIN` : 'ok' }));
    const suyas = leerCorridas(raiz, 'tienda');
    expect(suyas).toHaveLength(60);
    expect(suyas[0].id).toBe('c5');
    expect(suyas[59].salida.length).toBeLessThanOrEqual(20_001);
    expect(suyas[59].salida.endsWith('FIN')).toBe(true);
    expect(leerCorridas(raiz, 'taller')).toHaveLength(1);
  });

  it('la bandeja dice cómo terminó cada paso, lo último de su salida y cómo se marcó', () => {
    const lista = [corrida({ codigo: 1, salida: 'mal' }), corrida({ id: 'c2-x', salida: 'a\nb\nlisto\n' }), corrida({ id: 'c3-x', paso: 1, codigo: 2, salida: 'Error' }), corrida({ mision: 't_otra', id: 'c9' })];
    const dice = corridasEnLaBandeja(lista, 't_a', { hechos: [0], solos: [0] }, 2);
    expect(dice).toHaveLength(5);
    expect(dice[0]).toMatch(/^- Step 1 ran «npm test» from the step \(2 times; the last one\): ended well \(exit code 0\).*marked itself.*«c2-x»/);
    expect(dice.slice(1, 3)).toEqual(['    b', '    listo']);
    expect(dice[3]).toMatch(/Step 2 .*failed \(exit code 2\).*not marked/);
    expect(corridasEnLaBandeja(lista, 't_a', { hechos: [0, 1], solos: [] })[0]).toContain('the person marked the step («Done»)');
    expect(corridasEnLaBandeja(lista, 't_sin', { hechos: [] })).toEqual([]);
  });

  it('el servidor la guarda tapada al terminar, fuera de git, y se va con su proyecto; la página dice si el paso se marcó solo', () => {
    const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', '..', r), 'utf8').replaceAll('\r\n', '\n');
    const api = leer('estudio/servidor/api.ts');
    expect(api).toContain('guardarCorrida(raiz, { ...c, orden: enmascarar(c.orden), salida: enmascarar(c.salida),');
    expect(leer('.gitignore')).toMatch(/^\.estudio\/$/m);
    expect(leer('src/director/proyectos.ts')).toContain("join('.estudio', 'corridas.jsonl')");
    expect(leer('estudio/src/ordenOculta.ts')).toContain("boton.dataset.sola = '1';");
    const app = leer('estudio/src/app.ts');
    expect(app).toContain("marcarPaso(id, Number(i), casilla.checked, sola ? 'orden_termino' : undefined)");
    const paso = api.slice(api.indexOf("case 'paso': {"), api.indexOf("case 'leido': {"));
    expect(paso).toContain("cuerpo.automatico === 'orden_termino'");
    expect(leer('tools/director/bandeja.ts')).toContain('corridasEnLaBandeja(');
  });
});
