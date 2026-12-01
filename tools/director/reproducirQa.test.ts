// El guion de «Auto-run», reproducido de verdad contra una página pequeña de este computador (pd_auto_qa, trozo 2): deja sus
// capturas, dice qué acción falló, no sale de la aplicación del atajo y siempre cierra el navegador. Lo que abre el
// navegador se salta donde no hay Edge ni Chrome (la integración continua de un sistema sin ellos).
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { navegadorDeAqui, reproducirGuion } from './reproducirQa.ts';

const navegador = navegadorDeAqui();
const carpeta = mkdtempSync(join(tmpdir(), 'stl-auto-prueba-'));
let app: Server;
let otra: Server;
let visitasAOtra = 0;
const guardados: string[] = [];
const escuchar = (s: Server) => new Promise<number>((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)));
let atajo = { url: '', rol: 'gerente', como: 'the manager' };
// La página donde se oprime y se escribe: cada cosa deja en #p lo que le pasó, y lejos, abajo, hay un botón al que hay que bajar
const FORMULARIO = `<body><p id="p">Nada</p>
<button onclick="dice('botón ' + event.isTrusted)">New order</button>
<button style="display:none" onclick="dice('oculto')">New order</button>
<button style="opacity:0" onclick="dice('transparente')">New order</button>
<a href="/tarde">See the orders</a>
<span onclick="dice('texto')">Pending</span>
<button onclick="dice('primero')">Edit</button><button onclick="dice('segundo')">Edit</button>
<button disabled>Closed</button>
<button style="display:none">Hidden</button>
<div style="position:relative;width:200px;height:30px"><button style="width:200px;height:30px">Covered</button><div style="position:absolute;inset:0;background:#fff"></div></div>
<label>Customer <input id="c" value="viejo" oninput="dice(this.value + ' ' + event.isTrusted + ' ' + ++veces)"></label>
<label>Nickname <input type="password"></label>
<label>Reference <input autocomplete="section-a cc-number"></label>
<label>Number <input name="cardNumber"></label>
<label>Jumps <input onfocus="document.querySelector('[type=password]').focus()"></label>
<label>Hops <input oninput="document.querySelector('[type=password]').focus()"></label>
<label><input type="checkbox" onchange="dice('casilla ' + this.checked)"> Urgent</label>
<button onclick="enviar(confirm('Sure?'), 'borrado')">Delete</button>
<button onclick="setTimeout(() => enviar(confirm('Later?'), 'tarde'), 900)">Slow</button>
<button onclick="enviar(confirm('Sure?') && confirm('Really?'), 'dos')">Twice</button>
<button onclick="enviar(prompt('Name?', 'x') !== null, 'nombre')">Ask</button>
<button onclick="location.href='OTRA'">Leave</button><button onclick="window.open('OTRA')">Pop</button><a href="OTRA" target="_blank">Blank</a>
<div style="height:3000px"></div><button onclick="dice('lejos')">Far</button>
<script>let veces = 0; const enviar = (si, x) => { if (si) { fetch('/guardar?' + x); dice(x); } }; const dice = (x) => { document.getElementById('p').textContent = 'Pasó: ' + x; };</script></body>`;
const fin = { hace: 'captura', espera: 'The list of orders.' };

beforeAll(async () => {
  otra = createServer((_, res) => { visitasAOtra++; res.end('<body>afuera</body>'); });
  const puertoOtra = await escuchar(otra);
  app = createServer((req, res) => {
    const ruta = (req.url ?? '/').split('?')[0];
    if (ruta === '/guardar') {
      guardados.push((req.url ?? '').split('?')[1]);
      return void res.end('ok');
    }
    if (ruta === '/redirige') return void res.writeHead(302, { Location: `http://127.0.0.1:${puertoOtra}/` }).end();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (ruta === '/sale') return void res.end(`<body>Sale sola<script>setTimeout(() => { location.href = 'http://127.0.0.1:${puertoOtra}/'; }, 100)</script></body>`);
    if (ruta === '/tarde') return void res.end('<body><p id="p">Cargando</p><script>setTimeout(() => { document.getElementById("p").textContent = "Order saved"; }, 500)</script></body>');
    if (ruta === '/aviso') return void res.end('<body><script>alert("hola")</script>Pasó el aviso</body>');
    if (ruta === '/formulario') return void res.end(FORMULARIO.replaceAll('OTRA', `http://127.0.0.1:${puertoOtra}/`));
    res.end('<body><h1>Orders</h1></body>');
  });
  atajo = { ...atajo, url: `http://127.0.0.1:${await escuchar(app)}/pedidos` };
});
afterAll(() => {
  app.close();
  otra.close();
  rmSync(carpeta, { recursive: true, force: true });
});

