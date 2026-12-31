// Copia local + cola de cambios. Todo funciona sin cobertura y se envía al volver.
import { API, LLAVE } from './config.js';
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const pon = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

export async function llama(fn, datos) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: LLAVE }, signal: AbortSignal.timeout(12000), body: JSON.stringify(datos) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw Object.assign(new Error(e.message || r.status), { mala: e.code === '28000' }); }
  return r.json();
}

export class Sinc {
  constructor(clave, alCambiar, alEstado) {
    Object.assign(this, { clave, alCambiar, alEstado });
    this.k = 'compra:datos';
    const g = lee(this.k, {});
    this.docs = new Map(g.docs || []); this.cola = new Map(g.cola || []); this.rev = g.rev || 0;
    this.n = 0; this.vez = 0;
  }
  guarda() { pon(this.k, { docs: [...this.docs].filter(([, d]) => !d.borrado), cola: [...this.cola], rev: this.rev }); }
  todos(tipo) { return [...this.docs.values()].filter(d => d.tipo === tipo && !d.borrado); }
  uno(tipo, id) { const d = this.docs.get(tipo + ':' + id); return d && !d.borrado ? d.data : null; }
  pon(tipo, id, data, borrado = false) {
    const k = tipo + ':' + id, d = { tipo, id, data, borrado, n: `${Date.now()}-${++this.n}` };
    this.docs.set(k, d); this.cola.set(k, d); this.guarda(); this.alCambiar(); this.ya();
  }
  ya() { clearTimeout(this.t); this.t = setTimeout(() => this.sinc(), 60); }
  async sinc() {
    clearTimeout(this.t);
    if (this.activa) { this.otra = true; return; }
    this.activa = true;
    const lote = [...this.cola].slice(0, 100);
    try {
      const { rev, docs } = await llama('compra_sync', { clave: this.clave, desde: this.rev, cambios: lote.map(([, { tipo, id, data, borrado }]) => ({ tipo, id, data, borrado })) });
      for (const [k, d] of lote) if (this.cola.get(k)?.n === d.n) this.cola.delete(k);
      let cambia = false;
      for (const d of docs) { const k = d.tipo + ':' + d.id; if (!this.cola.has(k)) { if (JSON.stringify(this.docs.get(k)?.data) !== JSON.stringify(d.data) || !!this.docs.get(k)?.borrado !== d.borrado) cambia = true; this.docs.set(k, d); } }
      this.rev = rev; this.fallos = 0;
      if (docs.length || lote.length) this.guarda();
      if (cambia) this.alCambiar();
      this.alEstado(this.cola.size ? 'enviando' : 'ok', this.cola.size);
      if (this.cola.size) this.otra = true;
    } catch (e) {
      this.fallos = (this.fallos || 0) + 1;
      this.alEstado(e.mala ? 'mala' : 'fuera', this.cola.size);
      if (e.mala) { this.activa = false; return; }
    }
    this.activa = false;
    // Al volver la cobertura el primer intento a veces aún falla: si queda algo por enviar se insiste antes.
    const espera = this.fallos ? Math.min(2000 * 2 ** Math.min(this.fallos, 4), this.cola.size ? 8000 : 30000) : 4000;
    const prisa = this.otra && (!this.fallos || this.vuelve); this.vuelve = false; this.otra = false;
    if (document.visibilityState === 'visible') this.t = setTimeout(() => this.sinc(), prisa ? 50 : espera);
  }
  arranca() {
    const vuelve = () => { if (document.visibilityState === 'visible') { this.vuelve = this.activa; this.fallos = 0; this.sinc(); } };
    document.addEventListener('visibilitychange', vuelve); addEventListener('online', vuelve); addEventListener('pageshow', vuelve);
    this.sinc();
  }
}
