// Rehace la historia publicada del Studio en un solo commit, con el Studio de hoy: para cuando lo publicado guarda algo que
// no debe estar a la vista de nadie (un correo, un dato de un cliente) y quitarlo de los archivos no basta, porque la
// historia lo conserva (nota de voz del titular del 27 de octubre de 2026, pedido pd_cuenta_ajena). Es lo único del Studio
// que sube a la fuerza, así que la corre solo el titular, en su terminal, y solo con los dos pasos del Studio: lo aprobó y
// respondió «Confirmo», con lo que se pierde a la vista. Antes de cambiar nada guarda la historia de ahora en una rama de
// respaldo, solo en este computador, que la búsqueda del director sigue leyendo. El commit nuevo trae el mismo código, la
// firma pública y la fecha del último commit, así que «lo que cambió desde la última revisión» sigue contando bien. La
// página (gh-pages), las memorias (stl) y la identidad de git de la carpeta no se tocan. Sube con la sesión de gh de la
// cuenta aprobada para este proyecto, como tools/subir-studio.ts, y con --force-with-lease: si GitHub cambió mientras tanto, no sube.
//
// Antes de subirla comprueba que el árbol de hoy ya no trae ninguno de los datos que se quitan: están, uno por línea, en
// .estudio/datos-retirados.txt, fuera de git (escritos aquí, volverían a publicarse). Y se niega si GitHub aún tiene
// etiquetas, porque cada una conserva la historia de antes: las versiones publicadas se borran primero, con su propio modo,
// y solo las de la lista que el titular aceptó (RETIRO_ACEPTADO, propuesta pr_retiro_publicado).
// Uso: node tools/historia-limpia.ts                       (dice qué haría y lo que se pierde, sin cambiar nada)
//      node tools/historia-limpia.ts --rehacer             (la rehace y la sube)
//      node tools/historia-limpia.ts --versiones           (dice qué versiones publicadas borraría, sin cambiar nada)
//      node tools/historia-limpia.ts --versiones --borrar  (las borra de GitHub, con sus etiquetas)
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { mensajeDeCuenta, sesionAprobada } from '../src/director/cuentaGit.ts';
import { cuentaGitDeCarpeta, leerLocalYa } from '../src/director/proyectos.ts';
import { datosDeLaLista, entornoDeFirma, FIRMA, mensajeDeHistoriaNueva, respaldoDeHistoria, RETIRO_ACEPTADO, textoParaSoporte, versionesFueraDeLaLista, type VersionPublicada } from './firma.ts';

// Solo las pruebas cambian el Studio (STL_RAIZ), adónde sube (STL_HISTORIA_URL, un repositorio de prueba, sin gh) y, solo
// junto con él, el gh de mentira de las versiones (STL_HISTORIA_GH, un archivo de Node)
const raiz = process.env.STL_RAIZ ? resolve(process.env.STL_RAIZ) : join(import.meta.dirname, '..');
const RAMA = 'main';
const CUENTA = 'ARGWABOT';
const REPOSITORIO = `${CUENTA}/STL-Sacred_Time_Line`;
const DATOS = '.estudio/datos-retirados.txt';
const deprueba = process.env.STL_HISTORIA_URL;
const URL = deprueba || `https://github.com/${REPOSITORIO}.git`;
const rehacer = process.argv.includes('--rehacer');
const deVersiones = process.argv.includes('--versiones');
const borrar = process.argv.includes('--borrar');

/** Algo que se niega antes de cambiar nada. */
class Rechazo extends Error {}

/** Lo que dice la búsqueda de los datos: por qué no se puede seguir, o cuántos se buscaron sin encontrar ninguno. */
interface Datos { problema: string | null; cuantos: number }

