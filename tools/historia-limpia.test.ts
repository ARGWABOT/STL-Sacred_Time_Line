// tools/historia-limpia.ts de verdad, como proceso aparte, sobre un Studio temporal con su git y un repositorio de prueba
// en el lugar de GitHub (STL_HISTORIA_URL, sin gh): nunca toca el Studio real ni sube a ninguna parte. Lo que se comprueba
// es lo que importa a quien la corre: sin --rehacer no cambia nada; con él, lo publicado queda en un solo commit con el
// código de hoy, firmado y con la fecha del último, sin rastro de lo que había en la historia, y la historia de antes queda
// en su rama de respaldo; y se niega sin tocar nada cuando no debe.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ARGUMENTOS_DE_COMMITS, FIRMA, RESPALDO_DE_HISTORIA } from './firma.ts';

// Git sin la configuración de esta persona ni la del sistema, y sin lo que git deja a quien corre dentro de un hook suyo
// (como en cambiar-correo.test.ts): solo cambia el entorno de este archivo de pruebas, y se restaura al final
const base = mkdtempSync(join(tmpdir(), 'estudio-historia-'));
const configVacia = join(base, 'gitconfig-vacia');
writeFileSync(configVacia, '');
const AISLAR: Record<string, string> = { GIT_CONFIG_GLOBAL: configVacia, GIT_CONFIG_NOSYSTEM: '1', GIT_CEILING_DIRECTORIES: base };
const QUITAR = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_NAMESPACE', 'GIT_PREFIX', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_AUTHOR_DATE',
  'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL', 'GIT_COMMITTER_DATE'];
const entornoAntes = Object.fromEntries([...Object.keys(AISLAR), ...QUITAR].map((k) => [k, process.env[k]]));
Object.assign(process.env, AISLAR);
for (const k of QUITAR) delete process.env[k];
afterAll(() => {
  for (const [k, v] of Object.entries(entornoAntes)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(base, { recursive: true, force: true, maxRetries: 3 });
});

const HERRAMIENTA = join(import.meta.dirname, 'historia-limpia.ts');
const IDENTIDAD = { GIT_AUTHOR_NAME: 'Ana', GIT_AUTHOR_EMAIL: 'ana@trabajo.co', GIT_COMMITTER_NAME: 'Ana', GIT_COMMITTER_EMAIL: 'ana@trabajo.co' };
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...IDENTIDAD }, windowsHide: true }).trim();

/** Un Studio con tres commits publicados en su «GitHub» de prueba; el segundo traía un dato que el tercero quitó. */
function armar() {
  const dir = mkdtempSync(join(base, 'h-'));
  const remoto = join(dir, 'remoto.git');
  const estudio = join(dir, 'estudio');
  git(dir, 'init', '-q', '--bare', '-b', 'main', remoto);
  git(dir, 'init', '-q', '-b', 'main', estudio);
  writeFileSync(join(estudio, 'a.txt'), 'uno\n');
  git(estudio, 'add', 'a.txt');
  git(estudio, 'commit', '-q', '-m', 'primero');
  writeFileSync(join(estudio, 'prueba.txt'), 'correo: ana@trabajo.co\n');
  git(estudio, 'add', 'prueba.txt');
  git(estudio, 'commit', '-q', '-m', 'segundo, con el dato');
  writeFileSync(join(estudio, 'prueba.txt'), 'correo: alguien@ejemplo.org\n');
  git(estudio, 'add', 'prueba.txt');
  git(estudio, 'commit', '-q', '-m', 'tercero, sin el dato');
  git(estudio, 'push', '-q', remoto, 'main:main');
  // La lista de los datos que se quitan, fuera de git
  mkdirSync(join(estudio, '.estudio'));
  writeFileSync(join(estudio, '.git', 'info', 'exclude'), '.estudio/\n');
  writeFileSync(join(estudio, '.estudio', 'datos-retirados.txt'), 'ana@trabajo.co\r\n\r\n');
  return { estudio, remoto };
}

/**
 * Un gh de mentira: sus versiones están en un JSON, y borrar una le quita también su etiqueta al remoto de prueba. Cada orden
 * que cambia algo queda anotada. `falla`: la versión que GitHub no deja borrar.
 */
