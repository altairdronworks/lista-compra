// Sirve la app y ejecuta el SQL real en PGlite, imitando la puerta de Supabase con el rol anon.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { PGlite } from '@electric-sql/pglite'; import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
export const ALTA = 'a1'.repeat(24);
export async function servidor(app) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec("create schema extensions; create role anon nologin; create role authenticated nologin; grant usage on schema public to anon;");
  await db.exec(fs.readFileSync(new URL('../sql/001_compra.sql', import.meta.url), 'utf8'));
  await db.query("insert into compra.casas(alta_hash) values (compra.huella($1))", [ALTA]);
  await db.exec('set role anon');
  const T = { js: 'text/javascript', html: 'text/html', css: 'text/css', png: 'image/png', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };
  const srv = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname.includes('/rpc/')) {
      let b = ''; for await (const c of q) b += c; b = JSON.parse(b);
      const fn = u.pathname.split('/').pop();
      try { const x = fn === 'compra_sync' ? await db.query('select public.compra_sync($1,$2,$3::jsonb) r', [b.clave, b.desde, JSON.stringify(b.cambios)])
        : fn === 'compra_alta' ? await db.query('select public.compra_alta($1,$2) r', [b.alta, b.contrasena]) : await db.query('select public.compra_entra($1) r', [b.contrasena]); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x.rows[0].r)); }
      catch (e) { r.statusCode = 400; r.end(JSON.stringify({ code: e.code, message: e.message })); }
      return;
    }
    const f = path.join(app, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname));
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', T[f.split('.').pop()] || 'text/plain');
    let c = fs.readFileSync(f); if (f.endsWith('config.js')) c = "export const API='',LLAVE='x';";
    r.end(c);
  });
  await new Promise(k => srv.listen(0, k));
  return { srv, db, url: `http://localhost:${srv.address().port}/` };
}
