import { SECCIONES } from './datos.js';
import { productos, seccionDe, candidatos, diCantidad, clave as claveTexto } from './texto.js';
import { Sinc, llama } from './sinc.js';
import { arrastrable, asa } from './arrastra.js';

const $ = s => document.querySelector(s);
const el = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
const memo = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } } };
const nuevoId = () => crypto.randomUUID();
let s;

/* ---------- lista ---------- */
const BASE = new Map(SECCIONES.map(x => [x[0], x[1]]));
// Cambios hechos en casa: nombres (id: nombre), nuevos (ids creados), junto (id: pasillo al que se ha juntado).
const cambios = () => ({ nombres: {}, nuevos: [], junto: {}, ...s.uno('ajuste', 'pasillos') });
const pasilloDe = (x, c = cambios()) => {
  for (let n = 0; c.junto[x] && n < 50; n++) x = c.junto[x];
  return BASE.has(x) || c.nuevos.includes(x) ? x : 'otros';
};
const nombreDe = (x, c = cambios()) => c.nombres[x] || BASE.get(x) || 'Pasillo';
const orden = () => {
  const c = cambios(), todos = [...BASE.keys(), ...c.nuevos], o = (s.uno('ajuste', 'orden')?.orden || []).filter((x, i, l) => todos.includes(x) && l.indexOf(x) === i);
  // Lo que no está en el orden guardado se pone detrás de su vecino de fábrica.
  todos.forEach((x, i) => { if (!o.includes(x)) o.splice(BASE.has(x) ? (i ? o.indexOf(todos[i - 1]) + 1 : 0) : o.length, 0, x); });
  return o.filter(x => !c.junto[x]);
};
const aprendido = () => Object.fromEntries(s.todos('seccion').map(d => [d.id, d.data.seccion]));
const items = () => s.todos('item').map(d => ({ id: d.id, ...d.data }));