describe('lo que no llega a abrir el navegador', () => {
  it('un guion que no vale, y un computador sin navegador', async () => {
    const nada = { atajo, carpeta, navegador: 'no-existe' };
    expect((await reproducirGuion({ ...nada, guion: [] })).falla).toMatchObject({ accion: 0, codigo: 'guionInvalido' });
    expect((await reproducirGuion({ ...nada, guion: [fin], atajo: { ...atajo, url: 'https://app.example.com/' } })).ok).toBe(false);
    expect((await reproducirGuion({ ...nada, guion: [fin], navegador: null })).falla).toEqual({ accion: 0, codigo: 'sinNavegador', datos: {} });
    // Uno que no arranca lo dice, y no se queda esperando
    expect((await reproducirGuion({ ...nada, guion: [fin] })).falla?.codigo).toBe('navegadorNoArranca');
  });
});

describe('en una página publicada, sin puerta (nmx3lzlirtit)', () => {
  it('lo que escribe o sale de ella no abre el navegador; y dibuja con WebGL por procesador', async () => {
    const pagina = { url: 'https://ana.example.org/tesis/', base: 'https://ana.example.org/tesis/' };
    const nada = { pagina, carpeta, navegador: 'no-existe' };
    for (const mala of [{ hace: 'escribir', en: { que: 'campo', nombre: 'Name' }, texto: 'x' }, { hace: 'ir', ruta: '/otra' }]) expect((await reproducirGuion({ ...nada, guion: [mala, fin] })).falla?.codigo).toBe('guionInvalido');
    expect((await reproducirGuion({ ...nada, pagina: { ...pagina, url: 'https://otra.example.org/' }, guion: [fin] })).falla?.codigo).toBe('guionInvalido');
    expect((await reproducirGuion({ ...nada, guion: [fin] })).falla?.codigo).toBe('navegadorNoArranca');
    const codigo = readFileSync(new URL('./reproducirQa.ts', import.meta.url), 'utf8');
    for (const x of ['publicada ? WEBGL_POR_PROCESADOR : SIN_GPU', 'if (o.conPuerta && !publicada)', 'publicada ? esPaginaPublicada(url, [publicada.base])']) expect(codigo).toContain(x);
  });

  it.skipIf(!navegador)('salir de su ruta, aunque sea al mismo sitio, se corta antes de pedirlo', async () => {
    // Sin internet en la prueba: el candado mira la dirección antes de pedirla, y la primera ya no abre
    const r = await reproducirGuion({ guion: [fin], pagina: { url: 'https://localhost:1/tesis/', base: 'https://localhost:1/tesis/' }, carpeta: join(carpeta, 'pub') });
    expect(r).toMatchObject({ ok: false, falla: { accion: 1, codigo: 'noAbre' } });
  }, 60_000);
});

