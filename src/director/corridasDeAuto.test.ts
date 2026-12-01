// Lo que deja cada corrida de «Auto-run» para la revisión (pd_auto_qa, trozo 5).
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { AccionQa } from './autoQa';
import { autoEnLaBandeja, autoQueSobran, carpetaDeAuto, carpetaDeCorrida, guardarAuto, leerAuto, veredictoDelPaso, type CorridaDeAuto } from './corridasDeAuto';

const raices: string[] = [];
const raizNueva = () => { const r = mkdtempSync(join(tmpdir(), 'stl-auto-')); raices.push(r); return r; };
afterAll(() => { for (const r of raices) rmSync(r, { recursive: true, force: true }); });

const guion: AccionQa[] = [{ hace: 'ir', ruta: '/orders' }, { hace: 'captura', espera: 'The order is first.' }];
const corrida = (x: Partial<CorridaDeAuto> = {}): CorridaDeAuto => ({ id: 'a1', proyecto: 'tienda', mision: 't_a', paso: 0, guion, inicio: '2026-11-30T01:00:00.000Z', fin: '2026-11-30T01:01:00.000Z', ok: true, capturas: [{ accion: 2, espera: 'The order is first.', archivo: '02-captura.png' }], ...x });
const conImagen = (raiz: string, c: CorridaDeAuto) => {
  mkdirSync(carpetaDeCorrida(raiz, c.proyecto, c.id), { recursive: true });
  writeFileSync(join(carpetaDeCorrida(raiz, c.proyecto, c.id), '02-captura.png'), 'x');
  guardarAuto(raiz, c);
};

describe('lo que deja una corrida de «Auto-run»', () => {
  it('queda en la carpeta de su proyecto, se cambia por su id, y una línea rota no tapa las demás', () => {
    const raiz = raizNueva();
    expect(leerAuto(raiz, 'tienda')).toEqual([]);
    guardarAuto(raiz, corrida({ fin: null, ok: false, capturas: [] }));
    guardarAuto(raiz, corrida());
    guardarAuto(raiz, corrida({ id: 'a2', proyecto: 'taller' }));
    expect(leerAuto(raiz, 'tienda')).toEqual([corrida()]);
    expect(leerAuto(raiz, 'taller')).toHaveLength(1);
    appendFileSync(join(carpetaDeAuto(raiz, 'tienda'), 'corridas.jsonl'), '{roto\n');
    expect(leerAuto(raiz, 'tienda')).toHaveLength(1);
    // Un nombre raro no sale de la carpeta
    expect(carpetaDeCorrida(raiz, '../x', '../../y').startsWith(join(raiz, '.estudio', 'auto'))).toBe(true);
    expect(carpetaDeAuto(raiz, '..')).toBe(join(raiz, '.estudio', 'auto', '_'));
  });

  it('con tope por proyecto: salen primero las que su paso ya repitió, con sus imágenes; las de otro proyecto, no', () => {
    const raiz = raizNueva();
    conImagen(raiz, corrida({ id: 'unica', mision: 't_vieja' }));
    conImagen(raiz, corrida({ id: 'ajena', proyecto: 'taller' }));
    for (let i = 0; i < 22; i++) conImagen(raiz, corrida({ id: `r${i}` }));
    const ids = leerAuto(raiz, 'tienda').map((c) => c.id);
    expect(ids).toHaveLength(20);
    expect(ids[0]).toBe('unica');
    expect(ids.at(-1)).toBe('r21');
    expect(readdirSync(carpetaDeAuto(raiz, 'tienda')).sort()).toEqual([...ids, 'corridas.jsonl'].sort());
    expect(existsSync(join(carpetaDeCorrida(raiz, 'taller', 'ajena'), '02-captura.png'))).toBe(true);
    // Todas de pasos distintos: salen las más viejas, y la de ahora nunca
    expect([...autoQueSobran([0, 1, 2].map((n) => corrida({ id: `x${n}`, paso: n })), 2)]).toEqual(['x0']);
  });

  it('una de antes, con lo que la persona dijo de sus capturas, se sigue leyendo entera (nmx3p7n8btit)', () => {
    const raiz = raizNueva();
    const vieja = corrida({ persona: { cuando: '2026-11-30T01:02:00.000Z', coincide: true } });
    guardarAuto(raiz, vieja);
    guardarAuto(raiz, corrida({ id: 'a2' }));
    expect(leerAuto(raiz, 'tienda')).toEqual([vieja, corrida({ id: 'a2' })]);
  });
});

