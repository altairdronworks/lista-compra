import test from 'node:test'; import assert from 'node:assert/strict';
import { productos, seccionDe, candidatos } from '../docs/texto.js';
const f = t => productos(t).map(x => (x.cantidad ? x.cantidad + ' | ' : '') + x.nombre);
const casos = {
  'leche, huevos y pan de molde': ['Leche', 'Huevos', 'Pan de molde'],
  'leche huevos pan de molde papel higiénico': ['Leche', 'Huevos', 'Pan de molde', 'Papel higiénico'],
  'necesitamos dos leches sin lactosa tres yogures y un kilo de tomates': ['2 | Leches sin lactosa', '3 | Yogures', '1 kg | Tomates'],
  'media docena de huevos': ['½ docena | Huevos'],
  'kilo y medio de patatas': ['1,5 kg | Patatas'],
  'Apunta pechuga de pollo, tomate frito y atún en aceite': ['Pechuga de pollo', 'Tomate frito', 'Atún en aceite'],
  'coca cola zero 2 litros': ['2 l | Coca cola zero'],
  'pastillas para el lavavajillas detergente': ['Pastillas para el lavavajillas', 'Detergente'],
  'seis latas de cerveza y 500g de carne picada': ['6 latas | Cerveza', '500 g | Carne picada'],
  'patatas fritas aceitunas': ['Patatas fritas', 'Aceitunas'],
  'el pan la leche y los plátanos': ['Pan', 'Leche', 'Plátanos'],
  'piñas': ['Piñas'], 'también añade jengibre': ['Jengibre'], 'cosa rara azul': ['Cosa rara azul'], '': [],
  'un pollo': ['Pollo'], 'yogur de fresa galletas con chocolate': ['Yogur de fresa', 'Galletas con chocolate'],
  'leche.\nPan.': ['Leche', 'Pan'],
};
for (const [t, e] of Object.entries(casos)) test('dicta: ' + t, () => assert.deepEqual(f(t), e));
const sec = { 'Leches sin lactosa': 'lacteos', 'Tomate frito': 'tomatefrito', 'Tomates': 'verdura', 'Agua': 'agua', 'Coca cola': 'bebidas', 'Cerveza': 'cerveza', 'Zumo de naranja': 'zumos', 'Lavavajillas': 'vajilla', 'Pastillas para el lavavajillas': 'vajilla', 'Agua oxigenada': 'botiquin', 'Pechuga de pavo': 'charcuteria', 'Pechuga de pollo': 'carne', 'Pan rallado': 'molde', 'Guisantes congelados': 'congelados', 'Papel higiénico': 'papel', 'Patatas fritas': 'aperitivos', 'Nueces': 'frutossecos', 'Piña': 'fruta', 'Té': 'infusiones', 'Cosa rara': 'otros', 'Champú de coco': 'pelo', 'Yogur de fresa': 'yogures', 'Panes': 'panaderia', 'Salmón congelado': 'congelados', 'Pañales': 'bebe' };
for (const [n, s] of Object.entries(sec)) test('pasillo: ' + n, () => assert.equal(seccionDe(n), s));
test('aprende el pasillo', () => assert.equal(seccionDe('Leches', { lech: 'bebidas' }), 'bebidas'));
test('candidatos', () => {
  const l = [{ nombre: 'Leche' }, { nombre: 'Tomate frito' }, { nombre: 'Tomates' }];
  assert.equal(candidatos('Leche semidesnatada Hacendado', l)[0].it.nombre, 'Leche');
  assert.equal(candidatos('Tomate frito estilo casero', l)[0].it.nombre, 'Tomate frito');
  assert.equal(candidatos('Galletas María', l).length, 0);
});
test('cantidades en voz alta', async () => { const { diCantidad: d } = await import('../docs/texto.js'); assert.deepEqual(['1 kg', '2 kg', '500 g', '1,5 l', '1 docena', '6', '2 bandejas'].map(d), ['1 kilo', '2 kilos', '500 gramos', '1,5 litros', '1 docena', '6', '2 bandejas']); });
