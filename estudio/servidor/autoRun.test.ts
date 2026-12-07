// «Auto-run» en el servidor (pd_auto_qa, trozo 4): los candados, uno a la vez, y una corrida de verdad contra una página pequeña
// de este computador, que entra por su puerta. La del navegador se salta donde no hay Edge ni Chrome.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { navegadorDeAqui } from '../../tools/director/reproducirQa.ts';
import { carpetaDeCorrida, leerAuto } from '../../src/director/corridasDeAuto.ts';
import { AutoRun, type VistaDeAuto } from './autoRun.ts';
import { autoRunEnEstaCopia } from '../../src/director/autoQa.ts';

const navegador = navegadorDeAqui();
const carpeta = mkdtempSync(join(tmpdir(), 'stl-auto-servidor-'));
const de = { proyecto: 'tienda', mision: 't_a', paso: 0 };
const auto = [{ hace: 'esperar', ve: 'Hello manager', segundos: 5 }, { hace: 'clic', en: { que: 'boton', nombre: 'Save' } }, { hace: 'esperar', ve: 'Saved', segundos: 5 }, { hace: 'captura', espera: 'The order is saved.' }];
let app: Server;
let atajo = { url: '', rol: 'gerente', como: 'the manager' };
const visitas: string[] = [];
const demoradas: number[] = [];

beforeAll(async () => {
  app = createServer((req, res) => {
    visitas.push(req.url ?? '');
    const u = new URL(req.url ?? '/', 'http://x');
    if (u.pathname === '/__stl/puerta') return void (u.searchParams.get('rol') === 'nadie' ? res.writeHead(404).end('no') : res.writeHead(302, { Location: u.searchParams.get('ir') ?? '/', 'Set-Cookie': 'quien=manager; Path=/' }).end());
    if (u.pathname === '/__stl/puerta/salir') return void res.end('fuera');
    // Un archivo que se demora: la página no termina de cargar hasta que llega
    if (u.pathname === '/lento.css') return void setTimeout(() => { demoradas.push(Date.now()); res.writeHead(200, { 'Content-Type': 'text/css' }).end(''); }, 1200);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (u.pathname === '/lenta') return void res.end('<link rel="stylesheet" href="/lento.css"><body><p>Slow</p></body>');
    res.end(`<body><p id="p">Hello ${/quien=(\w+)/.exec(req.headers.cookie ?? '')?.[1] ?? 'nobody'}</p><button onclick="document.getElementById('p').textContent = 'Saved'">Save</button></body>`);
  });
  await new Promise<void>((ok) => app.listen(0, '127.0.0.1', () => ok()));
  atajo = { ...atajo, url: `http://127.0.0.1:${(app.address() as AddressInfo).port}/pedidos` };
});
afterAll(() => {
  app.close();
  rmSync(carpeta, { recursive: true, force: true });
});

