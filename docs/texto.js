// Convierte lo que se dicta en productos: separa, saca cantidades y busca el pasillo.
import { SECCIONES } from './datos.js';

export const limpio = t => t.toLowerCase().normalize('NFD').replace(/n\u0303/g, 'ñ').replace(/[\u0300-\u036f]/g, '');
// Raíz común para singular y plural: leche/leches, pan/panes, nuez/nueces.
const raiz = p => p.length <= 3 ? p.replace(/^(\w\w)s$/, '$1')
  : p.replace(/s$/, '').replace(/(?<=..)e$/, '').replace(/z$/, 'c');
export const raices = t => limpio(t).split(/[^a-z0-9ñç.%]+/).filter(Boolean).map(raiz);
export const clave = t => raices(t).join(' ');

const DICC = new Map();
let MAX = 1;
for (const [id, , lista] of SECCIONES) for (const termino of lista.split(',')) {
  const k = clave(termino);
  if (!k) continue;
  if (!DICC.has(k)) DICC.set(k, id);
  MAX = Math.max(MAX, k.split(' ').length);
}
function mayor(rs, i) { // término más largo del diccionario que empieza en i
  for (let n = Math.min(MAX, rs.length - i); n > 0; n--) {
    const s = DICC.get(rs.slice(i, i + n).join(' '));
    if (s) return { n, s };
  }
  return null;
}
export function seccionDe(nombre, aprendido = {}) {
  const k = clave(nombre);
  if (aprendido[k]) return aprendido[k];
  const rs = k.split(' ');
  if (rs.some(r => /^congelad[oa]$/.test(r))) return 'congelados';
  for (let i = 0; i < rs.length; i++) { const m = mayor(rs, i); if (m) return m.s; }
  return 'otros';
}
// Palabras que identifican el producto: "leche semidesnatada" -> ["lech"]
export function nucleo(nombre) {
  const rs = raices(nombre);
  for (let i = 0; i < rs.length; i++) {
    const m = mayor(rs, i);
    if (m) return rs.slice(i, i + m.n).filter(r => !ENLACE.has(r));
  }
  return rs.filter(r => !ENLACE.has(r));
}

const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, medio: '½', media: '½' };
const UNI = { kilo: 'kg', kilos: 'kg', kg: 'kg', gramo: 'g', gramos: 'g', g: 'g', gr: 'g', litro: 'l', litros: 'l', l: 'l', docena: 'docena', docenas: 'docenas' };
for (const u of ['paquete', 'botella', 'lata', 'bote', 'caja', 'bolsa', 'barra', 'bandeja', 'garrafa', 'brik', 'brick', 'pack', 'tarro', 'cartón', 'carton', 'rollo', 'manojo', 'sobre', 'tableta', 'malla', 'unidad'])
  UNI[u] = u, UNI[u + (/[nd]$/.test(u) ? 'es' : 's')] = u + (/[nd]$/.test(u) ? 'es' : 's');
const ENLACE = new Set(['de', 'del', 'con', 'sin', 'para', 'en', 'al', 'a', 'la', 'el', 'los', 'las', 'por', 'tipo', 'd', 'lo'].map(p => raiz(p)));
const ARTICULO = new Set(['el', 'la', 'los', 'las', 'unos', 'unas', 'algo', 'mas', 'tambien', 'otro', 'otra', 'y', 'e', 'de', 'del']);
const RELLENO = /^(?:(?:vale|a ver|oye|bueno|pues|necesitamos|necesito|hay que|tenemos que|tengo que|quiero|queremos|comprar|compra|apunta(?:me)?|añade(?:me)?|pon(?:me)?|anota(?:me)?|falta[n]?|nos falta[n]?|tambien|y)\s+)+/;

const numero = p => { const q = limpio(p); return q in NUM ? NUM[q] : /^\d+([.,]\d+)?$/.test(q) ? q.replace('.', ',') : null; };
const unidad = p => p && UNI[limpio(p)];

