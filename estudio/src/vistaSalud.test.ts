// «Salud del Studio»: la sección y el aviso fino de arriba, con datos hechos a mano (nmw9of90atit, nmw9p8305tit).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pestanaDeAncla } from './pestanasModelo';
import { en } from './textos/en';
import { es } from './textos/es';
import { ANCLA_SALUD, avisoDeSalud, lineaDeReparacion, pintarFallas, pintarSalud, reparando, type EstadoSalud } from './vistaSalud';

const base = (x: Partial<EstadoSalud> = {}): EstadoSalud => ({
  cuando: '2026-11-09T10:00:00.000Z',
  chequeos: [
    { id: 'plan', estado: 'bien' }, { id: 'marcas', estado: 'arreglado' }, { id: 'revision', estado: 'bien' }, { id: 'candado', estado: 'bien' },
    { id: 'rama', estado: 'bien' }, { id: 'claude', estado: 'bien' }, { id: 'disco', estado: 'bien' },
  ],
  problemas: [],
  arreglos: [],
  ...x,
});

describe('«Diagnosticar y reparar» y las fallas por causa en «Salud del Studio» (pd_salud_c, pd_salud_d)', () => {
  it('el botón está, activo sin reparación en marcha y apagado mientras trabaja, con su línea de lo que hace', () => {
    const libre = pintarSalud(base({ reparacion: { estado: 'ninguna', uso: 40 } }));
    expect(libre).toMatch(/<button type="button" class="boton" data-reparar>/);
    expect(libre).not.toContain('data-reparar-estado');
    expect(libre).not.toContain('data-reparar-limite');
    const trabaja = pintarSalud(base({ reparacion: { estado: 'trabaja', minutos: 3, ultimo: 'Lee <salud.ts>', uso: 92 } }));
    expect(trabaja).toMatch(/data-reparar disabled>/);
    expect(trabaja).toContain('data-reparar-estado');
    expect(trabaja).toContain('Lee &lt;salud.ts&gt;');
    expect(trabaja).toContain('data-reparar-limite');
    expect(reparando({ estado: 'espera' })).toBe(true);
    expect(reparando({ estado: 'guardada' })).toBe(false);
    expect(lineaDeReparacion({ estado: 'ninguna' })).toBe('');
    const hecha = pintarSalud(base({ reparacion: { estado: 'deshecha', informe: 'Caso: x', cuando: '2026-11-09T10:00:00.000Z' } }));
    expect(hecha).toContain('<details>');
    expect(hecha).toContain('Caso: x');
  });

  it('una línea por causa, con su cuenta, y la última se abre con su traza', () => {
    const html = pintarSalud(base({ fallas: [
      { causa: 'codigo', n: 3, ultima: { cuando: '2026-11-08T10:00:00.000Z', mensaje: 'TypeError', traza: 'at <a>', tipo: 'carga' } },
      { causa: 'cuenta', n: 1, ultima: { cuando: '2026-11-01T10:00:00.000Z', mensaje: 'limit', traza: '', tipo: 'revision' } },
    ] }));
    expect(html.match(/data-causa=/g)).toHaveLength(2);
    expect(html).toContain('at &lt;a&gt;');
    expect(pintarFallas([])).toContain('<h4>');
    expect(pintarFallas(undefined)).toBe('');
  });

  it('con dos fallas seguidas de la misma causa, el aviso de arriba ofrece «Diagnosticar y reparar»', () => {
    expect(avisoDeSalud(base({ dosSeguidas: 'codigo' }))).toContain('data-dos-fallas');
    expect(avisoDeSalud(base({ dosSeguidas: 'codigo' }))).toContain('data-reparar');
    expect(avisoDeSalud(base({ dosSeguidas: null }))).toBe('');
    // Una reparación pedida desde «Salud del Studio», sin dos fallas seguidas, no saca aviso arriba
    expect(avisoDeSalud(base({ dosSeguidas: null, reparacion: { estado: 'trabaja', minutos: 2 } }))).toBe('');
  });

  it('tras el clic en «Diagnosticar y reparar» del aviso, el aviso se queda con la línea de «Salud del Studio» y un botón que la abre (pd_aviso_reparar, nmwxyu8w3tit)', () => {
    // Recién oprimido, antes de que el servidor la cuente: dice que se pidió, sin el botón de reparar otra vez
    const pedida = avisoDeSalud(base({ dosSeguidas: 'codigo', reparacion: { estado: 'ninguna' } }), { desdeAviso: true });
    expect(pedida).toContain('data-reparar-aviso');
    expect(pedida).toContain(es['salud.reparar.pedida']);
    expect(pedida).toContain('data-ver-salud');
    expect(pedida).toContain('Abrir Salud del Studio');
    expect(pedida).not.toMatch(/data-reparar[ >]/);
    // Trabajando: la misma línea que muestra «Salud del Studio»
    const trabaja = { estado: 'trabaja' as const, minutos: 4, ultimo: 'Lee <app.ts>' };
    const aviso = avisoDeSalud(base({ dosSeguidas: 'codigo', reparacion: trabaja }), { desdeAviso: true });
    expect(aviso).toContain(lineaDeReparacion(trabaja).replace('<', '&lt;').replace('>', '&gt;'));
    expect(aviso).toContain('data-ver-salud');
    expect(pintarSalud(base({ reparacion: trabaja }))).toContain(lineaDeReparacion(trabaja).replace('<', '&lt;').replace('>', '&gt;'));
    // Aun sin la marca de esta página (se recargó), mientras repara por las dos fallas, sigue ahí
    expect(avisoDeSalud(base({ dosSeguidas: 'codigo', reparacion: trabaja }))).toContain('data-reparar-aviso');
    // Terminada, la pedida desde el aviso deja su resultado, con el botón a «Salud del Studio»
    const hecha = avisoDeSalud(base({ dosSeguidas: 'codigo', reparacion: { estado: 'guardada' } }), { desdeAviso: true });
    expect(hecha).toContain(lineaDeReparacion({ estado: 'guardada' }));
    expect(hecha).toContain('data-ver-salud');
  });

  it('app.ts marca el clic del aviso y se lo pasa al aviso en cada repintado; «Abrir Salud del Studio» lleva a su ancla', () => {
    const app = readFileSync(join(__dirname, 'app.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain('avisoDeSalud(saludDelStudio, { desdeAviso: reparoDesdeAviso })');
    expect(app).toContain("if (b.closest('[data-dos-fallas]')) {\n    reparoDesdeAviso = true;\n    pintar();\n  }");
    expect(app).toContain("void ir({ vista: 'modelo', ancla: ANCLA_SALUD, etiqueta: tx('salud.titulo') });");
    expect(en['salud.reparar.abrirSalud']).toBe(`Open ${en['salud.titulo']}`);
    expect(es['salud.reparar.abrirSalud']).toBe(`Abrir ${es['salud.titulo']}`);
  });
});

describe('la sección «Salud del Studio»', () => {
  it('lleva el ancla m-salud, en la pestaña de lo que gasta, y una línea por chequeo', () => {
    expect(ANCLA_SALUD).toBe('m-salud');
    expect(pestanaDeAncla(ANCLA_SALUD)).toBe('gasto');
    const html = pintarSalud(base());
    expect(html).toContain('data-ancla="m-salud"');
    expect(html.match(/<li class="salud-/g)).toHaveLength(7);
  });

  it('sin respuesta del servidor no pinta nada', () => {
    expect(pintarSalud(null)).toBe('');
  });

  it('una línea por arreglo de los últimos 7 días, con lo que arregló', () => {
    const html = pintarSalud(base({ arreglos: [
      { cuando: '2026-11-08T09:00:00.000Z', tipo: 'candado' },
      { cuando: '2026-11-05T09:00:00.000Z', tipo: 'marcas', dato: 'm_uno' },
      { cuando: '2026-11-04T09:00:00.000Z', tipo: 'revision', dato: 'stl' },
    ] }));
    expect(html.match(/data-arreglo=/g)).toHaveLength(3);
    expect(html).toContain('m_uno');
    expect(html).not.toContain('no hizo falta arreglar nada');
  });

  it('sin arreglos dice que no hizo falta arreglar nada', () => {
    const html = pintarSalud(base());
    expect(html).not.toContain('data-arreglo=');
    expect(html).toContain('no hizo falta arreglar nada');
  });

  it('un problema muestra su detalle, escapado, y la orden de claude en un code', () => {
    const html = pintarSalud(base({ problemas: [
      { id: 'plan', dato: 'línea 3: <mal>' },
      { id: 'claude', dato: 'sesion', orden: 'claude login' },
      { id: 'disco', dato: '1.4' },
    ] }));
    expect(html).toContain('línea 3: &lt;mal&gt;');
    expect(html).toContain('<code>claude login</code>');
    expect(html).toContain('no tiene la sesión iniciada');
    expect(html).toContain('1.4 GB');
  });
});

describe('el aviso de arriba de cada sección', () => {
  it('sin problemas, o sin saber, no hay aviso', () => {
    expect(avisoDeSalud(null)).toBe('');
    expect(avisoDeSalud(base())).toBe('');
  });

  it('lo arreglado no avisa', () => {
    expect(avisoDeSalud(base({ arreglos: [{ cuando: '2026-11-08T09:00:00.000Z', tipo: 'candado' }] }))).toBe('');
  });

  it('con un problema, lo nombra y es un enlace a Salud del Studio', () => {
    const html = avisoDeSalud(base({ problemas: [{ id: 'rama', dato: 'a.md' }, { id: 'disco', dato: '1.4' }] }));
    expect(html).toContain('data-ver-salud');
    expect(html).toContain('conflictos en la rama stl');
    expect(html).toContain('poco espacio en disco');
  });
});