describe.skipIf(!navegador)('reproducido en el navegador de este computador', () => {
  it('va, espera y captura; deja cada captura con lo que se espera ver, y cierra el navegador', async () => {
    let perfil = '';
    const r = await reproducirGuion({ guion: [fin, { hace: 'ir', ruta: '/tarde' }, { hace: 'esperar', ve: 'Order  saved', segundos: 5 }, fin], atajo, carpeta: join(carpeta, 'bien'), alCerrar: (p) => (perfil = p) });
    expect(r.falla).toBeUndefined();
    expect(r).toMatchObject({ ok: true, capturas: [{ accion: 1, espera: fin.espera }, { accion: 4 }] });
    for (const c of r.capturas) expect(readFileSync(c.archivo).subarray(1, 4).toString()).toBe('PNG');
    expect(perfil).not.toBe('');
    expect(existsSync(perfil)).toBe(false);
  }, 60_000);

  it('dice qué acción falló, con las capturas de antes, y también cierra', async () => {
    let perfil = '';
    const r = await reproducirGuion({ guion: [fin, { hace: 'esperar', ve: 'No está', segundos: 1 }, fin], atajo, carpeta: join(carpeta, 'mal'), alCerrar: (p) => (perfil = p) });
    expect(r).toMatchObject({ ok: false, falla: { accion: 2, codigo: 'noSeVio', datos: { texto: 'No está', segundos: 1 } } });
    expect(r.capturas).toHaveLength(1);
    expect(existsSync(perfil)).toBe(false);
  }, 60_000);

  it('salir de la aplicación se corta, por una redirección o porque la página se va sola, sin llegar a la otra', async () => {
    const redirige = await reproducirGuion({ guion: [{ hace: 'ir', ruta: '/redirige' }, fin], atajo, carpeta: join(carpeta, 'r') });
    expect(redirige.falla).toMatchObject({ accion: 1, codigo: 'saleDeLaApp', datos: { origen: new URL(atajo.url).origin } });
    const sola = await reproducirGuion({ guion: [{ hace: 'ir', ruta: '/sale' }, { hace: 'esperar', ve: 'afuera', segundos: 3 }, fin], atajo, carpeta: join(carpeta, 's') });
    expect(sola.falla).toMatchObject({ accion: 2, codigo: 'saleDeLaApp' });
    expect(visitasAOtra).toBe(0);
  }, 60_000);

  const boton = (nombre: string, numero?: number) => ({ hace: 'clic', en: { que: 'boton', nombre, ...(numero ? { numero } : {}) } });
  const ve = (texto: string) => ({ hace: 'esperar', ve: `Pasó: ${texto}`, segundos: 3 });
  const enElFormulario = (carpetaDe: string, ...acciones: unknown[]) => reproducirGuion({ guion: [{ hace: 'ir', ruta: '/formulario' }, ...acciones, fin], atajo, carpeta: join(carpeta, carpetaDe) });
  const escribe = (nombre: string, texto = 'abc') => ({ hace: 'escribir', en: { que: 'campo', nombre }, texto });

  it('oprime por su nombre a la vista, con un clic de verdad: botón, enlace, texto, casilla, el número que se diga y lo que queda abajo', async () => {
    const r = await enElFormulario('o', boton('new  Order'), ve('botón true'), boton('Edit', 2), ve('segundo'), { hace: 'clic', en: { que: 'texto', nombre: 'Pending' } }, ve('texto'),
      { hace: 'clic', en: { que: 'campo', nombre: 'Urgent' } }, ve('casilla true'), boton('Far'), ve('lejos'), { hace: 'clic', en: { que: 'enlace', nombre: 'See the orders' } }, { hace: 'esperar', ve: 'Order saved', segundos: 5 });
    expect(r.falla).toBeUndefined();
  }, 60_000);

  it('escribe letra por letra, en lugar de lo que había, con los eventos de una persona', async () => {
    const r = await enElFormulario('e', escribe('Customer', 'Ana ñ'), ve('Ana ñ true 5'));
    expect(r.falla).toBeUndefined();
  }, 60_000);

  it('lo que no está, está oculto, desactivado, tapado o repetido falla y dice su acción', async () => {
    for (const [en, codigo] of [['Nope', 'noEsta'], ['Hidden', 'noEsta'], ['Closed', 'desactivado'], ['Covered', 'tapado'], ['Edit', 'repetido']] as const) {
      const r = await enElFormulario('f', boton(en));
      expect(r.falla, en).toMatchObject({ accion: 2, codigo, datos: { que: 'boton', nombre: en } });
    }
    expect((await enElFormulario('f', boton('Edit', 3))).falla).toMatchObject({ accion: 2, codigo: 'numeroDeMas', datos: { numero: 3, cuantos: 2 } });
  }, 120_000);

  it('no escribe en una clave ni en una tarjeta aunque su nombre no lo diga, ni si la página lleva las teclas a otro lado', async () => {
    for (const [campo, codigo] of [['Nickname', 'campoSecreto'], ['Reference', 'campoSecreto'], ['Number', 'campoSecreto'], ['Jumps', 'otroFoco'], ['Hops', 'otroFoco'], ['Urgent', 'noSeEscribe']] as const) {
      const r = await enElFormulario('s', escribe(campo));
      expect(r.falla, campo).toMatchObject({ accion: 2, codigo, datos: { nombre: campo } });
    }
  }, 120_000);

  it('un clic que sale, que abre otra ventana o que pregunta se corta, sin llegar a la otra y con el navegador cerrado', async () => {
    const antes = visitasAOtra;
    for (const [accion, codigo] of [[boton('Leave'), 'saleDeLaApp'], [boton('Pop'), 'otraVentana'], [{ hace: 'clic', en: { que: 'enlace', nombre: 'Blank' } }, 'otraVentana'], [boton('Delete'), 'pregunto']] as const) {
      let perfil = '';
      const r = await reproducirGuion({ guion: [{ hace: 'ir', ruta: '/formulario' }, accion, fin], atajo, carpeta: join(carpeta, 'v'), alCerrar: (p) => (perfil = p) });
      expect(r.falla, `${codigo} ${JSON.stringify(r.falla)}`).toMatchObject({ accion: 2, codigo });
      expect(existsSync(perfil)).toBe(false);
    }
    expect(visitasAOtra).toBe(antes);
  }, 120_000);

  it('una pregunta de la página se acepta solo con `acepta` en su clic, una vez; sin él se detiene y nada se manda', async () => {
    const acepta = (nombre: string, numero?: number) => ({ ...boton(nombre, numero), acepta: true });
    guardados.length = 0;
    expect((await enElFormulario('p', boton('Delete'))).falla).toMatchObject({ accion: 2, codigo: 'pregunto', datos: { pregunta: 'Sure?' } });
    expect(guardados).toEqual([]);
    expect((await enElFormulario('p', acepta('Delete'), ve('borrado'))).falla).toBeUndefined();
    expect(guardados).toEqual(['borrado']);
    // También la que llega mientras se espera lo del clic
    expect((await enElFormulario('p', acepta('Slow'), ve('tarde'))).falla).toBeUndefined();
    guardados.length = 0;
    // La de otro clic, una segunda pregunta y una que pide escribir, no
    expect((await enElFormulario('p', acepta('Edit', 1), boton('Delete'))).falla?.codigo).toBe('pregunto');
    expect((await enElFormulario('p', acepta('Twice'), ve('dos'))).falla).toMatchObject({ codigo: 'pregunto', datos: { pregunta: 'Really?' } });
    expect((await enElFormulario('p', acepta('Ask'), ve('nombre'))).falla).toMatchObject({ codigo: 'pregunto', datos: { pregunta: 'Name?' } });
    expect(guardados).toEqual([]);
  }, 120_000);

  it('la vista en vivo: cuadros de la página mientras corre, y el punto de cada clic antes de oprimir, como parte de lo que se ve (pr_auto_in_place)', async () => {
    const fotos: string[] = [];
    const puntos: { x: number; y: number }[] = [];
    let medida = { ancho: 0, alto: 0 };
    const r = await reproducirGuion({
      guion: [{ hace: 'ir', ruta: '/formulario' }, boton('New Order'), ve('botón true'), boton('Far'), ve('lejos'), fin], atajo, carpeta: join(carpeta, 'vivo'),
      alVer: (f) => void fotos.push(f), alOprimir: (p) => void puntos.push(p), alMedir: (t) => (medida = t), pantalla: { ancho: 820, alto: 1180 },
    });
    expect(r.falla).toBeUndefined();
    expect(fotos.length).toBeGreaterThan(1);
    expect(Buffer.from(fotos[0], 'base64').subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(medida).toEqual({ ancho: 820, alto: 1180 });
    expect(puntos.length).toBeGreaterThanOrEqual(2);
    for (const p of puntos) for (const x of [p.x, p.y]) expect(x >= 0 && x < 1).toBe(true);
    // El de abajo quedó a la vista antes de oprimirlo: su punto es otro
    expect(puntos.at(-1)).not.toEqual(puntos[0]);
    // Los candados siguen al oprimir: lo tapado no se oprime, con vista o sin ella
    const tapado = await reproducirGuion({ guion: [{ hace: 'ir', ruta: '/formulario' }, boton('Covered'), fin], atajo, carpeta: join(carpeta, 'vivo2'), alOprimir: () => {} });
    expect(tapado.falla).toMatchObject({ accion: 2, codigo: 'tapado' });
  }, 60_000);

  it('un aviso de la página no deja el guion esperando', async () => {
    const r = await reproducirGuion({ guion: [{ hace: 'ir', ruta: '/aviso' }, { hace: 'esperar', ve: 'Pasó el aviso', segundos: 5 }, fin], atajo, carpeta: join(carpeta, 'a') });
    expect(r.falla).toBeUndefined();
  }, 60_000);
});
