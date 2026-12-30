// Saca las líneas de texto de un PDF o de una foto. Todo se hace en el móvil: el tique no sale de él.
import { leeLineas, leeFoto, junta } from './tique.js';
const lib = f => new URL('lib/' + f, document.baseURI).href;

let pdf;
async function lineasPdf(archivo) {
  if (!pdf) { pdf = await import(lib('pdf.js')); pdf.GlobalWorkerOptions.workerSrc = lib('pdf-obrero.js'); }
  const tarea = pdf.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()), isEvalSupported: false, useSystemFonts: true, verbosity: 0 }), doc = await tarea.promise, fuera = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, 10); n++) {
      const filas = [];
      for (const t of (await (await doc.getPage(n)).getTextContent()).items) {
        if (!t.str?.trim()) continue;
        const x = t.transform[4], y = t.transform[5], alto = Math.abs(t.transform[3]) || t.height || 8;
        let f = filas.find(f => Math.abs(f.y - y) < alto * .5); if (!f) filas.push(f = { y, t: [] });
        f.t.push({ x, fin: x + t.width, s: t.str, alto });
      }
      // Los trozos pegados son la misma palabra; con hueco entre medias son columnas.
      for (const f of filas.sort((a, b) => b.y - a.y)) fuera.push(f.t.sort((a, b) => a.x - b.x).reduce((s, t, i, l) => s + (i && t.x - l[i - 1].fin > t.alto * .12 ? ' ' : '') + t.s, ''));
    }
  } finally { tarea.destroy(); }
  return fuera;
}

