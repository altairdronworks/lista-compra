import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { leeLineas, leeFoto, junta, precioDe, yaConocido, euros, dia, coste, anterior } from '../docs/tique.js';
export const T = fs.readFileSync(new URL('tique.txt', import.meta.url), 'utf8').split('\n');
const r = leeLineas(T), de = n => precioDe(n, r.productos.map(x => ({ ...x, f: r.fecha })))?.n;
test('tique entero: cuadra al céntimo', () => { assert.equal(r.fecha, '2024-06-26'); assert.equal(r.total, 146.88); assert.equal(r.suma, 146.88); assert.equal(r.productos.length, 50); assert(!r.productos.some(x => x.duda)); });
test('unidades y kilos', () => {
  const b = n => { const { uds, p, u, imp } = r.productos.find(x => x.n === n); return [uds, p, u, imp]; };
  assert.deepEqual(b('MARCILLA ESPRESSO'), [2, 5.3, 'ud', 10.6]); assert.deepEqual(b('BROCOLI'), [1, 2.49, 'kg', 1.59]); assert.deepEqual(b('12 HUEVOS GRANDES-L'), [1, 2.2, 'ud', 2.2]); assert.deepEqual(b('STICK SOLAR FPS50'), [1, 5.5, 'ud', 5.5]);
});
const pares = { Leche: 'LECHE ENTERA P6', Leches: 'LECHE ENTERA P6', Huevos: '12 HUEVOS GRANDES-L', Tomates: 'TOMATE ENSALADA', 'Tomate frito': 'TOMATE FRITO CASERO', Patatas: 'PATATA 3 KG', Manzanas: 'MANZ. ROJA ACIDULCE', Calabacín: 'CALABACIN BLANCO', Brócoli: 'BROCOLI', Aguacates: 'AGUACATE BANDEJA', Cerveza: 'CERVEZA 6 X 1 L', Garbanzos: 'GARBANZO M.COCIDO', 'Leche Hacendado': 'LECHE ENTERA P6',
  'Leche desnatada': undefined, Panceta: undefined, Salmón: undefined, Café: undefined, Jamón: undefined, Queso: 'LONCHAS DE QUESO', Lejía: undefined, 'Tomate amanida': 'TOMATE ENSALADA', Llet: 'LECHE ENTERA P6', Ous: '12 HUEVOS GRANDES-L' };
for (const [a, b] of Object.entries(pares)) test(`precio de ${a}`, () => assert.equal(de(a), b));
test('fotos: nombre ya conocido y trozos repetidos', () => {
  assert.equal(yaConocido('LECHE ENTFRA P6', ['LECHE ENTERA P6']), 'LECHE ENTERA P6'); assert.equal(yaConocido('LECHE ENTERA P1', ['LECHE ENTERA P6']), 'LECHE ENTERA P1');
  const j = junta([leeLineas(T.slice(0, 30)), leeLineas(T.slice(26))]); assert.equal(j.suma, 146.88); assert.equal(j.total, 146.88);
});
test('foto por columnas: las cuentas del tique corrigen cifras', () => {
  const i = (v, ...otras) => ({ v, otras, seguro: !otras.length }), f = leeFoto({ fecha: '16/09/2026', totales: [18.64, 18.64], lineas: [
    { uds: 1, n: 'LLEIXIU NORMAL', p: null, imp: i(1.85) }, { uds: 1, n: '3.LLET FRESCA SENCERA', p: 1.15, imp: i(13.45, 3.45) }, { uds: 1, n: 'PEBROT VERMELL', p: null, imp: null }, { kg: .386, p: 2.5, imp: i(3.97, .97) }, { uds: 1, n: 'PERNIL CUIT', p: null, imp: i(2.25) }, { uds: 1, n: 'XORIÇO', p: null, imp: i(4.2) }, { uds: 1, n: 'ARROS', p: null, imp: i(5.32, 5.92) }] });
  assert.deepEqual(f.productos.map(x => [x.uds, x.p, x.imp]), [[1, 1.85, 1.85], [3, 1.15, 3.45], [1, 2.5, .97], [1, 2.25, 2.25], [1, 4.2, 4.2], [1, 5.32, 5.32]]);
  const j = junta([f]); assert.equal(j.suma, 18.64); assert.equal(j.total, 18.64); assert.equal(j.productos.at(-1).p, 5.92); assert.equal(j.fecha, '2026-09-16');
});
test('formato', () => { assert.equal(euros({ p: 2.4, u: 'kg' }), '2,40 €/kg'); assert.equal(dia('2024-06-26'), '26 jun 2024'); });

