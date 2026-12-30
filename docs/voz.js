// Lectura en voz alta con la mejor voz de cada móvil. La voz elegida se guarda solo en ese móvil.
const voz = window.speechSynthesis, K = 'compra:voz';
const guarda = v => { try { localStorage.setItem(K, JSON.stringify(v)); } catch { /* */ } };
export const ajustes = () => { try { return { id: '', ritmo: 1, ...JSON.parse(localStorage.getItem(K)) }; } catch { return { id: '', ritmo: 1 }; } };
export const cambia = x => guarda({ ...ajustes(), ...x });
export const hay = !!voz;
const zona = v => v.lang.replace('_', '-');
const puntos = v => (/^es-ES/i.test(zona(v)) ? 100 : 0) + (/natural|neural|premium|online/i.test(v.name) ? 30 : /enhanced|mejorad|siri/i.test(v.name) ? 20 : 0) + (/^google/i.test(v.name) ? 10 : 0) - (/eloquence|eddy|flo|grandma|grandpa|abuel|reed|rocko|sandy|shelley|compact/i.test(v.name) ? 40 : 0);
export function voces() { // sin repetidas, la mejor primero
  const l = (voz?.getVoices() || []).filter(v => /^es([-_]|$)/i.test(v.lang)).sort((a, b) => puntos(b) - puntos(a));
  return l.filter((v, i) => l.findIndex(w => w.voiceURI === v.voiceURI || (w.name === v.name && w.lang === v.lang)) === i);
}
const REGION = (() => { try { return new Intl.DisplayNames('es', { type: 'region' }); } catch { return null; } })();
export function nombres(l) {
  const base = l.map(v => { const r = zona(v).split('-')[1], pais = r && (/^\d+$/.test(r) ? 'Latinoamérica' : REGION?.of(r.toUpperCase()) || r), n = v.name.replace(/^(Google|Microsoft)\s+/i, '').replace(/\s*[-(].*$/, '').trim(); return /^(español|spanish|es)\b/i.test(n) || !n ? 'Español de ' + (pais || 'este móvil') : `${n}, ${pais || 'español'}`; });
  return base.map((b, i) => base.indexOf(b) === base.lastIndexOf(b) ? b : `${b} (${base.slice(0, i + 1).filter(x => x === b).length})`);
}
export const elegida = () => { const l = voces(), a = ajustes(); return l.find(v => v.voiceURI === a.id) || l[0]; };
let vivas = null; // se guardan para que el navegador no pierda el aviso de fin
export const calla = () => { vivas = null; voz?.cancel(); };
export function di(frases, { fin = () => {}, mal = () => {} } = {}) {
  voz.cancel(); const v = elegida(), us = frases.map(f => Object.assign(new SpeechSynthesisUtterance(f), { lang: v ? zona(v) : 'es-ES', rate: ajustes().ritmo }, v && { voice: v }));
  vivas = us; us.at(-1).onend = () => { if (vivas === us) { vivas = null; fin(); } };
  for (const u of us) { u.onerror = e => { if (vivas !== us) return; vivas = null; voz.cancel(); fin(); if (!['interrupted', 'canceled'].includes(e.error)) mal(); }; voz.speak(u); }
}