describe('el veredicto de la última corrida de un paso, para la línea bajo el paso (pd_auto_hazlo_tu)', () => {
  const falla = { accion: 2, codigo: 'noSeVio' as const, datos: { texto: 'Saved', segundos: 5 } };
  it('pasó: la última corrida terminó bien con el guion de hoy', () => {
    const corridas = [corrida({ id: 'a0', ok: false, falla }), corrida({ id: 'a1' })];
    expect(veredictoDelPaso(corridas, 't_a', 0, guion)).toEqual({ ok: true, total: 2, fin: '2026-11-30T01:01:00.000Z' });
  });

  it('se detuvo: dónde y por qué, aunque una de antes hubiera pasado', () => {
    const corridas = [corrida({ id: 'a0' }), corrida({ id: 'a1', ok: false, falla })];
    expect(veredictoDelPaso(corridas, 't_a', 0, guion)).toEqual({ ok: false, total: 2, fin: '2026-11-30T01:01:00.000Z', falla });
    // Sin decir por qué, se dice igual que se detuvo
    expect(veredictoDelPaso([corrida({ ok: false })], 't_a', 0, guion)).toEqual({ ok: false, total: 2, fin: '2026-11-30T01:01:00.000Z' });
  });

  it('sin corrida no hay veredicto: nunca corrió, es de otro paso u otra misión, quedó a la mitad o el guion cambió después', () => {
    expect(veredictoDelPaso([], 't_a', 0, guion)).toBeNull();
    expect(veredictoDelPaso([corrida({ paso: 1 }), corrida({ mision: 't_b' })], 't_a', 0, guion)).toBeNull();
    expect(veredictoDelPaso([corrida({ id: 'a0' }), corrida({ id: 'a1', fin: null })], 't_a', 0, guion)).toBeNull();
    expect(veredictoDelPaso([corrida()], 't_a', 0, [...guion, { hace: 'captura', espera: 'Otra.' }])).toBeNull();
    expect(veredictoDelPaso([corrida()], 't_a', 0, undefined)).toBeNull();
  });
});

describe('lo que la bandeja dice de los guiones de una misión', () => {
  const m = { id: 't_a', pasos: ['lee', { texto: 'mira', auto: guion }] };
  const enDisco = (c: CorridaDeAuto, archivo: string) => `/auto/${c.id}/${archivo}`;
  const dice = (corridas: CorridaDeAuto[], esta = true) => autoEnLaBandeja(corridas, m, enDisco, () => esta);
  const de1 = (x: Partial<CorridaDeAuto> = {}) => corrida({ paso: 1, ...x });

  it('una que terminó bien: que el director la compara y cada captura, con lo que debe mostrar y dónde está', () => {
    const [cabeza, captura, ...mas] = dice([de1({ id: 'a0' }), de1(), de1({ mision: 't_otra', id: 'a9' })]);
    expect(cabeza).toMatch(/^- Step 2 played its script \(Auto-run\) to the end \(2 runs kept; the last one\).*yours to compare.*open each capture/);
    expect(captura).toBe('    Action 2, it should show «The order is first.»: /auto/a1/02-captura.png');
    expect(mas).toEqual([]);
    // Lo que la persona dijo en una corrida de antes ya no se cuenta: quien audita es el director
    expect(dice([de1({ persona: { cuando: 'x', coincide: true } })])).toEqual(dice([de1()]));
    expect(dice([de1()], false)[1]).toContain('no longer on this computer');
    expect(dice([de1()])[0]).not.toContain('script changed');
    expect(dice([de1({ guion: [guion[1]] })])[0]).toContain('script changed after that run');
  });

  it('la que se detuvo, la que no empezó, la que quedó a la mitad y la que nunca corrió, dichas como son', () => {
    const falla = { accion: 1, codigo: 'noEsta' as const, datos: { que: 'boton', nombre: 'Save' } };
    const mal = dice([de1({ ok: false, falla, capturas: [], quedo: 'al-detenerse.jpg' })]);
    expect(mal[0]).toMatch(/stopped at action 1 of 2.*noEsta \{"que":"boton","nombre":"Save"\}.*not a proof/);
    expect(mal[1]).toBe('    How the page was when it stopped: /auto/a1/al-detenerse.jpg');
    expect(dice([de1({ ok: false, falla: { ...falla, accion: 0, codigo: 'sinNavegador', datos: {} }, capturas: [] })])[0]).toContain('did not start');
    expect(dice([de1({ fin: null, ok: false, capturas: [] })])[0]).toMatch(/did not end.*proves nothing/);
    expect(dice([])).toEqual([expect.stringMatching(/^- Step 2 carries its script \(Auto-run\) and it never ran/)]);
    // Sin guion ni corridas, nada; una corrida de un paso que ya no lleva guion se sigue diciendo
    expect(autoEnLaBandeja([], { id: 't_b', pasos: ['lee'] }, enDisco)).toEqual([]);
    expect(dice([corrida()])[0]).toMatch(/^- Step 1 played.*script changed/);
  });

  it('la bandeja lo pone en la entrega, las carpetas van fuera de git y los procedimientos dicen cómo se escribe un guion', () => {
    const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', '..', r), 'utf8').replaceAll('\r\n', '\n');
    expect(leer('tools/director/bandeja.ts')).toContain('autoEnLaBandeja(leerAuto(raiz, id), m,');
    expect(leer('.gitignore')).toMatch(/^\.estudio\/$/m);
    for (const [r, titulo] of [['plan-formats.md', 'The script of a step'], ['plan-formats.es.md', 'El guion de un paso']]) {
      const texto = leer(`docs/metodo/director/${r}`);
      expect(texto).toContain(`**${titulo}`);
      for (const x of ['"auto"?', '"hace": "ir"', '"hace": "clic"', '"hace": "escribir"', '"hace": "esperar"', '"hace": "captura"', '"acepta"', 'problemaDelGuion', 'corridasDeAuto.ts', 'pideRevisarCapturas']) expect(texto, `${r}: ${x}`).toContain(x);
    }
  });
});
