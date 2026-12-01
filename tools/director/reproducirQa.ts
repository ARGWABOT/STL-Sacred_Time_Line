// Reproduce el guion de «Auto-run» (pedido pd_auto_qa; src/director/autoQa.ts dice su formato): mira (ir, esperar y capturar),
// oprime y escribe (actuarQa.ts), en un navegador sin pantalla, con el Edge o el Chrome del computador, por el mismo canal de
// depuración que mirar.ts. Vale para cualquier proyecto con un `atajo` y corre solo en la aplicación local de ese atajo, o en la
// página publicada del botón del paso (nmx3lzlirtit), sin puerta y sin salir de su dirección: si la página sale de ella (también por una redirección, un clic o una ventana nueva), se corta ahí. Lo llaman la
// ruta «/auto» del Studio (estudio/servidor/autoRun.ts, con el botón de la pestaña de QA) y mirar.ts --guion, para probarlo.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { direccionDeLaPuerta, direccionDeSalida, type AtajoDelPaso } from '../../src/director/atajo.ts';
import { FallaDelGuion, fallaDe, problemaDelGuion, type AccionQa, type FallaQa } from '../../src/director/autoQa.ts';
import { candidatosNavegador, SIN_GPU, WEBGL_POR_PROCESADOR } from '../../src/director/mirada.ts';
import { esPaginaPublicada, type PaginaDelGuion } from '../../src/director/paginasPublicadas.ts';
import { actuar } from './actuarQa.ts';

/** Lo que se espera a que cargue una página o a que se vea un texto, si el guion no dice otra cosa. */
const CARGA_MS = 20_000;
const SEGUNDOS_POR_DEFECTO = 10;
const ORDEN_MS = 15_000;
/** Lo menos que pasa entre un cuadro de la vista en vivo y el siguiente: hasta unos 15 por segundo. */
const CUADRO_MS = 65;

/** Cómo terminó: las capturas, con lo que se espera ver en cada una, y qué acción falló, con su código (FallaQa). */
export interface ResultadoDelGuion {
  ok: boolean;
  capturas: { accion: number; archivo: string; espera: string }[];
  falla?: FallaQa;
}

export interface OpcionesDelGuion {
  guion: unknown;
  atajo?: unknown;
  /** Sin atajo: la página publicada en la que corre (paginaDelGuion). */
  pagina?: PaginaDelGuion;
  /** Dónde quedan las capturas. */
  carpeta: string;
  /** El navegador; sin darlo, el primero que exista de candidatosNavegador. */
  navegador?: string | null;
  ancho?: number;
  alto?: number;
  /** Entra por la puerta local del proyecto, con el rol del atajo, y cierra esa sesión al terminar (la ruta del Studio). */
  conPuerta?: boolean;
  /** Antes de cada acción, mientras espera y al final: en cuál va y la página en ese momento (JPEG en base64). */
  alAvanzar?: (p: { accion: number; foto: string | null }) => void;
  /** La vista en vivo (pr_auto_in_place): cada cuadro que pinta el navegador mientras corre el guion (JPEG en base64). */
  alVer?: (foto: string) => void;
  /** Dónde va a oprimir, como parte del ancho y del alto de la página a la vista (de 0 a 1): vale a cualquier escala. */
  alOprimir?: (p: { x: number; y: number }) => void;
  /** La pantalla en la que corre, si el paso nombra una tableta o un teléfono; sin ella, la ventana de siempre. */
  pantalla?: { ancho: number; alto: number };
  /** El tamaño de la página a la vista, una vez, antes de la primera acción. */
  alMedir?: (t: { ancho: number; alto: number }) => void;
  /** Solo las pruebas: cuándo se cerró el navegador, y su perfil. */
  alCerrar?: (perfil: string) => void;
}

/** El navegador de este computador, o null. */
export const navegadorDeAqui = (): string | null => candidatosNavegador(process.platform, process.env).find((r) => existsSync(r)) ?? null;

