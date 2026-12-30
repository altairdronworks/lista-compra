// Entiende las líneas de un tique de Mercadona y busca el precio de cada producto de la lista.
import { limpio, raices, clave, nucleo, seccionDe, conocida, ENLACE } from './texto.js';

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
  for (const l of lineas) {
    if (!l.imp && !l.kg) { espera = l.n && /\p{L}{2}/u.test(l.n) ? l.n : null; continue; }
    const m = l.imp, todas = m ? [m.v, ...m.otras] : [];
    if (l.kg) {
      const esp = l.p ? cent(l.kg * l.p) : null, v = todas.find(x => esp !== null && Math.abs(x - esp) < .016), imp = v ?? m?.v ?? esp;
      if (espera && imp) productos.push({ n: nombreLimpio(espera), uds: 1, kg: l.kg, p: v !== undefined ? l.p : cent(imp / l.kg), u: 'kg', imp, otras: todas.filter(x => x !== imp), duda: v === undefined });
      espera = null; continue;
    }
    espera = null; if (!/\p{L}{2}/u.test(l.n)) continue;
    let imp = m.v, uds = l.uds, p = imp, duda = !m.seguro;
    if (l.p) { // con precio por unidad, importe ÷ precio da las unidades
      const v = todas.find(x => Math.abs(x / l.p - Math.round(x / l.p)) < .001 && Math.round(x / l.p) > 1);
      if (v !== undefined) { imp = v; p = l.p; uds = Math.round(v / l.p); duda = false; } else if (uds > 1) { p = cent(imp / uds); duda = Math.abs(p * uds - imp) > .001; }
    } else if (uds > 1) { p = cent(imp / uds); duda = true; if (Math.abs(p * uds - imp) > .001) { p = imp; uds = 1; } }
    productos.push({ n: nombreLimpio(l.n), uds, p, u: 'ud', imp, otras: todas.filter(x => x !== imp), duda });
  }
  const f = fecha?.match(/(\d{2})\D(\d{2})\D(\d{4})/);
  return { fecha: f && +f[2] <= 12 && +f[1] <= 31 ? `${f[3]}-${f[2]}-${f[1]}` : '', total: null, totales, productos, suma: suma(productos) };
}
const cerca = (a, b) => { const x = idTique(a), y = idTique(b), n = Math.max(x.length, y.length); return n ? 1 - distancia(x, y) / n : 0; };
// Un tique largo sale en varias fotos: lo que se repite al final de una y al principio de la otra cuenta una vez.
export function junta(partes) {
  const ig = (x, y) => (Math.abs(x.imp - y.imp) < .001 ? .6 : 0) + cerca(x.n, y.n) * .6, totales = partes.flatMap(p => p.totales || []);
  const r = { fecha: '', total: null, productos: [] };
  for (const p of partes) {
    r.fecha ||= p.fecha; r.total ??= p.total;
    let mejor = { n: 0, q: 0 };
    for (let n = 1; n <= Math.min(r.productos.length, p.productos.length); n++) {
      const q = r.productos.slice(-n).reduce((s, x, i) => s + ig(x, p.productos[i]), 0) / n;
      if (q >= .7 && q * Math.sqrt(n) > mejor.q * Math.sqrt(mejor.n)) mejor = { n, q };
    }
    const base = r.productos.length - mejor.n;
    p.productos.forEach((x, i) => {
      if (i >= mejor.n) { r.productos.push(x); return; }
      const v = r.productos[base + i], otras = [...new Set([v.imp, x.imp, ...(v.otras || []), ...(x.otras || [])])];
      const b = v.duda && !x.duda ? x : v; r.productos[base + i] = { ...b, n: v.n, otras: otras.filter(o => o !== b.imp), duda: b.duda || Math.abs(v.imp - x.imp) > .001 };
    });
  }
  let s = suma(r.productos);
  if (totales.length && !totales.some(t => igual(t, s))) { // una cifra con dos lecturas: vale la que hace cuadrar el total
    cambia: for (const x of r.productos) for (const o of x.otras || []) if (totales.some(t => igual(t, s - x.imp + o))) { x.p = x.u === 'kg' ? cent(o / x.kg) : cent(o / x.uds); x.imp = o; s = suma(r.productos); break cambia; }
  }
  r.total ??= totales.find(t => igual(t, s)) ?? totales.find((t, i) => totales.indexOf(t) !== i) ?? totales[0] ?? null;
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
  const a = idTique(n); let mejor = null, d0 = Math.floor(a.length * .15) + .5;
  for (const x of nombres) {
    const b = idTique(x); if (a === b) return x;
    if (a.replace(/\D/g, '') !== b.replace(/\D/g, '') || Math.abs(a.length - b.length) > d0) continue;
    const d = distancia(a, b); if (d < d0) { d0 = d; mejor = x; }
  }
  return mejor || n;
}

const MARCA = new Set(['hacendado', 'deliplus', 'bosque', 'verde'].map(x => clave(x)));
const partes = new Map();
const parte = n => {
  let x = partes.get(n);
  if (!x) partes.set(n, x = { r: raices(n.replace(/\.(?=\p{L})/gu, '. ').replace(/(\p{L})\/(?=\p{L})/gu, '$1 ')), s: seccionDe(n) });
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
export const parecidos = (nombre, tiques) => tiques.map(t => puntos(nombre, t)).filter(Boolean)
  .sort((a, b) => b.van - a.van || b.primero - a.primero || (a.t.f < b.t.f ? 1 : a.t.f > b.t.f ? -1 : 0) || a.largo - b.largo);
// Solo se pone solo si están todas las palabras: «leche desnatada» no coge el precio de la entera.
export const precioDe = (nombre, tiques) => { const m = parecidos(nombre, tiques)[0]; return m?.van === 1 ? m.t : null; };

export const euros = t => t.p.toFixed(2).replace('.', ',') + ' €' + (t.u === 'kg' ? '/kg' : '');
const MES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
export const dia = f => { const [a, m, d] = f.split('-'); return `${+d} ${MES[m - 1]}${+a === new Date().getFullYear() ? '' : ' ' + a}`; };