const filas = new Map();
function fila(it) {
  let f = filas.get(it.id);
  if (!f) {
    const nombre = el('b'), cant = el('span');
    const abre = el('button', { className: 'prod', type: 'button' }, nombre, cant);
    const quita = el('button', { className: 'quita', type: 'button', innerHTML: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>' });
    f = { li: el('li', {}, abre, quita), nombre, cant, abre, quita };
    abre.onclick = () => editar(it.id); quita.onclick = () => quitar(it.id);
    filas.set(it.id, f);
  }
  f.nombre.textContent = it.nombre; f.cant.textContent = it.cantidad || '';
  f.quita.setAttribute('aria-label', 'Quitar ' + it.nombre);
  return f.li;
}
let moviendo = false, visibles = [];
function pinta() {
  if (moviendo) return; // al soltar se repinta
  const l = items(), porS = {}, c = cambios();
  for (const it of l) (porS[pasilloDe(it.seccion, c)] ??= []).push(it);
  $('#lista').replaceChildren(...orden().filter(x => porS[x]).map(x => el('section', {},
    el('div', { className: 'cab' }, el('h2', {}, nombreDe(x, c)), asa(nombreDe(x, c))),
    el('p', { className: 'resumen', textContent: porS[x].sort((a, b) => a.t - b.t).map(i => i.nombre).join(', ') }),
    el('ul', {}, ...porS[x].map(fila)))));
  visibles = orden().filter(x => porS[x]);
  for (const id of filas.keys()) if (!l.some(i => i.id === id)) filas.delete(id);
  $('#vacia').hidden = l.length > 0;
  $('#provisional').hidden = !!s.uno('ajuste', 'orden');
  $('#estado').dataset.n = l.length; textoEstado();
}
let red = 'abre', pend = 0;
const luz = () => { document.body.dataset.luz = voz ? 'marcha' : red === 'fuera' ? 'aviso' : +$('#estado').dataset.n ? '' : 'hecho'; };
function textoEstado() {
  const n = +$('#estado').dataset.n || 0;
  $('#estado').textContent = (!n ? 'Todo comprado' : n === 1 ? 'Falta 1' : `Faltan ${n}`) + (red === 'fuera' ? (pend ? '. Sin conexión, se enviará luego' : '. Sin conexión') : ''); luz();
}

let tAviso;
function avisa(texto, deshacer) {
  const a = $('#aviso'); a.firstElementChild.textContent = texto;
  a.lastElementChild.hidden = !deshacer; a.lastElementChild.onclick = () => { a.hidden = true; deshacer(); };
  const v = camara.open ? camara : $('#pasillos').open ? $('#pasillos') : null;
  if (v) v.append(a); else if (a.parentElement !== document.body) document.body.append(a);
  a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, 7000);
}
function quitar(id, texto, alDeshacer) {
  const d = s.uno('item', id); if (!d) return;
  s.pon('item', id, d, true);
  avisa(texto || `${d.nombre}, quitado`, () => { s.pon('item', nuevoId(), d); alDeshacer?.(); });
}
function anadir(texto) {
  const ps = productos(texto); if (!ps.length) return false;
  const ap = aprendido(), hay = new Map(items().map(i => [claveTexto(i.nombre), i])), puestos = [], ya = [];
  let t = Date.now();
  for (const p of ps) {
    p.nombre = p.nombre.slice(0, 80);
    const k = claveTexto(p.nombre), v = hay.get(k);
    if (v) { if (p.cantidad && p.cantidad !== v.cantidad) { const { id, ...d } = v; s.pon('item', id, { ...d, cantidad: p.cantidad }); } ya.push(p.nombre); continue; }
    const id = nuevoId(), d = { ...p, seccion: seccionDe(p.nombre, ap), t: t++ };
    hay.set(k, { id, ...d }); s.pon('item', id, d); puestos.push({ id, d });
  }
  const m = [puestos.length && 'Añadido: ' + puestos.map(p => p.d.nombre).join(', '), ya.length && 'Ya estaba: ' + ya.join(', ')].filter(Boolean).join('. ');
  avisa(m, puestos.length ? () => puestos.forEach(p => s.pon('item', p.id, p.d, true)) : null);
  return true;
}

/* ---------- escribir y dictar ---------- */
const caja = $('#texto'), micro = $('#micro');
const ajusta = () => { caja.style.height = 'auto'; caja.style.height = Math.min(caja.scrollHeight, 140) + 'px'; $('#anade').hidden = !caja.value.trim(); micro.hidden = !!caja.value.trim(); };
caja.oninput = ajusta;
caja.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#barra').requestSubmit(); } };
$('#barra').onsubmit = e => { e.preventDefault(); if (anadir(caja.value)) { caja.value = ''; ajusta(); } };

/* ---------- leer la lista en voz alta ---------- */
const lector2 = window.speechSynthesis, altavoz = $('#lee-lista');
let leyendo = null;
const calla = () => { leyendo = null; lector2?.cancel(); altavoz.classList.remove('activo'); altavoz.setAttribute('aria-label', 'Leer en voz alta lo que falta'); };
altavoz.hidden = !lector2;
altavoz.onclick = () => {
  if (leyendo) { calla(); return; }
  const l = items(), frases = visibles.map(x => nombreDe(x) + ': ' + l.filter(i => pasilloDe(i.seccion) === x).sort((a, b) => a.t - b.t).map(i => i.nombre + (i.cantidad ? ', ' + diCantidad(i.cantidad) : '')).join('; ') + '.');
  frases.unshift(!l.length ? 'No falta nada.' : l.length === 1 ? 'Falta un producto.' : `Faltan ${l.length} productos.`);
  lector2.cancel();
  const voces = lector2.getVoices().filter(v => /^es([-_]|$)/i.test(v.lang)), voz2 = voces.find(v => /^es[-_]ES/i.test(v.lang)) || voces[0];
  // Una frase por pasillo: Chrome corta las lecturas largas. Se guardan aquí para que no se pierda el aviso de fin.
  const us = frases.map(f => Object.assign(new SpeechSynthesisUtterance(f), { lang: 'es-ES', rate: .95 }, voz2 && { voice: voz2 }));
  leyendo = us;
  us.at(-1).onend = () => { if (leyendo === us) calla(); };
  for (const u of us) { u.onerror = e => { if (leyendo !== us) return; calla(); if (!['interrupted', 'canceled'].includes(e.error)) avisa('Este móvil no ha podido leer la lista en voz alta'); }; lector2.speak(u); }
  altavoz.classList.add('activo'); altavoz.setAttribute('aria-label', 'Parar de leer');
};
document.addEventListener('visibilitychange', () => { if (document.hidden && leyendo) calla(); });

const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
let voz, sinVoz = !Voz;
function conTeclado() { caja.focus(); caja.placeholder = 'Pulsa el micrófono del teclado y habla'; avisa('Pulsa el micrófono del teclado, dicta y toca el botón +'); }
micro.onclick = () => {
  if (voz) { voz.stop(); return; }
  if (leyendo) calla(); // que no se escuche a sí misma
  if (sinVoz) { conTeclado(); return; }
  let final = '', parcial = '', fallo;
  const oye = $('#oyendo'), v = voz = new Voz();
  v.lang = 'es-ES'; v.interimResults = true; v.continuous = false; v.maxAlternatives = 1;
  v.onresult = e => {
    final = ''; parcial = '';
    for (const r of e.results) if (r.isFinal) final += r[0].transcript + ' '; else parcial += r[0].transcript + ' ';
    oye.textContent = final + parcial;
  };
  v.onerror = e => { fallo = e.error; };
  v.onend = () => {
    if (voz !== v) return;
    voz = null; luz(); micro.classList.remove('activo'); micro.setAttribute('aria-label', 'Dictar'); oye.hidden = true;
    const t = (final + parcial).trim();
    if (t) anadir(t);
    else if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(fallo)) { sinVoz = true; conTeclado(); }
    else if (fallo === 'network') avisa('El dictado necesita conexión. Escríbelo y se guarda igual');
    else if (fallo !== 'aborted') avisa('No te he oído. Pulsa el micrófono y prueba otra vez');
  };
  luz(); micro.classList.add('activo'); micro.setAttribute('aria-label', 'Parar de dictar'); oye.textContent = 'Te escucho'; oye.hidden = false;
  try { v.start(); } catch { voz = null; luz(); micro.classList.remove('activo'); oye.hidden = true; sinVoz = true; conTeclado(); }
};

