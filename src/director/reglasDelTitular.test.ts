// Ninguna regla del titular sin dueño (propuesta aceptada pr_cierre_vigilado, punto 6): cada regla del inventario está en
// CLAUDE.md, con su historia aquí y no en CLAUDE.md ni en los procedimientos del director (pedido pd_purga_reglas), y lo
// que la vigila existe.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enEspanol, PROCEDIMIENTOS } from './procedimientos';
import { REGLAS_DEL_TITULAR } from './reglasDelTitular';

const raiz = join(import.meta.dirname, '..', '..');
const leer = (ruta: string) => readFileSync(join(raiz, ruta), 'utf8');
const claude = leer('CLAUDE.md');
/**
 * El id de una nota: «nm», siete letras o cifras y «tit» (nmwqso4k7tit). Pedía de 8 a 10 en medio y nunca halló ninguno, así
 * que unos veinte quedaron en los procedimientos sin que nadie lo notara (pd_auditoria_redundancias, parte 6).
 */
const ID_DE_NOTA = /\bnm[a-z0-9]{5,10}tit\b/g;

describe('el inventario de las reglas del titular', () => {
  it('cada regla dice dónde está en CLAUDE.md, y de dónde salió', () => {
    const ids = new Set<string>();
    for (const r of REGLAS_DEL_TITULAR) {
      expect(ids.has(r.id), `${r.id} está dos veces`).toBe(false);
      ids.add(r.id);
      expect(claude.indexOf(r.frase), `«${r.frase}» (${r.id}) no está en CLAUDE.md`).toBeGreaterThanOrEqual(0);
      expect(r.historia.length > 0 && r.historia.every((h) => h.trim().length > 0), `${r.id} no dice de dónde salió`).toBe(true);
    }
  });

  it('CLAUDE.md sin historia: ni fechas, ni notas, ni citas de quién lo pidió (la historia vive en el inventario)', () => {
    const historia = [
      /\b20\d\d\b/g, // un año
      ID_DE_NOTA,
      /\bp[rd]_[a-z_]+/g, // el id de una propuesta o un pedido
      /\b(?:del titular|por el titular|owner's (?:voice )?note|owner's (?:rule|decision))\b/g,
    ];
    const halladas = historia.flatMap((re) => [...claude.matchAll(re)].map((m) => claude.slice(Math.max(0, m.index! - 40), m.index! + 40).replace(/\n/g, ' ')));
    expect(halladas, 'CLAUDE.md volvió a traer historia: va en REGLAS_DEL_TITULAR › historia').toEqual([]);
  });

  it('la búsqueda del id de una nota de verdad lo encuentra (sembrado en un texto)', () => {
    const sembrado = 'Una regla (nota nmwqso4k7tit) y otra (nmwb8rwsntit), pero no nmtit ni nombre_tit.';
    expect([...sembrado.matchAll(ID_DE_NOTA)].map((m) => m[0])).toEqual(['nmwqso4k7tit', 'nmwb8rwsntit']);
  });

  it('los procedimientos del director, en sus dos versiones, sin historia: ni notas, ni pedidos, ni citas de quién lo pidió', () => {
    // Sin buscar años: deciding.md cita libros con su año. «accepted proposal» solo con su id o su título: una propuesta
    // aceptada también es una cosa del plan, y los procedimientos la nombran. El formato de un pedido, `"pd_…"`, no trae letras.
    const historia = [
      ID_DE_NOTA,
      /\bp[rd]_[a-z_]+/g, // el id de una propuesta o un pedido
      /the owner's (?:voice note|note|decision|rule)/gi,
      /accepted proposal\s+(?:pr_|[«"])/gi,
      /request pd_/gi,
    ];
    const halladas = Object.values(PROCEDIMIENTOS).flatMap(({ archivo }) => [archivo, enEspanol(archivo)]).flatMap((archivo) => {
      const texto = leer(archivo);
      return historia.flatMap((re) => [...texto.matchAll(re)].map((m) => `${archivo}: ${texto.slice(Math.max(0, m.index! - 40), m.index! + 40).replace(/\n/g, ' ')}`));
    });
    expect(halladas, 'un procedimiento volvió a traer historia: va en REGLAS_DEL_TITULAR › historia').toEqual([]);
  });

  it('el Studio es de un solo desarrollador: CLAUDE.md lo dice al empezar y ya no habla del titular y su equipo (nmwdj59bwtit)', () => {
    const entrada = claude.slice(0, claude.indexOf('## One channel'));
    expect(entrada).toContain('the layer between a developer, alone on their computer');
    expect(claude).not.toContain('the owner and their team');
    // Y se automejora: el Studio es también su propio proyecto, con su procedimiento
    expect(claude).toContain('STL Studio directs itself');
  });

  it('los textos públicos nunca hablan de «nosotros»: el creador lo lanza (nmwdj59bwtit)', () => {
    const publicos = ['README.md', 'README.es.md', ...readdirSync(join(raiz, 'docs/difusion'), { recursive: true }).map(String).filter((x) => /\.(html|js|json|md)$/.test(x)).map((x) => join('docs/difusion', x))];
    // «Where we left off» o «Today we use…» no hablan de quien lo creó; esto sí
    const deCreador = [
      /\b(?:nosotros|nuestr[oa]s?)\b/gi,
      /\b(?:our|ours)\b/gi,
      /\b(?:explicamos|invitamos|lanzamos|creamos|construimos|ofrecemos|presentamos|diseñamos|entregamos)\b/gi,
      /\bwe (?:built|release|released|made|created|offer|invite|explain|designed|ship|present|deliver)\b/gi,
    ];
    const halladas = publicos.flatMap((archivo) => {
      const texto = leer(archivo);
      return deCreador.flatMap((re) => [...texto.matchAll(re)].map((m) => `${archivo}: ${texto.slice(Math.max(0, m.index! - 30), m.index! + 30).replace(/\n/g, ' ')}`));
    });
    expect(halladas, 'un texto público habla de «nosotros» como creadores').toEqual([]);
  });

  it('el Studio es agnóstico: ni un proyecto por su nombre en el código, ni la cuenta o el servidor de otro en ningún archivo (nmx0u59nmtit)', () => {
    const archivos = ['src', 'estudio', 'tools', 'plantilla', 'docs/metodo'].flatMap((c) => readdirSync(join(raiz, c), { recursive: true }).map((x) => `${c}/${String(x).replaceAll('\\', '/')}`)).filter((x) => /\.(ts|json|md|css|py|html)$/.test(x) && !x.includes('node_modules/'));
    expect(archivos.length).toBeGreaterThan(200);
    const textos = [...archivos, 'CLAUDE.md', 'AGENTS.md', 'index.html'].map((x) => [x, leer(x)] as const);
    // El código no decide por el nombre de un proyecto; el único que se distingue es el propio Studio (semilla.ts)
    const porNombre = textos.filter(([x]) => x.endsWith('.ts') && !x.endsWith('.test.ts')).flatMap(([x, t]) => [...t.matchAll(/\b(?:proyecto|idProyecto|local\.activo|proyectoActivo)\s*[!=]==\s*'([a-z][a-z0-9-]*)'/g)].filter((m) => !['stl-studio', 'string'].includes(m[1])).map((m) => `${x}: ${m[0]}`));
    expect(porNombre).toEqual([]);
    // Las direcciones de servidores de mentira son las que la norma reserva para ejemplos (RFC 5737) o las de una red local
    const deEjemplo = /^(?:0|10|127|255|169\.254|192\.168|192\.0\.2|198\.51\.100|203\.0\.113|172\.(?:1[6-9]|2\d|3[01]))\./;
    const servidores = textos.flatMap(([x, t]) => [...t.matchAll(/(?:@|\/\/)(\d{1,3}(?:\.\d{1,3}){3})(?![\d.])/g)].filter((m) => !deEjemplo.test(m[1])).map((m) => `${x}: ${m[1]}`));
    expect(servidores).toEqual([]);
    // Y las cuentas de los demás proyectos de este computador, si las hay, no están en el producto
    const local = existsSync(join(raiz, 'estudio.local.json')) ? (JSON.parse(leer('estudio.local.json')) as { cuentasGit?: Record<string, string> }) : {};
    const propia = local.cuentasGit?.['stl-studio']?.toLowerCase();
    const ajenas = Object.values(local.cuentasGit ?? {}).filter((c) => c.toLowerCase() !== propia);
    expect(textos.flatMap(([x, t]) => ajenas.filter((c) => t.toLowerCase().includes(c.toLowerCase())).map((c) => `${x}: ${c}`))).toEqual([]);
  });

  it('lo que vigila cada regla existe: su archivo con lo que la vigila, su prueba o su caso fijo; y la que no tiene, dice por qué', () => {
    const casos = leer('src/director/casosFijos.ts');
    for (const r of REGLAS_DEL_TITULAR) {
      expect(r.vigila.length > 0 || !!r.sinGuardia?.trim(), `${r.id} no dice qué la vigila ni por qué nada`).toBe(true);
      for (const g of r.vigila) {
        const caso = /^caso (c_[a-z_]+)$/.exec(g);
        if (caso) {
          expect(casos, `${r.id}: el caso ${caso[1]} no existe`).toContain(`id: '${caso[1]}'`);
          continue;
        }
        const [archivo, que] = g.split(' › ');
        expect(existsSync(join(raiz, archivo)), `${r.id}: ${archivo} no existe`).toBe(true);
        if (que) expect(leer(archivo).includes(que), `${r.id}: ${archivo} ya no tiene «${que}»`).toBe(true);
      }
    }
  });
});
