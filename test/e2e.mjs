import assert from 'node:assert/strict'; import fs from 'node:fs';
import { chromium, devices } from 'playwright-core'; import bwip from 'bwip-js'; import { servidor, ALTA } from './servidor.mjs';
const raiz = new URL('..', import.meta.url).pathname, { srv, db, url } = await servidor(raiz + 'docs');
const ok = m => console.log('ok  ' + m), fin = '/tmp/capturas'; fs.mkdirSync(fin, { recursive: true });
// vídeo de cámara falso con un EAN-13 de verdad
const EAN = '8480000100016'.slice(0, 12); const dc = (10 - [...EAN].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10) % 10; const COD = EAN + dc;
const png = await bwip.toBuffer({ bcid: 'ean13', text: COD, scale: 4, height: 25, includetext: true, backgroundcolor: 'ffffff', padding: 20 });
const ops = { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] };
const b = await chromium.launch(ops);
async function movil(dev, extra = '') {
  const c = await b.newContext({ ...devices[dev], defaultBrowserType: undefined, locale: 'es-ES', permissions: ['camera'] });
  const errores = [];
  await c.addInitScript(({ img, extra }) => {
    window.__img = img;
    navigator.mediaDevices.getUserMedia = async () => { const k = document.createElement('canvas'); k.width = 1280; k.height = 720; const g = k.getContext('2d'), i = new Image(); i.src = window.__img; await i.decode();
      const p = () => { g.fillStyle = '#ddd'; g.fillRect(0, 0, 1280, 720); g.drawImage(i, 400, 230, 480, 480 * i.height / i.width); }; p(); setInterval(p, 50); return k.captureStream(20); };
    window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { if (window.__voz === 'no') { this.onerror({ error: 'service-not-allowed' }); this.onend(); return; } setTimeout(() => { this.onresult({ results: [Object.assign([{ transcript: window.__voz }], { isFinal: true })] }); this.onend(); }, 50); } stop() {} };
    delete window.BarcodeDetector;
  }, { img: 'data:image/png;base64,' + png.toString('base64'), extra });
  const p = await c.newPage(); p.on('pageerror', e => errores.push(e.message)); p.on('console', m => m.type() === 'error' && errores.push(m.text()));
  await p.route('https://world.openfoodfacts.org/**', r => r.fulfill({ json: { product: p.__off || {} }, headers: { 'access-control-allow-origin': '*' } }));
  await p.goto(url + (dev === 'Pixel 7' ? '#alta=' + ALTA : '')); await p.waitForSelector('#entra[open]'); return { c, p, errores };
}
const lista = p => p.$$eval('#lista section', ss => ss.map(s => [s.querySelector('h2').textContent, ...[...s.querySelectorAll('.prod')].map(x => x.innerText.replace(/\s+/g, ' '))]));
const espera = async (f, m) => { for (let i = 0; i < 100; i++) { if (await f()) return ok(m); await new Promise(r => setTimeout(r, 100)); } throw new Error('FALLA: ' + m); };
try {
  const A = await movil('Pixel 7'), I = await movil('iPhone 14');
  const entra = async (p, t) => { await p.fill('#pase', t); await p.click('#entra .fuerte'); };
  await A.p.screenshot({ path: fin + '/alta.png' }); await entra(A.p, 'pan con tomate'); await A.p.waitForSelector('#entra', { state: 'hidden' }); assert(!A.p.url().includes('alta')); ok('el primer móvil pone la contraseña');
  await entra(I.p, 'contraseña mala'); await espera(async () => /incorrecta/.test(await I.p.textContent('#malPase')), 'contraseña mala, no entra');
  await entra(I.p, 'pan con tomate'); await I.p.waitForSelector('#entra', { state: 'hidden' }); ok('el segundo entra con la contraseña');
  await A.p.evaluate(() => { window.__voz = 'papel higiénico dos leches tomates pan de molde y seis huevos'; }); await A.p.click('#micro');
  await espera(async () => (await lista(I.p)).flat().includes('Leches 2'), 'lo dictado en Android llega al iPhone');
  assert.deepEqual((await lista(I.p)).map(x => x[0]), ['Fruta y verdura', 'Panadería y bollería', 'Huevos', 'Leche, mantequilla y nata', 'Limpieza y papel']); ok('sale por pasillos');
  await I.p.screenshot({ path: fin + '/iphone.png' });
  await I.p.click('[aria-label="Quitar Tomates"]'); await espera(async () => !(await lista(A.p)).flat().includes('Tomates'), 'quitar en iPhone lo quita en Android');
  await I.p.click('#aviso button'); await espera(async () => (await lista(A.p)).flat().includes('Tomates'), 'deshacer lo devuelve en los dos');
  // escáner con descripción
  A.p.__off = { product_name_es: 'Leche semidesnatada Hacendado' };
  await A.p.click('#escanea'); await espera(async () => !(await lista(I.p)).flat().includes('Leches 2'), 'el escáner quita la leche por la descripción');
  await A.p.screenshot({ path: fin + '/escaner.png' }); await A.p.click('#cierraCamara');
  // código conocido, y otro sin ficha
  await I.p.fill('#texto', 'leche'); await I.p.press('#texto', 'Enter'); await espera(async () => (await lista(A.p)).flat().includes('Leche'), 'escribir también añade');
  await I.p.click('#escanea'); await espera(async () => !(await lista(I.p)).flat().includes('Leche'), 'el iPhone reconoce el código aprendido en Android'); await I.p.click('#cierraCamara');
  await db.exec("reset role; delete from compra.docs where tipo='codigo'; set role anon"); await A.p.evaluate(() => { localStorage.removeItem('compra:datos'); });
  A.p.__off = {}; await A.p.reload(); await A.p.waitForSelector('#lista li'); await A.p.click('#escanea'); await A.p.waitForSelector('#elige[open]'); await A.p.screenshot({ path: fin + '/elige.png' });
  await A.p.click('.opciones button:has-text("Papel")'); await espera(async () => !(await lista(I.p)).flat().includes('Papel higiénico'), 'código desconocido: pregunta y quita'); await A.p.click('#cierraCamara');
  // orden de pasillos
  await I.p.click('#abrePasillos'); await I.p.click('[aria-label="Bajar Fruta y verdura"]'); await I.p.click('#guardaOrden');
  await espera(async () => (await lista(A.p))[0]?.[0] === 'Panadería y bollería', 'el orden de pasillos se comparte'); assert(await A.p.$eval('#provisional', e => e.hidden));
  // mover de pasillo y aprender
  await A.p.click('.prod:has-text("Huevos")'); await A.p.selectOption('#eSeccion', 'quesos'); await A.p.click('#edita .fuerte'); await espera(async () => (await lista(I.p)).some(x => x[0] === 'Quesos' && x[1].startsWith('Huevos')), 'mover de pasillo');
  // sin cobertura
  await A.p.waitForFunction(() => navigator.serviceWorker.controller); await A.c.setOffline(true);
  await A.p.reload(); await A.p.fill('#texto', 'galletas'); await A.p.press('#texto', 'Enter'); await A.p.click('[aria-label="Quitar Pan de molde"]');
  await espera(async () => /Sin conexión/.test(await A.p.textContent('#estado')), 'sin cobertura abre y funciona'); assert(!(await lista(I.p)).flat().includes('Galletas'));
  await A.p.reload(); await A.p.waitForSelector('#lista li'); await A.c.setOffline(false); await espera(async () => { const l = (await lista(I.p)).flat(); return l.includes('Galletas') && !l.includes('Pan de molde'); }, 'al volver la cobertura se envía');
  // iPhone sin reconocimiento de voz
  await I.p.evaluate(() => { window.__voz = 'no'; }); await I.p.click('#micro'); assert.match(await I.p.textContent('#aviso span'), /micrófono del teclado/); assert(await I.p.$eval('#texto', e => e === document.activeElement)); ok('sin voz, pasa al micrófono del teclado');
  // seguridad
  await assert.rejects(db.query('select * from compra.docs')); await assert.rejects(db.query("select public.compra_sync('otra-clave-cualquiera-larga',0,'[]')")); ok('sin clave no se ve nada');
  const alta2 = (await db.query('select public.compra_alta($1,$2) r', [ALTA, 'otra contraseña'])).rows[0].r; assert.equal(alta2.motivo, 'gastado'); ok('el enlace de alta solo vale una vez');
  let u; for (let i = 0; i < 12; i++) u = (await db.query('select public.compra_entra($1) r', ['probando' + i])).rows[0].r; assert.equal(u.motivo, 'espera');
  assert.equal((await db.query('select public.compra_entra($1) r', ['pan con tomate'])).rows[0].r.motivo, 'espera'); ok('tras 10 fallos se bloquea una hora');
  const x = await b.newPage(); await x.goto(url); await x.waitForSelector('#entra[open]'); ok('sin contraseña no se entra');
  const ancho = await I.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert(ancho);
  const e = [...A.errores, ...I.errores].filter(t => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(t)); assert.deepEqual(e, []); ok('sin errores de consola');
} catch (e) { console.log('estado', await b.contexts()[0].pages()[0].evaluate(() => [document.querySelector('#estado').textContent, navigator.onLine, document.visibilityState, localStorage.getItem('compra:datos')?.slice(-600)])); throw e; } finally { await b.close(); srv.close(); }