function principal(): number {
  const raro = process.argv.slice(2).find((a) => !['--rehacer', '--versiones', '--borrar'].includes(a));
  if (raro || (rehacer && deVersiones) || (borrar && !deVersiones)) throw new Rechazo('Uso: node tools/historia-limpia.ts [--rehacer], o --versiones [--borrar], por separado.');
  // El token de la cuenta aprobada para este proyecto, según GitHub (cuentaGit.ts): sin ella, no se rehace nada
  let token = '';
  if (!deprueba) {
    const sesion = sesionAprobada(cuentaGitDeCarpeta(leerLocalYa(raiz), raiz));
    if (!sesion.ok) throw new Rechazo(mensajeDeCuenta(sesion.resultado));
    token = sesion.token;
  }
  const conToken = token ? ['-c', 'credential.helper=', '-c', 'credential.helper=!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f'] : [];
  const env = { ...process.env, ...(token ? { GH_TOKEN: token } : {}), GIT_TERMINAL_PROMPT: '0' };
  const git = (...a: string[]) => execFileSync('git', a, { cwd: raiz, env, encoding: 'utf8' }).trim();
  const sale = (...a: string[]) => spawnSync('git', a, { cwd: raiz, env }).status === 0;
  const nube = (...a: string[]) => git(...conToken, ...a);
  const enGitHub = () => nube('ls-remote', '--heads', URL, RAMA).split(/\s+/)[0] || null;
  const etiquetasEnGitHub = () => [...new Set([...nube('ls-remote', '--tags', URL).matchAll(/refs\/tags\/([^\s^]+)/g)].map((m) => m[1]))];

  if (git('branch', '--show-current') !== RAMA) throw new Rechazo(`Para rehacer la historia hay que estar en la rama ${RAMA}.`);
  if (git('status', '--porcelain', '--untracked-files=no')) throw new Rechazo('Hay cambios sin guardar en el Studio: haz su commit (o descártalos) y vuelve a correr esto.');
  const subido = enGitHub();
  if (!subido) throw new Rechazo(`La rama ${RAMA} aún no está en GitHub: no hay historia publicada que rehacer.`);
  if (!sale('cat-file', '-e', `${subido}^{commit}`)) nube('fetch', '-q', URL, RAMA);
  // Lo de GitHub tiene que estar aquí: si no, alguien subió otra cosa, y rehacer encima la borraría
  if (!sale('merge-base', '--is-ancestor', subido, RAMA)) throw new Rechazo(`La rama ${RAMA} de GitHub tiene commits que aquí no están (${subido.slice(0, 7)}): no rehago nada encima. Revisa qué se subió por otro lado.`);
  const datos = sinLosDatos(git);
  const etiquetas = etiquetasEnGitHub();
  if (deVersiones) return versiones(datos, etiquetas, env, etiquetasEnGitHub);
  const local = git('rev-parse', RAMA);
  const cuantos = Number(git('rev-list', '--count', RAMA));
  if (cuantos === 1 && local === subido) {
    console.log(`La historia publicada de ${RAMA} ya es un solo commit: no hay nada que rehacer.`);
    return 0;
  }
  const publicados = Number(git('rev-list', '--count', subido));
  const primero = git('rev-list', '--max-parents=0', subido).split('\n')[0];
  const fecha = git('log', '-1', '--format=%cI', RAMA);
  const mensaje = mensajeDeHistoriaNueva(fecha);
  const respaldo = respaldoDeHistoria(new Date());
  // Lo que sobra de antes (propuesta aceptada pr_subida_limpia, punto 4): las ramas de respaldo de cada subida y la copia que
  // deja filter-branch. Sale solo lo que no guarda nada propio: cada estado suyo está en la historia de ahora, que queda
  // entera en el respaldo de hoy. Lo demás se queda, y se dice. Los respaldos de la firma nunca salen (propuesta aceptada
  // pr_retiro_publicado): son los únicos con los commits como eran antes de firmarlos
  const estados = new Set(git('log', '--format=%T', RAMA).split('\n'));
  const ramas = (...p: string[]) => git('for-each-ref', '--format=%(refname)', ...p).split('\n').filter(Boolean);
  const viejas = ramas('refs/heads/respaldo/antes-de-subir-*', 'refs/original/');
  const firmas = ramas('refs/heads/respaldo/antes-de-firmar-*', 'refs/heads/respaldo/firma-*');
  const contenida = (ref: string) => git('log', '--format=%T', ref).split('\n').every((t) => estados.has(t));
  const sobran = viejas.filter(contenida);
  const propias = viejas.filter((r) => !sobran.includes(r));
  const corto = (ref: string) => ref.replace(/^refs\/heads\//, '').replace(/^refs\/original\/refs\/heads\//, 'la copia de filter-branch de ');

  console.log(`\nSTL Studio · rehacer la historia publicada (${REPOSITORIO}, rama ${RAMA})\n`);
  console.log(`  Lo que queda: un solo commit con el Studio de hoy, el mismo código, firmado como ${FIRMA.nombre}:`);
  console.log(`    «${mensaje}»`);
  console.log(`  Lo que se pierde en GitHub: los ${publicados} commits publicados de ${RAMA}, con sus mensajes y sus fechas, dejan de verse en su historia${cuantos - publicados === 1 ? ' (el commit de aquí que aún no subía va dentro del commit único)' : cuantos > publicados ? ` (los ${cuantos - publicados} de aquí que aún no subían van dentro del commit único)` : ''}.`);
  console.log(`  Aquí: ${RAMA} empieza en ese commit, y la historia de ahora queda en la rama ${respaldo}, solo en este computador.`);
  if (sobran.length) console.log(`  Se borran, porque todo lo que guardan ya está en esa historia: ${sobran.map(corto).join(', ')}.`);
  if (propias.length) console.log(`  Se quedan, porque guardan algo que no está en ella: ${propias.map(corto).join(', ')}.`);
  if (firmas.length) console.log(`  Se quedan siempre, los respaldos de la firma: ${firmas.map(corto).join(', ')}.`);
  console.log(`  No se tocan: la página (gh-pages), la memoria de los proyectos (stl) ni tu identidad de git.`);
  console.log('  GitHub puede seguir mostrando un commit viejo a quien tenga su dirección exacta, hasta que su soporte lo borre: al terminar te dejo el texto para pedírselo.');
  console.log(`  Los datos que se quitan: ${datos.problema ?? `ninguno de los ${datos.cuantos} de la lista está en el Studio de hoy`}.`);
  if (etiquetas.length) console.log(`  Antes hay que borrar lo que en GitHub conserva la historia de ahora: ${etiquetas.join(', ')}.`);
  console.log('');
  if (!rehacer) {
    console.log('No cambié nada. Con --rehacer, la rehago y la subo.');
    return 0;
  }
  // Rehacerla con los datos dentro, o con algo en GitHub que la conserve, no quitaría nada
  if (datos.problema) throw new Rechazo(`No rehago la historia: ${datos.problema}.`);
  if (contieneDato(mensaje)) throw new Rechazo('No rehago la historia: el mensaje del commit nuevo trae uno de los datos.');
  if (etiquetas.length) throw new Rechazo(`No rehago la historia: GitHub aún tiene etiquetas que la conservan (${etiquetas.join(', ')}). Primero, node tools/historia-limpia.ts --versiones --borrar.`);

  // El respaldo, antes de cambiar nada; después, el commit único con el árbol de hoy, y main apunta a él (el código de
  // la carpeta es el mismo, así que no cambia ningún archivo)
  git('branch', respaldo, RAMA);
  const arbol = git('rev-parse', `${RAMA}^{tree}`);
  const nuevo = execFileSync('git', ['commit-tree', arbol, '-m', mensaje], { cwd: raiz, env: { ...env, ...entornoDeFirma(FIRMA), GIT_AUTHOR_DATE: fecha, GIT_COMMITTER_DATE: fecha }, encoding: 'utf8' }).trim();
  git('update-ref', `refs/heads/${RAMA}`, nuevo, local);
  const empuje = spawnSync('git', [...conToken, 'push', `--force-with-lease=${RAMA}:${subido}`, URL, `${RAMA}:${RAMA}`], { cwd: raiz, env, stdio: 'inherit' });
  if (empuje.status !== 0) {
    git('update-ref', `refs/heads/${RAMA}`, local, nuevo);
    console.error(`\nNO SUBÍ: GitHub rechazó la subida (arriba, el porqué). ${RAMA} quedó como estaba, aquí y en GitHub (la rama ${respaldo} es una copia de lo mismo). Arregla lo que dice y vuelve a correr esto.`);
    return 1;
  }
  // Que de verdad quedó allá
  if (enGitHub() !== nuevo) throw new Error(`Subí, pero la rama ${RAMA} de GitHub no quedó igual a la de aquí: revísala. La historia de antes está en la rama ${respaldo}.`);
  // Ya subida, sale lo que sobra de antes: queda solo el respaldo de hoy, con los de la firma
  for (const ref of sobran) git('update-ref', '-d', ref);
  console.log(`\nListo: la rama ${RAMA} de GitHub tiene un solo commit, el Studio de hoy. La historia de antes quedó en la rama ${respaldo}, solo en este computador${sobran.length ? `, y borré ${sobran.length === 1 ? 'el respaldo viejo, que ya estaba en ella' : `los ${sobran.length} respaldos viejos, que ya estaban en ella`}` : ''}.`);
  console.log(`\nPara que GitHub borre también lo que guarda en caché: entra con ${CUENTA} a https://support.github.com/contact, pide quitar datos sensibles (sensitive data removal) y pega este texto:\n`);
  console.log(textoParaSoporte(REPOSITORIO, { cuantos: publicados, primero, ultimo: subido }, new Date().toISOString()));
  return 0;
}

/** Los datos que se quitan, de su lista fuera de git; vacío si no está. */
const listaDeDatos = (): string[] => {
  const archivo = join(raiz, ...DATOS.split('/'));
  return existsSync(archivo) ? datosDeLaLista(readFileSync(archivo, 'utf8')) : [];
};
const contieneDato = (texto: string) => listaDeDatos().some((d) => texto.toLowerCase().includes(d.toLowerCase()));

/**
 * Si el Studio de hoy (el árbol que llevaría el commit único) todavía trae alguno de los datos. El problema dice dónde está,
 * nunca el dato. Sin la lista no hay cómo saberlo, y eso también es un problema.
 */
function sinLosDatos(git: (...a: string[]) => string): Datos {
  const no = (problema: string): Datos => ({ problema, cuantos: 0 });
  if (git('ls-files', '--', DATOS)) return no(`la lista de los datos (${DATOS}) está en git, y se publicaría con ellos`);
  const datos = listaDeDatos();
  if (!datos.length) return no(`falta la lista de los datos (${DATOS}, uno por línea), y sin ella no puedo comprobar que el Studio de hoy no los trae`);
  if (datos.some((d) => d.length < 4)) return no(`la lista de los datos (${DATOS}) trae uno de menos de cuatro letras, que aparecería en cualquier parte`);
  // Con -a, también dentro de lo que git toma por binario. git grep sale con 1 si no halló nada; con otro número, falló
  const busca = spawnSync('git', ['grep', '-l', '-a', '-i', '-F', ...datos.flatMap((d) => ['-e', d]), RAMA], { cwd: raiz, encoding: 'utf8' });
  if (busca.status !== 0 && busca.status !== 1) return no('no pude buscar los datos en el Studio de hoy');
  const en = busca.stdout.split('\n').filter(Boolean).map((l) => l.slice(RAMA.length + 1));
  // Ni en el nombre de un archivo
  const rutas = git('ls-tree', '-r', '--name-only', '-z', RAMA).split('\0').filter(contieneDato);
  const donde = [...new Set([...en, ...rutas])];
  return donde.length ? no(`el Studio de hoy todavía trae alguno de los datos, en ${donde.join(', ')}`) : { problema: null, cuantos: datos.length };
}

/** Las versiones publicadas: lo que se borraría y, con --borrar, borrarlas una por una, de la más vieja a la más nueva. */
function versiones(datos: Datos, etiquetas: string[], env: NodeJS.ProcessEnv, etiquetasEnGitHub: () => string[]): number {
  const deMentira = process.env.STL_HISTORIA_GH;
  if (deprueba && !deMentira) throw new Rechazo('Una prueba sin su gh de mentira no pregunta por las versiones.');
  const gh = (...a: string[]) => {
    const r = deprueba ? spawnSync(process.execPath, [deMentira as string, ...a], { cwd: raiz, env, encoding: 'utf8' }) : spawnSync('gh', a, { cwd: raiz, env, encoding: 'utf8' });
    return { bien: r.status === 0, stdout: r.stdout ?? '', porque: (r.stderr || r.error?.message || 'sin decir por qué').trim() };
  };
  const leer = (): VersionPublicada[] => {
    const r = gh('api', `repos/${REPOSITORIO}/releases?per_page=100`);
    if (!r.bien) throw new Error(`No pude leer las versiones publicadas: ${r.porque}`);
    const todas = JSON.parse(r.stdout) as VersionPublicada[];
    if (!Array.isArray(todas) || todas.length >= 100) throw new Error('No pude leer la lista entera de las versiones publicadas.');
    return todas;
  };
  const publicadas = leer();
  const fuera = versionesFueraDeLaLista(publicadas, etiquetas);
  if (fuera.length) throw new Rechazo(`Lo publicado no es lo que se aceptó borrar (${RETIRO_ACEPTADO.etiquetas[0]} a ${RETIRO_ACEPTADO.etiquetas.at(-1)}, hasta el ${RETIRO_ACEPTADO.hasta.slice(0, 10)}): ${fuera.join('; ')}.`);
  const orden = (a: string, b: string) => RETIRO_ACEPTADO.etiquetas.indexOf(a) - RETIRO_ACEPTADO.etiquetas.indexOf(b);
  const conVersion = [...publicadas].sort((a, b) => orden(a.tag_name, b.tag_name));
  const sueltas = etiquetas.filter((e) => !conVersion.some((p) => p.tag_name === e)).sort(orden);
  if (!conVersion.length && !sueltas.length) {
    console.log('GitHub ya no tiene versiones publicadas ni etiquetas: no hay nada que borrar.');
    return 0;
  }
  const bajadas = (p: VersionPublicada) => (p.assets ?? []).reduce((n, a) => n + (a.download_count ?? 0), 0);
  console.log(`\nSTL Studio · borrar las versiones publicadas (${REPOSITORIO})\n`);
  for (const p of conVersion) console.log(`  ${p.tag_name}: la versión, con sus notas, su paquete y su etiqueta (publicada el ${p.published_at?.slice(0, 10)}; descargas: ${bajadas(p)})`);
  for (const t of sueltas) console.log(`  ${t}: solo la etiqueta, ya sin versión`);
  console.log(`\n  Se pierden para siempre en GitHub, con cada enlace a ellas. Descargas en total: ${conVersion.reduce((n, p) => n + bajadas(p), 0)}.`);
  console.log('  No se tocan: el código, la página ni nada de este computador.');
  console.log(`  Los datos que se quitan: ${datos.problema ?? `ninguno de los ${datos.cuantos} de la lista está en el Studio de hoy`}.\n`);
  if (!borrar) {
    console.log('No cambié nada. Con --borrar, las borro de GitHub.');
    return 0;
  }
  if (datos.problema) throw new Rechazo(`No borro las versiones: ${datos.problema}, y después no se podría rehacer la historia.`);
  const borradas: string[] = [];
  for (const t of [...conVersion.map((p) => p.tag_name), ...sueltas]) {
    const r = sueltas.includes(t) ? gh('api', '-X', 'DELETE', `repos/${REPOSITORIO}/git/refs/tags/${t}`) : gh('release', 'delete', t, '--repo', REPOSITORIO, '--cleanup-tag', '--yes');
    if (!r.bien) {
      console.error(`\nME DETUVE en ${t}: GitHub no la borró (${r.porque}). Ya borradas: ${borradas.join(', ') || 'ninguna'}. Vuelve a correr esto para seguir con las que quedan.`);
      return 1;
    }
    borradas.push(t);
    console.log(`  Borrada ${t}`);
  }
  // Que de verdad salieron
  const quedan = [...new Set([...leer().map((p) => p.tag_name), ...etiquetasEnGitHub()])];
  if (quedan.length) {
    console.error(`\nGitHub todavía muestra ${quedan.join(', ')}: espera un minuto y vuelve a correr esto.`);
    return 1;
  }
  console.log('\nListo: GitHub no tiene versiones publicadas ni etiquetas. Lo que sigue es rehacer la historia: node tools/historia-limpia.ts --rehacer');
  return 0;
}

try {
  process.exitCode = principal();
} catch (e) {
  console.error(`\n✗ ${(e as Error).message}${e instanceof Rechazo ? '\n\nNo cambié nada.' : ''}`);
  process.exitCode = 1;
}