const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const limpio = (x: string) => x.replace(/\s+/g, ' ').trim();

/** La conexión con la página por el protocolo de depuración: cada orden con su respuesta o su tope, y lo que avisa. */
async function conectar(direccion: string) {
  const ws = new WebSocket(direccion);
  await new Promise<void>((ok, mal) => {
    ws.onopen = () => ok();
    ws.onerror = () => mal(new Error('no pude hablar con el navegador'));
  });
  let n = 0;
  const pendientes = new Map<number, (j: { result?: any; error?: { message?: string } }) => void>();
  const oyentes = new Map<string, (p: any) => void>();
  ws.onmessage = (m) => {
    const j = JSON.parse(String(m.data));
    if (j.id !== undefined) pendientes.get(j.id)?.(j);
    else oyentes.get(j.method)?.(j.params);
  };
  ws.onclose = () => {
    for (const r of pendientes.values()) r({ error: { message: 'el navegador se cerró' } });
    pendientes.clear();
  };
  const orden = (metodo: string, params: Record<string, unknown> = {}) => new Promise<any>((ok, mal) => {
    const id = ++n;
    const tope = setTimeout(() => fin({ error: { message: `${metodo} no respondió` } }), ORDEN_MS);
    const fin = (j: { result?: any; error?: { message?: string } }) => {
      clearTimeout(tope);
      pendientes.delete(id);
      if (j.error) mal(new Error(j.error.message ?? metodo));
      else ok(j.result ?? {});
    };
    pendientes.set(id, fin);
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id, method: metodo, params }));
    else fin({ error: { message: 'el navegador se cerró' } });
  });
  return { orden, al: (que: string, f: (p: any) => void) => void oyentes.set(que, f), cerrar: () => ws.close() };
}

