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
import { AutoRun } from './autoRun.ts';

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
  it('entra por la puerta, dice en cuál acción va con la página, deja las capturas, no deja correr otro a la vez y cierra la sesión', async () => {
    const a = new AutoRun();
    expect(a.empezar(base())).toBeNull();
    expect(a.empezar({ ...base(), de: { ...de, paso: 1 } })).toBe('ocupado');
    expect(a.vista(de, '127.0.0.1')).toMatchObject({ corriendo: true, total: 4, resultado: null });
    expect(a.vista({ ...de, paso: 1 }, '127.0.0.1')).toBeNull();
    // La pestaña pregunta por lo que sigue a lo que ya vio: la vista en vivo, con la marca del botón y el tamaño (pr_auto_in_place)
    const marcas: unknown[] = [];
    let desde: number | null = null;
    let cuadros = 0;
    for (let i = 0; i < 500; i++) {
      const s = await a.siguiente(de, '::1', desde);
      if (!s || s === 'deAfuera') throw new Error('se perdió la vista');
      desde = s.n;
      if (s.foto) cuadros++;
      if (s.marca) marcas.push([s.accion, s.marca, s.tamano]);
      if (!s.corriendo) break;
    }
    expect(cuadros).toBeGreaterThan(2);
    const [accion, marca, tamano] = marcas[0] as [number, { x: number; y: number }, { ancho: number; alto: number }];
    expect(accion).toBe(2);
    // El botón está arriba a la izquierda, con su tamaño de siempre, en la ventana de siempre (1440 menos su marco, si tiene)
    expect(tamano.ancho).toBeGreaterThan(1350);
    expect(marca.x * tamano.ancho).toBeGreaterThan(8);
    expect(marca.x * tamano.ancho).toBeLessThan(80);
    expect(marca.y * tamano.alto).toBeGreaterThan(20);
    expect(marca.y * tamano.alto).toBeLessThan(100);
    expect(await a.siguiente(de, '192.168.1.20', desde)).toBe('deAfuera');
    expect(await a.siguiente({ ...de, paso: 1 }, '::1', null)).toBeNull();
    const v = await terminada(a);
    expect(v.resultado?.falla).toBeUndefined();
    expect(v).toMatchObject({ corriendo: false, accion: 4, resultado: { ok: true }, marca: null, dispositivo: 'escritorio' });
    expect(Buffer.from(v.foto ?? '', 'base64').subarray(0, 2).toString('hex')).toBe('ffd8');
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

  it('un paso que nombra un teléfono corre en su pantalla, y sin nada nuevo la pregunta responde sin foto (pr_auto_in_place)', async () => {
    const a = new AutoRun();
    const quieto = [{ hace: 'esperar', ve: 'Never there', segundos: 4 }, { hace: 'captura', espera: 'x' }];
    expect(a.empezar({ ...base(), auto: quieto, pantalla: { dispositivo: 'telefono', ancho: 390, alto: 844 } })).toBeNull();
    let desde: number | null = null;
    let sinFoto = 0;
    let ultima: unknown = null;
    for (let i = 0; i < 300; i++) {
      const s = await a.siguiente(de, '::1', desde);
      if (!s || s === 'deAfuera') throw new Error('se perdió la vista');
      if (s.n === desde && s.corriendo && !s.foto) sinFoto++;
      desde = s.n;
      ultima = s;
      if (!s.corriendo) break;
    }
    expect(ultima).toMatchObject({ corriendo: false, dispositivo: 'telefono', tamano: { ancho: 390, alto: 844 }, resultado: { ok: false, falla: { codigo: 'noSeVio' } } });
    expect(sinFoto).toBeGreaterThan(0);
  }, 60_000);

  it('una puerta que no abre la sesión lo dice, sin correr el guion', async () => {
    const a = new AutoRun();
    expect(a.empezar({ ...base(), atajo: { ...atajo, rol: 'nadie' } })).toBeNull();
    expect((await terminada(a)).resultado).toMatchObject({ ok: false, falla: { accion: 0, codigo: 'puertaNoAbre' } });
  }, 60_000);
});
