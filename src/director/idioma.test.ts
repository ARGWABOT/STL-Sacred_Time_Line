import { describe, expect, it } from 'vitest';
import { idiomaDelProyecto, idiomasNormales } from './idioma';

describe('el idioma de cada proyecto (nmxcf7prftit)', () => {
  const local = { idioma: 'en' as const, idiomas: { mappa: 'es' as const }, activo: 'stl-studio' };

  it('cada proyecto con el suyo; el que no lo eligió, con el general', () => {
    expect(idiomaDelProyecto(local, 'mappa')).toBe('es');
    expect(idiomaDelProyecto(local, 'stl-studio')).toBe('en');
    expect(idiomaDelProyecto(local, 'app')).toBe('en');
  });

  it('sin decir cuál, el del proyecto activo: al activar otro, la interfaz pasa al suyo, y al volver, al de antes', () => {
    expect(idiomaDelProyecto(local)).toBe('en');
    expect(idiomaDelProyecto({ ...local, activo: 'mappa' })).toBe('es');
    expect(idiomaDelProyecto({ ...local, activo: 'stl-studio' })).toBe('en');
  });

  it('sin nada guardado, undefined: quien lo usa pone el suyo por defecto', () => {
    expect(idiomaDelProyecto({}, 'x')).toBeUndefined();
    expect(idiomaDelProyecto({ activo: null })).toBeUndefined();
    expect(idiomaDelProyecto({ idiomas: { x: 'es' } }, 'y')).toBeUndefined();
    expect(idiomaDelProyecto({ idiomas: { x: 'es' } }, 'x')).toBe('es');
  });

  it('un idioma guardado que no existe no cuenta: queda el general', () => {
    expect(idiomaDelProyecto({ idioma: 'es', idiomas: { x: 'fr' as never } }, 'x')).toBe('es');
    expect(idiomasNormales({ a: 'es', b: 'fr', '': 'en', c: 3 })).toEqual({ a: 'es' });
    expect(idiomasNormales(null)).toEqual({});
    expect(idiomasNormales(['es'])).toEqual({});
  });
});