function conGh(e: { estudio: string; remoto: string }, versiones: { tag_name: string; published_at: string | null; draft: boolean; assets: { download_count: number }[] }[], falla = '') {
  const dir = join(e.estudio, '..');
  const estado = join(dir, 'versiones.json');
  const ordenes = join(dir, 'ordenes.txt');
  const gh = join(dir, 'gh.mjs');
  writeFileSync(estado, JSON.stringify(versiones));
  writeFileSync(ordenes, '');
  for (const v of versiones) git(e.estudio, 'push', '-q', e.remoto, `main~1:refs/tags/${v.tag_name}`);
  writeFileSync(gh, `
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
const a = process.argv.slice(2);
const leer = () => JSON.parse(readFileSync(${JSON.stringify(estado)}, 'utf8'));
const sinEtiqueta = (t) => execFileSync('git', ['update-ref', '-d', 'refs/tags/' + t], { cwd: ${JSON.stringify(e.remoto)} });
if (a[0] === 'api' && a[1] !== '-X') process.stdout.write(JSON.stringify(leer()));
else {
  appendFileSync(${JSON.stringify(ordenes)}, a.join(' ') + '\\n');
  const t = a[0] === 'release' ? a[2] : a[3].split('/').pop();
  if (t === ${JSON.stringify(falla)}) { console.error('HTTP 403'); process.exit(1); }
  if (a[0] === 'release') writeFileSync(${JSON.stringify(estado)}, JSON.stringify(leer().filter((v) => v.tag_name !== t)));
  sinEtiqueta(t);
}
`);
  return { gh, ordenes: () => readFileSync(ordenes, 'utf8').split('\n').filter(Boolean) };
}

function correr(e: { estudio: string; remoto: string }, ...args: string[]) {
  return correrCon(e, {}, ...args);
}

function correrCon(e: { estudio: string; remoto: string }, entorno: Record<string, string>, ...args: string[]) {
  const r = spawnSync(process.execPath, [HERRAMIENTA, ...args], { cwd: e.estudio, env: { ...process.env, STL_RAIZ: e.estudio, STL_HISTORIA_URL: e.remoto, ...entorno }, encoding: 'utf8', timeout: 60_000, windowsHide: true });
  expect(r.error, 'la herramienta no pudo correr').toBeUndefined();
  return { codigo: r.status, todo: `${r.stdout}\n${r.stderr}` };
}

/** Todo lo que se podría perder: las ramas y las etiquetas de los dos lados. */
const refs = (e: { estudio: string; remoto: string }) => [git(e.estudio, 'for-each-ref'), git(e.remoto, 'for-each-ref')].join('\n---\n');
const version = (tag_name: string, published_at: string | null = '2026-11-22T10:00:00Z', draft = false) => ({ tag_name, published_at, draft, assets: [{ download_count: 2 }] });

