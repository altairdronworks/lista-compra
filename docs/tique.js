// Entiende las líneas de un tique de Mercadona y busca el precio de cada producto de la lista.
import { limpio, raices, clave, nucleo, seccionDe, conocida, ENLACE } from './texto.js';

const n2 = t => +t.replace(/\s/g, '').replace(',', '.');
const P = '\\d{1,4}\\s?[.,]\\s?\\d{2}(?!\\d)';
const PESO = new RegExp(`(\\d{1,2}\\s?[.,]\\s?\\d{3})\\s*\\S{0,3}\\s+(${P})\\s*\\S{0,6}(?:\\s\\S{1,4})?\\s+(${P})\\D{0,4}$`);
const LINEA = new RegExp(`^(.*?\\S)\\s+(?:(${P})\\s+)?(${P})\\D{0,4}$`);
const igual = (a, b) => Math.abs(a - b) < .016;
const nombreLimpio = t => t.replace(/^[^\p{L}\d]+|[^\p{L}\d.%)]+$/gu, '').replace(/\s+/g, ' ').toUpperCase();

export function leeLineas(lineas, foto = false) {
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
    // Una foto puede confundir el 1 del principio con l, I o |.
    let uds = 1, resto = l, conUds = false;
    const q = l.match(foto ? /^\W{0,3}(\d{1,2}|[lI|i])(?:\s+|(?=\p{L}{2}))(.+)$/u : /^(\d{1,3})\s+(.+)$/);
    if (q) { uds = +q[1] || 1; resto = q[2]; conUds = true; }
    const m = resto.match(LINEA);
    if (!m) { espera = (conUds || foto) && /\p{L}{3}/u.test(resto) ? { n: nombreLimpio(resto) } : null; continue; }
    if (!conUds && !foto) { espera = null; continue; }
    const imp = n2(m[3]); let n = m[1], p = m[2] ? n2(m[2]) : null, duda = !conUds;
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
// Un tique largo sale en varias fotos: lo que se repite al final de una y al principio de la otra cuenta una vez.
export function junta(partes) {
  const r = { fecha: '', total: null, productos: [] }, k = x => clave(x.n) + '|' + x.imp;
  for (const p of partes) {
    r.fecha ||= p.fecha; r.total ??= p.total;
    let n = Math.min(r.productos.length, p.productos.length);
    while (n && !r.productos.slice(-n).every((x, i) => k(x) === k(p.productos[i]))) n--;
    r.productos.push(...p.productos.slice(n));
  }
  return { ...r, suma: suma(r.productos) };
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