async function imagen(archivo) {
  try { return await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { /* Safari antiguo */ }
  const i = new Image(), u = URL.createObjectURL(archivo); i.src = u;
  try { await i.decode(); } finally { URL.revokeObjectURL(u); }
  return i;
}
// Blanco y negro comparando cada punto con su alrededor: aguanta sombras y papel arrugado.
export async function prepara(archivo) {
  const i = await imagen(archivo), w0 = i.width, h0 = i.height, e = Math.min(1, 3200 / Math.max(w0, h0), Math.sqrt(8e6 / (w0 * h0))), w = Math.round(w0 * e), h = Math.round(h0 * e);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(i, 0, 0, w, h); i.close?.();
  const d = g.getImageData(0, 0, w, h), p = d.data, s = new Float64Array((w + 1) * (h + 1)), gris = new Uint8Array(w * h);
  for (let y = 0, k = 0; y < h; y++) { let fila = 0; for (let x = 0; x < w; x++, k++) { const v = gris[k] = (p[k * 4] * 3 + p[k * 4 + 1] * 6 + p[k * 4 + 2]) / 10; fila += v; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + fila; } }
  const r = Math.max(12, Math.round(w / 50));
  for (let y = 0, k = 0; y < h; y++) {
    const a = Math.max(0, y - r) * (w + 1), b = Math.min(h, y + r) * (w + 1), alto = (b - a) / (w + 1);
    for (let x = 0; x < w; x++, k++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r), media = (s[b + x1] - s[a + x1] - s[b + x0] + s[a + x0]) / ((x1 - x0) * alto);
      p[k * 4] = p[k * 4 + 1] = p[k * 4 + 2] = Math.max(0, Math.min(255, (gris[k] - media * .8) * 6 + 90));
    }
  }
  g.putImageData(d, 0, 0); return c;
}
export async function lector(avance) {
  if (!window.Tesseract) await new Promise((ok, mal) => document.head.append(Object.assign(document.createElement('script'), { src: lib('tess.js'), onload: ok, onerror: mal })));
  return Tesseract.createWorker('spa', 1, { workerPath: lib('tess-obrero.js'), corePath: lib('tess-nucleo.wasm.js'), langPath: lib('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', logger: m => m.status === 'recognizing text' && avance(m.progress) });
}
async function lee(t, lienzo, modo, soloCifras = false) {
  await t.setParameters({ tessedit_pageseg_mode: modo, tessedit_char_whitelist: soloCifras ? '0123456789,' : '', preserve_interword_spaces: '1' });
  const { data } = await t.recognize(lienzo, {}, { text: true, blocks: true }), fuera = [];
  for (const b of data.blocks || []) for (const q of b.paragraphs) for (const l of q.lines) fuera.push(l.words.filter(w => w.text.trim()).map(w => ({ s: w.text.trim(), c: w.confidence, x0: w.bbox.x0, x1: w.bbox.x1, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 })));
  return fuera.filter(l => l.length);
}
const mediana = l => [...l].sort((a, b) => a - b)[l.length >> 1];
// Recta x = a·y + b que pasa por más puntos.
function recta(ps, margen) {
  let mejor = { n: 0 };
  for (const p of ps) for (const q of ps) {
    if (q.y - p.y < margen * 6) continue;
    const a = (q.x - p.x) / (q.y - p.y); if (Math.abs(a) > .35) continue;
    const b = p.x - a * p.y, n = ps.reduce((s, r) => s + (Math.abs(a * r.y + b - r.x) < margen ? 1 : 0), 0);
    if (n > mejor.n) mejor = { a, b, n };
  }
  return mejor;
}
// El borde de una columna no es recto si el papel se curva: desde la recta, sigue los puntos vecinos y devuelve la x de cada altura.
function curva(ps, r, margen, alto) {
  const cerca = (l, y, n) => [...l].sort((p, q) => Math.abs(p.y - y) - Math.abs(q.y - y)).slice(0, n);
  const local = (l, y, n) => { const v = cerca(l, y, n), k = []; for (const p of v) for (const q of v) if (q.y - p.y > margen) k.push((q.x - p.x) / (q.y - p.y)); const a = k.length ? mediana(k) : r.a; return mediana(v.map(p => p.x + a * (y - p.y))); };
  const van = ps.filter(p => Math.abs(r.a * p.y + r.b - p.x) < margen); let faltan = ps.filter(p => !van.includes(p));
  for (let sigue = van.length >= 3; sigue;) {
    sigue = false; faltan.sort((p, q) => Math.min(...van.map(v => Math.abs(v.y - p.y))) - Math.min(...van.map(v => Math.abs(v.y - q.y))));
    for (const p of faltan) if (Math.abs(local(van, p.y, 5) - p.x) < margen) { van.push(p); faltan = faltan.filter(q => q !== p); sigue = true; break; }
  }
  if (van.length < 3) return { van, en: y => r.a * y + r.b };
  const paso = Math.max(4, Math.round(margen / 2)), X = Array.from({ length: Math.ceil(alto / paso) + 2 }, (_, i) => local(van, i * paso, 7)), S = X.map((_, i) => { const v = X.slice(Math.max(0, i - 3), i + 4); return v.reduce((a, x) => a + x, 0) / v.length; });
  return { van, en: y => { const q = Math.max(0, Math.min(S.length - 1.001, y / paso)), i = Math.floor(q); return S[i] + (S[i + 1] - S[i]) * (q - i); } };
}
// Recorta una columna que se tuerce, de «de(y)» a «a(y)», y la deja recta.
function tira(c, de, a, y0, y1, margen = 20) {
  let ancho = 0; for (let y = y0; y <= y1; y += 16) ancho = Math.max(ancho, a(y) - de(y));
  ancho = Math.round(ancho);
  const w = ancho + margen * 2, h = Math.round(y1 - y0) + margen * 2, t = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = t.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h - margen * 2; y += 2) { const x = Math.round(de(y0 + y)), an = Math.min(ancho, Math.round(a(y0 + y)) - x); if (an > 0) g.drawImage(c, x, Math.round(y0 + y), an, 2, margen, y + margen, an, 2); }
  return t;
}
const PRECIO = /^\D?\d{1,3}\s?[.,]\s?\d{2}\D?$/;
/* El papel se curva y el precio queda más alto o más bajo que su nombre. Por eso se leen por separado
   la columna de nombres y la de importes, y luego se casan en orden. */