describe('la historia limpia: lo publicado, en un solo commit', () => {
  it('sin --rehacer dice lo que se pierde y no cambia nada; con él, deja un solo commit y la historia de antes en su respaldo', { timeout: 120_000 }, () => {
    const e = armar();
    const antes = git(e.estudio, 'rev-parse', 'main');
    const arbol = git(e.estudio, 'rev-parse', 'main^{tree}');
    const fecha = git(e.estudio, 'log', '-1', '--format=%cI', 'main');
    // Los restos de antes: un respaldo de una subida y la copia de filter-branch, que no guardan nada que no esté en main,
    // y dos de la firma: una con un commit propio, que no está en main, y otra sin nada propio, que también se queda
    git(e.estudio, 'branch', 'respaldo/antes-de-subir-20261020-101010', 'main~1');
    git(e.estudio, 'branch', 'respaldo/antes-de-firmar-20261128-222457', 'main~1');
    git(e.estudio, 'update-ref', 'refs/original/refs/heads/main', 'main');
    git(e.estudio, 'checkout', '-q', '-b', 'respaldo/firma-otra', 'main~2');
    writeFileSync(join(e.estudio, 'propio.txt'), 'solo aquí\n');
    git(e.estudio, 'add', 'propio.txt');
    git(e.estudio, 'commit', '-q', '-m', 'algo propio');
    git(e.estudio, 'checkout', '-q', 'main');

    const vista = correr(e);
    expect(vista.codigo, vista.todo).toBe(0);
    expect(vista.todo).toContain('los 3 commits publicados de main');
    expect(vista.todo).toContain('Se borran, porque todo lo que guardan ya está en esa historia: respaldo/antes-de-subir-20261020-101010, la copia de filter-branch de main');
    expect(vista.todo).toContain('Se quedan siempre, los respaldos de la firma: respaldo/antes-de-firmar-20261128-222457, respaldo/firma-otra');
    expect(vista.todo).toContain('ninguno de los 1 de la lista está en el Studio de hoy');
    expect(vista.todo).toContain('No cambié nada');
    expect(git(e.estudio, 'rev-parse', 'main')).toBe(antes);
    expect(git(e.remoto, 'rev-parse', 'main')).toBe(antes);
    expect(git(e.estudio, 'branch', '--list', `${RESPALDO_DE_HISTORIA}*`)).toBe('');
    expect(git(e.estudio, 'for-each-ref', '--format=%(refname)', 'refs/heads/respaldo/', 'refs/original/').split('\n')).toHaveLength(4);

    const hecho = correr(e, '--rehacer');
    expect(hecho.codigo, hecho.todo).toBe(0);
    const ahora = git(e.estudio, 'rev-parse', 'main');
    // Lo publicado es lo de aquí: un solo commit, con el mismo código, firmado y con la fecha del último
    expect(git(e.remoto, 'rev-parse', 'main')).toBe(ahora);
    expect(git(e.remoto, 'rev-list', '--count', 'main')).toBe('1');
    expect(git(e.estudio, 'rev-parse', 'main^{tree}')).toBe(arbol);
    expect(git(e.estudio, 'log', '-1', '--format=%an <%ae> | %cn <%ce>', 'main')).toBe(`${FIRMA.nombre} <${FIRMA.correo}> | ${FIRMA.nombre} <${FIRMA.correo}>`);
    expect(git(e.estudio, 'log', '-1', '--format=%cI', 'main')).toBe(fecha);
    expect(git(e.estudio, 'log', '-1', '--format=%s', 'main')).toContain('en un solo commit');
    // Sin rastro del dato ni de quien firmaba antes en lo publicado
    expect(git(e.remoto, 'log', '-G', 'ana@trabajo', '--format=%h', 'main')).toBe('');
    expect(git(e.remoto, 'log', '--format=%ae %ce', 'main')).not.toContain('ana@trabajo.co');
    // La historia de antes, entera, en su rama de respaldo; la carpeta, sin cambios
    const respaldo = git(e.estudio, 'branch', '--list', '--format=%(refname:short)', `${RESPALDO_DE_HISTORIA}*`);
    expect(respaldo).toMatch(new RegExp(`^${RESPALDO_DE_HISTORIA}\\d{8}-\\d{6}$`));
    expect(git(e.estudio, 'rev-parse', respaldo)).toBe(antes);
    expect(git(e.estudio, 'status', '--porcelain')).toBe('');
    // Lo que sobraba salió; los respaldos de la firma, no
    expect(git(e.estudio, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/respaldo/', 'refs/original/').split('\n').sort()).toEqual([respaldo, 'respaldo/antes-de-firmar-20261128-222457', 'respaldo/firma-otra'].sort());
    expect(hecho.todo).toContain('borré los 2 respaldos viejos');
    // La búsqueda del director (tools/director/buscar.ts) sigue leyendo lo hecho: el commit único y los de antes
    const leidos = git(e.estudio, ...ARGUMENTOS_DE_COMMITS);
    for (const asunto of ['en un solo commit', 'primero', 'segundo, con el dato', 'tercero, sin el dato']) expect(leidos).toContain(asunto);
    // Y sin historia de antes, lee solo la rama de ahora (no se queda sin nada)
    expect(git(e.remoto, ...ARGUMENTOS_DE_COMMITS).split('\n')).toHaveLength(1);
    // Y el texto para que GitHub borre lo que guarda en caché
    expect(hecho.todo).toContain('support.github.com');
    expect(hecho.todo).toContain('Old history: 3 commits');

    // Otra vez: ya es un solo commit, no hay nada que rehacer
    const otra = correr(e, '--rehacer');
    expect(otra.codigo, otra.todo).toBe(0);
    expect(otra.todo).toContain('ya es un solo commit');
    expect(git(e.estudio, 'rev-parse', 'main')).toBe(ahora);
  });

  it('se niega sin tocar nada con cambios sin guardar, o si lo publicado trae commits que aquí no están', { timeout: 120_000 }, () => {
    const e = armar();
    const antes = git(e.estudio, 'rev-parse', 'main');
    writeFileSync(join(e.estudio, 'a.txt'), 'cambiado sin commit\n');
    const sucio = correr(e, '--rehacer');
    expect(sucio.codigo).toBe(1);
    expect(sucio.todo).toContain('cambios sin guardar');
    expect(sucio.todo).toContain('No cambié nada');
    git(e.estudio, 'checkout', '-q', '--', 'a.txt');

    // Alguien subió otra cosa desde otro clon
    const otro = join(e.estudio, '..', 'otro');
    git(join(e.estudio, '..'), 'clone', '-q', e.remoto, otro);
    writeFileSync(join(otro, 'b.txt'), 'de otro lado\n');
    git(otro, 'add', 'b.txt');
    git(otro, 'commit', '-q', '-m', 'de otro lado');
    git(otro, 'push', '-q', 'origin', 'main');
    const ajeno = git(otro, 'rev-parse', 'main');
    const encima = correr(e, '--rehacer');
    expect(encima.codigo).toBe(1);
    expect(encima.todo).toContain('tiene commits que aquí no están');
    expect(git(e.estudio, 'rev-parse', 'main')).toBe(antes);
    expect(git(e.remoto, 'rev-parse', 'main')).toBe(ajeno);
    expect(git(e.estudio, 'branch', '--list', `${RESPALDO_DE_HISTORIA}*`)).toBe('');
  });

  it('con un dato todavía en el árbol, o sin la lista de los datos, no rehace la historia ni borra las versiones', { timeout: 120_000 }, () => {
    const e = armar();
    const lista = join(e.estudio, '.estudio', 'datos-retirados.txt');
    const falso = conGh(e, [version('v0.1.0')]);
    const probar = (porque: string) => {
      const antes = refs(e);
      for (const args of [['--rehacer'], ['--versiones', '--borrar']]) {
        const r = correrCon(e, { STL_HISTORIA_GH: falso.gh }, ...args);
        expect(r.codigo, r.todo).toBe(1);
        expect(r.todo).toContain(porque);
        expect(r.todo).toContain('No cambié nada');
        expect(refs(e)).toBe(antes);
      }
      expect(falso.ordenes()).toEqual([]);
    };
    // Dentro de un archivo, con otras mayúsculas
    writeFileSync(lista, 'ALGUIEN@ejemplo.org\n');
    probar('todavía trae alguno de los datos, en prueba.txt');
    // En el nombre de un archivo
    writeFileSync(lista, 'prueba.TXT\n');
    probar('todavía trae alguno de los datos, en prueba.txt');
    // Tan corto que aparecería en cualquier parte, o una lista vacía o que no está
    writeFileSync(lista, 'ana@trabajo.co\nab\n');
    probar('menos de cuatro letras');
    writeFileSync(lista, '\n');
    probar('falta la lista de los datos');
    rmSync(lista);
    probar('falta la lista de los datos');
    // Y sin cambiar nada, lo dice
    expect(correr(e).todo).toContain('Los datos que se quitan: falta la lista');
    // La lista dentro de git se publicaría con ellos
    writeFileSync(lista, 'ana@trabajo.co\n');
    git(e.estudio, 'add', '-f', '.estudio/datos-retirados.txt');
    git(e.estudio, 'commit', '-q', '-m', 'la lista, por error');
    probar('está en git');
  });

  it('las versiones: sin --borrar solo las lista; con él salen con sus etiquetas, y solo entonces se puede rehacer', { timeout: 120_000 }, () => {
    const e = armar();
    const falso = conGh(e, [version('v0.1.7'), version('v0.1.0')]);
    const con = (...args: string[]) => correrCon(e, { STL_HISTORIA_GH: falso.gh }, ...args);
    // Una etiqueta que ya no tiene versión
    git(e.estudio, 'push', '-q', e.remoto, 'main~2:refs/tags/v0.1.3');
    const antes = refs(e);

    const vista = con('--versiones');
    expect(vista.codigo, vista.todo).toBe(0);
    expect(vista.todo).toMatch(/v0\.1\.0: la versión[^\n]*descargas: 2[^]*v0\.1\.7: la versión[^]*v0\.1\.3: solo la etiqueta/);
    expect(vista.todo).toContain('Descargas en total: 4');
    expect(vista.todo).toContain('No cambié nada');
    expect(refs(e)).toBe(antes);
    expect(falso.ordenes()).toEqual([]);

    // Con las etiquetas en GitHub, la historia de antes seguiría ahí: no se rehace
    const pronto = con('--rehacer');
    expect(pronto.codigo).toBe(1);
    expect(pronto.todo).toContain('GitHub aún tiene etiquetas que la conservan (v0.1.0, v0.1.3, v0.1.7)');
    expect(refs(e)).toBe(antes);

    const hecho = con('--versiones', '--borrar');
    expect(hecho.codigo, hecho.todo).toBe(0);
    expect(falso.ordenes()).toEqual([
      'release delete v0.1.0 --repo ARGWABOT/STL-Sacred_Time_Line --cleanup-tag --yes',
      'release delete v0.1.7 --repo ARGWABOT/STL-Sacred_Time_Line --cleanup-tag --yes',
      'api -X DELETE repos/ARGWABOT/STL-Sacred_Time_Line/git/refs/tags/v0.1.3',
    ]);
    expect(git(e.remoto, 'for-each-ref', 'refs/tags/')).toBe('');
    expect(hecho.todo).toContain('Listo: GitHub no tiene versiones publicadas ni etiquetas');
    expect(con('--versiones', '--borrar').todo).toContain('no hay nada que borrar');
    const despues = con('--rehacer');
    expect(despues.codigo, despues.todo).toBe(0);
    expect(git(e.remoto, 'rev-list', '--all', '--count')).toBe('1');
  });

  it('se niega ante una versión o una etiqueta fuera de lo aceptado, un borrador o una publicada después; y si GitHub no deja borrar una, dice cuáles quedan', { timeout: 120_000 }, () => {
    for (const [versiones, porque] of [
      [[version('v0.1.0'), version('v0.1.8')], 'la versión v0.1.8 no está en la lista'],
      [[version('v0.1.0', null, true)], 'la versión v0.1.0 es un borrador'],
      // La 0.1.7 que se publica de nuevo después del retiro
      [[version('v0.1.7', '2026-11-30T09:00:00Z')], 'la versión v0.1.7 se publicó después'],
    ] as const) {
      const e = armar();
      const falso = conGh(e, [...versiones]);
      const antes = refs(e);
      for (const args of [['--versiones'], ['--versiones', '--borrar']]) {
        const r = correrCon(e, { STL_HISTORIA_GH: falso.gh }, ...args);
        expect(r.codigo).toBe(1);
        expect(r.todo).toContain(porque);
        expect(r.todo).toContain('No cambié nada');
      }
      expect(refs(e)).toBe(antes);
      expect(falso.ordenes()).toEqual([]);
    }
    const e = armar();
    git(e.estudio, 'push', '-q', e.remoto, 'main:refs/tags/otra');
    const falso = conGh(e, [version('v0.1.0')]);
    expect(correrCon(e, { STL_HISTORIA_GH: falso.gh }, '--versiones', '--borrar').todo).toContain('la etiqueta otra no está en la lista');
    expect(falso.ordenes()).toEqual([]);

    const f = armar();
    const conFalla = conGh(f, [version('v0.1.0'), version('v0.1.1'), version('v0.1.2')], 'v0.1.1');
    const r = correrCon(f, { STL_HISTORIA_GH: conFalla.gh }, '--versiones', '--borrar');
    expect(r.codigo).toBe(1);
    expect(r.todo).toContain('ME DETUVE en v0.1.1: GitHub no la borró (HTTP 403). Ya borradas: v0.1.0.');
    expect(git(f.remoto, 'tag').split('\n')).toEqual(['v0.1.1', 'v0.1.2']);
    // Un argumento mal escrito, o los dos modos juntos, no hacen nada
    for (const args of [['--borrar'], ['--rehacer', '--versiones'], ['--version']]) {
      const mal = correrCon(f, { STL_HISTORIA_GH: conFalla.gh }, ...args);
      expect(mal.codigo).toBe(1);
      expect(mal.todo).toContain('por separado');
    }
  });
});
