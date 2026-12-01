// La vista en vivo de «Auto-run», medida de verdad (pr_auto_in_place): en ventanas de varios tamaños cabe entera en el lugar de la
// página, con su proporción, y la marca cae sobre el punto oprimido. Se salta donde no hay Edge ni Chrome.
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estiloDeLaMarca, estiloDeLaVista } from '../src/autoPanel.ts';
import { paginaQa, TAMANOS_QA } from '../src/qa.ts';
import { navegadorDeAqui, reproducirGuion } from '../../tools/director/reproducirQa.ts';

const navegador = navegadorDeAqui();
const carpeta = mkdtempSync(join(tmpdir(), 'stl-auto-vista-'));
const textos = { paso: 'Step 1', nota: 'Note', captura: 'Photo note', volver: 'Back', plegar: 'Fold', desplegar: 'Unfold', mover: 'Drag', dispositivos: 'View as', escritorio: 'Desktop', tableta: 'Tablet', telefono: 'Phone', avisoDispositivo: 'Size', auto: 'Auto-run', autoAyuda: 'Plays', autoCerrar: 'Close', autoCerrarVista: 'See my page', autoAhora: 'Now' };
const PUNTO = { x: 0.25, y: 0.6 };
let app: Server;
let url = '';

/** La página de QA con la vista puesta como la pone qaPagina.ts, y lo que mide, escrito en ella. */
function paginaMedida(dispositivo: 'escritorio' | 'telefono' | 'tableta'): string {
  const tamano = TAMANOS_QA[dispositivo] ?? { ancho: 1416, alto: 805 };
  const lienzo = estiloDeLaVista({ dispositivo, tamano });
  const foto = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${tamano.ancho}" height="${tamano.alto}"><rect width="100%" height="100%" fill="#e8ecf4"/></svg>`)}`;
  const html = paginaQa({ puerta: '/vacia', idioma: 'en', rehusa: false, textos: { titulo: 'QA', rehusa: '', abrirAqui: '' }, director: { proyecto: 'p', mision: 'm', paso: 0, textos, auto: [{ hace: 'captura', espera: 'x' }] } });
  return html.replace('</body>', `<p id="medido" style="position:fixed;bottom:0;right:0;z-index:2147483647;margin:0;color:#0e1424;background:#fff">midiendo</p><script>
const v=document.querySelector('[data-qa-vista]'),l=v.querySelector('[data-qa-vista-lienzo]'),f=v.querySelector('[data-qa-vista-foto]'),m=v.querySelector('[data-qa-vista-marca]');
document.querySelector('[data-qa-vista-linea]').textContent='Auto-run is playing: action 2 of 4';
v.hidden=false;v.classList.add('con-foto');v.classList.toggle('aparato',${dispositivo !== 'escritorio'});l.setAttribute('style',${JSON.stringify(lienzo)});m.hidden=false;m.setAttribute('style',${JSON.stringify(estiloDeLaMarca(PUNTO))}+';animation:none');f.src=${JSON.stringify(foto)};
f.onload=()=>requestAnimationFrame(()=>{const a=l.getBoundingClientRect(),b=m.getBoundingClientRect(),barra=v.querySelector('.qa-vista-barra').getBoundingClientRect();
document.getElementById('medido').textContent='medido '+JSON.stringify({x:a.left,y:a.top,ancho:a.width,alto:a.height,mx:b.left+b.width/2,my:b.top+b.height/2,barra:barra.bottom,vw:innerWidth,vh:innerHeight,encima:document.elementFromPoint(innerWidth/2,innerHeight/2).closest('[data-qa-vista]')!==null})+' fin';fetch('/medida',{method:'POST',body:document.getElementById('medido').textContent})});
</script></body>`);
}

interface Medida { x: number; y: number; ancho: number; alto: number; mx: number; my: number; barra: number; vw: number; vh: number; encima: boolean }
let medida: Medida | null = null;

beforeAll(async () => {
  app = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    if (u.pathname === '/medida') {
      let t = '';
      req.on('data', (d) => (t += d)).on('end', () => {
        medida = JSON.parse(t.slice('medido '.length, -' fin'.length));
        res.end('ok');
      });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const d = u.searchParams.get('d');
    res.end(d === 'escritorio' || d === 'telefono' || d === 'tableta' ? paginaMedida(d) : '<body></body>');
  });
  await new Promise<void>((ok) => app.listen(0, '127.0.0.1', () => ok()));
  url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterAll(() => {
  app.close();
  rmSync(carpeta, { recursive: true, force: true });
});

describe.skipIf(!navegador)('la vista en vivo, en el navegador', () => {
  for (const [d, ancho, alto] of [['escritorio', 1500, 760], ['escritorio', 1000, 900], ['telefono', 1500, 760], ['tableta', 1500, 760], ['telefono', 1500, 1100]] as const) {
    it(`${d} en una ventana de ${ancho} × ${alto}: cabe entera, con su proporción, y la marca en su punto`, async () => {
      medida = null;
      const r = await reproducirGuion({ guion: [{ hace: 'ir', ruta: `/?d=${d}` }, { hace: 'esperar', ve: 'fin', segundos: 8 }, { hace: 'captura', espera: 'La vista.' }], atajo: { url: `${url}/`, rol: 'x', como: 'x' }, carpeta: join(carpeta, `${d}-${ancho}`), pantalla: { ancho, alto } });
      expect(r.falla).toBeUndefined();
      const m = medida as Medida | null;
      if (!m) throw new Error('no midió');
      expect([m.vw, m.vh]).toEqual([ancho, alto]);
      // Debajo de la línea y dentro de la ventana
      expect(m.x).toBeGreaterThanOrEqual(-0.5);
      expect(m.y).toBeGreaterThanOrEqual(m.barra - 0.5);
      expect(m.x + m.ancho).toBeLessThanOrEqual(m.vw + 0.5);
      expect(m.y + m.alto).toBeLessThanOrEqual(m.vh + 0.5);
      const t = TAMANOS_QA[d] ?? { ancho: 1416, alto: 805 };
      expect(m.ancho / m.alto).toBeCloseTo(t.ancho / t.alto, 2);
      // Llena el lugar por un lado; una tableta o un teléfono, sin pasar de su tamaño real
      if (d === 'escritorio') expect(Math.min(m.vw - m.ancho, m.vh - m.barra - m.alto)).toBeLessThan(1);
      else expect(m.ancho).toBeLessThanOrEqual(t.ancho + 0.5);
      expect(Math.abs(m.mx - (m.x + m.ancho * PUNTO.x))).toBeLessThan(1);
      expect(Math.abs(m.my - (m.y + m.alto * PUNTO.y))).toBeLessThan(1);
      // Tapa la página: lo que hay en el medio es la vista
      expect(m.encima).toBe(true);
    }, 60_000);
  }
});
