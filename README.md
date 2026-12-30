# Lista de la compra

Lista compartida entre dos móviles: se dicta, sale en el orden de los pasillos y cada producto se quita con un botón o leyendo su código de barras.

- `docs/`: la app (GitHub Pages sirve esta carpeta). Al publicar cambios hay que subir el número de versión en `docs/sw.js`.
- `sql/`: tablas y funciones de Supabase. Las tablas no son accesibles desde fuera; solo tres funciones, y la contraseña se comprueba en el servidor.
- `test/`: `npm ci`, `node --test texto.test.mjs tique.test.mjs` y `node e2e.mjs` (necesita Google Chrome).

La clave de `docs/config.js` es pública por diseño. Aquí no hay contraseñas.

Los nombres de producto de los códigos de barras vienen de Open Food Facts (ODbL). Lector: zxing-wasm (MIT). Tiques: pdf.js y Tesseract.js (Apache-2.0); se leen en el móvil y no se suben. Letras: Inter y Space Grotesk (OFL).
