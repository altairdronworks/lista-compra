import { SECCIONES } from './datos.js';
import { productos, seccionDe, candidatos, frases, cifra, clave as claveTexto } from './texto.js';
import { Sinc, llama } from './sinc.js';
import * as habla from './voz.js';
import { arrastrable, asa } from './arrastra.js';
import { precioDe, parecidos, yaConocido, idTique, euros, dia, coste, anterior, cerca as parecido } from './tique.js';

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

// Precios: ajuste «tique/<nombre en el tique>» {n, p, u, f, pa, fa}. Los elegidos a mano: ajuste «precio/<producto>» {t}.
let tiques = [];
const cargaTiques = () => { tiques = s.todos('ajuste').filter(d => d.id.startsWith('tique/')).map(d => ({ id: d.id.slice(6), ...d.data })); };
const idPrecio = nombre => 'precio/' + (claveTexto(nombre).slice(0, 100) || '_');
const precio = nombre => { const e = s.uno('ajuste', idPrecio(nombre)); return e ? tiques.find(t => t.id === e.t) || null : precioDe(nombre, tiques); };

const filas = new Map();
function fila(it, sitio = '') {
  let f = filas.get(it.id);
  if (!f) {
    const nombre = el('b'), cant = el('span'), donde = el('em'), quien = el('i'), vale = el('small');
    const urge = el('button', { className: 'urge', type: 'button', innerHTML: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.500v.01"/></svg>' });
    const abre = el('button', { className: 'prod', type: 'button' }, nombre, cant, donde, quien, vale);
    const quita = el('button', { className: 'quita', type: 'button', innerHTML: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>' });
    f = { li: el('li', {}, urge, abre, quita), urge, nombre, cant, donde, quien, vale, abre, quita };
    abre.onclick = () => editar(it.id); quita.onclick = () => quitar(it.id); urge.onclick = () => marcaUrgente(it.id);
    filas.set(it.id, f);
  }
  f.nombre.textContent = it.nombre; f.cant.textContent = it.cantidad || ''; f.cant.hidden = !it.cantidad;
  f.quien.hidden = !it.q; f.quien.replaceChildren(...it.q ? [el('span', { className: 'oculto' }, 'añadido por '), it.q] : []);
  const t = tiques.length ? precio(it.nombre) : null; f.vale.hidden = !t; f.vale.replaceChildren(...t ? [el('span', {}, el('strong', {}, euros(t)), ' el ' + dia(t.f)), ...t.fa ? [' ', el('span', { className: 'antes' }, anterior(t))] : []] : []);
  f.donde.hidden = !sitio; f.donde.textContent = sitio; f.urge.ariaPressed = String(!!it.u); f.urge.setAttribute('aria-label', `${it.nombre}, urgente`);
  f.it = it; f.t = t; f.c = coste(it.cantidad, t);
  f.quita.setAttribute('aria-label', 'Quitar ' + it.nombre);
  return f.li;
}
// Urgente: «u» dentro del producto. Un móvil sin actualizar no lo enseña, pero lo conserva al editar.
function marcaUrgente(id) {
  const d = s.uno('item', id); if (!d) return;
  const { u, ...resto } = d; s.pon('item', id, u ? resto : { ...resto, u: 1 });
  const cambio = s.uno('item', id); avisa(`${d.nombre}, ${u ? 'ya no es urgente' : 'urgente'}`, () => { const a = s.uno('item', id); if (a && a.u === cambio.u) marcaUrgente(id); });
}
let moviendo = false, visibles = [], urgentes = [], enOrden = [];
function pinta() {
  if (moviendo) return; // al soltar se repinta
  cargaTiques();
  const l = items().sort((a, b) => a.t - b.t), porS = {}, c = cambios(), o = orden();
  // Lo urgente va arriba, en el orden del recorrido y con su pasillo al lado; el resto, por pasillos.
  urgentes = o.flatMap(x => l.filter(i => i.u && pasilloDe(i.seccion, c) === x));
  for (const it of l) if (!it.u) (porS[pasilloDe(it.seccion, c)] ??= []).push(it);
  $('#urgentes').hidden = !urgentes.length;
  $('#urgentes ul').replaceChildren(...urgentes.map(it => fila(it, nombreDe(pasilloDe(it.seccion, c), c))));
  visibles = o.filter(x => porS[x]);
  $('#lista').replaceChildren(...visibles.map(x => el('section', {},
    el('div', { className: 'cab' }, el('h2', {}, nombreDe(x, c)), asa(nombreDe(x, c))),
    el('p', { className: 'resumen', textContent: porS[x].map(i => i.nombre).join(', ') }),
    el('ul', {}, ...porS[x].map(i => fila(i))))));
  enOrden = [...urgentes, ...visibles.flatMap(x => porS[x])];
  for (const id of filas.keys()) if (!l.some(i => i.id === id)) filas.delete(id);
  $('#vacia').hidden = l.length > 0; sumaLista();
  $('#estado').dataset.n = l.length; textoEstado();
}
// Suma aproximada de lo que falta. Lo que no se puede contar se dice, no suma cero.
const suma = $('#suma'), hojaS = $('#cuenta'), coma = n => n.toFixed(2).replace('.', ',');
function sumaLista() {
  const l = enOrden.map(i => filas.get(i.id)), no = l.filter(f => f.c.no), si = l.filter(f => !f.c.no);
  suma.hidden = !l.length; if (!l.length || !tiques.length) { if (hojaS.open) hojaS.close(); suma.replaceChildren(el('b', {}, 'Añade un tique'), el('span', {}, 'Para ver los precios y la suma')); return; }
  const total = si.length ? `Unos ${coma(si.reduce((a, f) => a + f.c.v, 0))} €` : 'Sin suma todavía', faltan = no.length ? `Sin contar ${no.length} de ${l.length}` : 'Todo contado';
  suma.replaceChildren(el('b', {}, total), el('span', {}, faltan));
  const linea = f => el('li', {}, el('button', { type: 'button', onclick: () => { hojaS.close(); editar(f.it.id); } }, el('span', {}, f.it.nombre + (f.it.cantidad ? `, ${f.it.cantidad}` : ''), f.c.no ? el('small', {}, f.c.no) : ''), f.c.no ? '' : el('b', {}, coma(f.c.v) + ' €')));
  $('#cTotal').textContent = total;
  $('#cNo').hidden = !no.length; $('#cNo ul').replaceChildren(...no.map(linea)); $('#cSi').hidden = !si.length; $('#cSi ul').replaceChildren(...si.map(linea));
}
suma.onclick = () => tiques.length ? hojaS.showModal() : $('#abreTique').click();
let red = 'abre', pend = 0;
const luz = () => { document.body.dataset.luz = voz ? 'marcha' : red === 'fuera' ? 'aviso' : +$('#estado').dataset.n ? '' : 'hecho'; };
function textoEstado() {
  const n = +$('#estado').dataset.n || 0;
  $('#estado').textContent = (!n ? 'Todo comprado' : n === 1 ? 'Falta 1' : `Faltan ${n}`) + (red === 'fuera' ? (pend ? '. Sin conexión, se enviará luego' : '. Sin conexión') : ''); luz();
}

let tAviso;
function avisa(texto, deshacer, boton = 'Deshacer') {
  const a = $('#aviso'); a.firstElementChild.textContent = texto;
  a.lastElementChild.hidden = !deshacer; a.lastElementChild.textContent = boton; a.lastElementChild.onclick = () => { a.hidden = true; deshacer(); };
  const v = camara.open ? camara : $('#pasillos').open ? $('#pasillos') : null;
  if (v) v.append(a); else if (a.parentElement !== document.body) document.body.append(a);
  a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, 7000);
}
function quitar(id, texto, alDeshacer) {
  const d = s.uno('item', id); if (!d) return;
  s.pon('item', id, d, true);
  avisa(texto || `${d.nombre}, quitado`, () => { s.pon('item', nuevoId(), d); alDeshacer?.(); });
}
// Quién usa este móvil. Se guarda aquí y viaja en cada producto que se añade; si no se pone, todo sigue igual.
const yo = () => memo.get('compra:yo') || '', hojaQ = $('#quien');
const pintaYo = () => { $('#pideYo').hidden = memo.get('compra:yo') !== null; $('#cambiaYo').textContent = yo() ? `Este móvil es de ${yo()}. Cambiar` : 'Poner de quién es este móvil'; };
const pideYo = () => { $('#yo').value = yo(); hojaQ.showModal(); };
$('#pideYo').onclick = pideYo; $('#cambiaYo').onclick = pideYo; pintaYo();
hojaQ.querySelector('form').onsubmit = () => { memo.set('compra:yo', $('#yo').value.replace(/\s+/g, ' ').trim()); pintaYo(); if (yo()) avisa(`Listo. Lo que añadas aquí saldrá como ${yo()}`); };
$('#ahoraNo').onclick = () => { if (memo.get('compra:yo') === null) memo.set('compra:yo', ''); pintaYo(); };
function anadir(texto) {
  const ps = productos(texto); if (!ps.length) return false;
  const ap = aprendido(), hay = new Map(items().map(i => [claveTexto(i.nombre), i])), puestos = [], ya = [];
  let t = Date.now(); const conU = p => p.nombre + (p.u ? ' (urgente)' : '');
  for (const p of ps) {
    p.nombre = p.nombre.slice(0, 80);
    const k = claveTexto(p.nombre), v = hay.get(k);
    if (v) { if ((p.cantidad && p.cantidad !== v.cantidad) || (p.u && !v.u)) { const { id, ...d } = v, n = { ...d, ...p.cantidad && { cantidad: p.cantidad }, ...p.u && { u: 1 } }; hay.set(k, { id, ...n }); s.pon('item', id, n); } ya.push(conU(p)); continue; }
    const id = nuevoId(), d = { ...p, seccion: seccionDe(p.nombre, ap), t: t++, ...yo() ? { q: yo() } : {} };
    hay.set(k, { id, ...d }); s.pon('item', id, d); puestos.push({ id, d });
  }
  const m = [puestos.length && 'Añadido: ' + puestos.map(p => conU(p.d)).join(', '), ya.length && 'Ya estaba: ' + ya.join(', ')].filter(Boolean).join('. ');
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
const altavoz = $('#lee-lista'), hojaVoz = $('#vozHoja');
let leyendo = false;
const marca = si => { leyendo = si; altavoz.classList.toggle('activo', si); altavoz.setAttribute('aria-label', si ? 'Parar de leer' : 'Leer en voz alta lo que falta'); };
const calla = () => { habla.calla(); marca(false); };
altavoz.hidden = !habla.hay;
altavoz.onclick = () => {
  if (leyendo) { calla(); return; }
  const grupos = visibles.map(x => enOrden.filter(i => !i.u && pasilloDe(i.seccion) === x));
  marca(true); habla.di(frases(grupos, urgentes), { fin: () => marca(false), mal: () => avisa('Este móvil no ha podido leer la lista en voz alta') });
  avisa('Leyendo la lista', abreVoz, 'Cambiar voz');
};
const MUESTRA = ['Faltan cuatro cosas.', 'Dos kilos de patatas y tomates.', 'Y por último, leche.'];
function pintaVoces() {
  const l = habla.voces(), n = habla.nombres(l), e = habla.elegida(), a = habla.ajustes();
  hojaVoz.querySelector('.opciones').replaceChildren(...l.map((v, i) => el('button', { type: 'button', ariaPressed: String(v.voiceURI === e.voiceURI), textContent: n[i], onclick: () => { habla.cambia({ id: v.voiceURI }); pintaVoces(); habla.di(MUESTRA); } })));
  $('#sinVoces').hidden = l.length > 0;
  for (const b of hojaVoz.querySelectorAll('.ritmo button')) { b.ariaPressed = String(+b.value === a.ritmo); b.onclick = () => { habla.cambia({ ritmo: +b.value }); pintaVoces(); habla.di(MUESTRA); }; }
}
function abreVoz() {
  calla(); pintaVoces();
  const ios = /iPhone|iPad/.test(navigator.userAgent), droide = /Android/.test(navigator.userAgent);
  $('#ayudaAndroid').hidden = ios; $('#ayudaIphone').hidden = droide;
  hojaVoz.showModal();
}
window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (hojaVoz.open) pintaVoces(); });
$('#vozLista').onclick = () => hojaVoz.close(); hojaVoz.onclose = () => habla.calla();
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
  $('#eQuien').hidden = !d.q; $('#eQuien').textContent = d.q ? `Lo añadió ${d.q}.` : '';
  $('#eNombre').value = d.nombre; $('#eCantidad').value = d.cantidad || '';
  $('#eSeccion').replaceChildren(...orden().map(x => el('option', { value: x, textContent: nombreDe(x) }))); $('#eSeccion').value = pasilloDe(d.seccion);
  const t0 = precio(d.nombre), pr = $('#ePrecio'), cerca = parecidos(d.nombre, tiques).map(x => x.t), resto = tiques.filter(t => !cerca.includes(t)).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  $('#ePrecios').hidden = !tiques.length;
  pr.replaceChildren(el('option', { value: '', textContent: 'Sin precio' }), ...[...cerca, ...resto].map(t => el('option', { value: t.id, textContent: `${t.n}, ${euros(t)}` }))); pr.value = t0?.id || '';
  const antes = () => { const t = tiques.find(t => t.id === pr.value); $('#eAntes').textContent = t ? `Comprado el ${dia(t.f)}.` + (t.fa ? ` Antes, ${euros({ p: t.pa, u: t.u })} el ${dia(t.fa)}.` : '') : ''; };
  const cuesta = () => {
    const t = tiques.find(t => t.id === pr.value), q = $('#eCantidad'), c = t && coste(q.value, t), n = t?.u === 'kg' && q.value.trim().match(/^\d+$/)?.[0];
    $('#eCoste').textContent = c ? c.no || `Unos ${coma(c.v)} €` : ''; $('#eKilos').hidden = !n; $('#eKilos').textContent = `Sí, ${n} kg`; $('#eKilos').onclick = () => { q.value = n + ' kg'; cuesta(); };
  };
  pr.onchange = () => { antes(); cuesta(); }; $('#eCantidad').oninput = cuesta; antes(); cuesta();
  $('#edita form').onsubmit = () => {
    const nombre = $('#eNombre').value.trim() || d.nombre, seccion = $('#eSeccion').value; let cantidad = cifra($('#eCantidad').value);
    if (/^(½|\d+,\d+)$/.test(cantidad) && tiques.find(t => t.id === pr.value)?.u === 'kg') cantidad += ' kg';
    if (pr.value !== (t0?.id || '')) s.pon('ajuste', idPrecio(nombre), { t: pr.value });
    if (seccion !== pasilloDe(d.seccion)) s.pon('seccion', claveTexto(nombre).slice(0, 120) || '_', { seccion });
    const ahora = s.uno('item', id); // lo que el otro móvil haya cambiado mientras tanto, como lo urgente, se respeta
    if (ahora) s.pon('item', id, { ...ahora, nombre, cantidad, seccion });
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
$('#abrePasillos').onclick = abreOrden;
$('#ordenListo').onclick = () => $('#pasillos').close();
$('#pasillos').onclose = () => { if ($('#aviso').parentElement === $('#pasillos')) document.body.append($('#aviso')); };

/* ---------- precios del tique ---------- */
const hojaT = $('#tique'), T0 = 'Elige el PDF que Mercadona manda por correo o una foto del tique de papel. Si es largo, haz varias fotos seguidas y elígelas juntas.';
let lectura = 0;
const vuelveT = texto => { $('#tTexto').textContent = texto; $('#tElige').hidden = false; $('#tForma').hidden = true; };
$('#abreTique').onclick = () => { lectura++; vuelveT(T0); hojaT.showModal(); };
hojaT.onclose = () => { lectura++; };
for (const q of [$('#tArchivo'), $('#tFoto')]) q.onchange = async () => {
  const fs = [...q.files], yo = ++lectura; q.value = ''; if (!fs.length) return;
  const di = t => { if (yo === lectura) $('#tTexto').textContent = t; };
  $('#tElige').hidden = true; di('Abriendo el lector');
  let r;
  try { r = await (await import('./leetique.js')).leeTique(fs, di); } catch (e) { console.warn(e); if (yo === lectura) vuelveT(navigator.onLine ? 'No he podido abrir ese archivo. Prueba con otro.' : 'La primera vez hace falta conexión para bajar el lector. Prueba cuando tengas cobertura.'); return; }
  if (yo !== lectura) return;
  if (!r.productos.length) { vuelveT(r.foto ? 'No leo ningún producto. Haz la foto de frente, con luz y con el tique llenando la pantalla.' : 'En ese PDF no encuentro productos. ¿Es el tique de Mercadona?'); return; }
  revisa(r);
};
function revisa(r) {
  const hoy = new Date().toLocaleDateString('sv'), nombres = tiques.map(t => t.n), cuadra = r.total !== null && Math.abs(r.suma - r.total) < .016, num = q => +q.value.replace(',', '.');
  $('#tFecha').max = hoy; $('#tFecha').value = r.fecha && r.fecha <= hoy ? r.fecha : hoy;
  const filasT = r.productos.map(x => {
    if (r.foto) x.n = yaConocido(x.n, nombres);
    const n = el('input', { value: x.n, maxLength: 60, ariaLabel: 'Nombre en el tique', autocomplete: 'off' }), p = el('input', { value: coma(x.p), inputMode: 'decimal', ariaLabel: 'Precio de ' + x.n, autocomplete: 'off' }), v = tiques.find(t => t.id === idTique(x.n));
    // Si no cuadra, las otras lecturas de ese precio se ofrecen para ponerlas de un toque.
    const de = i => x.u === 'kg' ? i / x.kg : i / x.uds, otras = cuadra ? [] : [...new Set((x.otras || []).filter(o => o !== x.imp && o < x.imp * 4 && o > x.imp / 4).map(o => coma(de(o))))].filter(o => o !== coma(x.p)), mal = x.repasa || (!cuadra && (x.duda || otras.length));
    const nota = [x.u === 'kg' ? 'Precio por kilo' : x.uds > 1 ? `Precio de una. Compraste ${x.uds}` : '', v && v.u === x.u && Math.abs(v.p - x.p) > .004 ? `La última vez, ${coma(v.p)} €` : '', mal ? (otras.length ? 'Mira en el tique si pone esto otro' : 'Repasa este') : ''].filter(Boolean).join('. ');
    p.oninput = () => cuenta();
    return { x, n, p, leido: p.value, li: el('li', { className: mal ? 'duda' : '' }, n, p, el('small', { hidden: !nota }, nota, ...otras.length ? [el('br'), ...otras.map(o => el('button', { type: 'button', className: 'vale', textContent: o + ' €', onclick: () => { p.value = o; cuenta(); } }))] : [])) };
  });
  // La suma se rehace con cada corrección, para saber cuándo queda bien.
  const cuenta = () => {
    const s = filasT.reduce((a, { x, p, leido }) => a + (p.value === leido ? x.imp : (num(p) || 0) * (x.u === 'kg' ? x.kg : x.uds)), 0), falta = r.total === null ? null : Math.round((r.total - s) * 100) / 100, bien = falta !== null && Math.abs(falta) < (Math.abs(s - r.suma) < .001 ? .016 : .025);
    $('#tTexto').textContent = `${r.productos.length === 1 ? '1 línea' : r.productos.length + ' líneas'}. ` + (bien ? `Suman ${coma(r.total)} €, igual que el total.` : `Suman ${coma(s)} €.`) + (r.fecha ? '' : ' No he leído la fecha, compruébala.');
    $('#tNo').hidden = bien; $('#tNo').textContent = falta === null ? `Suman ${coma(s)} € y no leo el total. Compáralo con el del tique.` : `No cuadra. El tique dice ${coma(r.total)} € y ${falta > 0 ? 'faltan' : 'sobran'} ${coma(Math.abs(falta))} €. Hay algún precio mal${filasT.some(f => f.li.className) ? ': mira los marcados' : ' o falta un producto'}.`;
    $('#tGuarda').textContent = bien ? 'Guardar precios' : 'Guardar aunque no cuadre';
  };
  $('#tForma ul').replaceChildren(...filasT.map(f => f.li)); cuenta();
  $('#tElige').hidden = true; $('#tForma').hidden = false; hojaT.scrollTop = 0;
  $('#tForma').onsubmit = () => {
    const f = $('#tFecha').value, antes = new Map(); let k = 0;
    for (const { x, n, p } of filasT) {
      const nombre = n.value.trim().toUpperCase(), id = idTique(nombre), v = +p.value.replace(',', '.'); if (!id || !(v > 0 && v < 10000)) continue;
      const doc = 'tique/' + id, d = s.uno('ajuste', doc); 
      if (d && d.f > f) { // un tique viejo no pisa un precio más nuevo, pero sirve de precio anterior
        if (d.u !== x.u || (d.fa && d.fa >= f)) continue;
        if (!antes.has(doc)) antes.set(doc, d); s.pon('ajuste', doc, { ...d, pa: v, fa: f }); k++; continue;
      }
      if (!antes.has(doc)) antes.set(doc, d);
      const ant = d && d.f < f && d.u === x.u ? { pa: d.p, fa: d.f } : d && d.f === f && d.fa ? { pa: d.pa, fa: d.fa } : {};
      s.pon('ajuste', doc, { n: nombre, p: v, u: x.u, f, ...ant }); k++;
    }
    // El mismo tique leído otra vez, mejor: el nombre nuevo sustituye al que se leyó mal.
    const hoyMismo = [...antes.keys()].map(d => ({ id: d.slice(6), d: s.uno('ajuste', d) })).filter(x => x.d?.f === f);
    for (const t of tiques) {
      if (t.f !== f || antes.has('tique/' + t.id)) continue;
      const m = hoyMismo.filter(x => x.d.u === t.u && Math.abs(x.d.p - t.p) < .001 && parecido(x.d.n, t.n) >= .7).sort((a, b) => parecido(b.d.n, t.n) - parecido(a.d.n, t.n))[0]; if (!m) continue;
      const { id, ...viejo } = t; antes.set('tique/' + id, viejo); s.pon('ajuste', 'tique/' + id, viejo, true);
      for (const e of s.todos('ajuste')) if (e.id.startsWith('precio/') && e.data.t === id) { antes.set(e.id, e.data); s.pon('ajuste', e.id, { t: m.id }); }
    }
    avisa(k ? `Precios guardados: ${k}` : 'No hay precios nuevos que guardar', k ? () => { for (const [doc, d] of antes) s.pon('ajuste', doc, d || {}, !d); } : null);
  };
}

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
