// Små DOM-hjælpere. Ingen framework.

/**
 * Opret et element. h('div.kort#x', {onclick}, [børn...])
 * Attributter med on* bliver event listeners; 'class' og 'style' håndteres; null/false springes over.
 */
export function h(tag, attrs, ...born) {
  if (attrs && (typeof attrs !== 'object' || Array.isArray(attrs) || attrs instanceof Node)) { born.unshift(attrs); attrs = null; }
  const [, navn = 'div', rest = ''] = /^([a-z0-9-]*)(.*)$/i.exec(tag);
  const el = document.createElement(navn || 'div');
  for (const del of rest.match(/[.#][^.#]+/g) || []) {
    if (del[0] === '.') el.classList.add(del.slice(1)); else el.id = del.slice(1);
  }
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  tilfoejTil(el, born);
  return el;
}

export function tilfoejTil(el, ...born) {
  for (const b of born.flat(Infinity)) {
    if (b === null || b === undefined || b === false) continue;
    el.append(b instanceof Node ? b : document.createTextNode(String(b)));
  }
}

export function tom(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

// Enkle ikoner (inline SVG, ingen emojis). Bruger currentColor.
const STIER = {
  ok: 'M5 12.5l4.2 4.2L19 7',
  fejl: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  vedikke: 'M8.8 8.6a3.3 3.3 0 1 1 4.6 3c-1 .5-1.4 1.1-1.4 2.2v.5M12 17.8v.4',
  ir: 'M6.5 12h11',
  plus: 'M12 5.5v13M5.5 12h13',
  pil: 'M9 5.5l6.5 6.5L9 18.5',
  tilbage: 'M15 5.5L8.5 12 15 18.5',
  kamera: 'M4 8.5h3l1.6-2.2h6.8L17 8.5h3v10H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  slet: 'M6 7h12M9.5 7V5h5v2M8 7l.8 12h6.4L16 7',
  soeg: 'M10.5 16a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM14.5 14.5L19 19',
  info: 'M12 11v6M12 7.5v.2',
  luk: 'M7 7l10 10M17 7L7 17',
};
export function ikon(navn, str = 20) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', str); s.setAttribute('height', str);
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'ikon');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', STIER[navn] || '');
  p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p);
  return s;
}

let toastTimer;
/** Diskret besked nederst på skærmen. */
export function toast(tekst, type = 'info') {
  let el = document.getElementById('toast');
  if (!el) { el = h('div#toast', { role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = tekst;
  el.className = 'synlig ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, type === 'advarsel' ? 6000 : 2800);
}

/** Bekræftelsesdialog med <dialog> (fallback til confirm). */
export function bekraeft(tekst, { ja = 'OK', nej = 'Annullér', farlig = false } = {}) {
  return new Promise((resolve) => {
    if (typeof HTMLDialogElement === 'undefined') { resolve(window.confirm(tekst)); return; }
    const dlg = h('dialog.dialog',
      h('p', tekst),
      h('div.dialog-knapper',
        h('button.knap.sekundaer', { type: 'button', onclick: () => { dlg.close(); resolve(false); } }, nej),
        h('button.knap' + (farlig ? '.farlig' : '.primaer'), { type: 'button', onclick: () => { dlg.close(); resolve(true); } }, ja)));
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('cancel', () => resolve(false));
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function id() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export function esc(s) { return String(s ?? ''); }
