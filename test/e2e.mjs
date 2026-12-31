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
  assert.deepEqual((await lista(I.p)).map(x => x[0]), ['Verdura y ensaladas', 'Pan de molde y tostado', 'Huevos', 'Leche', 'Papel higiénico y de cocina']); ok('sale por pasillos');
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
  await I.p.focus('#lista .asa'); await I.p.keyboard.press('ArrowDown');
  await espera(async () => (await lista(A.p))[0]?.[0] === 'Pan de molde y tostado', 'el orden de pasillos se comparte');
  // leer en voz alta
  await A.p.evaluate(() => { window.__dicho = []; const y = window.speechSynthesis; y.speak = u => { window.__dicho.push(u.text); window.__ult = u; }; y.cancel = () => {}; });
  await A.p.click('#lee-lista'); const dicho = await A.p.evaluate(() => window.__dicho), esp = await lista(A.p);
  assert.match(dicho[0], /^Faltan \d+ cosas/); assert.equal(dicho.length, esp.length + 1); assert.match(dicho.at(-1), /^Y por último/); assert.equal(await A.p.getAttribute('#lee-lista', 'aria-label'), 'Parar de leer');
  await A.p.evaluate(() => window.__ult.onend()); assert.match(await A.p.getAttribute('#lee-lista', 'aria-label'), /^Leer/); ok('lee en voz alta lo que falta, por pasillos'); console.log('   ' + dicho.join(' '));
  await A.p.evaluate(() => { speechSynthesis.getVoices = () => [['spanish', 'es_US', 'a'], ['español España', 'es_ES', 'b'], ['Mónica', 'es-ES', 'c']].map(([name, lang, voiceURI]) => ({ name, lang, voiceURI, localService: true })); window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; });
  await A.p.click('#lee-lista'); assert.equal(await A.p.evaluate(() => window.__ult.voice.lang), 'es_ES'); await A.p.click('#aviso button'); await A.p.waitForSelector('#vozHoja[open]');
  await A.p.click('#vozHoja .opciones button:has-text("Mónica")'); assert.equal(await A.p.getAttribute('#vozHoja .opciones button:has-text("Mónica")', 'aria-pressed'), 'true'); await A.p.click('.ritmo button:has-text("Despacio")'); await A.p.screenshot({ path: fin + '/voz.png' }); await A.p.click('#vozLista'); await A.p.click('#lee-lista');
  assert.deepEqual(await A.p.evaluate(() => [window.__ult.voice.voiceURI, window.__ult.rate]), ['c', .88]); await A.p.click('#lee-lista'); ok('elegir voz y ritmo, y se recuerda');
  // arrastrar un pasillo entero con el dedo (toques de verdad por CDP)
  { const cdp = await A.c.newCDPSession(A.p), toca = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const arrastra = async (sel, alto) => { const q = await A.p.locator(sel).boundingBox(); let x = q.x + q.width / 2, y = q.y + q.height / 2; await toca('touchStart', x, y); for (let i = 0; i < 12; i++) { y += (alto - y) / (12 - i); await toca('touchMove', x, y); await A.p.waitForTimeout(16); } await A.p.waitForTimeout(80); await A.p.screenshot({ path: fin + '/arrastre.png' }); await toca('touchEnd'); };
    const cab = async () => (await lista(A.p)).map(x => x[0]), antes = await cab(); await A.p.$eval('main', m => { m.scrollTop = 0; });
    await arrastra('#lista section:first-child .asa', (await A.p.locator('#barra').boundingBox()).y - 5);
    await espera(async () => { const l = await cab(); return l.length === antes.length && l.at(-1) === antes[0] && l.slice(0, -1).join() === antes.slice(1).join(); }, 'arrastrar un pasillo lo lleva entero al final');
    await espera(async () => (await lista(I.p)).at(-1)[0] === antes[0], 'el arrastre llega al otro móvil');
    await A.p.click('#aviso button'); await espera(async () => (await cab()).join() === antes.join(), 'deshacer el arrastre');
    await A.p.$eval('main', m => { m.scrollTop = 0; }); const q = await A.p.locator('.prod').nth(1).boundingBox(); await toca('touchStart', q.x + 40, q.y + 20); for (let i = 1; i < 12; i++) await toca('touchMove', q.x + 40, q.y + 20 - i * 12); await toca('touchEnd'); await A.p.waitForTimeout(300);
    assert.equal((await cab()).join(), antes.join()); ok('deslizar sobre un producto no mueve pasillos');
    await A.p.click('#abrePasillos'); const n0 = await A.p.$eval('#pasillos li:first-child span', e => e.textContent); await arrastra('#pasillos li:first-child .asa', (await A.p.locator('#pasillos li').nth(3).boundingBox()).y + 40);
    assert.equal(await A.p.$eval('#pasillos li:nth-child(4) span', e => e.textContent), n0); ok('arrastrar en la ventana de pasillos'); await A.p.click('#ordenListo'); }
  // crear, renombrar, juntar y recuperar pasillos
  { const p = A.p, nombres = q => q.$$eval('#pasillos .nombre', x => x.map(y => y.textContent)), cab = async q => (await lista(q)).map(x => x[0]);
    await p.click('#abrePasillos'); await p.click('#nuevoPasillo'); await p.fill('#pNombre', 'Tomates sueltos'); await p.fill('#pProductos', 'tomates, tomate cherry'); await p.selectOption('#pDetras', 'huevos'); await p.click('#ficha .fuerte');
    let l = await nombres(p); assert.equal(l[l.indexOf('Huevos') + 1], 'Tomates sueltos'); assert.equal(l.length, 66);
    await espera(async () => (await lista(I.p)).some(x => x[0] === 'Tomates sueltos' && x[1].startsWith('Tomates')), 'dividir: pasillo nuevo con sus productos, en los dos móviles');
    await p.click('[aria-label="Cambiar Tomates sueltos"]'); await p.fill('#pNombre', 'Tomates'); await p.click('#ficha .fuerte'); await espera(async () => (await cab(I.p)).includes('Tomates'), 'renombrar');
    await p.click('[aria-label="Cambiar Tomates"]'); await p.selectOption('#pJunta', 'huevos'); await p.click('#ficha .fuerte'); await espera(async () => { const x = (await lista(I.p)).find(x => x[0] === 'Huevos'); return x?.length === 3; }, 'juntar dos pasillos');
    await p.click('#aviso button'); assert((await nombres(p)).includes('Tomates')); ok('deshacer al juntar');
    await p.click('[aria-label="Cambiar Agua"]'); await p.selectOption('#pJunta', 'bebidas'); await p.click('#ficha .fuerte'); assert(!(await nombres(p)).includes('Agua')); await p.click('#nuevoPasillo'); await p.fill('#pNombre', 'agua'); await p.click('#ficha .fuerte'); assert((await nombres(p)).some(x => /^agua$/i.test(x))); assert.equal((await nombres(p)).length, 66); ok('recuperar un pasillo juntado');
    await p.screenshot({ path: fin + '/pasillos.png' }); await p.click('[aria-label="Cambiar Tomates"]'); await p.waitForTimeout(200); await p.screenshot({ path: fin + '/ficha.png' }); await p.click('#ficha .cierra'); await p.click('#ordenListo'); }
  // mover de pasillo y aprender
  await A.p.click('.prod:has-text("Huevos")'); await A.p.selectOption('#eSeccion', 'quesos'); await A.p.click('#edita .fuerte'); await espera(async () => (await lista(I.p)).some(x => x[0] === 'Quesos' && x[1].startsWith('Huevos')), 'mover de pasillo');
  // tique: en PDF y en foto
  { const p = A.p, l = fs.readFileSync(new URL('tique.txt', import.meta.url), 'utf8').split('\n'), h = await (await b.newContext({ viewport: { width: 760, height: 1700 }, deviceScaleFactor: 2 })).newPage();
    const fila = x => { const m = x.match(/^(.*?)\s+(?:(\d+,\d\d(?: €\/kg)?)\s+)?(\d+,\d\d)$/); return m && !/IVA|%/.test(x) ? `<div><i>${m[1]}</i><i>${m[2] || ''}</i><i>${m[3]}</i></div>` : `<div><i>${x}</i></div>`; };
    const pinta = q => h.setContent(`<style>body{font:15px/22px monospace;margin:0}main{width:460px;padding:20px 30px}div{display:grid;grid-template-columns:250px 110px 80px}i{font-style:normal;white-space:nowrap}i+i{text-align:right}</style><main>${q.map(fila).join('')}</main>`);
    await pinta(l); fs.writeFileSync(fin + '/tique.pdf', await h.pdf());
    const corta = l.slice(4, 5).concat(l.slice(6, 30), ['TOTAL (€) 65,15']); await pinta(corta); await h.addStyleTag({ content: 'body{background:#8a8a86}main{background:linear-gradient(100deg,#fff,#cfcfca);transform:rotate(1.5deg);margin:60px 100px}' });
    fs.writeFileSync(fin + '/tique.jpg', await h.screenshot({ type: 'jpeg', quality: 80 }));
    for (const x of ['tomates', 'manzanas', 'brócoli', 'leche', 'leche desnatada']) { await p.fill('#texto', x); await p.press('#texto', 'Enter'); }
    assert.match(await p.textContent('#suma'), /^Añade un tique/); await p.$eval('main', m => { m.scrollTop = 0; }); await p.waitForTimeout(6500); await p.screenshot({ path: fin + '/sintique.png' }); await p.click('#suma'); await p.waitForSelector('#tique[open]'); ok('sin tiques, avisa y lleva a añadir uno'); await p.screenshot({ path: fin + '/tique1.png' }); await p.setInputFiles('#tArchivo', fin + '/tique.pdf'); await p.waitForSelector('#tForma:not([hidden])');
    assert.match(await p.textContent('#tTexto'), /^50 líneas\. Suman 146,88 €, igual/); assert.equal(await p.inputValue('#tFecha'), '2024-06-26'); await p.screenshot({ path: fin + '/tique2.png' }); await p.click('#tForma .fuerte');
    const precio = (q, n) => q.locator(`.prod:has(b:text-is("${n}")) small`).textContent({ timeout: 5000 });
    assert.equal(await precio(p, 'Tomates'), '1,99 €/kg el 26 jun 2024'); await espera(async () => await precio(I.p, 'Leche') === '8,82 € el 26 jun 2024', 'tique en PDF: los precios salen en los dos móviles'); assert.equal(await precio(p, 'Leche desnatada'), '');
    await p.screenshot({ path: fin + '/precios.png' });
    await p.click('.prod:has(b:text-is("Leche desnatada"))'); await p.selectOption('#ePrecio', 'patata 3 kg'); await p.waitForTimeout(200); await p.screenshot({ path: fin + '/precio.png' }); await p.click('#edita .fuerte'); await espera(async () => /^4,90/.test(await precio(I.p, 'Leche desnatada')), 'corregir un emparejamiento y que se recuerde');
    await p.click('#abreTique'); await p.setInputFiles('#tFoto', fin + '/tique.jpg'); await p.waitForSelector('#tForma:not([hidden])', { timeout: 60000 }); console.log('   ' + await p.textContent('#tTexto')); await p.screenshot({ path: fin + '/tique3.png' });
    assert.match(await p.textContent('#tTexto'), /^23 líneas\. Suman 65,15 €, igual/); ok('tique en foto: lee todo y cuadra');
    await p.fill('#tFecha', '2024-05-02'); const iH = await p.$$eval('#tForma li', x => x.findIndex(l => /HUEVOS/.test(l.querySelector('input').value))); await p.locator('#tForma li').nth(iH).locator('input').nth(1).fill('1,95'); await p.click('#tForma .fuerte');
    await espera(async () => await precio(I.p, 'Huevos') === '2,20 € el 26 jun 2024 antes 1,95 € el 2 may 2024', 'un tique más viejo queda como precio anterior, en los dos móviles');
    console.log('   ' + await I.p.textContent('#suma')); await p.waitForTimeout(6500); await p.screenshot({ path: fin + '/suma.png' }); await p.click('#suma'); await p.waitForTimeout(250); await p.screenshot({ path: fin + '/cuenta.png' });
    const uno = await p.$$eval('#cSi li b', x => x.map(y => +y.textContent.replace(' €', '').replace(',', '.'))), n = await p.locator('#cNo li').count(), tot = await p.$$eval('#lista li', x => x.length);
    assert.equal(uno.length + n, tot); assert.equal(await p.textContent('#suma'), `Unos ${uno.reduce((a, x) => a + x, 0).toFixed(2).replace('.', ',')} €Sin contar ${n} de ${tot}`); ok('la suma cuadra y dice lo que no cuenta');
    await p.click('#cNo li button:has-text("Tomates")'); await p.fill('#eCantidad', '2'); assert.match(await p.textContent('#eCoste'), /¿Son 2 kg\?/); await p.waitForTimeout(250); await p.screenshot({ path: fin + '/kilos.png' }); await p.click('#eKilos'); assert.equal(await p.textContent('#eCoste'), 'Unos 3,98 €'); await p.fill('#eCantidad', '1, 5'); await p.click('#edita .fuerte'); assert.equal(await p.textContent('.prod:has(b:text-is("Tomates")) > span'), '1,5 kg'); await espera(async () => (await I.p.textContent('#suma')).endsWith(`Sin contar ${n - 1} de ${tot}`), 'poner los kilos lo mete en la suma');
    // un tique que no cuadra se dice claro y se corrige ahí mismo; leído otra vez, el nombre nuevo sustituye al malo
    await pinta(l.map(x => x.replace('TOTAL (€) 146,88', 'TOTAL (€) 147,48'))); fs.writeFileSync(fin + '/tique2.pdf', await h.pdf());
    await p.click('#abreTique'); await p.setInputFiles('#tArchivo', fin + '/tique2.pdf'); await p.waitForSelector('#tForma:not([hidden])'); assert.match(await p.textContent('#tNo'), /^No cuadra\. El tique dice 147,48 € y faltan 0,60 €/); assert.equal(await p.textContent('#tGuarda'), 'Guardar aunque no cuadre'); await p.waitForTimeout(250); await p.screenshot({ path: fin + '/nocuadra.png' });
    const iS = await p.$$eval('#tForma li', x => x.findIndex(l => /^SALADITOS/.test(l.querySelector('input').value))), iL = await p.$$eval('#tForma li', x => x.findIndex(l => /^LECHE ENTERA/.test(l.querySelector('input').value)));
    await p.locator('#tForma li').nth(iS).locator('input').nth(1).fill('1,85'); assert(await p.locator('#tNo').isHidden()); assert.equal(await p.textContent('#tGuarda'), 'Guardar precios'); ok('si no cuadra avisa, y al corregir vuelve a cuadrar');
    await p.locator('#tForma li').nth(iL).locator('input').nth(0).fill('LECHE ENTERA P-6'); await p.click('#tGuarda'); await p.click('.prod:has(b:text-is("Leche"))'); assert.deepEqual((await p.$$eval('#ePrecio option', x => x.map(o => o.textContent))).filter(x => /^LECHE/.test(x)), ['LECHE ENTERA P-6, 8,82 €']); await p.click('#edita .cierra'); await espera(async () => await precio(I.p, 'Leche') === '8,82 € el 26 jun 2024', 'volver a leer el mismo tique corrige los nombres sin duplicar'); }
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
  // quién añade cada cosa
  { const p = A.p; assert(await p.locator('#pideYo').isVisible()); await p.fill('#texto', 'aceitunas'); await p.press('#texto', 'Enter'); assert((await lista(p)).flat().includes('Aceitunas')); ok('sin poner el nombre se sigue añadiendo');
    await p.reload(); await p.waitForSelector('#lista li'); assert(!(await p.locator('#entra').evaluate(d => d.open))); await p.click('#pideYo'); await p.waitForTimeout(250); await p.screenshot({ path: fin + '/yo.png' }); await p.fill('#yo', ' Ana  María '); await p.click('#quien .fuerte'); assert(await p.locator('#pideYo').isHidden());
    await p.fill('#texto', 'dos kilos de peras'); await p.press('#texto', 'Enter'); const quien = (q, n) => q.locator(`.prod:has(b:text-is("${n}")) i`).textContent({ timeout: 5000 });
    await espera(async () => (await I.p.locator('.prod:has(b:text-is("Peras"))').count()) && await quien(I.p, 'Peras') === 'añadido por Ana María', 'en el otro móvil se ve quién lo añadió'); assert.equal(await quien(I.p, 'Aceitunas'), '');
    // un móvil con la versión anterior: ni se rompe ni borra el nombre
    const vieja = process.env.VIEJA; if (vieja) { const c = await b.newContext({ ...devices['Pixel 7'], defaultBrowserType: undefined, serviceWorkers: 'block' }), v = await c.newPage(), k = await p.evaluate(() => localStorage.getItem('compra:clave')), mal = []; v.on('pageerror', e => mal.push(e.message));
      await v.route(url + '**', r => { const f = vieja + new URL(r.request().url()).pathname.replace(/\/$/, '/index.html'); return fs.existsSync(f) && !/config\.js/.test(f) && r.request().method() === 'GET' ? r.fulfill({ path: f }) : r.continue(); });
      await v.addInitScript(k => localStorage.setItem('compra:clave', k), k); await v.goto(url); await v.waitForSelector('.prod:has(b:text-is("Peras"))');
      await v.click('.prod:has(b:text-is("Peras"))'); await v.fill('#eCantidad', '3 kg'); await v.click('#edita .fuerte'); await espera(async () => /3 kg/.test(await p.textContent('.prod:has(b:text-is("Peras"))')), 'un móvil sin actualizar cambia la cantidad'); assert.equal(await quien(p, 'Peras'), 'añadido por Ana María');
      await v.fill('#texto', 'mejillones'); await v.press('#texto', 'Enter'); await espera(async () => (await lista(p)).flat().includes('Mejillones'), 'y sigue añadiendo'); assert.deepEqual(mal, []); await c.close(); }
    await I.p.click('#pideYo'); await I.p.click('#ahoraNo'); await I.p.reload(); await I.p.waitForSelector('#lista li'); assert(await I.p.locator('#pideYo').isHidden()); ok('«Ahora no» no vuelve a preguntar');
    await p.click('.prod:has(b:text-is("Peras"))'); assert.equal(await p.textContent('#eQuien'), 'Lo añadió Ana María.'); await p.click('#edita .cierra'); await p.click('#abrePasillos'); await p.click('#cambiaYo'); await p.fill('#yo', 'Ana'); await p.click('#quien .fuerte'); assert.match(await p.textContent('#cambiaYo'), /es de Ana\. Cambiar/); await p.click('#ordenListo'); ok('el nombre se puede cambiar');
    await p.$eval('main', m => { m.scrollTop = 0; }); await p.screenshot({ path: fin + '/quien.png' }); }
  // urgente: arriba, con su pasillo al lado
  { const p = A.p, q = I.p, urge = x => x.$$eval('#urgentes:not([hidden]) li', l => l.map(e => e.querySelector('b').textContent + ' / ' + e.querySelector('em').textContent)), marca = n => `[aria-label="${n}, urgente"]`;
    await p.$eval('#aviso', a => { a.hidden = true; }); assert.deepEqual(await urge(p), []); const antes = await p.textContent('#suma'), total = await p.textContent('#estado');
    await p.click(marca('Peras')); await espera(async () => (await urge(q)).join() === 'Peras / Fruta', 'marcar urgente con un toque llega al otro móvil, con su pasillo');
    assert(!(await lista(q)).flat().some(x => /^Peras/.test(x))); assert.equal(await p.getAttribute(marca('Peras'), 'aria-pressed'), 'true'); assert.equal(await p.textContent('#suma'), antes); assert.equal(await p.textContent('#estado'), total); ok('lo urgente sale de su pasillo y la suma no cambia');
    await q.evaluate(() => { window.__voz = 'papel de aluminio urgente y calabacines'; }); await q.click('#micro'); await espera(async () => (await urge(p)).some(x => /^Papel de aluminio/.test(x)) && (await lista(p)).flat().some(x => /^Calabacines/.test(x)), 'dictar «urgente» lo marca, y solo a ese');
     assert.equal((await urge(p)).length, 2);
    await p.click('.prod:has(b:text-is("Peras"))'); await q.click(marca('Peras')); await espera(async () => (await urge(p)).length === 1, 'desmarcar llega al otro móvil'); await p.fill('#eCantidad', '4 kg'); await p.click('#edita .fuerte');
    await espera(async () => (await lista(q)).flat().some(x => /^Peras 4 kg/.test(x)), 'editar no deshace lo que ha marcado el otro'); await p.click(marca('Peras'));
    await p.evaluate(() => { window.__dicho = []; speechSynthesis.speak = u => { window.__dicho.push(u.text); window.__ult = u; }; speechSynthesis.cancel = () => {}; }); await p.click('#lee-lista'); assert.match((await p.evaluate(() => window.__dicho))[1], /^Primero, lo urgente: .*(peras|aluminio)/); await p.click('#lee-lista'); ok('al leer, lo urgente va primero');
    const vieja = process.env.VIEJA; if (vieja) { const c = await b.newContext({ ...devices['Pixel 7'], defaultBrowserType: undefined, serviceWorkers: 'block' }), v = await c.newPage(), k = await p.evaluate(() => localStorage.getItem('compra:clave'));
      await v.route(url + '**', r => { const f = vieja + new URL(r.request().url()).pathname.replace(/\/$/, '/index.html'); return fs.existsSync(f) && !/config\.js/.test(f) && r.request().method() === 'GET' ? r.fulfill({ path: f }) : r.continue(); });
      await v.addInitScript(k => localStorage.setItem('compra:clave', k), k); await v.goto(url); await v.waitForSelector('.prod:has(b:text-is("Peras"))'); assert.equal(await v.locator('.urge').count(), 0); await v.click('.prod:has(b:text-is("Peras"))'); await v.fill('#eCantidad', '6 kg'); await v.click('#edita .fuerte');
      await espera(async () => /6 kg/.test(await p.textContent('#urgentes')), 'un móvil sin actualizar edita y no borra la marca'); await c.close(); }
    const antesO = (await lista(p)).map(x => x[0]); await p.focus('#lista .asa'); await p.keyboard.press('ArrowDown'); await espera(async () => (await lista(q)).map(x => x[0]).join() === [antesO[1], antesO[0], ...antesO.slice(2)].join(), 'mover pasillos sigue bien con urgentes arriba');
    await p.$eval('#aviso', a => { a.hidden = true; }); await p.$eval('main', m => { m.scrollTop = 0; }); await p.waitForTimeout(300); await p.screenshot({ path: fin + '/urgente.png' }); await q.screenshot({ path: fin + '/urgente2.png' }); }
  const ancho = await I.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert(ancho);
  const e = [...A.errores, ...I.errores].filter(t => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|Estimating resolution/.test(t)); assert.deepEqual(e, []); ok('sin errores de consola');
} catch (e) { console.log('estado', await b.contexts()[0].pages()[0].evaluate(() => [document.querySelector('#estado').textContent, navigator.onLine, document.visibilityState, localStorage.getItem('compra:datos')?.slice(-600)])); throw e; } finally { await b.close(); srv.close(); }
