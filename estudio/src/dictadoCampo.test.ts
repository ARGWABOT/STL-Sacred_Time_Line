import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { armarDictados, avisoDeDictado, claveDeFormulario, dictandoEn, esperarDictadoEn, estadoDelDictado } from './dictadoCampo';
import type { Grabadora } from './grabadora';
import { ponerIdioma } from './textos';

const leer = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

/** Un botón de enviar, sin DOM: lo que tocan esperarDictadoEn y sus pruebas. */
function boton(title = '', disabled = false) {
  const attrs = new Map<string, string>();
  const clases = new Set<string>();
  const b = {
    disabled, title, dataset: {} as Record<string, string | undefined>,
    classList: { add: (c: string) => clases.add(c), remove: (c: string) => clases.delete(c), has: (c: string) => clases.has(c) },
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    removeAttribute: (k: string) => {
      attrs.delete(k);
      if (k === 'title') b.title = '';
    },
    attrs,
  };
  return b;
}

/** Un formulario sin DOM: su clave, sus botones de enviar, su área de texto y la caja de la grabadora que lleva dentro. */
function formulario(o: { id?: string; candidato?: string; botones?: ReturnType<typeof boton>[]; area?: { value: string; dispatchEvent: (e: Event) => boolean }; caja?: object }): HTMLFormElement {
  return {
    id: o.id ?? '',
    dataset: o.candidato !== undefined ? { metaCandidato: o.candidato } : {},
    querySelector: (s: string) => (s.startsWith('textarea') ? o.area ?? null : null),
    querySelectorAll: (s: string) => (s === 'button[type="submit"]' ? o.botones ?? [] : []),
    contains: (n: object) => n === o.caja,
  } as unknown as HTMLFormElement;
}

afterEach(() => {
  estadoDelDictado.vivas.clear();
  estadoDelDictado.enCurso.clear();
  estadoDelDictado.sinCampo.clear();
  ponerIdioma('es');
});

