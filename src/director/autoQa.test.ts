// El guion de «Auto-run» (pd_auto_qa): solo con su atajo a este computador, la lista cerrada de acciones y nada de código.
import { describe, expect, it } from 'vitest';
import { esCampoSecreto, FallaDelGuion, fallaDe, problemaDelGuion, type AccionQa } from './autoQa.ts';
import { paginaDelGuion } from './paginasPublicadas.ts';

const atajo = { url: 'http://localhost:8000/pedidos', rol: 'gerente', como: 'the manager' };
const bueno: AccionQa[] = [
  { hace: 'ir', ruta: '/pedidos?estado=abierto' },
  { hace: 'clic', en: { que: 'boton', nombre: 'New order' } },
  { hace: 'escribir', en: { que: 'campo', nombre: 'Customer' }, texto: 'Test customer' },
  { hace: 'clic', en: { que: 'boton', nombre: 'Save', numero: 2 } },
  { hace: 'esperar', ve: 'Order saved', segundos: 5 },
  { hace: 'captura', espera: 'The new order is the first of the list.' },
];
const con = (...cambio: unknown[]) => problemaDelGuion([...cambio, bueno[5]], atajo);

describe('el guion de «Auto-run»', () => {
  it('con su atajo y la lista cerrada de acciones, vale', () => {
    expect(problemaDelGuion(bueno, atajo)).toBeNull();
  });

  it('sin atajo, o con uno que no es de este computador, no', () => {
    expect(problemaDelGuion(bueno, undefined)).toContain('`atajo`');
    expect(problemaDelGuion(bueno, { ...atajo, url: 'https://app.example.com/' })).toContain('`atajo`');
  });

  it('una lista vacía, muy larga o sin captura al final, no', () => {
    expect(problemaDelGuion([], atajo)).toContain('lista de acciones');
    expect(problemaDelGuion('clic', atajo)).toContain('lista de acciones');
    expect(problemaDelGuion(Array.from({ length: 21 }, () => bueno[5]), atajo)).toContain('21 acciones');
    expect(problemaDelGuion(bueno.slice(0, 5), atajo)).toContain('captura');
  });

  it('una acción que no está en la lista, o con claves de más o de menos, no', () => {
    for (const hace of ['evaluar', 'script', 'constructor', 'toString', '__proto__', 7]) expect(con({ hace, texto: 'x' }), String(hace)).toContain('`hace`');
    expect(con({ hace: 'clic' })).toContain('le falta `en`');
    expect(con({ hace: 'clic', en: { que: 'boton', nombre: 'Save' }, js: 'x' })).toContain('«js»');
    expect(con({ hace: 'clic', en: { que: 'boton', nombre: 'Save', selector: '#a' } })).toContain('«selector»');
    expect(con({ hace: 'clic', en: { que: 'css', nombre: '#save' } })).toContain('`en.que`');
    expect(con({ hace: 'clic', en: { que: 'boton', nombre: 'Save', numero: 0 } })).toContain('`en.numero`');
    expect(con({ hace: 'esperar', ve: 'Saved', segundos: 600 })).toContain('`segundos`');
    expect(con(null)).toContain('acción 1');
    // `acepta`, solo en un clic y solo `true`
    const guardar = { que: 'boton', nombre: 'Save' };
    expect(con({ hace: 'clic', en: guardar, acepta: true })).toBeNull();
    for (const acepta of [false, 'true', 1, null]) expect(con({ hace: 'clic', en: guardar, acepta }), String(acepta)).toContain('`acepta`');
    for (const otra of [{ hace: 'ir', ruta: '/x' }, { hace: 'escribir', en: { que: 'campo', nombre: 'Customer' }, texto: 'x' }, { hace: 'esperar', ve: 'x' }]) expect(con({ ...otra, acepta: true }), otra.hace).toContain('«acepta»');
  });

  it('ningún código, ni disfrazado de texto', () => {
    for (const texto of ['javascript:alert(1)', '<script>x</script>', '${x}', '() => 1', 'document.title', 'a\nb', '']) {
      expect(con({ hace: 'escribir', en: { que: 'campo', nombre: 'Customer' }, texto }), texto).toContain('`texto`');
    }
  });

  it('solo va a rutas de la misma aplicación, nunca a la puerta', () => {
    for (const ruta of ['https://example.com/', '//example.com/', '/\\example.com', 'pedidos', '/a b']) expect(con({ hace: 'ir', ruta }), ruta).toContain('`ruta`');
    for (const ruta of ['/__stl/puerta?rol=admin', '/__stl/puerta/salir', '/%5f%5fstl/puerta', '/x/../__stl/puerta']) expect(con({ hace: 'ir', ruta }), ruta).toContain('puerta');
  });

  it('escribe solo en campos, y nunca en uno secreto', () => {
    expect(con({ hace: 'escribir', en: { que: 'boton', nombre: 'Save' }, texto: 'x' })).toContain('«campo»');
    for (const nombre of ['Password', 'Contraseña', 'API key', 'Clave', 'Card number']) expect(con({ hace: 'escribir', en: { que: 'campo', nombre }, texto: 'x' }), nombre).toContain('secreto');
  });

  it('en una página publicada, sin atajo: mira y oprime sin salir de su dirección, y no escribe ni acepta (nmx3lzlirtit)', () => {
    const pagina = { url: 'https://ana.example.org/tesis/#cap-1', base: 'https://ana.example.org/tesis/' };
    const fin = bueno[5];
    const de = (...x: unknown[]) => problemaDelGuion([...x, fin], undefined, pagina);
    expect(de({ hace: 'ir', ruta: '/tesis/cap-2#a' }, { hace: 'clic', en: { que: 'boton', nombre: 'Next' } }, { hace: 'esperar', ve: 'Chapter 2' })).toBeNull();
    for (const ruta of ['/', '/tesis-2', '/tesis/../otra', '/tesis/%2e%2e/otra', '/tesis/..%2fotra', 'https://otra.example.org/', '//otra.example.org/tesis/']) expect(de({ hace: 'ir', ruta }), ruta).toContain('`ruta`');
    expect(de(bueno[2])).toContain('página publicada');
    expect(de({ hace: 'clic', en: { que: 'boton', nombre: 'Save' }, acepta: true })).toContain('página publicada');
    expect(de({ hace: 'evaluar' })).toContain('`hace`');
    // Con un atajo manda el atajo, y una página que no es de las publicadas no vale
    expect(problemaDelGuion([fin], atajo, pagina)).toContain('`atajo`');
    expect(problemaDelGuion([fin], undefined, { ...pagina, url: 'https://otra.example.org/' })).toContain('`paginasPublicadas`');
    expect(paginaDelGuion({ ir: { url: pagina.url } }, [pagina.base])).toEqual(pagina);
    for (const paso of [{ atajo, ir: { url: pagina.url } }, { ir: { url: 'https://ana.example.org/' } }, { ir: {} }, {}]) expect(paginaDelGuion(paso, [pagina.base])).toBeUndefined();
    expect(paginaDelGuion({ ir: { url: pagina.url } }, undefined)).toBeUndefined();
  });

  it('lo que falla lleva su código y sus datos; lo que no lanzó el guion es que el navegador se detuvo', () => {
    expect(fallaDe(new FallaDelGuion('tapado', { que: 'boton', nombre: 'Save' }), 3)).toEqual({ accion: 3, codigo: 'tapado', datos: { que: 'boton', nombre: 'Save' } });
    expect(fallaDe(new Error('x'), 1)).toEqual({ accion: 1, codigo: 'navegadorSeDetuvo', datos: { detalle: 'x' } });
  });

  it('un campo de la página es secreto por su tipo, su autocompletado o su nombre de adentro, aunque a la vista se llame distinto', () => {
    for (const a of [['type', 'PASSWORD'], ['autocomplete', 'section-a cc-number'], ['autocomplete', 'new-password'], ['autocomplete', 'one-time-code'], ['name', 'cardNumber'], ['id', 'card_number'], ['placeholder', 'CVC']]) expect(esCampoSecreto('Nickname', a), a.join()).toBe(true);
    expect(esCampoSecreto('Password', [])).toBe(true);
    for (const a of [['type', 'text'], ['autocomplete', 'name'], ['name', 'customer'], ['id', 'shipping-postcode'], []]) expect(esCampoSecreto('Customer', a), a.join()).toBe(false);
  });
});
