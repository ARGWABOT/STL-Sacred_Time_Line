import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { commitsALaVista, textosEnOtroIdioma, type Plan } from './director';
import { mensajeConAviso, mensajeEnForma, problemaDelMensaje, textoDelMensaje } from './mensaje';
import { nombresEnOtroIdioma } from './nombresDeArchivo';
import { skillsPorLeer } from './proyectos';

// Propuesta aceptada pr_message_shown: el mensaje de una revisión siempre llega, o la revisión no cierra
describe('el mensaje del director, en sus dos formas', () => {
  it('se lee igual como { fecha, texto } y como el texto suelto de antes', () => {
    expect(textoDelMensaje({ fecha: '2026-12-01', texto: '- **A:** uno.' })).toBe('- **A:** uno.');
    expect(textoDelMensaje('- **A:** uno.')).toBe('- **A:** uno.');
    for (const nada of [undefined, null, 3, [], {}, { texto: 4 }]) expect(textoDelMensaje(nada)).toBe('');
  });

  it('un texto suelto toma su forma, y lo demás queda como está', () => {
    expect(mensajeEnForma(' Uno. ', '2026-12-01')).toEqual({ fecha: '2026-12-01', texto: 'Uno.' });
    const objeto = { fecha: '2026-11-30', texto: 'Uno.' };
    expect(mensajeEnForma(objeto, '2026-12-01')).toBe(objeto);
    expect(mensajeEnForma(undefined)).toBeUndefined();
  });

  it('dice cuál no se podría mostrar: ninguno, vacío o de otra forma', () => {
    expect(problemaDelMensaje({ fecha: '2026-12-01', texto: 'Uno.' })).toBeNull();
    expect(problemaDelMensaje('Uno.')).toBeNull();
    for (const x of [undefined, null, '', '  ', { fecha: '2026-12-01', texto: ' \n' }, { fecha: '2026-12-01' }, { texto: ['Uno.'] }, ['Uno.'], 3]) expect(problemaDelMensaje(x), JSON.stringify(x)).toBeTruthy();
  });

  it('un aviso se suma sin perder lo que decía, en cualquiera de las dos formas', () => {
    expect(mensajeConAviso({ fecha: '2026-11-30', texto: '- **A:** uno.' }, '- **B:** dos.')).toEqual({ fecha: '2026-11-30', texto: '- **A:** uno.\n- **B:** dos.' });
    expect(mensajeConAviso('- **A:** uno.', '- **B:** dos.', '2026-12-01')).toEqual({ fecha: '2026-12-01', texto: '- **A:** uno.\n- **B:** dos.' });
    expect(mensajeConAviso(undefined, '- **B:** dos.', '2026-12-01')).toEqual({ fecha: '2026-12-01', texto: '- **B:** dos.' });
  });

  it('las comprobaciones del cierre ven el mensaje en las dos formas', () => {
    const plan = (texto: unknown) => ({ mensaje: texto, respuestas: {}, misiones: [], pedidos: [] }) as unknown as Plan;
    for (const forma of [(t: string): unknown => t, (t: string): unknown => ({ fecha: '2026-12-01', texto: t })]) {
      expect(commitsALaVista(plan(forma('Quedó en el commit abc1234.')), null, '')).toEqual(['Quedó en el commit abc1234.']);
      expect(textosEnOtroIdioma(plan(forma('Oprime «Pedir revisión» cuando quieras.')), '', 'en')).toHaveLength(1);
      expect(nombresEnOtroIdioma(plan(forma('Está en `mensaje-archivo.md`.')), null, '', 'en', () => undefined)).not.toEqual([]);
    }
    const skill = { proyecto: 'p', nombre: 'la-ajena', ruta: '.claude/skills/ajena', huella: '0', cuando: '2026-12-01T07:00:00.000Z', quien: 'leonc' };
    for (const m of ['Leí la-ajena.', { fecha: '2026-12-01', texto: 'Leí la-ajena.' }]) expect(skillsPorLeer([skill], 'p', '', m)).toEqual([]);
    expect(skillsPorLeer([skill], 'p', '', { fecha: '2026-12-01', texto: 'Nada.' })).toEqual([skill]);
  });

  it('nadie lee su texto por otro lado: el Studio, la medición, la bandeja y el cierre pasan por aquí', () => {
    for (const f of ['estudio/src/app.ts', 'src/director/corrida.ts', 'src/director/director.ts', 'src/director/nombresDeArchivo.ts', 'tools/director/bandeja.ts']) {
      const codigo = readFileSync(f, 'utf8');
      expect(codigo, f).not.toMatch(/\bmensaje\?\.texto/);
      expect(codigo, f).toContain('textoDelMensaje(');
    }
  });
});
