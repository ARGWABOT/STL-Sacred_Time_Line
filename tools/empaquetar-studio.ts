// Arma el paquete de instalación del Studio (pedido pd_paquete): un solo zip liviano, para todos los sistemas, sacado del último
// commit, sin node_modules, sin datos ni memoria de ningún proyecto, con la semilla de STL Studio y sus notas cortas. Lo deja en
// .estudio/paquete/, fuera de git, y lo comprueba entero: lista lo que lleva, lo descomprime en memoria y mira su versión. Si
// encuentra algo de lo que nunca va, no deja el zip. No publica nada: eso es de --publicar, que la versión va a la vista de
// todos, marcada «Latest» (desde la 0.1.1, la de lanzamiento), con la sesión de gh de la cuenta aprobada para este proyecto, como tools/subir-studio.ts.
// Uso: node tools/empaquetar-studio.ts             (lo arma y dice las órdenes para publicarlo; no publica)
//      node tools/empaquetar-studio.ts --publicar  (lo arma otra vez y publica esa versión: primero se sube el commit)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { mensajeDeCuenta, sesionAprobada } from '../src/director/cuentaGit.ts';
import { cuentaGitDeCarpeta, leerLocalYa } from '../src/director/proyectos.ts';
import { FIRMA, FORMATO_LOG, porFirmar } from './firma.ts';

const REPOSITORIO = 'ARGWABOT/STL-Sacred_Time_Line';
const RAMA = 'main';
/** Lo que un zip sin esto no sirve para instalar: entre ello, la semilla de STL Studio en sus dos idiomas. */
export const OBLIGATORIOS = ['package.json', 'package-lock.json', 'README.md', 'README.es.md', 'INSTALL.md', 'INSTALAR.md', 'LICENSE', 'plantilla/semilla/es.json', 'plantilla/semilla/en.json'];

export const nombreDelZip = (version: string) => `stl-studio-${version}.zip`;
export const carpetaDelZip = (version: string) => `stl-studio-${version}`;

/**
 * Por qué una ruta del paquete no puede ir, o null si puede. Nunca: dependencias, datos o memoria de un proyecto, ni lo propio
 * de este computador. La plantilla donde nace cada proyecto (plantilla/plan.json) no es la memoria de nadie. Pura.
 */
export function rutaProhibida(ruta: string): string | null {
  const partes = ruta.replace(/\\/g, '/').split('/').filter(Boolean);
  const nombre = partes.at(-1) ?? '';
  if (partes.includes('node_modules')) return 'las dependencias';
  if (partes.includes('proyectos')) return 'los datos de un proyecto';
  if (partes.includes('.stl')) return 'la memoria de un proyecto';
  if (partes.includes('.estudio') || partes.includes('.revisiones') || partes.includes('publico')) return 'lo propio de este computador';
  // Las reglas de autor y lo personal de quien desarrolla el Studio (ajustesClaude.ts › CARPETA_AUTOR; nmw5gt698tit)
  if (partes[0] === 'autor') return 'las reglas y lo personal del autor';
  if (nombre.startsWith('estudio.local.json')) return 'la configuración de este computador';
  if (nombre === '.env' || nombre.startsWith('.env.')) return 'un archivo de claves';
  const i = partes.indexOf('director');
  if (i >= 0 && ['plan.json', 'mapa.json', 'linea.jsonl', 'cambios.json', 'archivo.json', 'radiografia.md', 'equipo', 'notas', 'archivo'].includes(partes[i + 1] ?? '') && partes[0] !== 'tools') return 'la memoria de un director';
  return null;
}

/** Lo que falla en la lista de un zip: lo que no debe ir, con su motivo, y lo que le falta. Pura. */
export function revisarContenido(rutas: readonly string[], version: string): string[] {
  const prefijo = `${carpetaDelZip(version)}/`;
  const fuera = rutas.filter((r) => !r.startsWith(prefijo)).map((r) => `${r}: va fuera de la carpeta ${prefijo}`);
  const dentro = rutas.filter((r) => r.startsWith(prefijo)).map((r) => r.slice(prefijo.length));
  const prohibidas = dentro.flatMap((r) => {
    const porque = rutaProhibida(r);
    return porque ? [`${r}: ${porque}`] : [];
  });
  const faltan = OBLIGATORIOS.filter((o) => !dentro.includes(o)).map((o) => `falta ${o}`);
  return [...fuera, ...prohibidas, ...faltan];
}

/**
 * Lee un zip, sin nada más que Node: cada archivo, descomprimido y con su suma comprobada, en vez de creerle a su índice.
 * Lanza un error si está dañado. Pura.
 */