/* ---------- editar y pasillos ---------- */
for (const d of document.querySelectorAll('.hoja')) { d.querySelector('.cierra')?.addEventListener('click', () => d.close()); if (d.id !== 'entra') d.addEventListener('click', e => e.target === d && d.close()); }
function editar(id) {
  const d = s.uno('item', id); if (!d) return;
  $('#eNombre').value = d.nombre; $('#eCantidad').value = d.cantidad || '';
  $('#eSeccion').replaceChildren(...orden().map(x => el('option', { value: x, textContent: nombreDe(x) }))); $('#eSeccion').value = pasilloDe(d.seccion);
  $('#edita form').onsubmit = () => {
    const nombre = $('#eNombre').value.trim() || d.nombre, seccion = $('#eSeccion').value;
    if (seccion !== pasilloDe(d.seccion)) s.pon('seccion', claveTexto(nombre).slice(0, 120) || '_', { seccion });
    if (s.uno('item', id)) s.pon('item', id, { ...d, nombre, cantidad: $('#eCantidad').value.trim(), seccion });
  };
  $('#edita').showModal();
}
// En la lista solo se ven los pasillos con productos: el movido se pega a su nuevo vecino.
arrastrable($('#lista'), $('main'), {
  empieza() { moviendo = true; $('#lista').classList.add('plegada'); },
  acaba(de, a) {
    moviendo = false; $('#lista').classList.remove('plegada');
    if (de === a) { pinta(); return; }
    const x = visibles[de], vecino = visibles[a], antes = s.uno('ajuste', 'orden'), o = orden().filter(y => y !== x);
    o.splice(o.indexOf(vecino) + (a > de ? 1 : 0), 0, x);
    s.pon('ajuste', 'orden', { orden: o });
    avisa(`${nombreDe(x)}, movido`, () => s.pon('ajuste', 'orden', antes || {}, !antes));
  },
});
let borrador;
const guardaOrden = () => s.pon('ajuste', 'orden', { orden: [...borrador] }); // a cada cambio: cerrar sin querer no pierde nada
arrastrable($('#pasillos ol'), $('#pasillos'), { acaba(de, a) { if (de !== a) { borrador.splice(a, 0, ...borrador.splice(de, 1)); guardaOrden(); } pintaOrden(); } });
function pintaOrden() {
  const c = cambios();
  $('#pasillos ol').replaceChildren(...borrador.map(x => {
    const n = nombreDe(x, c);
    return el('li', {}, el('button', { type: 'button', className: 'nombre', ariaLabel: `Cambiar ${n}`, onclick: () => fichaPasillo(x) }, el('span', {}, n), el('i', { innerHTML: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>' })), asa(n));
  }));
}
/* Crear, renombrar, dividir y juntar pasillos */
const ficha = $('#ficha');
function fichaPasillo(x) {
  const c = cambios(), otros = borrador.filter(y => y !== x);
  ficha.querySelector('h2').textContent = x ? nombreDe(x, c) : 'Pasillo nuevo';
  $('#pNombre').value = x ? nombreDe(x, c) : ''; $('#pProductos').value = '';
  $('#pDetras').replaceChildren(el('option', { value: '', textContent: 'El primero' }), ...otros.map(y => el('option', { value: y, textContent: nombreDe(y, c) })));
  const tras0 = $('#pDetras').value = x ? borrador[borrador.indexOf(x) - 1] || '' : borrador.filter(y => y !== 'otros').at(-1) || '';
  $('#pJunta').parentElement.hidden = !x || x === 'otros';
  $('#pJunta').replaceChildren(el('option', { value: '', textContent: 'No juntar' }), ...otros.filter(y => y !== 'otros').map(y => el('option', { value: y, textContent: nombreDe(y, c) })));
  ficha.querySelector('form').onsubmit = () => {
    const nombre = $('#pNombre').value.trim().slice(0, 40), junta = $('#pJunta').value, detras = $('#pDetras').value;
    const n = cambios(), antes = s.uno('ajuste', 'pasillos'); let id = x;
    if (!nombre) return;
    if (id && junta) {
      n.junto = { ...n.junto, [id]: junta };
      s.pon('ajuste', 'pasillos', n);
      avisa(`${nombreDe(id, c)}, junto con ${nombreDe(junta, c)}`, () => { s.pon('ajuste', 'pasillos', antes || {}, !antes); refresca(); });
    } else {
      if (!id) { // si ya existió y se juntó con otro, se recupera ese
        id = Object.keys(n.junto).find(y => claveTexto(nombreDe(y, n)) === claveTexto(nombre));
        if (id) { n.junto = { ...n.junto }; delete n.junto[id]; }
        else { if (n.nuevos.length >= 30) { avisa('No caben más pasillos nuevos'); return; } id = 'p' + nuevoId().slice(0, 8); n.nuevos = [...n.nuevos, id]; }
      }
      if (nombre !== nombreDe(id, n)) n.nombres = { ...n.nombres, [id]: nombre };
      if (JSON.stringify(n) !== JSON.stringify(cambios())) s.pon('ajuste', 'pasillos', n);
      if (!x || detras !== tras0) { const o = orden().filter(y => y !== id); o.splice(detras ? o.indexOf(detras) + 1 : 0, 0, id); s.pon('ajuste', 'orden', { orden: o }); }
      for (const p of productos($('#pProductos').value)) {
        const k = claveTexto(p.nombre).slice(0, 120); if (!k) continue;
        s.pon('seccion', k, { seccion: id });
        for (const { id: i, ...d } of items()) if (claveTexto(d.nombre) === k) s.pon('item', i, { ...d, seccion: id });
      }
    }
    refresca();
  };
  ficha.showModal();
}
const refresca = () => { if ($('#pasillos').open) { borrador = orden(); pintaOrden(); } };
$('#nuevoPasillo').onclick = () => fichaPasillo(null);
const abreOrden = () => { borrador = orden(); pintaOrden(); $('#pasillos').showModal(); };
$('#abrePasillos').onclick = $('#ordena').onclick = abreOrden;
$('#ordenListo').onclick = () => $('#pasillos').close();
$('#pasillos').onclose = () => { if ($('#aviso').parentElement === $('#pasillos')) document.body.append($('#aviso')); };

/* ---------- código de barras ---------- */
const camara = $('#camara'), video = $('#camara video'), lee = $('#lee');
let flujo, pausa = false, ultimo = { c: '', t: 0 }, lector;
async function preparaLector() {
  if (lector) return lector;
  if ('BarcodeDetector' in window) {
    try {
      const f = await BarcodeDetector.getSupportedFormats();
      if (f.includes('ean_13')) { const d = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'].filter(x => f.includes(x)) }); return lector = async c => (await d.detect(c))[0]?.rawValue; }
    } catch { /* se usa el otro */ }
  }
  if (!window.ZXingWASM) await new Promise((ok, mal) => document.head.append(el('script', { src: 'lib/zxing.js', onload: ok, onerror: mal })));
  ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => new URL('lib/' + f, document.baseURI).href } });
  return lector = async c => (await ZXingWASM.readBarcodes(c.getContext('2d').getImageData(0, 0, c.width, c.height), { formats: ['EAN13', 'EAN8', 'UPCA'], maxNumberOfSymbols: 1 }))[0]?.text;
}
const eanValido = c => /^(\d{8}|\d{12,13})$/.test(c) && [...c].reverse().reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
const normaliza = c => { c = c.padStart(c.length === 12 ? 13 : c.length, '0'); return c.length === 13 && c[0] === '2' ? c.slice(0, 7) : c; }; // los pesados en tienda llevan el precio dentro

$('#escanea').onclick = async () => {
  if (!navigator.mediaDevices?.getUserMedia) { avisa('Este navegador no deja usar la cámara. Usa el botón de la papelera'); return; }
  camara.showModal(); lee.textContent = 'Abriendo la cámara'; pausa = false; ultimo = { c: '', t: 0 };
  try {
    const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (!camara.open) { f.getTracks().forEach(t => t.stop()); return; }
    flujo = f; video.srcObject = f; await video.play(); await preparaLector();
    lee.textContent = 'Apunta al código de barras'; mira();
  } catch (e) {
    camara.close();
    avisa(e.name === 'NotAllowedError' ? 'La cámara está bloqueada. Permítela en los ajustes del navegador' : 'No he podido abrir la cámara. Usa el botón de la papelera');
  }
};
$('#cierraCamara').onclick = () => camara.close();
camara.onclose = () => { flujo?.getTracks().forEach(t => t.stop()); flujo = null; video.srcObject = null; if ($('#aviso').parentElement === camara) document.body.append($('#aviso')); };
document.addEventListener('visibilitychange', () => { if (document.hidden && camara.open) camara.close(); });
const lienzo = el('canvas');
async function mira() {
  while (camara.open && flujo) {
    if (!pausa && video.videoWidth) {
      const w = video.videoWidth, h = video.videoHeight, ch = Math.round(h * .6);
      lienzo.width = w; lienzo.height = ch; lienzo.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, (h - ch) / 2, w, ch, 0, 0, w, ch);
      const c = await lector(lienzo).catch(() => null);
      if (c && !pausa && camara.open && eanValido(c)) {
        if (c !== ultimo.c || Date.now() - ultimo.t > 3000) { ultimo = { c, t: Date.now() }; pausa = true; try { await leido(normaliza(c)); } finally { pausa = false; ultimo.t = Date.now(); } } else ultimo.t = Date.now();
      }
    }
    await new Promise(r => setTimeout(r, 120));
  }
}
async function busca(ean) {
  if (ean.length < 8) return '';
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${ean}.json?fields=product_name_es,product_name,generic_name_es`, { signal: AbortSignal.timeout(4000) });
    const p = (await r.json()).product || {};
    return [...new Set([p.product_name_es || p.product_name, p.generic_name_es].filter(Boolean))].join(' ').slice(0, 120);
  } catch { return ''; }
}
async function leido(ean) {
  navigator.vibrate?.(60); lee.textContent = 'Buscando el producto';
  const sabe = s.uno('codigo', ean), l = items();
  let desc = sabe?.desc || '', it = sabe && l.find(i => claveTexto(i.nombre) === sabe.clave);
  if (!sabe) desc = await busca(ean);
  const c = it ? [] : candidatos([sabe?.nombre, desc].filter(Boolean).join(' '), l);
  if (!it && (c.length === 1 || (c.length > 1 && c[0].p - c[1].p >= .5))) it = l.find(i => i.id === c[0].it.id);
  if (it) {
    if (!sabe) s.pon('codigo', ean, { nombre: it.nombre, clave: claveTexto(it.nombre), desc });
    quitar(it.id, `${it.nombre}, al carro`, sabe ? null : () => s.pon('codigo', ean, {}, true));
    lee.textContent = 'Siguiente código';
    return;
  }
  if (!l.length) { lee.textContent = 'La lista está vacía'; return; }
  const e = await elegir(desc || sabe?.nombre || '', [...c.map(x => x.it), ...l.filter(i => !c.some(x => x.it.id === i.id))]);
  if (e) { s.pon('codigo', ean, { nombre: e.nombre, clave: claveTexto(e.nombre), desc }); quitar(e.id, `${e.nombre}, al carro. Recordaré este código`, () => s.pon('codigo', ean, {}, true)); }
  lee.textContent = 'Siguiente código';
}
function elegir(desc, l) {
  return new Promise(ok => {
    const d = $('#elige'); let r = null;
    d.querySelector('h2').textContent = desc || 'Producto nuevo';
    d.querySelector('p').textContent = '¿A cuál de la lista corresponde? Solo te lo pregunto esta vez.';
    d.querySelector('.opciones').replaceChildren(...l.map(i => el('button', { type: 'button', textContent: i.nombre, onclick: () => { r = i; d.close(); } })));
    d.onclose = () => ok(r); d.showModal();
  });
}

/* ---------- arranque ---------- */
$('#invita').onclick = async () => {
  const url = location.href.split('#')[0];
  try { if (navigator.share) await navigator.share({ title: 'Lista de la compra', url }); else { await navigator.clipboard.writeText(url); avisa('Enlace copiado. Al abrirlo pide la contraseña'); } } catch (e) { if (e.name !== 'AbortError') avisa('No se ha podido compartir'); }
};
const MOTIVO = { mal: 'Contraseña incorrecta.', espera: 'Demasiados intentos. Prueba dentro de una hora.', corta: 'Usa al menos 8 caracteres.', gastado: 'Este enlace ya se usó. Entra con la contraseña que pusiste.' };
function pidePase(alta) {
  const d = $('#entra'), mal = $('#malPase'), pase = $('#pase'), boton = d.querySelector('.fuerte');
  d.querySelector('h2').textContent = alta ? 'Pon la contraseña' : 'Contraseña';
  d.querySelector('p').textContent = alta ? 'Será la misma para los dos móviles. Al menos 8 caracteres.' : 'La de vuestra lista. Solo hay que ponerla una vez en este móvil.';
  pase.autocomplete = alta ? 'new-password' : 'current-password'; boton.textContent = alta ? 'Guardar y entrar' : 'Entrar';
  $('#ver').onchange = e => { pase.type = e.target.checked ? 'text' : 'password'; };
  d.oncancel = e => e.preventDefault();
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); boton.disabled = true; mal.hidden = true;
    let r;
    try { r = await llama(...(alta ? ['compra_alta', { alta, contrasena: pase.value }] : ['compra_entra', { contrasena: pase.value }])); } catch { /* sin red */ }
    boton.disabled = false;
    if (r?.ok) { memo.set('compra:clave', r.clave); history.replaceState(null, '', location.pathname); pase.value = ''; d.close(); abre(r.clave); return; }
    mal.textContent = MOTIVO[r?.motivo] || 'No hay conexión. Prueba otra vez.'; mal.hidden = false;
    if (r?.motivo === 'gastado') { history.replaceState(null, '', location.pathname); pidePase(); mal.hidden = false; }
  };
  if (!d.open) d.showModal();
}
function abre(c) {
  if (s) { s.clave = c; s.sinc(); return; }
  s = new Sinc(c, pinta, (e, n) => { red = e; pend = n; textoEstado(); if (e === 'mala') pidePase(); });
  pinta(); s.arranca();
}
const alta = (location.hash.match(/alta=([a-f0-9]{32,})/) || [])[1], c0 = memo.get('compra:clave');
if (alta) pidePase(alta); else if (c0) abre(c0); else { $('#estado').textContent = ''; pidePase(); }
navigator.storage?.persist?.().catch?.(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
