// Reordenar bloques con el dedo. Solo se arrastra desde el asa (.asa), así el resto de la pantalla se desplaza normal.
export function asa(nombre) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'asa'; b.setAttribute('aria-label', `Mover ${nombre}. Arrastra, o usa las flechas arriba y abajo`);
  b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>';
  return b;
}
export function arrastrable(caja, rueda, { empieza, acaba }) {
  let m = null;
  const coloca = () => {
    const y = m.y + rueda.scrollTop, { l, de } = m, yo = l[de];
    const d = Math.max(l[0].top - yo.top, Math.min(y - yo.centro, l.at(-1).top + l.at(-1).alto - yo.top - yo.alto));
    const c = yo.centro + d;
    m.a = l.filter((o, i) => i !== de && (i < de ? o.centro < c - yo.alto * .1 : o.centro < c + yo.alto * .1)).length;
    l.forEach((o, i) => { o.e.style.transform = i === de ? `translateY(${d}px)` : i > de && i <= m.a ? `translateY(${-m.paso}px)` : i < de && i >= m.a ? `translateY(${m.paso}px)` : ''; });
  };
  const gira = () => {
    if (!m) return;
    const r = rueda.getBoundingClientRect(), arriba = r.top + 110 - m.y, abajo = m.y - (r.bottom - 150), v = arriba > 0 ? -arriba : abajo > 0 ? abajo : 0;
    if (v) { const antes = rueda.scrollTop; rueda.scrollTop = Math.max(0, Math.min(m.tope, antes + Math.max(-14, Math.min(14, v / 6)))); if (rueda.scrollTop !== antes) coloca(); }
    m.raf = requestAnimationFrame(gira);
  };
  const fin = vale => {
    if (!m) return;
    const { de, a, l, raf } = m; m = null; cancelAnimationFrame(raf);
    for (const o of l) { o.e.style.transform = ''; o.e.classList.remove('cogido'); }
    caja.classList.remove('arrastra'); acaba(de, vale ? a : de);
  };
  caja.addEventListener('pointerdown', e => {
    const b = e.target.closest('.asa'); if (!b || m || e.button) return;
    e.preventDefault(); b.setPointerCapture(e.pointerId);
    const hijos = [...caja.children], de = hijos.findIndex(h => h.contains(b));
    empieza?.();
    // Al plegarse los bloques todo sube: se deja el cogido debajo del dedo.
    const q = hijos[de].getBoundingClientRect(); rueda.scrollTop += q.top + q.height / 2 - e.clientY;
    const l = hijos.map(h => { const r = h.getBoundingClientRect(), top = r.top + rueda.scrollTop; return { e: h, top, alto: r.height, centro: top + r.height / 2 }; });
    const paso = l.length > 1 ? l[de].alto + (l[1].top - l[0].top - l[0].alto) : 0;
    m = { id: e.pointerId, y: e.clientY, de, a: de, l, paso, tope: rueda.scrollHeight - rueda.clientHeight };
    hijos[de].classList.add('cogido'); caja.classList.add('arrastra'); navigator.vibrate?.(15);
    coloca(); m.raf = requestAnimationFrame(gira);
  });
  caja.addEventListener('pointermove', e => { if (m && e.pointerId === m.id) { m.y = e.clientY; coloca(); } });
  caja.addEventListener('pointerup', e => { if (e.pointerId === m?.id) fin(true); });
  caja.addEventListener('pointercancel', e => { if (e.pointerId === m?.id) fin(false); });
  caja.addEventListener('lostpointercapture', e => { if (e.pointerId === m?.id) fin(false); });
  caja.addEventListener('contextmenu', e => { if (e.target.closest('.asa')) e.preventDefault(); });
  caja.addEventListener('keydown', e => {
    const b = e.target.closest('.asa'), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!b || !d || m) return;
    e.preventDefault();
    const de = [...caja.children].findIndex(h => h.contains(b)), a = de + d; if (a < 0 || a >= caja.children.length) return;
    acaba(de, a); caja.children[a]?.querySelector('.asa')?.focus();
  });
}