const CA = ['LLEIXIU NORMAL', 'FONT AGUDES 8L', 'MAIONESA 500ML', 'BEGUDA AMETLLES 0%', 'CERVES.RADLER LLAUNA', 'XORIÇO LLEÓ', 'TONYINA AMB OLI GIRA', 'GALETA FARCIDA CREMA', 'PERNIL CUIT 92%', 'ARRÒS JSENDRA', 'SABÓ REN PLATS ULTRA', 'LLET FRESCA SENCERA', 'NATA BATRE', 'CREMA DEPIL DUTXA', 'PA 12 CEREALS/LLAV.', 'SAL RENTAPLATS', 'TOMÀQUET SENCER PELA', 'COLA ZERO P6 LLANDES', 'CREMA VINAGRE BALSÀM', 'CEBA DE FIGUERES', 'OLI DE GIRA-SOL', 'MONGETA BLANCA CUITA', 'CIGRÓ M.CUIT', 'FORMATGE OVELLA VELL', 'FORMATGE FRESC VACA', 'PANSES SULTANES', 'ANARCARDS NATURAL', 'MANGO', 'PEBROT VERMELL', 'TOMÀQUET AMANIDA', 'PERA CONFERÈNCIA', 'SOJA NABIUS ALPRO'].map(n => ({ n, p: 1, u: 'ud', f: '2026-01-02' }));
const enCatalan = { Leche: 'LLET FRESCA SENCERA', Leches: 'LLET FRESCA SENCERA', 'Leche entera': 'LLET FRESCA SENCERA', Lejía: 'LLEIXIU NORMAL', Agua: 'FONT AGUDES 8L', Mayonesa: 'MAIONESA 500ML', 'Leche de almendras': 'BEGUDA AMETLLES 0%', Cervezas: 'CERVES.RADLER LLAUNA', Chorizo: 'XORIÇO LLEÓ', Atún: 'TONYINA AMB OLI GIRA', Galletas: 'GALETA FARCIDA CREMA', 'Jamón york': 'PERNIL CUIT 92%', 'Jamón cocido': 'PERNIL CUIT 92%', Arroz: 'ARRÒS JSENDRA', Lavavajillas: 'SABÓ REN PLATS ULTRA', Nata: 'NATA BATRE', Pan: 'PA 12 CEREALS/LLAV.', 'Sal lavavajillas': 'SAL RENTAPLATS', 'Coca cola zero': 'COLA ZERO P6 LLANDES', Vinagre: 'CREMA VINAGRE BALSÀM', Cebollas: 'CEBA DE FIGUERES', 'Aceite de girasol': 'OLI DE GIRA-SOL', 'Aceite de oliva': undefined, Alubias: 'MONGETA BLANCA CUITA', Garbanzos: 'CIGRÓ M.CUIT', 'Queso de oveja': 'FORMATGE OVELLA VELL', 'Queso fresco': 'FORMATGE FRESC VACA', Pasas: 'PANSES SULTANES', Anacardos: 'ANARCARDS NATURAL', Mangos: 'MANGO', 'Pimiento rojo': 'PEBROT VERMELL', 'Pimiento verde': undefined, Tomates: 'TOMÀQUET AMANIDA', 'Tomates de ensalada': 'TOMÀQUET AMANIDA', Peras: 'PERA CONFERÈNCIA', 'Yogur de soja': 'SOJA NABIUS ALPRO', Sal: undefined, Crema: undefined, Jamón: 'PERNIL CUIT 92%', Pollo: undefined, 'Pan de molde': undefined };
for (const [a, b] of Object.entries(enCatalan)) test(`en catalán, ${a}`, () => assert.equal(precioDe(a, CA)?.n, b));