const base = () => ({ de, auto: auto as unknown, atajo: atajo as unknown, direccion: '127.0.0.1' as string | undefined, interruptor: true, raiz: carpeta, navegador });
const terminada = async (a: AutoRun) => {
  for (let i = 0; i < 400; i++) {
    const v = a.vista(de, '::1');
    if (v && v !== 'deAfuera' && !v.corriendo) return v;
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error('no terminó');
};

describe('«Auto-run», solo en la copia de desarrollo (nmxcmtpgutit, nmxcm1aretit)', () => {
  const api = readFileSync(join(import.meta.dirname, 'api.ts'), 'utf8');
  const tramo = (desde: string, hasta: string) => api.slice(api.indexOf(desde), api.indexOf(hasta, api.indexOf(desde)));
  it('fuera de ella no existe; en ella, sí', () => {
    expect(autoRunEnEstaCopia(undefined)).toBe(false);
    expect(autoRunEnEstaCopia(false)).toBe(false);
    expect(autoRunEnEstaCopia(true)).toBe(true);
  });
  it('sus dos rutas rehúsan antes de hacer nada, y la pestaña de QA no recibe el guion', () => {
    const rehusa = "if (!autoRunEnEstaCopia((await leerLocal(raiz)).copiaDeDesarrollo)) return responder(res, 403, { error: t('servidor.api.auto.soloDesarrollo') });";
    const veredicto = tramo("if (ruta === '/auto/veredicto'", "if (ruta === '/auto' &&");
    expect(veredicto.indexOf(rehusa)).toBeGreaterThan(0);
    expect(veredicto.indexOf(rehusa)).toBeLessThan(veredicto.indexOf('leerPlan('));
    const correr = tramo("if (ruta === '/auto' &&", "if (ruta === '/qa/nota'");
    expect(correr.indexOf(rehusa)).toBeGreaterThan(0);
    expect(correr.indexOf(rehusa)).toBeLessThan(correr.indexOf('autoRun.'));
    expect(api).toContain('const autoRunAqui = autoRunEnEstaCopia((await leerLocal(raiz)).copiaDeDesarrollo);');
    expect(api).toContain('...(autoRunAqui && p && typeof p !== \'string\' && p.auto && !problemaDelGuion(');
  });
  it('la página sabe si existe, y sin él no pinta la línea del veredicto bajo un paso', () => {
    expect(api).toContain('autoRun: autoRunEnEstaCopia((await leerLocal(raiz)).copiaDeDesarrollo),');
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'app.ts'), 'utf8');
    expect(app).toContain("${d.autoRun === true && typeof p !== 'string' && p.auto && !hechos.has(i) ? lugarDelVeredicto(");
    expect(app.match(/lugarDelVeredicto\(m, i/g)).toHaveLength(1);
  });
  it('la bandeja no pide guiones ni lista corridas fuera de ella', () => {
    const bandeja = readFileSync(join(import.meta.dirname, '..', '..', 'tools', 'director', 'bandeja.ts'), 'utf8');
    expect(bandeja).toContain('const autoRun = autoRunEnEstaCopia((await leerLocal(raiz)).copiaDeDesarrollo);');
    expect(bandeja).toContain('lineaDePestanaQa(pestanaQaDelProyecto(plan), autoRun)');
    expect(bandeja).toContain('if (autoRun) for (const l of autoEnLaBandeja(');
  });
});

