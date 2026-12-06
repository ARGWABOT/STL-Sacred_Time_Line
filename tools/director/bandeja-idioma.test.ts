// El idioma de cada proyecto en la bandeja (nota nmxcf7prftit): la línea «Team» y su regla dicen el idioma del proyecto que
// se atiende, el suyo o, si no eligió ninguno, el general; también con --proyecto <id> de uno que no es el activo. Corre la
// bandeja de verdad, como proceso aparte, sobre un Estudio temporal (estudioDePrueba.ts).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { guardarIdioma } from '../../src/director/proyectos.ts';
import { armarEstudioDePrueba } from './estudioDePrueba.ts';

const ID = 'prueba-idioma';
const base = mkdtempSync(join(tmpdir(), 'estudio-idioma-'));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

describe('la bandeja escribe en el idioma del proyecto que atiende (nmxcf7prftit)', () => {
  it('el suyo manda sobre el general, y sin el suyo, el general', async () => {
    const e = await armarEstudioDePrueba(base, { id: ID, notas: [] });
    const archivo = join(e.estudio, 'estudio.local.json');
    // El general en español y otro proyecto activo: este, que se atiende con --proyecto, eligió el inglés
    writeFileSync(archivo, JSON.stringify({ ...JSON.parse(readFileSync(archivo, 'utf8')), activo: 'otro' }));
    await guardarIdioma(e.estudio, 'es');
    await guardarIdioma(e.estudio, 'en', ID);
    const enIngles = e.bandeja();
    expect(enIngles.codigo, enIngles.errores).toBe(0);
    expect(enIngles.salida).toContain("write to them in English, this project's language");
    expect(enIngles.salida).toContain('Write every answer, mission, document and message in English, the language chosen for this project in the Studio');
    // Cambia el suyo: la bandeja lo sigue
    await guardarIdioma(e.estudio, 'es', ID);
    expect(e.bandeja().salida).toContain("write to them in Spanish, this project's language");
    // Sin el suyo, el general
    const { idiomas: _sinIdiomas, ...resto } = JSON.parse(readFileSync(archivo, 'utf8'));
    writeFileSync(archivo, JSON.stringify({ ...resto, idioma: 'en' }));
    expect(e.bandeja().salida).toContain("write to them in English, this project's language");
  }, 180_000);
});
