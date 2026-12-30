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
export const conocida = r => DICC.has(r);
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
export const ENLACE = new Set(['de', 'del', 'con', 'sin', 'para', 'en', 'al', 'a', 'la', 'el', 'los', 'las', 'por', 'tipo', 'd', 'lo'].map(p => raiz(p)));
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

// Para leer en voz alta como lo diría una persona: «2 kg» y «Patatas» es «dos kilos de patatas».
const UNIDAD = { kg: ['kilo', 'kilos'], g: ['gramo', 'gramos'], gr: ['gramo', 'gramos'], l: ['litro', 'litros'], ml: ['mililitro', 'mililitros'], cl: ['centilitro', 'centilitros'] };
const FEM = /^(docena|botella|lata|caja|bolsa|barra|bandeja|garrafa|tableta|malla|unidad)/;
// «1, 5» y «1.5» son 1,5.
export const cifra = c => (c || '').trim().replace(/(\d)\s*[.,]\s*(?=\d)/g, '$1,');
export function dilo(nombre, cantidad = '') {
  // Las siglas se quedan; el resto en minúscula para que no cambie el tono a media frase.
  const n = /^\p{Lu}\p{Ll}/u.test(nombre) ? nombre[0].toLowerCase() + nombre.slice(1) : nombre, c = cifra(cantidad);
  if (!c) return n;
  const m = c.match(/^(½|\d+(?:[.,]\d+)?)\s*(\p{L}+)?\.?$/u); if (!m) return `${n}, ${c}`;
  const x = m[1].replace('.', ','), corta = (m[2] || '').toLowerCase();
  if (!corta) return x === '1' ? n : x === '½' ? `medio ${n}` : /s$/.test(n.split(' ')[0]) ? `${x} ${n}` : `${n}, ${x}`;
  if (/^uds?$/.test(corta)) return `${n}, ${x === '1' ? 'una' : x}`;
  const u = UNIDAD[corta] ? UNIDAD[corta][x === '1' || x === '½' || x === '1,5' ? 0 : 1] : corta, f = FEM.test(u);
  return `${x === '½' ? (f ? 'media ' : 'medio ') + u : x === '1' ? (f ? 'una ' : 'un ') + u : x === '1,5' && UNIDAD[corta] ? u + ' y medio' : /,5$/.test(x) && UNIDAD[corta] ? `${x.slice(0, -2)} ${u} y medio` : `${x} ${u}`} de ${n}`;
}
const y = (a, b) => `${a} ${/^h?i(?![aeou])/i.test(b) ? 'e' : 'y'} ${b}`;
export const enumera = l => l.length < 2 ? l.join('') : y(l.slice(0, -1).join(', '), l.at(-1));
// Una frase por pasillo, sin nombrarlo: así suena a lista dicha de viva voz y las pausas marcan el cambio de pasillo.
export function frases(grupos) {
  const n = grupos.flat().length; if (!n) return ['No falta nada.'];
  const f = grupos.map(g => enumera(g.map(i => dilo(i.nombre, i.cantidad)))), may = t => t[0].toUpperCase() + t.slice(1);
  if (n === 1) return [`Solo falta una cosa: ${f[0]}.`];
  return [`Faltan ${n} cosas.`, ...f.map((t, i) => i && i === f.length - 1 ? `Y por último, ${t}.` : may(t) + '.')];
}