describe('los candados de «Auto-run»', () => {
  it('una petición de afuera, un paso sin atajo o sin guion que valga, o la puerta apagada, no corren', () => {
    const a = new AutoRun();
    expect(a.empezar({ ...base(), direccion: '192.168.1.20' })).toBe('deAfuera');
    expect(a.empezar({ ...base(), atajo: undefined })).toBe('sinAtajo');
    expect(a.empezar({ ...base(), atajo: { ...atajo, url: 'https://tienda.example.com/' } })).toBe('noLocal');
    expect(a.empezar({ ...base(), interruptor: false })).toBe('sinInterruptor');
    for (const malo of [undefined, [], [{ hace: 'evaluar', texto: 'x' }], auto.slice(0, 2)]) expect(a.empezar({ ...base(), auto: malo })).toBe('sinGuion');
    expect(a.vista(de, '127.0.0.1')).toBeNull();
    expect(a.vista(de, '192.168.1.20')).toBe('deAfuera');
  });

  it('en una página publicada no pide la puerta, y sigue pidiendo este computador y un guion que valga (nmx3lzlirtit)', async () => {
    const a = new AutoRun();
    const pagina = { url: 'https://ana.example.org/tesis/', base: 'https://ana.example.org/tesis/' };
    const x = { ...base(), atajo: undefined, pagina, interruptor: false, navegador: null, auto: auto.slice(1) as unknown };
    expect(a.empezar({ ...x, direccion: '192.168.1.20' })).toBe('deAfuera');
    expect(a.empezar({ ...x, auto: [{ hace: 'escribir', en: { que: 'campo', nombre: 'Name' }, texto: 'x' }, auto[3]] })).toBe('sinGuion');
    expect(a.empezar({ ...x, pagina: { ...pagina, url: 'https://otra.example.org/' } })).toBe('sinGuion');
    // Con un atajo, los candados del atajo, aunque llegue una página
    expect(a.empezar({ ...x, atajo })).toBe('sinInterruptor');
    expect(a.empezar(x)).toBeNull();
    expect((await terminada(a)).resultado).toMatchObject({ ok: false, falla: { codigo: 'sinNavegador' } });
    expect(readFileSync(new URL('./api.ts', import.meta.url), 'utf-8')).toContain('pagina: paginaDelGuion(p, plan.paginasPublicadas)');
  });

  it('sin navegador lo dice, y deja correr otro', async () => {
    const a = new AutoRun();
    expect(a.empezar({ ...base(), navegador: null })).toBeNull();
    expect((await terminada(a)).resultado).toMatchObject({ ok: false, falla: { accion: 0, codigo: 'sinNavegador' } });
    // También la que no empezó queda para la revisión
    const guardada = leerAuto(carpeta, 'tienda').at(-1)!;
    expect(guardada).toMatchObject({ mision: 't_a', paso: 0, ok: false, capturas: [], falla: { codigo: 'sinNavegador' } });
    expect(guardada.fin).not.toBeNull();
    expect(a.empezar({ ...base(), navegador: null })).toBeNull();
    await terminada(a);
  });

  it('la ruta toma el guion y el atajo del plan, de una misión abierta de quien la tiene, y pasa los candados', () => {
    const api = readFileSync(new URL('./api.ts', import.meta.url), 'utf-8');
    const ruta = api.slice(api.indexOf("if (ruta === '/auto'"), api.indexOf("if (ruta === '/qa/nota'"));
    for (const x of ['leerPlan(id)', 'misionesAbiertas(', 'req.socket.remoteAddress', 'INTERRUPTOR_PUERTA', 'yo.rol', 'p.auto', 'p.atajo']) expect(ruta, x).toContain(x);
    expect(ruta).not.toMatch(/cuerpo\.(auto|guion|atajo|url)/);
    expect(ruta.indexOf('yo.rol')).toBeLessThan(ruta.indexOf('autoRun.empezar('));
    // La persona no confirma las capturas: las compara el director (nmx3p7n8btit)
    expect(ruta).not.toMatch(/confirma/);
  });
});

