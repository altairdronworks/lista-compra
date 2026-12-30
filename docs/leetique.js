// Saca las líneas de texto de un PDF o de una foto. Todo se hace en el móvil: el tique no sale de él.
import { leeLineas, junta } from './tique.js';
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
async function prepara(archivo) {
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
async function lector(avance) {
  if (!window.Tesseract) await new Promise((ok, mal) => document.head.append(Object.assign(document.createElement('script'), { src: lib('tess.js'), onload: ok, onerror: mal })));
  const t = await Tesseract.createWorker('spa', 1, { workerPath: lib('tess-obrero.js'), corePath: lib('tess-nucleo.wasm.js'), langPath: lib('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', logger: m => m.status === 'recognizing text' && avance(m.progress) });
  await t.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  return t;
}
export async function leeTique(archivos, cuenta) {
  const partes = []; let t, foto = false;
  try {
    for (const [i, a] of archivos.entries()) {
      const cual = archivos.length > 1 ? ` ${i + 1} de ${archivos.length}` : '';
      if (a.type === 'application/pdf' || /\.pdf$/i.test(a.name)) { cuenta('Leyendo el PDF' + cual); partes.push(leeLineas(await lineasPdf(a))); continue; }
      foto = true; cuenta('Preparando la foto' + cual);
      const c = await prepara(a); t ??= await lector(p => { lector.cuenta(p); });
      lector.cuenta = p => cuenta(`Leyendo la foto${cual}: ${Math.round(p * 100)} %`);
      partes.push(leeLineas((await t.recognize(c, { rotateAuto: true })).data.text.split('\n'), true));
      c.width = c.height = 0;
    }
  } finally { t?.terminate(); }
  return { ...junta(partes), foto };
}