export async function lineasFoto(t, c, ver) {
  const palabras = (await lee(t, c, '11')).flat(), todos = palabras.filter(w => PRECIO.test(w.s)).sort((a, b) => a.y - b.y);
  // Del total para abajo hay otra tabla, la del IVA, con las cifras en otro sitio: no cuenta para seguir la columna.
  const fin = Math.min(...palabras.filter(w => /^\W?(total|targeta|tarjeta|bancaria|base|quota|cuota|impo[sn])/i.test(w.s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && w.y > (todos[2]?.y ?? 1e9)).map(w => w.y - w.h / 2)), ps = todos.filter(w => w.y < fin);
  if (ps.length < 3) return { lineas: [], totales: [] };
  const h = mediana(ps.map(w => w.h)), ancho = mediana(ps.map(w => w.x1 - w.x0));
  let r = recta(ps.map(w => ({ x: w.x1, y: w.y })), h * .9);
  const derecha = ps.filter(w => w.x1 - (r.a * w.y + r.b) > ancho * 1.5); // la columna de importes es la de más a la derecha
  if (derecha.length >= Math.max(3, ps.length * .25)) r = recta(derecha.map(w => ({ x: w.x1, y: w.y })), h * .9);
  const { van: col, en: B } = curva(ps.map(w => ({ x: w.x1, y: w.y })), r, h * .9, c.height);
  const rel = w => w.x0 - B(w.y), textos = palabras.filter(w => /[\p{L}]{3}|^\d$/u.test(w.s) && w.c > 40 && rel(w) < -ancho * 2 && Math.abs(w.h - h) < h * .6);
  const unos = textos.filter(w => /^\d$/.test(w.s)).map(w => ({ x: w.x0, y: w.y })), izq = recta(unos, h * .8);
  const y0 = Math.max(0, Math.min(...col.map(w => w.y)) - h * 5), y1 = Math.min(c.height, Math.max(...col.map(w => w.y)) + h * 3);
  const bordes = textos.map(rel).sort((a, b) => a - b), I = izq.n >= 5 ? curva(unos, izq, h * .8, c.height).en : null, fijo = bordes[Math.floor(bordes.length * .03)] - h * 2;
  const L = I ? y => Math.min(I(y) - h, B(y) - ancho * 3) : y => B(y) + fijo;
  let x0 = 0; for (let y = y0; y <= y1; y += h) x0 = Math.min(x0, L(y) - B(y));
  const M = 20, cw = ancho / 4, desde = d => y => B(y) + d, tn = tira(c, L, desde(-ancho * 1.25), y0, y1, M), ti = tira(c, desde(-ancho * 1.3), desde(h * .45), y0, y1, M);
  // Los importes se leen cuatro veces, a distinto tamaño y grosor, y gana la lectura más repetida.
  const importes = junta3(await Promise.all([[1, 0], [1.6, 0], [1.3, 1], [2, 0]].map(async ([e, f]) => (await lee(t, escala(ti, e, f), '6', true)).map(l => ({ d: cifras(l.map(w => w.s).join('')), y: mediana(l.map(w => w.y)) / e })))), h);
  const uno = await lee(t, tn, '6'), dos = await lee(t, endereza(uno, tn, cw), '6'), q = M + h;
  const pieDe = l => /t[o0]ta[l1]|tar[gj]eta|bancar|\bbase\b|q[uo][uo]ta|cuota|imp[o0]s|imp[o0]n/i.test(l.map(w => w.s).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '')), buenas = dos.length >= uno.length * .9 ? dos : uno, corte = buenas.findIndex((l, i) => i > 2 && pieDe(l));
  const cab = buenas.findIndex((l, i) => i < 8 && /descri|p\W{0,2}\s?un[il1]t|import/i.test(l.map(w => w.s).join(' ')));
  const nombres = buenas.slice(cab + 1, corte < 0 ? undefined : corte).map(l => linea(l, q, cw));
  ver?.({ tn, ti, nombres, importes, h, ancho, r, x0 });
  const F = /\d{2}\s?[/.-]\s?\d{2}\s?[/.-]\s?20\d{2}/, busca = s => { const f = s.match(F)?.[0].replace(/\s/g, ''), d = f && new Date(+f.slice(6), f.slice(3, 5) - 1, +f.slice(0, 2)); return d && d <= new Date() && Date.now() - d < 5 * 366 * 864e5 ? f : undefined; }; let fecha; for (const w of palabras) if ((fecha = busca(w.s))) break; 
  if (!fecha && y0 > h * 3) { // la cabecera se lee aparte, con más de un modo
    const cab = tira(c, desde(x0 - h), desde(h), Math.max(0, y0 - h * 12), y0 - h * 2.6, M);
    for (const k of [0, .07, .14, -.07]) { const l = await lee(t, k ? inclina(cab, () => k) : cab, k ? '6' : '11'), s = l.map(l => l.map(w => w.s).join(' ')).join(' '); ver?.({ cab: s }); if ((fecha = busca(s))) break; }
  }
  const lineas = une(nombres, importes, h), usado = importes.reduce((u, m, i) => lineas.some(l => l.imp === m) ? i : u, -1);
  // Debajo del último producto está el total, en letra el doble de alta.
  const yp = y0 - M + (importes[usado]?.y || 0) + h * .9, pie = yp < c.height - h * 2 ? tira(c, desde(x0), desde(h), yp, Math.min(c.height, yp + h * 9), M) : null, chafa = pie && Object.assign(document.createElement('canvas'), { width: pie.width, height: pie.height >> 1 });
  if (chafa) { chafa.getContext('2d').imageSmoothingQuality = 'high'; chafa.getContext('2d').drawImage(pie, 0, 0, chafa.width, chafa.height); }
  const totales = [];
  for (const k of chafa ? [chafa, pie, escala(chafa, 1.4, 1)] : []) for (const l of await lee(t, k, '6')) {
    const s = l.map(w => w.s).join(' '), v = (s.match(/\d{1,4}\s?[.,]\s?\d{2}(?!\d)/g) || []).map(num); ver?.({ pie: s });
    totales.push(...v); if (v.length === 2 && v[0] > v[1]) totales.push(Math.round((v[0] + v[1]) * 100) / 100); // base más cuota de IVA también da el total
  }
  if (corte > 0) totales.push(...importes.slice(usado + 1).map(m => m.v)); // el total, si va en letra normal, sale en la columna de importes
  ver?.({ totales, fecha });
  return { fecha, totales, lineas };
}
const num = t => +t.replace(/\s/g, '').replace(',', '.');
function escala(c, e, grueso) {
  if (e === 1 && !grueso) return c;
  const t = Object.assign(document.createElement('canvas'), { width: Math.round(c.width * e), height: Math.round(c.height * e) }), g = t.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.drawImage(c, 0, 0, t.width, t.height);
  if (grueso) { g.globalCompositeOperation = 'darken'; g.drawImage(c, 1, 0, t.width, t.height); }
  return t;
}
const cifras = s => { const m = s.match(/(\d{1,3}),(\d{2})/); return m ? m[1] + m[2] : s.replace(/\D/g, ''); };
function junta3(lecturas, h) {
  const grupos = [];
  for (const [k, l] of lecturas.entries()) for (const x of l) {
    if (x.d.length < 3 || x.d.length > 5) continue;
    const g = grupos.find(g => Math.abs(g.y - x.y) < h * .55 && !g.k.includes(k));
    if (g) { g.d.push(x.d); g.k.push(k); } else grupos.push({ y: x.y, d: [x.d], k: [k] });
  }
  return grupos.sort((a, b) => a.y - b.y).map(g => {
    const n = {}; for (const d of g.d) n[d] = (n[d] || 0) + 1;
    const o = Object.keys(n).sort((a, b) => a.length - b.length || n[b] - n[a]); // una arruga añade cifras, nunca las quita
    return { y: g.y, v: +o[0] / 100, otras: o.slice(1).map(d => +d / 100), seguro: n[o[0]] > 1, sola: g.d.length < 2 };
  });
}
// Pone horizontales los renglones: mide cuánto sube o baja cada uno y corrige con sus vecinos.
function endereza(lineas, c, cw) {
  const m = lineas.map(l => { const p = l.filter(w => w.c > 35 && /[\p{L}\d]{2}/u.test(w.s)); return p.length > 1 && p.at(-1).x1 - p[0].x0 > cw * 8 ? { y: mediana(p.map(w => w.y)), k: (p.at(-1).y - p[0].y) / ((p.at(-1).x0 + p.at(-1).x1 - p[0].x0 - p[0].x1) / 2 || 1) } : null; }).filter(x => x && Math.abs(x.k) < .35);
  if (m.length < 3) return c;
  return inclina(c, y => mediana([...m].sort((p, q) => Math.abs(p.y - y) - Math.abs(q.y - y)).slice(0, 5).map(x => x.k)));
}
function inclina(c, cuanto) {
  const { width: w, height: h } = c, t = Object.assign(document.createElement('canvas'), { width: w, height: h }), o = c.getContext('2d').getImageData(0, 0, w, h), g = t.getContext('2d'), d = g.createImageData(w, h), a = new Uint32Array(o.data.buffer), b = new Uint32Array(d.data.buffer);
  b.fill(0xffffffff);
  for (let y = 0; y < h; y++) {
    const k = cuanto(y);
    for (let x = 0; x < w; x++) { const y2 = Math.round(y + k * (x - 20)); if (y2 >= 0 && y2 < h) b[y * w + x] = a[y2 * w + x]; }
  }
  g.putImageData(d, 0, 0); return t;
}
// Reparte un renglón: unidades, nombre (20 letras como mucho) y precio de una unidad o kilos.
function linea(l, q, cw) {
  const todo = l.map(w => w.s).join(' '), y = l[0].y, peso = todo.match(/(\d{1,2}\s?[.,]\s?\d{3})\s*\S{0,6}\s+(\d{1,3}\s?[.,]?\s?\d{2})(?!\d)/);
  if (peso && l[0].x0 > q + cw * .8) return { y, kg: num(peso[1]), p: /[.,]/.test(peso[2]) ? num(peso[2]) : +peso[2] / 100 };
  if (/^\D{0,2}\d\s?[.,]\s?\d{3}\s*[kK]/.test(todo)) return { y, kg: num(todo.match(/\d\s?[.,]\s?\d{3}/)[0]), p: null };
  const n0 = q + cw * 1.3, n1 = q + cw * 24, uds = l.filter(w => (w.x0 + w.x1) / 2 < n0).map(w => w.s.replace(/\D/g, '')).join('');
  const resto = l.filter(w => (w.x0 + w.x1) / 2 >= n0 && w.x0 < n1 - cw * 1.5), unidad = l.filter(w => w.x1 > n1).map(w => w.s).join(' ').match(/\d{1,3}\s?[.,]\s?\d{2}(?!\d)/);
  while (resto.length > 1 && (!/[\p{L}\d%]/u.test(resto.at(-1).s) || (resto.at(-1).c < 50 && resto.at(-1).s.length < 3))) resto.pop();
  return { y, uds: +uds > 9 ? 1 : +uds || 1, n: resto.map(w => w.s).join(' ').replace(/^[^\p{L}\d]+|[^\p{L}\d%.]+$/gu, ''), p: unidad ? num(unidad[0]) : null };
}
function une(nombres, imp, h) {
  const nom = nombres.filter(n => n.kg || /[\p{L}\d]{2}/u.test(n.n)).map((n, i, l) => ({ ...n, cabeza: !n.kg && !!l[i + 1]?.kg, esp: n.p === null ? null : (n.kg || n.uds) * n.p }));
  if (!nom.length || !imp.length) return [];
  const paso = mediana(nom.slice(1).map((n, i) => n.y - nom[i].y)) || h * 1.5, y0 = nom[0].y, alto = nom.at(-1).y - y0 || 1, bien = (n, m) => n.esp !== null && [m.v, ...m.otras].some(v => Math.abs(n.esp - v) < .021);
  let mejor = { p: -1e9 };
  for (let a = -1.5; a <= 1.5; a += .25) for (let b = -1.5; b <= 1.5; b += .25) {
    const N = nom.length, I = imp.length, M = Array.from({ length: N + 1 }, () => new Float64Array(I + 1)), D = Array.from({ length: N + 1 }, () => new Uint8Array(I + 1));
    for (let i = 1; i <= N; i++) for (let j = 1; j <= I; j++) {
      const n = nom[i - 1], m = imp[j - 1], d = Math.abs(n.y + (a + (b - a) * (n.y - y0) / alto) * paso - m.y) / paso, v = d > 1 ? -9 : 1 - d * 1.2 + (bien(n, m) ? 2 : 0) - (n.cabeza ? 1.5 : 0) - (m.sola ? .5 : 0);
      const c = [M[i - 1][j], M[i][j - 1], M[i - 1][j - 1] + v]; let k = c[0] >= c[1] ? 0 : 1; if (c[2] > c[k]) k = 2; M[i][j] = c[k]; D[i][j] = k;
    }
    const p = M[N][I] - (Math.abs(a) + Math.abs(b)) * .3; if (p > mejor.p) mejor = { p, D };
  }
  const con = new Map();
  for (let i = nom.length, j = imp.length; i && j;) { const k = mejor.D[i][j]; if (k === 2) con.set(--i, imp[--j]); else if (k) j--; else i--; }
  return nom.map((n, i) => ({ ...n, imp: con.get(i) || null }));
}
export async function leeTique(archivos, cuenta, ver) {
  const partes = []; let t, foto = false;
  try {
    for (const [i, a] of archivos.entries()) {
      const cual = archivos.length > 1 ? ` ${i + 1} de ${archivos.length}` : '';
      if (a.type === 'application/pdf' || /\.pdf$/i.test(a.name)) { cuenta('Leyendo el PDF' + cual); partes.push(leeLineas(await lineasPdf(a))); continue; }
      foto = true; cuenta(`Leyendo la foto${cual}. Tarda unos segundos`);
      const c = await prepara(a); t ??= await lector(() => {});
      const l = await lineasFoto(t, c, ver); partes.push(leeFoto(l)); c.width = c.height = 0;
    }
  } finally { t?.terminate(); }
  return { ...junta(partes), foto };
}