describe('nada se envía a medio dictar (nmx59d8ogtit)', () => {
  it('el mismo formulario se reconoce después de repintarse: la meta escrita, cada candidata y el diálogo por su título', () => {
    expect(claveDeFormulario(formulario({ id: 'form-objetivo' }))).toBe('#form-objetivo');
    expect(claveDeFormulario(formulario({ candidato: 'c2' }))).toBe('meta:c2');
    expect(claveDeFormulario({ querySelector: () => ({ textContent: ' Edit the goal ' }) as unknown as Element })).toBe('dialogo:Edit the goal');
    expect(claveDeFormulario(null)).toBe('');
  });

  it('mientras un campo graba, «Confirm the goal and draw the route» espera con su razón; al transcribir, otra razón; y vuelve como estaba', () => {
    ponerIdioma('en');
    const caja = {};
    const confirmar = boton('Fixes this goal');
    const form = formulario({ candidato: 'c1', botones: [confirmar], caja });
    const g = { grabandoAhora: true } as unknown as Grabadora;
    estadoDelDictado.vivas.set(g, caja as HTMLElement);
    expect(dictandoEn(form)).toBe(true);
    esperarDictadoEn(form as unknown as HTMLFormElement);
    expect(confirmar.disabled).toBe(true);
    expect(confirmar.classList.has('esperando')).toBe(true);
    expect(confirmar.attrs.get('aria-busy')).toBe('true');
    expect(confirmar.title).toContain('Stop the recording');
    // Se detuvo: ahora se transcribe (con la clave del formulario, aunque la grabadora ya se soltó)
    estadoDelDictado.vivas.clear();
    estadoDelDictado.enCurso.set(1, 'meta:c1');
    esperarDictadoEn(form as unknown as HTMLFormElement);
    expect(confirmar.disabled).toBe(true);
    expect(confirmar.title).toContain('being transcribed');
    estadoDelDictado.enCurso.clear();
    esperarDictadoEn(form as unknown as HTMLFormElement);
    expect(confirmar.disabled).toBe(false);
    expect(confirmar.classList.has('esperando')).toBe(false);
    expect(confirmar.attrs.has('aria-busy')).toBe(false);
    expect(confirmar.title).toBe('Fixes this goal');
  });

  it('un botón apagado por otra razón sigue apagado: solo vuelve el que puso a esperar el dictado', () => {
    const otro = boton('', true);
    esperarDictadoEn(formulario({ id: 'form-objetivo', botones: [otro] }) as unknown as HTMLFormElement);
    expect(otro.disabled).toBe(true);
  });

  it('repintado a mitad de la transcripción, el formulario nuevo también espera (la otra candidata no)', () => {
    estadoDelDictado.enCurso.set(7, 'meta:c1');
    const repintado = boton();
    esperarDictadoEn(formulario({ candidato: 'c1', botones: [repintado] }) as unknown as HTMLFormElement);
    expect(repintado.disabled).toBe(true);
    expect(avisoDeDictado(formulario({ candidato: 'c1' }))).not.toBe('');
    expect(avisoDeDictado(formulario({ candidato: 'c2' }))).toBe('');
    expect(avisoDeDictado(formulario({ id: 'form-objetivo' }))).toBe('');
  });

  it('lo transcrito que llegó sin su campo a la vista va al mismo campo cuando ese formulario se pinta otra vez, y avisa con «input» (el borrador de la meta)', () => {
    const eventos: string[] = [];
    const area = { value: 'Lo escrito', dispatchEvent: (e: Event) => (eventos.push(e.type), true) };
    estadoDelDictado.sinCampo.set('#form-objetivo\ntexto', 'Lo que dicté');
    const form = formulario({ id: 'form-objetivo', area, botones: [] });
    const raiz = { querySelectorAll: (s: string) => (s === 'form' ? [form] : []) } as unknown as ParentNode;
    armarDictados(raiz, async () => null)();
    expect(area.value).toContain('Lo escrito');
    expect(area.value).toContain('Lo que dicté');
    expect(eventos).toEqual(['input']);
    expect(estadoDelDictado.sinCampo.size).toBe(0);
  });

  it('al terminar de transcribir, lo dicho nunca se descarta por un repintado: va al campo repintado o espera a su formulario', () => {
    const fuente = leer('./dictadoCampo.ts');
    const alDetener = fuente.slice(fuente.indexOf('g.alDetener'), fuente.indexOf("raiz.querySelectorAll<HTMLElement>('[data-dictar]')"));
    // Antes, `if (!caja.isConnected || suelto) return;` iba antes de poner el texto y lo tiraba
    expect(alDetener.indexOf('ponerEnCampo(area, texto)')).toBeGreaterThan(-1);
    expect(alDetener.indexOf('sinCampo.set(')).toBeGreaterThan(-1);
    expect(alDetener.indexOf('ponerEnCampo(area, texto)')).toBeLessThan(alDetener.indexOf('if (!caja.isConnected || suelto) return;'));
    expect(alDetener).toContain('formularioCon(document, clave)');
  });

  it('el envío de la vista (las metas, la nota, el proyecto) y el del diálogo («Editar la meta») se rechazan antes de hacer nada mientras se dicta', () => {
    const app = leer('./app.ts');
    const envio = app.slice(app.indexOf("$('vista').addEventListener('submit'"));
    expect(envio.indexOf('const espera = avisoDeDictado(form);')).toBeGreaterThan(-1);
    expect(envio.indexOf('if (espera) return void avisar(espera);')).toBeLessThan(envio.indexOf("form.id === 'form-nota'"));
    expect(envio.indexOf('if (espera) return void avisar(espera);')).toBeLessThan(envio.indexOf("form.id === 'form-objetivo' || form.dataset.metaCandidato !== undefined"));
    const dialogo = leer('./dialogoNota.ts');
    const enviar = dialogo.slice(dialogo.indexOf("form.addEventListener('submit'"));
    expect(enviar.indexOf('const espera = avisoDeDictado(form);')).toBeGreaterThan(-1);
    expect(enviar.indexOf('if (espera) return void avisar(espera);')).toBeLessThan(enviar.indexOf('if (enviando) return;'));
  });

  it('las notas, el Buzón y las entregas con su grabación la llevan entera: el envío cierra la grabación y espera su audio antes de guardar', () => {
    const dialogo = leer('./dialogoNota.ts');
    const enviar = dialogo.slice(dialogo.indexOf("form.addEventListener('submit'"));
    expect(enviar.indexOf('await grabadora.datos()')).toBeGreaterThan(-1);
    expect(enviar.indexOf('await grabadora.datos()')).toBeLessThan(enviar.indexOf('o.guardar!('));
    expect(enviar.indexOf('await grabadora.datos()')).toBeLessThan(enviar.indexOf('return terminar(resultado)'));
  });

  it('la grabadora avisa cada cambio (pedir el micrófono, grabar, detenerse) y dice si graba en este momento', () => {
    const g = leer('./grabadora.ts');
    expect(g).toContain('alCambiar?: () => void;');
    expect(g).toContain("return this.pidiendo || this.grabador?.state === 'recording';");
    expect(g).toMatch(/queueMicrotask\(\(\) => this\.alCambiar\?\.\(\)\);\s*this\.pidiendo = true;/);
    const armar = leer('./dictadoCampo.ts');
    expect(armar).toContain('g.alCambiar = () => esperarDictadoEn(form);');
  });

  it('el aviso existe en los dos idiomas', () => {
    ponerIdioma('es');
    expect(avisoDeDictado(formulario({}))).toBe('');
    estadoDelDictado.enCurso.set(2, 'formulario');
    expect(avisoDeDictado(formulario({}))).toContain('transcribiendo');
    ponerIdioma('en');
    expect(avisoDeDictado(formulario({}))).toContain('transcribed');
  });
});