export function leerZip(zip: Buffer): { ruta: string; datos: Buffer }[] {
  // El final del índice va al final del archivo, con su firma: un comentario lo correría, y buscarlo hacia atrás lo encuentra igual
  let fin = zip.length - 22;
  while (fin >= 0 && zip.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('No es un zip: no tiene su índice.');
  const cuantos = zip.readUInt16LE(fin + 10);
  let p = zip.readUInt32LE(fin + 16);
  const entradas: { ruta: string; datos: Buffer }[] = [];
  for (let n = 0; n < cuantos; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('El índice del zip está dañado.');
    const metodo = zip.readUInt16LE(p + 10);
    const suma = zip.readUInt32LE(p + 16);
    const comprimido = zip.readUInt32LE(p + 20);
    const largoNombre = zip.readUInt16LE(p + 28);
    const largoExtra = zip.readUInt16LE(p + 30);
    const largoComentario = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const ruta = zip.toString('utf8', p + 46, p + 46 + largoNombre);
    p += 46 + largoNombre + largoExtra + largoComentario;
    if (ruta.endsWith('/')) continue;
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const crudo = zip.subarray(inicio, inicio + comprimido);
    const datos = metodo === 0 ? Buffer.from(crudo) : inflateRawSync(crudo);
    if (crc32(datos) !== suma) throw new Error(`${ruta} está dañado dentro del zip.`);
    entradas.push({ ruta, datos });
  }
  return entradas;
}

/**
 * El zip del commit que se pida. `git archive` solo lleva lo que git guarda, así que lo ignorado no cabe, y sin convertir finales
 * de línea: el mismo paquete sirve en cualquier sistema, y un script con finales de Windows no corre en Linux.
 */
export function armarZip(raiz: string, commit: string, salida: string, version: string): void {
  execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', 'archive', '--format=zip', `--prefix=${carpetaDelZip(version)}/`, '-o', salida, commit], { cwd: raiz });
}

/** Comprueba el zip ya armado: lo que lleva, que se descomprime y su versión. Dice lo que falla; vacío, si está bien. */
export function comprobarZip(zip: Buffer, version: string): string[] {
  const entradas = leerZip(zip);
  const fallas = revisarContenido(entradas.map((e) => e.ruta), version);
  const paquete = entradas.find((e) => e.ruta === `${carpetaDelZip(version)}/package.json`);
  if (paquete && JSON.parse(paquete.datos.toString('utf8')).version !== version) fallas.push(`su package.json no dice la versión ${version}`);
  return fallas;
}

/**
 * Las notas de la versión: cortas, en inglés con su versión en español debajo (t_decide_paquete_notas): qué es, cómo se instala
 * con su enlace al README y lo que aún no se probó, dicho en vez de prometido. Sin un Mac a mano, y con la segunda prueba en una
 * Ubuntu (t_decide_segundo_sistema). Pura.
 */
/**
 * Lo que cambió en cada versión, en inglés y en español, para sus notas (pd_version_linea): sin entrada, las notas no
 * traen la lista.
 */
export const CAMBIOS: Record<string, { en: string[]; es: string[] }> = {
  '0.1.8': {
    en: [
      'Each project in its own language: «ES · EN» changes only the project you have open, and opening another project switches the interface to its language.',
      'The middle button narrates, stops or presses what comes next with the cursor anywhere on the page.',
      'With no mission open, the proposals that wait for you show in «Today» as a card.',
      'Nothing is sent while a field is recording: a form waits until its recording is transcribed.',
      'A new document of the director is named in the language of the interface, and a review does not close with comments the Studio cannot show.',
      'Fixes: Kokoro voices that failed to open, the recorder with the microphone muted, and the way back after answering a proposal.',
    ],
    es: [
      'Cada proyecto en su idioma: «ES · EN» cambia solo el proyecto que tienes abierto, y abrir otro proyecto pone la interfaz en el suyo.',
      'El botón central narra, detiene u oprime lo que sigue con el cursor en cualquier parte de la página.',
      'Sin una misión abierta, las propuestas que te esperan salen en «Hoy» como una tarjeta.',
      'Nada se envía mientras un campo graba: un formulario espera a que su grabación se transcriba.',
      'Un documento nuevo del director se nombra en el idioma de la interfaz, y una revisión no cierra con comentarios que el Studio no puede mostrar.',
      'Arreglos: voces de Kokoro que no abrían, la grabadora con el micrófono silenciado y la vuelta después de responder una propuesta.',
    ],
  },
  '0.1.7': {
    en: [
      'A new project opens in focus mode with the fog and the narrator on, and a welcome, shown once, teaches them.',
      'The reading fog starts at 3x, and a left click on fogged text plays or pauses the narrator.',
      'The goal can be recorded by voice.',
      'A «Run here» step brings no options, and its output stays where you scrolled while it runs.',
      'Mission checks: a command\'s questions are read beforehand, no output that is gone is asked for, and a block or section of any kind of app comes with its exact place.',
      'With the interface in English, more Spanish method words are caught in missions and answers.',
      'After «Diagnose and repair», the notice stays with its progress and a button to «Studio health».',
      'A completed mission is handed in by itself, with no screen, also during a review.',
      'Figures are centered and fit the focus window.',
      'Fixes: the middle click in the review celebration, saved «Always» permissions in .claude, and a server closed by Windows.',
      'The public tour: floating buttons with twinkling lights.',
    ],
    es: [
      'Un proyecto nuevo abre en modo enfoque con la niebla y el narrador encendidos, y una bienvenida, que sale una vez, los enseña.',
      'La niebla de lectura empieza en 3x, y un clic izquierdo en el texto con niebla reproduce o pausa el narrador.',
      'La meta se puede grabar por voz.',
      'Un paso con «Correr aquí» no trae opciones, y su salida se queda donde la dejaste mientras corre.',
      'Las misiones se comprueban más: lo que una orden pregunta se lee antes, no se pide una salida que ya no está, y un bloque o sección de cualquier aplicación viene con su lugar exacto.',
      'Con la interfaz en inglés, se detectan más palabras del método en español en misiones y respuestas.',
      'Tras «Diagnosticar y reparar», el aviso se queda con su avance y un botón a «Salud del Studio».',
      'Una misión completa se entrega sola, sin pantalla, también durante una revisión.',
      'Las figuras van centradas y caben en la ventana de enfoque.',
      'Arreglos: el clic central en la celebración de la revisión, los permisos «Siempre» en .claude y un servidor cerrado por Windows.',
      'El recorrido público: botones flotantes con luces que titilan.',
    ],
  },
  '0.1.6': {
    en: [
      'A new project goes on one line to its goal by itself, with no phases and no gates, and a mission that can only be completed by crossing a gate can no longer be written.',
      'No «phase» or «gate» on screen from the start to the goal: the start header, the goal card in «Roadmap», the owner\'s role and the glossary.',
      'The director\'s procedures and the method describe the line to the goal.',
    ],
    es: [
      'Un proyecto nuevo va solo en una línea hasta su meta, sin fases ni puertas, y ya no se puede escribir una misión que solo se completa cruzando una puerta.',
      'Ni «fase» ni «puerta» en pantalla desde el arranque hasta la meta: la cabecera del arranque, la tarjeta de la meta en «La ruta», el papel del titular y el glosario.',
      'Los procedimientos del director y el método describen la línea hasta la meta.',
    ],
  },
};

export function notasDeLaVersion(version: string): string {
  const zip = nombreDelZip(version);
  const repo = `https://github.com/${REPOSITORIO}`;
  const cambios = CAMBIOS[version];
  const lista = (titulo: string, xs: string[] | undefined) => (xs?.length ? `\n**${titulo}**\n\n${xs.map((x) => `- ${x}`).join('\n')}\n` : '');
  return `# STL Studio ${version}

STL Studio is a small local web app that sits between you and an AI model and turns the model into your project's assistant director: everything you tell it goes through one channel, and you get one mission at a time. This is the launch version.
${lista('What changed:', cambios?.en)}
**Install:** download \`${zip}\`, unzip it, open the folder with Claude Code and ask it to «initialize STL Studio». The steps are in the [README](${repo}#install). The package comes without its dependencies: the agent installs them.

**Not tested yet:** macOS, for lack of a Mac, and Codex and Cursor as the agent. It is used every day on Windows 11 with Claude Code; the clean-computer installations, on Windows and on Ubuntu, are being tested with this very version.

---

STL Studio es una pequeña aplicación web local que se pone entre tú y un modelo de IA y lo vuelve el director asistente de tu proyecto: todo lo que le dices pasa por un solo canal, y recibes una misión a la vez. Es la versión de lanzamiento.
${lista('Qué cambió:', cambios?.es)}
**Instalar:** baja \`${zip}\`, descomprímelo, abre la carpeta con Claude Code y pídele «inicializa STL Studio». Los pasos están en el [README](${repo}/blob/main/README.es.md#instalar). El paquete viene sin sus dependencias: las instala el agente.

**Aún sin probar:** macOS, por no tener un Mac, y Codex y Cursor como agente. Se usa todos los días en Windows 11 con Claude Code; las instalaciones en un computador limpio, en Windows y en Ubuntu, se están probando con esta misma versión.
`;
}

/**
 * La orden que publica la versión, de ese commit y marcada «Latest» (nota de voz nmwqxcclotit: la 0.1.1 es la versión de
 * lanzamiento): el enlace «la última versión» de los README (releases/latest) no ve las «Pre-release». Pura.
 */
export function ordenDePublicar(version: string, commit: string, zip: string, notas: string): string[] {
  return ['release', 'create', `v${version}`, zip, '--repo', REPOSITORIO, '--target', commit, '--latest', '--title', `STL Studio ${version}`, '--notes-file', notas];
}

function principal(): number {
  const raiz = join(import.meta.dirname, '..');
  const git = (...a: string[]) => execFileSync('git', a, { cwd: raiz, encoding: 'utf8' }).trim();
  const publicar = process.argv.includes('--publicar');
  const version = String(JSON.parse(git('show', 'HEAD:package.json')).version);
  if (git('branch', '--show-current') !== RAMA) return rechazo(`El paquete sale de la rama ${RAMA}.`);
  if (git('status', '--porcelain', '--untracked-files=no')) return rechazo('Hay cambios sin guardar en el Studio: el paquete sale del último commit. Haz su commit y vuelve a correr esto.');
  const commit = git('rev-parse', 'HEAD');
  const sinFirma = porFirmar(git('log', '-1', `--format=${FORMATO_LOG}`, commit));
  if (sinFirma.length) return rechazo(`El último commit no lleva la firma pública (${FIRMA.nombre}): no lo empaqueto.`);

  const carpeta = join(raiz, '.estudio', 'paquete');
  mkdirSync(carpeta, { recursive: true });
  const zip = join(carpeta, nombreDelZip(version));
  const notas = join(carpeta, `notas-${version}.md`);
  armarZip(raiz, commit, zip, version);
  const contenido = readFileSync(zip);
  const fallas = comprobarZip(contenido, version);
  if (fallas.length) {
    rmSync(zip, { force: true });
    return rechazo(`No dejo el zip: ${fallas.join('; ')}.`);
  }
  writeFileSync(notas, notasDeLaVersion(version));
  const rel = (r: string) => r.slice(raiz.length + 1).replace(/\\/g, '/');
  console.log(`Listo: ${rel(zip)}, ${(contenido.length / 1024 / 1024).toFixed(1)} MB, ${leerZip(contenido).length} archivos, versión ${version}, del commit ${commit.slice(0, 8)}. Sin node_modules ni datos de ningún proyecto; se descomprime entero.`);
  console.log(`Sus notas: ${rel(notas)}.`);
  const orden = ordenDePublicar(version, commit, rel(zip), rel(notas));
  if (!publicar) {
    console.log(`No publiqué nada. Para publicarlo, primero se sube ese commit (node tools/subir-studio.ts --subir), y luego: node tools/empaquetar-studio.ts --publicar`);
    console.log(`La misma orden, con la sesión que esté activa en gh: gh ${orden.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`);
    return 0;
  }

  // Con la sesión de la cuenta aprobada para este proyecto, según GitHub (cuentaGit.ts): sin ella, no se publica
  const sesion = sesionAprobada(cuentaGitDeCarpeta(leerLocalYa(raiz), raiz));
  if (!sesion.ok) return rechazo(`No publiqué nada. ${mensajeDeCuenta(sesion.resultado)}`);
  const env = { ...process.env, GH_TOKEN: sesion.token };
  // Una versión de un commit que GitHub no tiene saldría de otro lado
  const remoto = execFileSync('git', ['-c', 'credential.helper=', '-c', 'credential.helper=!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f', 'ls-remote', '--heads', `https://github.com/${REPOSITORIO}.git`, RAMA], { cwd: raiz, env, encoding: 'utf8' }).split(/\s+/)[0];
  if (remoto !== commit) return rechazo(`GitHub aún no tiene este commit (${commit.slice(0, 8)}): primero node tools/subir-studio.ts --subir, y vuelve a correr esto. No publiqué nada.`);
  const r = spawnSync('gh', orden, { cwd: raiz, env, stdio: 'inherit' });
  if (r.status !== 0) return rechazo('GitHub no aceptó la versión (arriba, el porqué). No se publicó nada nuevo.');
  console.log(`Publicada: https://github.com/${REPOSITORIO}/releases/tag/v${version}, marcada «Latest».`);
  return 0;
}

function rechazo(porque: string): number {
  console.error(porque);
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) process.exit(principal());
