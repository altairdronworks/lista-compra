// Entiende las líneas de un tique de Mercadona y busca el precio de cada producto de la lista.
import { limpio, raices, clave, nucleo, seccionDe, conocida, cifra, ENLACE } from './texto.js';
import { CAT } from './catala.js';

const n2 = t => +t.replace(/\s/g, '').replace(',', '.');
const P = '\\d{1,4}\\s?[.,]\\s?\\d{2}(?!\\d)';
const PESO = new RegExp(`(\\d{1,2}\\s?[.,]\\s?\\d{3})\\s*\\S{0,3}\\s+(${P})\\s*\\S{0,6}(?:\\s\\S{1,4})?\\s+(${P})\\D{0,4}$`);
const LINEA = new RegExp(`^(.*?\\S)\\s+(?:(${P})\\s+)?(${P})\\D{0,4}$`);
const igual = (a, b) => Math.abs(a - b) < .016;
const nombreLimpio = t => t.replace(/^[^\p{L}\d]+|[^\p{L}\d.%)]+$/gu, '').replace(/\s+/g, ' ').toUpperCase();

export function leeLineas(lineas) {
  const productos = []; let total = null, fecha = '', dentro = false, espera = null;
  const hayCab = lineas.some(l => /descrip|p\.?\s*unit/i.test(limpio(l)));
  for (const cruda of lineas) {
    const l = cruda.replace(/\s+/g, ' ').trim(); if (!l) continue;
    const f = !fecha && l.match(/(\d{2})\s?[/.-]\s?(\d{2})\s?[/.-]\s?(20\d{2})/);
    if (f && +f[2] >= 1 && +f[2] <= 12 && +f[1] >= 1 && +f[1] <= 31) fecha = `${f[3]}-${f[2]}-${f[1]}`;
    if (/descrip|p\.?\s*unit/i.test(limpio(l))) { dentro = true; espera = null; continue; }
    if (hayCab && !dentro) continue;
    if (/^\W*t[o0]ta[l1i]\b/i.test(l)) { const t = l.match(new RegExp(`(${P})\\D{0,4}$`)); if (t) { total ??= n2(t[1]); dentro = false; if (hayCab) continue; break; } }
    const peso = l.match(PESO);
    if (peso) {
      const [kg, p, imp] = [n2(peso[1]), n2(peso[2]), n2(peso[3])];
      if (espera) productos.push({ n: espera.n, uds: 1, kg, p, u: 'kg', imp, duda: Math.abs(kg * p - imp) > .02 });
      espera = null; continue;
    }
    const q = l.match(/^(\d{1,3})\s+(.+)$/); if (!q) { espera = null; continue; }
    const uds = +q[1] || 1, m = q[2].match(LINEA);
    if (!m) { espera = /\p{L}{2}/u.test(q[2]) ? { n: nombreLimpio(q[2]) } : null; continue; }
    const imp = n2(m[3]); let n = m[1], p = m[2] ? n2(m[2]) : null, duda = false;
    if (p !== null && !igual(p * uds, imp)) {
      if (uds === 1) { n += ' ' + m[2]; p = null; } else duda = true; // «LECHE 0,50 1,20»: el primer número es del nombre
    }
    if (p === null) { p = imp / uds; if (uds > 1) duda = true; }
    n = nombreLimpio(n); espera = null;
    if (/\p{L}{2}/u.test(n)) productos.push({ n, uds, p: Math.round(p * 100) / 100, u: 'ud', imp, duda });
  }
  return { fecha, total, productos, suma: suma(productos) };
}
const suma = l => Math.round(l.reduce((a, x) => a + x.imp, 0) * 100) / 100;
const cent = x => Math.round(x * 100) / 100;
// Lo leído de una foto, ya repartido en columnas. Las cuentas del propio tique (kilos × precio) corrigen cifras mal leídas.
export function leeFoto({ lineas, totales = [], fecha }) {
  const productos = []; let espera = null;
  for (const l0 of lineas) {
    const l = { ...l0 };
    if (l.n) { // el número de unidades a veces se queda pegado al nombre, o una arruga parece una letra
      const q = l.n.match(/^(\d)(?:[\s.,;:»]+|(?=\p{L}))/u); if (q) { l.n = l.n.slice(q[0].length); if (l.uds === 1 && +q[1]) l.uds = +q[1]; }
      for (let m; (m = l.n.match(/^1(?:[\s.,;:»]+|(?=\p{L}))/u));) l.n = l.n.slice(m[0].length);
      l.n = corrige(nombreLimpio(l.n.replace(/^\p{L}\s+(?=\p{L}{2})/u, '')));
    }
    if (!l.imp && !l.kg) { espera = l.n && /\p{L}{2}/u.test(l.n) ? l.n : null; continue; }
    const m = l.imp, todas = m ? [...new Set([m.v, ...m.otras, ...(m.v >= 10 ? [cent(m.v % 10 >= 1 ? m.v % 10 : m.v % 1)] : [])])] : []; // una arruga delante parece un 1
    if (l.kg) {
      const esp = l.p ? cent(l.kg * l.p) : null, v = todas.find(x => esp !== null && Math.abs(x - esp) < .016), imp = v ?? m?.v ?? esp;
      if (espera && imp) productos.push({ n: nombreLimpio(espera), uds: 1, kg: l.kg, p: v !== undefined ? l.p : cent(imp / l.kg), u: 'kg', imp, otras: todas.filter(x => x !== imp), duda: v === undefined });
      espera = null; continue;
    }
    espera = null; if (!/\p{L}{2}/u.test(l.n)) continue;
    let imp = m.v, uds = l.uds, p = imp, duda = !m.seguro || m.v >= 10;
    const casi = l.p && uds > 1 && todas.find(x => Math.abs(cent(x / uds) * uds - x) < .001 && Math.abs(x / uds - l.p) < .11);
    if (casi) { imp = casi; p = cent(casi / uds); duda = false; } else if (l.p) { // con precio por unidad, importe ÷ precio da las unidades
      const v = todas.find(x => Math.abs(x / l.p - Math.round(x / l.p)) < .001 && Math.round(x / l.p) > 1);
      if (v !== undefined) { imp = v; p = l.p; uds = Math.round(v / l.p); duda = false; } else if (uds > 1) { p = cent(imp / uds); duda = Math.abs(p * uds - imp) > .001; }
    } else if (uds > 1) { p = cent(imp / uds); duda = true; if (Math.abs(p * uds - imp) > .001) { p = imp; uds = 1; } }
    productos.push({ n: nombreLimpio(l.n), uds, p, u: 'ud', imp, otras: todas.filter(x => x !== imp), duda });
  }
  const f = fecha?.match(/(\d{2})\D(\d{2})\D(\d{4})/);
  return { fecha: f && +f[2] <= 12 && +f[1] <= 31 ? `${f[3]}-${f[2]}-${f[1]}` : '', total: null, totales, productos, suma: suma(productos) };
}
export const cerca = (a, b) => { const x = idTique(a), y = idTique(b), n = Math.max(x.length, y.length); return n ? 1 - distancia(x, y) / n : 0; };
// Un tique largo sale en varias fotos: lo que se repite al final de una y al principio de la otra cuenta una vez.
export function junta(partes) {
  const ig = (x, y) => (Math.abs(x.imp - y.imp) < .001 ? .6 : 0) + cerca(x.n, y.n) * .6, totales = partes.flatMap(p => p.totales || []);
  const r = { fecha: '', total: null, productos: [] }, sitio = p => (p.fecha ? 0 : 1) + (p.totales?.length ? 2 : 0); // la de la fecha va primero y la del total, la última
  for (const p of partes.some(p => p.totales) ? [...partes].sort((a, b) => sitio(a) - sitio(b)) : partes) {
    r.fecha ||= p.fecha; r.total ??= p.total;
    // Se casan las dos listas en orden, dejando huecos: una foto puede haberse saltado un renglón.
    const A = r.productos, B = p.productos, V = Array.from({ length: A.length + 1 }, () => new Float64Array(B.length + 1)), pares = [];
    for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++) V[i][j] = Math.max(V[i - 1][j], V[i][j - 1], V[i - 1][j - 1] + ig(A[i - 1], B[j - 1]) - .5);
    for (let i = A.length, j = B.length; i && j;) { if (V[i][j] === V[i - 1][j]) i--; else if (V[i][j] === V[i][j - 1]) j--; else pares.unshift([--i, --j]); }
    if (!A.length || !pares.length || pares.length < Math.min(3, A.length - pares[0][0], B.length)) { A.push(...B); continue; }
    for (const [i, j] of pares) {
      const v = A[i], x = B[j], b = v.duda && !x.duda ? x : v, otras = [...new Set([v.imp, x.imp, ...(v.otras || []), ...(x.otras || [])])];
      A[i] = { ...b, n: x.n.length > v.n.length && x.n.endsWith(v.n) && /^\p{L}\. /u.test(x.n) ? x.n : v.n, otras: otras.filter(o => o !== b.imp), duda: b.duda || Math.abs(v.imp - x.imp) > .001 };
    }
    A.push(...B.slice(pares.at(-1)[1] + 1));
  }
  let s = suma(r.productos);
  for (let i = totales.length; i--;) if (totales[i] < s * .75) totales.splice(i, 1); // es una cuota de IVA, no el total
  // Cifras con más de una lectura: vale la combinación, de dos cambios como mucho, que hace cuadrar el total.
  if (totales.length && !totales.some(t => igual(t, s))) {
    const op = r.productos.flatMap(x => (x.otras || []).map(o => ({ x, o }))).slice(0, 40), busca = (i, s, n) => {
      if (totales.some(t => igual(t, s))) return [];
      if (!n) return null;
      for (let k = i; k < op.length; k++) { const v = busca(k + 1, s - op[k].x.imp + op[k].o, n - 1); if (v) return [op[k], ...v]; }
      return null;
    };
    for (let n = 1; n < 3; n++) { const v = busca(0, s, n); if (v && new Set(v.map(c => c.x)).size === v.length) { for (const { x, o } of v) { x.p = x.u === 'kg' ? cent(o / x.kg) : cent(o / x.uds); x.imp = o; x.duda = x.repasa = n > 1; } s = suma(r.productos); break; } }
  }
  r.total ??= totales.find(t => igual(t, s)) ?? totales.filter((t, i) => totales.indexOf(t) !== i).sort((a, b) => b - a)[0] ?? totales[0] ?? null;
  return { ...r, suma: s };
}