/** Cierra el navegador (primero por su protocolo, que cierra también sus procesos) y borra su perfil: pase lo que pase. */
async function cerrarNavegador(hijo: ChildProcess, perfil: string, cerrar?: () => Promise<unknown>) {
  const salio = new Promise<void>((ok) => (hijo.exitCode !== null || hijo.signalCode !== null || hijo.pid === undefined ? ok() : void hijo.once('exit', () => ok())));
  if (cerrar) await Promise.race([cerrar().catch(() => {}), pausa(2000)]);
  await Promise.race([salio, pausa(3000)]);
  hijo.kill('SIGKILL');
  await Promise.race([salio, pausa(2000)]);
  await rm(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
}

export async function reproducirGuion(o: OpcionesDelGuion): Promise<ResultadoDelGuion> {
  const no = (e: unknown, accion = 0, capturas: ResultadoDelGuion['capturas'] = []): ResultadoDelGuion => ({ ok: false, capturas, falla: fallaDe(e, accion) });
  const problema = problemaDelGuion(o.guion, o.atajo, o.pagina);
  if (problema) return no(new FallaDelGuion('guionInvalido', { problema }));
  const guion = o.guion as AccionQa[];
  const atajo = o.atajo as AtajoDelPaso;
  const navegador = o.navegador !== undefined ? o.navegador : navegadorDeAqui();
  if (!navegador) return no(new FallaDelGuion('sinNavegador'));
  // Donde empieza, y de donde no sale: el origen de la aplicación del atajo, o la página publicada, con su ruta
  const publicada = o.pagina;
  const inicio = publicada?.url ?? atajo.url;
  const origen = publicada?.base ?? new URL(inicio).origin;
  const deLaApp = (url: string) => (publicada ? esPaginaPublicada(url, [publicada.base]) : URL.canParse(url) && new URL(url).origin === origen);

  await mkdir(o.carpeta, { recursive: true });
  const perfil = await mkdtemp(join(tmpdir(), 'stl-auto-'));
  const hijo = spawn(navegador, ['--headless=new', ...(publicada ? WEBGL_POR_PROCESADOR : SIN_GPU),'--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-extensions', `--user-data-dir=${perfil}`, `--window-size=${o.ancho ?? 1440},${o.alto ?? 900}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let noArranco: Error | null = null;
  hijo.once('error', (e) => (noArranco = e));
  let cdp: Awaited<ReturnType<typeof conectar>> | null = null;
  let navegadorEntero: Awaited<ReturnType<typeof conectar>> | null = null;
  const capturas: ResultadoDelGuion['capturas'] = [];
  let accion = 0;
  let salida: (() => Promise<unknown>) | null = null;
  // La vista en vivo, solo mientras corre el guion: ni la puerta, ni la salida de la sesión
  let viendo = false;
  try {
    const puertoEn = join(perfil, 'DevToolsActivePort');
    let puerto = '';
    for (let i = 0; i < 150 && !puerto && !noArranco; i++) {
      // Mientras el navegador lo escribe, Windows puede no dejar leerlo: se vuelve a intentar
      puerto = existsSync(puertoEn) ? (await readFile(puertoEn, 'utf8').catch(() => '')).split('\n')[0].trim() : '';
      if (!puerto) await pausa(100);
    }
    if (!puerto) return no(new FallaDelGuion('navegadorNoArranca', { detalle: noArranco ? (noArranco as Error).message : '' }));
    // Recién abierto, puede tardar en atender o en tener su página
    let pagina: { type: string; webSocketDebuggerUrl: string } | undefined;
    for (let i = 0; i < 50 && !pagina; i++) {
      if (i) await pausa(100);
      const paginas = await fetch(`http://127.0.0.1:${puerto}/json/list`).then((r) => r.json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>).catch(() => []);
      pagina = paginas.find((p) => p.type === 'page');
    }
    if (!pagina) return no(new FallaDelGuion('navegadorNoArranca', { detalle: '' }));
    const c = (cdp = await conectar(pagina.webSocketDebuggerUrl));

    // La página principal no sale de la aplicación del atajo: cada dirección a la que va, también la de una redirección,
    // se mira antes de pedirla, y lo que llegue a otra parte por un camino distinto se ve al cargar
    let salioA: string | null = null;
    let cargada = false;
    const { frameTree } = await c.orden('Page.getFrameTree');
    const principal: string = frameTree.frame.id;
    c.al('Page.loadEventFired', () => (cargada = true));
    c.al('Page.frameNavigated', (p) => {
      const url: string = p.frame.url;
      if (!p.frame.parentId && url !== 'about:blank' && !url.startsWith('chrome-error:') && !deLaApp(url)) salioA ??= url;
    });
    // Un aviso se cierra. Una pregunta (confirm) se acepta solo si el clic que la hizo, o la espera que le sigue, lleva `acepta`, y
    // una sola vez: la segunda, o cualquiera sin él, se cierra sin aceptar, y el guion se detiene y lo dice, porque contestarla
    // es de la persona. Una que pide escribir (prompt) nunca se acepta. Salir de una página con algo sin guardar sí, porque lo
    // pidió el guion
    let pregunto: string | null = null;
    let acepta = false;
    c.al('Page.javascriptDialogOpening', (p) => {
      const si = p.type === 'confirm' && acepta && pregunto === null;
      if (si) acepta = false;
      else if (p.type === 'confirm' || p.type === 'prompt') pregunto ??= String(p.message ?? '');
      void c.orden('Page.handleJavaScriptDialog', { accept: si || p.type === 'beforeunload' }).catch(() => {});
    });
    // Una ventana nueva no pasa por estos candados: el navegador la detiene antes de que pida nada, se cierra ahí, y el guion
    // se detiene. Solo las ventanas: los trabajadores de la página siguen como siempre
    let ventana: string | null = null;
    c.al('Page.windowOpen', (p) => (ventana ??= String(p.url ?? '')));
    const { webSocketDebuggerUrl } = (await (await fetch(`http://127.0.0.1:${puerto}/json/version`)).json()) as { webSocketDebuggerUrl: string };
    const todo = (navegadorEntero = await conectar(webSocketDebuggerUrl));
    todo.al('Target.attachedToTarget', (p) => {
      if (!p.waitingForDebugger) return;
      ventana ??= String(p.targetInfo.url ?? '');
      void todo.orden('Target.closeTarget', { targetId: p.targetInfo.targetId }).catch(() => {});
    });
    await todo.orden('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'page' }] });
    let cargando = false;
    c.al('Page.frameStartedLoading', (p) => p.frameId === principal && (cargando = true));
    c.al('Page.frameStoppedLoading', (p) => p.frameId === principal && (cargando = false));
    c.al('Fetch.requestPaused', (p) => {
      const fuera = p.frameId === principal && !deLaApp(p.request.url);
      if (fuera) salioA ??= p.request.url;
      void (fuera ? c.orden('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }) : c.orden('Fetch.continueRequest', { requestId: p.requestId })).catch(() => {});
    });
    await c.orden('Page.enable');
    await c.orden('DOM.enable');
    await c.orden('Accessibility.enable');
    // Solo el tamaño, como la vista de dispositivo de la pestaña de QA: no se hace pasar por el navegador de un teléfono
    if (o.pantalla) await c.orden('Emulation.setDeviceMetricsOverride', { width: o.pantalla.ancho, height: o.pantalla.alto, deviceScaleFactor: 1, mobile: false });
    // Un clic no baja archivos al computador
    await c.orden('Browser.setDownloadBehavior', { behavior: 'deny' });
    await c.orden('Fetch.enable', { patterns: [{ urlPattern: '*', resourceType: 'Document', requestStage: 'Request' }] });
    const sigueEnLaApp = () => {
      if (salioA !== null) throw new FallaDelGuion('saleDeLaApp', { destino: URL.canParse(salioA) && new URL(salioA).origin !== 'null' ? `${new URL(salioA).origin}${publicada ? new URL(salioA).pathname : ''}` : salioA.slice(0, 100), origen });
      if (ventana !== null) throw new FallaDelGuion('otraVentana');
      if (pregunto !== null) throw new FallaDelGuion('pregunto', { pregunta: pregunto });
    };
    const mano = actuar(c.orden, sigueEnLaApp, o.alOprimir);
    // Cada cuadro se confirma para que llegue el siguiente, con su pausa: así nunca se acumulan
    c.al('Page.screencastFrame', (p) => {
      if (viendo && salioA === null && ventana === null && typeof p.data === 'string') o.alVer?.(p.data);
      setTimeout(() => void c.orden('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {}), CUADRO_MS);
    });
    /** Después de un clic: si la página empieza a cargar otra, hasta que cargue. */
    const asentar = async () => {
      await pausa(200);
      const hasta = Date.now() + CARGA_MS;
      while (cargando && Date.now() < hasta) {
        sigueEnLaApp();
        await pausa(50);
      }
      sigueEnLaApp();
      if (cargando) throw new FallaDelGuion('noTerminaDeCargar', { segundos: CARGA_MS / 1000 });
    };
    const irA = async (url: string) => {
      cargada = false;
      const r = await c.orden('Page.navigate', { url }).catch((e: Error) => ({ errorText: e.message }));
      sigueEnLaApp();
      if (r.errorText) throw new FallaDelGuion('noAbre', { url, detalle: r.errorText });
      // Un cambio solo del # no vuelve a cargar la página: no hay nada que esperar (loaderId no viene)
      const hasta = Date.now() + CARGA_MS;
      while (r.loaderId && !cargada && Date.now() < hasta) {
        sigueEnLaApp();
        await pausa(50);
      }
      sigueEnLaApp();
      if (r.loaderId && !cargada) throw new FallaDelGuion('noTerminaDeCargar', { segundos: CARGA_MS / 1000 });
    };

    /** Cómo va, para quien mira: la acción de ahora y, si se puede, la página en este momento. */
    const mostrar = async () => {
      if (!o.alAvanzar) return;
      const f = await c.orden('Page.captureScreenshot', { format: 'jpeg', quality: 60 }).catch(() => null);
      o.alAvanzar({ accion, foto: typeof f?.data === 'string' ? f.data : null });
    };
    if (o.conPuerta && !publicada) {
      // La sesión, por la puerta del proyecto, como la pestaña de QA; si se queda en ella, no la abrió
      await irA(direccionDeLaPuerta(atajo));
      const donde = new URL((await c.orden('Page.getFrameTree')).frameTree.frame.url);
      if (donde.pathname === new URL(direccionDeLaPuerta(atajo)).pathname) throw new FallaDelGuion('puertaNoAbre');
      salida = () => c.orden('Page.navigate', { url: direccionDeSalida(atajo) }).then(() => pausa(500));
    } else if (guion[0].hace !== 'ir') {
      accion = 1;
      await irA(inicio);
    }
    if (o.alMedir) {
      const { cssLayoutViewport: v } = await c.orden('Page.getLayoutMetrics');
      o.alMedir({ ancho: v.clientWidth, alto: v.clientHeight });
    }
    if (o.alVer) {
      // Sin vista en vivo quedan las fotos de cada acción: el guion corre igual
      viendo = true;
      await c.orden('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 1 }).catch(() => {});
    }
    for (const [i, a] of guion.entries()) {
      accion = i + 1;
      sigueEnLaApp();
      await mostrar();
      if (a.hace !== 'esperar') acepta = a.hace === 'clic' && a.acepta === true;
      if (a.hace === 'ir') await irA(new URL(a.ruta, inicio).href);
      else if (a.hace === 'clic' || a.hace === 'escribir') {
        await (a.hace === 'clic' ? mano.oprimir(a.en) : mano.escribir(a.en, a.texto));
        await asentar();
      } else if (a.hace === 'esperar') {
        const segundos = a.segundos ?? SEGUNDOS_POR_DEFECTO;
        const hasta = Date.now() + segundos * 1000;
        for (let vuelta = 1; ; vuelta++) {
          if (vuelta % 5 === 0) await mostrar();
          // La expresión es siempre la misma y lo que se busca se compara aquí: nada del guion se evalúa en la página
          const r = await c.orden('Runtime.evaluate', { expression: 'document.body ? document.body.innerText : ""', returnByValue: true });
          sigueEnLaApp();
          if (limpio(String(r.result?.value ?? '')).includes(limpio(a.ve))) break;
          if (Date.now() >= hasta) throw new FallaDelGuion('noSeVio', { texto: a.ve, segundos });
          await pausa(200);
        }
      } else if (a.hace === 'captura') {
        const foto = await c.orden('Page.captureScreenshot', { format: 'png' });
        sigueEnLaApp();
        const archivo = join(o.carpeta, `${String(accion).padStart(2, '0')}-captura.png`);
        await writeFile(archivo, Buffer.from(String(foto.data ?? ''), 'base64'));
        capturas.push({ accion, archivo, espera: a.espera });
      }
    }
    sigueEnLaApp();
    await mostrar();
    return { ok: true, capturas };
  } catch (e) {
    return no(e, accion, capturas);
  } finally {
    viendo = false;
    const abierta = cdp;
    // La sesión que abrió la puerta se cierra, también si el guion falló
    const salir = salida as (() => Promise<unknown>) | null;
    if (salir) await Promise.race([salir().catch(() => {}), pausa(3000)]);
    await cerrarNavegador(hijo, perfil, abierta ? () => abierta.orden('Browser.close') : undefined);
    abierta?.cerrar();
    (navegadorEntero as Awaited<ReturnType<typeof conectar>> | null)?.cerrar();
    o.alCerrar?.(perfil);
  }
}