function trozo(texto) {
  const ps = texto.trim().split(/\s+/).filter(Boolean);
  const rs = ps.map(p => raices(p).join('') || '_');
  const fuera = [];
  let it = null;
  const cierra = () => { if (it && it.p.length) fuera.push(it); it = null; };
  for (let i = 0; i < ps.length;) {
    const enlazado = i > 0 && it?.p.length && ENLACE.has(rs[i - 1]);
    const n = numero(ps[i]);
    if (n !== null && !enlazado) {
      const u = unidad(ps[i + 1]);
      const tras = i + (u ? 2 : 1);
      // "leche 2 litros": la cantidad va detrás y pertenece a lo anterior
      const detras = it?.p.length && !it.c && (tras >= ps.length || (u && !/^de$/i.test(ps[tras]) && (numero(ps[tras]) !== null || mayor(rs, tras))));
      if (detras) { it.c = u ? `${n} ${u}` : `${n}`; i = tras; cierra(); continue; }
      if (tras < ps.length) {
        cierra();
        it = { p: [], c: u ? `${n} ${u}` : `${n}` };
        i = tras;
        if (u && /^de$/i.test(ps[i])) i++;
        continue;
      }
    }
    if (!it?.p.length && ARTICULO.has(limpio(ps[i])) && i < ps.length - 1) { it ??= { p: [], c: '' }; i++; continue; }
    // "el pan la leche": el artículo abre producto nuevo si no viene de una preposición
    if (it?.conocido && /^(el|la|los|las)$/i.test(ps[i]) && !enlazado && mayor(rs, i + 1)) { cierra(); i++; continue; }
    const m = mayor(rs, i);
    if (m && it?.p.length && it.conocido && !enlazado) cierra();
    it ??= { p: [], c: '' };
    const paso = m ? m.n : 1;
    if (m) it.conocido = true;
    it.p.push(...ps.slice(i, i + paso));
    i += paso;
  }
  cierra();
  return fuera.map(x => {
    while (x.p.length > 1 && ENLACE.has(raices(x.p.at(-1)).join(''))) x.p.pop();
    const nombre = x.p.join(' ');
    return { nombre: nombre[0].toUpperCase() + nombre.slice(1), cantidad: x.c === '1' ? '' : x.c };
  });
}
export function productos(texto) {
  let t = ' ' + texto.replace(/\s+/g, ' ').trim() + ' ';
  t = t.replace(/\b(?:un |1 )?(kilo|litro) y medio\b/gi, '1.5 $1s').replace(/\b(dos|tres|2|3) (kilos|litros) y medio\b/gi, (_, n, u) => `${numero(n)}.5 ${u}`)
    .replace(/\bpor favor\b/gi, ' ').replace(/(\d)\s*(kg|g|gr|l)\b/gi, '$1 $2');
  return t.split(/\n|;|,(?!\d)|\.(?!\d)|\s+(?:y|e|más|mas|también|tambien)\s+(?!medi[oa]\b)/i)
    .map(s => { const q = s.trim(); const m = limpio(q + ' ').match(RELLENO); return m && limpio(q).length === q.length ? q.slice(m[0].length) : q; })
    .filter(s => s.trim()).flatMap(trozo);
}
// Qué cosas de la lista pueden ser el producto escaneado, de más a menos probable.
export function candidatos(descripcion, items) {
  const d = new Set(raices(descripcion));
  return items.map(it => {
    const n = nucleo(it.nombre), todo = raices(it.nombre).filter(r => !ENLACE.has(r));
    if (!n.length || !n.every(r => d.has(r))) return null;
    return { it, p: todo.filter(r => d.has(r)).length + todo.filter(r => d.has(r)).length / todo.length, exacto: todo.every(r => d.has(r)) };
  }).filter(Boolean).sort((a, b) => b.p - a.p);
}

// «1 kg» se lee «1 kilo». El resto se deja como está.
const UNIDAD = { kg: ['kilo', 'kilos'], g: ['gramo', 'gramos'], gr: ['gramo', 'gramos'], l: ['litro', 'litros'], ml: ['mililitro', 'mililitros'], cl: ['centilitro', 'centilitros'], ud: ['unidad', 'unidades'], uds: ['unidad', 'unidades'] };
export const diCantidad = c => c.replace(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|cl|l|uds|ud)\b\.?/gi, (_, n, u) => `${n} ${UNIDAD[u.toLowerCase()][n === '1' ? 0 : 1]}`);
