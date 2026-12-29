import { chromium, devices } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), c = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 384, height: 780 } }), p = await c.newPage(), er = [];
p.on('console', m => m.type() === 'error' && er.push(m.text())); p.on('pageerror', e => er.push(String(e)));
const n = () => p.$$eval('.prod', x => x.length), f = x => p.screenshot({ path: `/tmp/maq/${x}.png` });
await p.goto('file:///mnt/project-files/app-compra/maqueta/index.html'); await p.waitForTimeout(500); await f('1'); console.log('inicio', await n());
await p.click('#micro'); await p.waitForTimeout(1500); await f('2'); await p.waitForTimeout(2500); await f('3'); console.log('dictado', await n());
await p.click('#escanea'); await p.waitForTimeout(1000); await f('4'); await p.waitForSelector('#elige[open]', { timeout: 9000 }); await p.waitForTimeout(300); await f('5'); console.log('escáner', await n());
await p.click('#elige .opciones button'); await p.click('#cierraCamara'); console.log('elegido', await n());
await p.click('#abrePasillos'); await p.waitForTimeout(200); await f('6'); await p.click('#ordenListo');
await p.click('#verPase'); await p.waitForTimeout(200); await f('7'); await p.click('#entra .fuerte'); await p.waitForTimeout(200);
await p.click('.prod'); await p.waitForTimeout(200); await f('8'); await p.click('#edita .cierra');
while (await n()) await p.click('.quita'); await p.waitForTimeout(1500); await f('9');
console.log('errores', er); 
// guardar el orden: con base de datos de mentira, al recargar, y sin base de datos
const c2 = await b.newContext({ ...devices['Pixel 7'] }), q = await c2.newPage(); await c2.exposeFunction('guarda', d => { globalThis.g = d; }); await c2.exposeFunction('carga', () => globalThis.g || null);
await c2.addInitScript(() => { window.claude = { use: async () => ({ doc: () => ({ set: d => window.guarda(d), get: async () => { const d = await window.carga(); return { exists: !!d, data: () => d }; } }) }) }; });
const u = 'file:///mnt/project-files/app-compra/maqueta/index.html'; await q.goto(u); await q.click('#abrePasillos'); await q.focus('#pasillos .asa'); await q.keyboard.press('ArrowDown'); await q.click('#ordenListo'); await q.waitForFunction(() => /ya puede leerlo/.test(document.querySelector('#maq').textContent));
console.log('guardado', globalThis.g.nombres.length, globalThis.g.nombres.slice(0, 2)); await q.reload(); await q.waitForFunction(() => /que guardaste/.test(document.querySelector('#maq').textContent)); console.log('al volver', await q.$eval('section h2', e => e.textContent));
// orden que Guille ya había guardado con los pasillos antiguos
globalThis.g = { orden: ['fruta', 'panaderia', 'charcuteria', 'pescado', 'carne', 'quesos', 'huevos', 'lacteos', 'yogures', 'preparados', 'aceite', 'pasta', 'conservas', 'aperitivos', 'desayuno', 'dulces', 'cafe', 'bebidas', 'bodega', 'congelados', 'higiene', 'limpieza', 'bebe', 'mascotas', 'otros'] };
await q.reload(); await q.waitForFunction(() => /que guardaste/.test(document.querySelector('#maq').textContent)); await q.click('#abrePasillos'); console.log('orden antiguo', (await q.$$eval('#pasillos .nombre', x => x.map(y => y.textContent))).join(' | ')); await q.waitForTimeout(200); await q.screenshot({ path: '/tmp/maq/10.png' });
const c3 = await b.newContext({ ...devices['Pixel 7'] }), z = await c3.newPage(); await z.goto(u); await z.click('#abrePasillos'); await z.focus('#pasillos .asa'); await z.keyboard.press('ArrowDown'); await z.click('#ordenListo'); console.log('sin base', await z.waitForSelector('#copia') && await z.textContent('#maq'));
await b.close();