export const idTique = n => limpio(n).replace(/[^a-z0-9ñç]+/g, ' ').trim().slice(0, 100);
const distancia = (a, b) => {
  let f = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] !== b[j - 1])); f = g; }
  return f[b.length];
};
// Si una foto lee «LECHE ENTFRA P6» y ya se conoce «LECHE ENTERA P6», es el mismo producto.
export function yaConocido(n, nombres) {
  nombres = nombres.filter(x => corrige(x) === x); // uno guardado con una errata ya sabida no se repite
  const a = idTique(n); let mejor = null, d0 = Math.floor(a.length * .15) + .5;
  for (const x of nombres) {
    const b = idTique(x); if (a === b) return x;
    if (a.replace(/\D/g, '') !== b.replace(/\D/g, '') || Math.abs(a.length - b.length) > d0) continue;
    const d = distancia(a, b); if (d < d0) { d0 = d; mejor = x; }
  }
  return mejor || n;
}

const MARCA = new Set(['hacendado', 'deliplus', 'bosque', 'verde'].map(x => clave(x)));
const trozos = n => limpio(n).replace(/\.(?=\p{L})/gu, '. ').replace(/c\//g, 'con ').replace(/s\//g, 'sin ').replace(/[^a-z0-9ñ.%'\s-]/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').split(/\s+/).map(x => x.replace(/^['-]+|['-]+$/g, '')).filter(Boolean);
// Pasa «LLET FRESCA SENCERA» a «leche fresca entera». Lo que no conoce lo deja igual.
export function traduce(n) {
  const p = trozos(n), f = [];
  for (let i = 0; i < p.length;) {
    let k = Math.min(3, p.length - i), v; for (; k; k--) if ((v = CAT.get(p.slice(i, i + k).join(' ').replace(/\.$/, '')))) break;
    f.push(v || p[i]); i += k || 1;
  }
  return f.join(' ');
}
const VOC = [...CAT.keys()].filter(x => x.length >= 5 && !/[ .']/.test(x));
// Una letra mal leída en una foto: «LLETXIU» es «LLEIXIU».
const corrige = n => n.replace(/\bOLT\b/, 'OLI').replace(/\bSOTA\b/, 'SOIA').replace(/\bBL$/, '8L').replace(/\bP[O0EG](?=\s+LLA)/, 'P6').replace(/(\p{L}) NE (?=\p{L})/u, '$1 DE ').replace(/^(\p{L}), /u, '$1. ').replace(/\b[S5][O0]{2}ML\b/, '500ML').replace(/\bZERD\b/, 'ZERO').replace(/(\p{L}{2})0\b/gu, '$1O').replace(/\.1$/, '').replace(/GIRA-?[S5][O0][L1]/, 'GIRA-SOL').split(' ').map(w => {
  const x = limpio(w); if (x.length < 5 || /[^a-zñ-]/.test(x) || CAT.has(x) || conocida(clave(x))) return w;
  const c = VOC.filter(v => Math.abs(v.length - x.length) < 2 && distancia(v, x) === 1); return c.length === 1 ? c[0].toUpperCase() : w;
}).join(' ');
const partes = new Map();
const parte = n => {
  let x = partes.get(n);
  if (!x) { const t = traduce(n); partes.set(n, x = { r: raices(t), s: seccionDe(t) }); }
  return x;
};
// El tique abrevia: «MANZ.» es manzana y «YOG» es yogur. «PAN» no es panceta, porque pan ya es una palabra.
const casa = (t, r) => t === r || (t.replace(/\.$/, '').length >= 3 && r.startsWith(t.replace(/\.$/, '')) && (t.endsWith('.') || !conocida(t)));
function puntos(nombre, t) {
  const { r, s } = parte(t.n), sn = seccionDe(nombre), nu = nucleo(nombre);
  if (!nu.length || (s !== 'otros' && sn !== 'otros' && s !== sn)) return null;
  const donde = nu.map(x => r.findIndex(y => casa(y, x))); if (donde.includes(-1)) return null;
  const todo = raices(nombre).filter(x => !ENLACE.has(x) && !MARCA.has(x)), van = todo.filter(x => r.some(y => casa(y, x))).length;
  return { t, van: van / todo.length, primero: Math.min(...donde) === 0 || /^\d/.test(r[0]) ? 1 : 0, largo: r.length };
}
// En la lista también se puede escribir en catalán: «Tomate amanida» es «tomate ensalada».
export const parecidos = (nombre, tiques, es = traduce(nombre)) => tiques.map(t => [puntos(nombre, t), puntos(es, t)].filter(Boolean).sort((a, b) => b.van - a.van)[0]).filter(Boolean)
  .sort((a, b) => b.van - a.van || b.primero - a.primero || (a.t.f < b.t.f ? 1 : a.t.f > b.t.f ? -1 : 0) || a.largo - b.largo);
// Solo se pone solo si están todas las palabras: «leche desnatada» no coge el precio de la entera.
export const precioDe = (nombre, tiques) => { const m = parecidos(nombre, tiques)[0]; return m?.van === 1 ? m.t : null; };

export const euros = t => t.p.toFixed(2).replace('.', ',') + ' €' + (t.u === 'kg' ? '/kg' : '');
const MES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
export const dia = f => { const [a, m, d] = f.split('-'); return `${+d} ${MES[m - 1]}${+a === new Date().getFullYear() ? '' : ' ' + a}`; };

// Lo que costará una línea de la lista. Devuelve {v} o {no: por qué no se puede contar}: nunca cero en silencio.
const num = x => x === '½' ? .5 : +x.replace(',', '.');
const PESOS = { kg: ['g', 1000], kilo: ['g', 1000], kilos: ['g', 1000], g: ['g', 1], gr: ['g', 1], gramos: ['g', 1], l: ['ml', 1000], litro: ['ml', 1000], litros: ['ml', 1000], cl: ['ml', 10], ml: ['ml', 1] };
const PAQUETE = /^(paquete|pack|caja|bolsa|malla|bandeja|manojo)s?$/;
const PIEZA = /^(uds?|unidad(es)?|lata|botella|bote|brick|brik|garrafa|tarro|rollo|barra|sobre|tableta|carton|cartones)s?$/;
export function envase(n) { // cuántas piezas trae y cuánto pesa lo que pone en el tique: «P6», «6X1,5L», «12 HUEVOS», «3 KG»
  const x = limpio(n), h = x.match(/^(\d{1,2})\s+(?:huev|ous)/) || (/huev|\bous\b/.test(x) && x.match(/\b(6|10|12|18|24|30)\b/));
  const k = h || x.match(/\bp-?(\d{1,2})\b/) || x.match(/\bpack[\s-]?(\d{1,2})\b/) || x.match(/\b(\d{1,2})\s?x\s?\d/) || x.match(/\b(\d{1,2})\s?(?:uds?|u)\b/);
  const m = x.match(/(\d+(?:[.,]\d+)?)\s?(kg|gr|g|cl|ml|l)\b/), q = m && PESOS[m[2]];
  return { piezas: k ? +k[1] : 1, huevos: !!h || /huev|\bous\b/.test(x), mide: q ? [q[0], num(m[1]) * q[1] * (/\dx?\s?x\s?\d/.test(x) && k ? +k[1] : 1)] : null };
}
export function coste(cantidad, t) {
  if (!t) return { no: 'Sin precio' };
  const c = limpio(cifra(cantidad)).trim(), m = c.match(/^(½|\d+(?:[.,]\d+)?)\s*([a-zñ]+)?\.?$/), ok = v => ({ v: cent(v) });
  if (c && !m) return { no: 'No entiendo la cantidad' };
  const n = m ? num(m[1]) : 1, u = m?.[2] || '', w = PESOS[u];
  if (t.u === 'kg') return w?.[0] === 'g' ? ok(n * w[1] / 1000 * t.p) : m && !u && !Number.isInteger(n) ? ok(n * t.p) : { no: m && !u ? `Va por kilo. ¿Son ${m[1]} kg?` : 'Va por kilo. Pon cuántos kilos' };
  if (!c) return ok(t.p);
  const e = envase(t.n);
  if (w) return e.mide?.[0] === w[0] ? ok(Math.ceil(n * w[1] / e.mide[1] - 1e-9) * t.p) : { no: 'No sé cuánto trae el envase' };
  if (u && !PAQUETE.test(u) && !PIEZA.test(u) && !/^docenas?$/.test(u)) return { no: 'No entiendo la cantidad' };
  const pz = /^docena/.test(u) ? n * 12 : n;
  if (!Number.isInteger(pz)) return { no: 'No entiendo la cantidad' };
  if (PAQUETE.test(u) || (e.piezas === 1 && !e.huevos)) return ok(pz * t.p);
  if (e.piezas === 1) return { no: 'No sé cuántos trae el envase' };
  if (e.huevos || pz % e.piezas === 0) return ok(Math.ceil(pz / e.piezas) * t.p);
  return { no: `Viene de ${e.piezas} en ${e.piezas}. Pon cuántos packs` };
}
export const anterior = t => t.fa ? `antes ${euros({ p: t.pa, u: t.u })} el ${dia(t.fa)}` : '';