describe.skipIf(!navegador)('una corrida de verdad', () => {
  it('entra por la puerta, dice en cuál acción va sin la página, deja las capturas, no deja correr otro a la vez y cierra la sesión', async () => {
    const a = new AutoRun();
    expect(a.empezar(base())).toBeNull();
    expect(a.empezar({ ...base(), de: { ...de, paso: 1 } })).toBe('ocupado');
    expect(a.vista(de, '127.0.0.1')).toMatchObject({ corriendo: true, total: 4, resultado: null });
    expect(a.vista({ ...de, paso: 1 }, '127.0.0.1')).toBeNull();
    // La pestaña pregunta por lo que sigue a lo que ya vio: solo en cuál acción va, sin la página ni la marca (pd_auto_hazlo_tu)
    const acciones: number[] = [];
    const campos = new Set<string>();
    let desde: number | null = null;
    for (let i = 0; i < 500; i++) {
      const s = await a.siguiente(de, '::1', desde);
      if (!s || s === 'deAfuera') throw new Error('se perdió la vista');
      desde = s.n;
      Object.keys(s).forEach((k) => campos.add(k));
      if (s.corriendo && acciones.at(-1) !== s.accion) acciones.push(s.accion);
      if (!s.corriendo) break;
    }
    expect([...campos].sort()).toEqual(['accion', 'corriendo', 'dispositivo', 'n', 'resultado', 'total']);
    expect(acciones.filter((x) => x > 0)).toEqual([...acciones.filter((x) => x > 0)].sort((x, y) => x - y));
    expect(acciones.at(-1)).toBeGreaterThanOrEqual(3);
    expect(await a.siguiente(de, '192.168.1.20', desde)).toBe('deAfuera');
    expect(await a.siguiente({ ...de, paso: 1 }, '::1', null)).toBeNull();
    const v = await terminada(a);
    expect(v.resultado?.falla).toBeUndefined();
    expect(v).toMatchObject({ corriendo: false, accion: 4, resultado: { ok: true }, dispositivo: 'escritorio' });
    expect(v).not.toHaveProperty('foto');
    expect(visitas.find((x) => x.startsWith('/__stl/puerta?'))).toContain('rol=gerente');
    expect(visitas).toContain('/__stl/puerta/salir');
    // Queda guardada con sus capturas para el director (trozo 5), y a la pestaña no le llegan (nmx3p7n8btit)
    const id = v.resultado!.id!;
    expect(v.resultado).toEqual({ ok: true, id });
    expect(leerAuto(carpeta, 'tienda').find((c) => c.id === id)).toMatchObject({ ok: true, guion: auto, capturas: [{ accion: 4, espera: 'The order is saved.', archivo: '04-captura.png' }] });
    expect(readFileSync(join(carpetaDeCorrida(carpeta, 'tienda', id), '04-captura.png')).subarray(1, 4).toString()).toBe('PNG');
  }, 60_000);

  it('el navegador espera a que la página termine de cargar antes de la primera acción (nmx3p7n8btit)', async () => {
    const a = new AutoRun();
    const antes = demoradas.length;
    const lento = [{ hace: 'captura', espera: 'The whole page.' }];
    expect(a.empezar({ ...base(), auto: lento, atajo: { ...atajo, url: atajo.url.replace('/pedidos', '/lenta') } })).toBeNull();
    const primera = async () => {
      for (let i = 0; i < 300; i++) {
        const v = a.vista(de, '::1');
        if (v && v !== 'deAfuera' && v.accion >= 1) return Date.now();
        await new Promise((ok) => setTimeout(ok, 20));
      }
      throw new Error('no empezó');
    };
    const empezo = await primera();
    expect(demoradas.length).toBe(antes + 1);
    expect(empezo).toBeGreaterThanOrEqual(demoradas.at(-1)!);
    expect((await terminada(a)).resultado).toMatchObject({ ok: true });
  }, 60_000);

  it('un paso que nombra un teléfono corre en su pantalla; sin nada nuevo la pregunta responde lo mismo, y al detenerse guarda dónde (pd_auto_hazlo_tu)', async () => {
    const a = new AutoRun();
    const quieto = [{ hace: 'esperar', ve: 'Never there', segundos: 4 }, { hace: 'captura', espera: 'x' }];
    expect(a.empezar({ ...base(), auto: quieto, pantalla: { dispositivo: 'telefono', ancho: 390, alto: 844 } })).toBeNull();
    let desde: number | null = null;
    let igual = 0;
    let ultima: VistaDeAuto | null = null;
    for (let i = 0; i < 300; i++) {
      const s = await a.siguiente(de, '::1', desde);
      if (!s || s === 'deAfuera') throw new Error('se perdió la vista');
      if (s.n === desde && s.corriendo) igual++;
      desde = s.n;
      ultima = s;
      if (!s.corriendo) break;
    }
    expect(ultima).toMatchObject({ corriendo: false, dispositivo: 'telefono', resultado: { ok: false, falla: { codigo: 'noSeVio' } } });
    expect(igual).toBeGreaterThan(0);
    // La página donde se detuvo queda para el director, nunca para la pestaña
    expect(ultima).not.toHaveProperty('foto');
    const id = ultima!.resultado!.id!;
    expect(leerAuto(carpeta, 'tienda').find((c) => c.id === id)?.quedo).toBe('al-detenerse.jpg');
  }, 60_000);

  it('una puerta que no abre la sesión lo dice, sin correr el guion', async () => {
    const a = new AutoRun();
    expect(a.empezar({ ...base(), atajo: { ...atajo, rol: 'nadie' } })).toBeNull();
    expect((await terminada(a)).resultado).toMatchObject({ ok: false, falla: { accion: 0, codigo: 'puertaNoAbre' } });
  }, 60_000);
});