const kg = { n: 'TOMATE ENSALADA', p: 2, u: 'kg' }, ud = (n, p) => ({ n, p, u: 'ud' });
for (const [c, t, v] of [['', ud('PAN', 1.6), 1.6], ['3', ud('PAN', 1.6), 4.8], ['2 latas', ud('ATUN', 1.5), 3], ['2 kg', kg, 4], ['½ kg', kg, 1], ['1,5 kg', kg, 3], ['250 g', kg, .5], ['', kg, null], ['4', kg, null], ['1, 5', kg, 3], ['1.5', kg, 3], ['1,5', ud('PAN', 1.6), null], ['6', ud('COLA ZERO P6 LLANDES', 2.1), 2.1],
  ['6', ud('12 HUEVOS GRANDES-L', 2.2), 2.2], ['2 docenas', ud('12 HUEVOS GRANDES-L', 2.2), 4.4], ['½ docena', ud('12 HUEVOS GRANDES-L', 2.2), 2.2], ['6', ud('HUEVOS CAMPEROS', 2), null],
  ['', ud('LECHE ENTERA P6', 8.82), 8.82], ['6', ud('LECHE ENTERA P6', 8.82), 8.82], ['2', ud('LECHE ENTERA P6', 8.82), null], ['2 packs', ud('LECHE ENTERA P6', 8.82), 17.64], ['2 l', ud('LECHE ENTERA P6', 8.82), null],
  ['2 kg', ud('PATATA 3 KG', 4.9), 4.9], ['5 kg', ud('PATATA 3 KG', 4.9), 9.8], ['9 l', ud('BRONCHALES 6X1,5L', 2.34), 2.34], ['500 g', ud('BURGER M VA/CE 1000G', 6.5), 6.5], ['2', ud('BURGER M VA/CE 1000G', 6.5), 13], ['2', ud('STICK SOLAR FPS50', 5.5), 11],
  ['un poco', ud('PAN', 1), null], ['', null, null]])
  test(`coste de ${c || 'uno'} de ${t?.n || 'algo sin precio'}`, () => { const r = coste(c, t); if (v === null) assert(r.no && !('v' in r)); else assert.equal(r.v, v); });
test('precio anterior', () => { assert.equal(anterior({ p: 2, u: 'kg', pa: 1.8, fa: '2024-05-02' }), 'antes 1,80 €/kg el 2 may 2024'); assert.equal(anterior({ p: 2, u: 'kg' }), ''); });
test('erratas conocidas de las fotos', () => {
  const n = x => leeFoto({ lineas: [{ n: x, uds: 1, imp: { v: 1, otras: [], seguro: true } }], fecha: '' }).productos[0].n;
  assert.equal(n('FONT AGUDES BL'), 'FONT AGUDES 8L'); assert.equal(n('COLA ZERO PO LLANDES'), 'COLA ZERO P6 LLANDES'); assert.equal(n('CEBA NE FIGUERES'), 'CEBA DE FIGUERES'); assert.equal(n('F, TALLS CREMOS'), 'F. TALLS CREMOS');
  assert.equal(yaConocido('CEBA DE FIGUERES', ['CEBA NE FIGUERES']), 'CEBA DE FIGUERES'); });
test('una cuota de IVA no se toma por el total', () => { const p = junta([{ fecha: '', totales: [7.82, 7.82], productos: [{ n: 'PAN', uds: 1, p: 50, u: 'ud', imp: 50 }] }]); assert.equal(p.total, null); });
