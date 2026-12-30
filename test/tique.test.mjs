import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { leeLineas, junta, precioDe, yaConocido, euros, dia } from '../docs/tique.js';
export const T = fs.readFileSync(new URL('tique.txt', import.meta.url), 'utf8').split('\n');
const r = leeLineas(T), de = n => precioDe(n, r.productos.map(x => ({ ...x, f: r.fecha })))?.n;
test('tique entero: cuadra al céntimo', () => { assert.equal(r.fecha, '2024-06-26'); assert.equal(r.total, 146.88); assert.equal(r.suma, 146.88); assert.equal(r.productos.length, 50); assert(!r.productos.some(x => x.duda)); });
test('unidades y kilos', () => {
  const b = n => { const { uds, p, u, imp } = r.productos.find(x => x.n === n); return [uds, p, u, imp]; };
  assert.deepEqual(b('MARCILLA ESPRESSO'), [2, 5.3, 'ud', 10.6]); assert.deepEqual(b('BROCOLI'), [1, 2.49, 'kg', 1.59]); assert.deepEqual(b('12 HUEVOS GRANDES-L'), [1, 2.2, 'ud', 2.2]); assert.deepEqual(b('STICK SOLAR FPS50'), [1, 5.5, 'ud', 5.5]);
});
const pares = { Leche: 'LECHE ENTERA P6', Leches: 'LECHE ENTERA P6', Huevos: '12 HUEVOS GRANDES-L', Tomates: 'TOMATE ENSALADA', 'Tomate frito': 'TOMATE FRITO CASERO', Patatas: 'PATATA 3 KG', Manzanas: 'MANZ. ROJA ACIDULCE', Calabacín: 'CALABACIN BLANCO', Brócoli: 'BROCOLI', Aguacates: 'AGUACATE BANDEJA', Cerveza: 'CERVEZA 6 X 1 L', Garbanzos: 'GARBANZO M.COCIDO', 'Leche Hacendado': 'LECHE ENTERA P6',
  'Leche desnatada': undefined, Panceta: undefined, Salmón: undefined, Café: undefined, Jamón: undefined, Queso: 'LONCHAS DE QUESO', Lejía: undefined };
for (const [a, b] of Object.entries(pares)) test(`precio de ${a}`, () => assert.equal(de(a), b));
test('fotos: nombre ya conocido y trozos repetidos', () => {
  assert.equal(yaConocido('LECHE ENTFRA P6', ['LECHE ENTERA P6']), 'LECHE ENTERA P6'); assert.equal(yaConocido('LECHE ENTERA P1', ['LECHE ENTERA P6']), 'LECHE ENTERA P1');
  const j = junta([leeLineas(T.slice(0, 30)), leeLineas(T.slice(26))]); assert.equal(j.suma, 146.88); assert.equal(j.total, 146.88);
});
test('foto con ruido', () => {
  const f = leeLineas(['Descripción P. Unit Importe', 'l LECHE ENTERA P6 8.82 .', '| PAN MOLDE 1,60', '2 BRONCHALES 6X1,5L 2,34 4,68', '1 BROCOLI', '0,640 kq 2,49 E/kg 1,59', 'T0TAL (€) 16,69'], true);
  assert.deepEqual(f.productos.map(x => x.p), [8.82, 1.6, 2.34, 2.49]); assert.equal(f.suma, 16.69); assert.equal(f.total, 16.69);
});
test('formato', () => { assert.equal(euros({ p: 2.4, u: 'kg' }), '2,40 €/kg'); assert.equal(dia('2024-06-26'), '26 jun 2024'); });
