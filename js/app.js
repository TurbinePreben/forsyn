// Forsyn og opslag i elregler – opstart, routing og fælles skal (header, navigation, telefon/fuld visning).
import { indlaesData, hentFetch } from './data.js';
import { opretMotor } from './regler.js';
import * as T from './tilstand.js';
import { h, tom, toast } from './dom.js';
import { visStart } from './vis-start.js';
import { visBolig } from './vis-bolig.js';
import { visDele } from './vis-dele.js';
import { visDel } from './vis-del.js';
import { visMaalinger } from './vis-maalinger.js';
import { visOversigt } from './vis-oversigt.js';
import { visOpslag } from './vis-opslag.js';
import { lavPdf } from './pdf.js';

const VISNING_NOEGLE = 'forsyn.visning';
const indhold = document.getElementById('indhold');

const app = {
  data: null,
  motor: null,
  T,
  gaa(hash) { if (location.hash === hash) render(); else location.hash = hash; },
  render: () => render(),
  opdaterHeader: () => opdaterHeader(),
};

// ---------- Telefon / fuld visning ----------

function gemtVisning() { try { return localStorage.getItem(VISNING_NOEGLE); } catch { return null; } }
function aktuelVisning() {
  const g = gemtVisning();
  if (g === 'telefon' || g === 'fuld') return g;
  return window.matchMedia('(max-width: 719px)').matches ? 'telefon' : 'fuld';
}
function anvendVisning() {
  const v = aktuelVisning();
  document.body.classList.toggle('layout-telefon', v === 'telefon');
  document.body.classList.toggle('layout-fuld', v === 'fuld');
  const knap = document.getElementById('knap-visning');
  knap.textContent = v === 'telefon' ? 'Fuld visning' : 'Telefon';
  knap.setAttribute('aria-pressed', String(v === 'fuld'));
  knap.title = v === 'telefon' ? 'Skift til fuld visning (to kolonner)' : 'Skift til telefonvisning (én kolonne)';
}
document.getElementById('knap-visning').addEventListener('click', () => {
  const ny = aktuelVisning() === 'telefon' ? 'fuld' : 'telefon';
  try { localStorage.setItem(VISNING_NOEGLE, ny); } catch { /* ignorer */ }
  anvendVisning();
  render();
});
window.matchMedia('(max-width: 719px)').addEventListener('change', () => { if (!gemtVisning()) { anvendVisning(); render(); } });
anvendVisning();

document.getElementById('knap-gem').addEventListener('click', () => {
  T.gemSomFil();
  toast('Forsynet er gemt som fil (kan åbnes igen fra Start).');
});

/** Hent rapporten som PDF. Bruges fra header, start og oversigt. */
export async function hentPdf(knap) {
  if (knap) knap.disabled = true;
  try { await lavPdf(app); toast('PDF-rapporten er hentet.'); }
  catch (e) { console.error(e); toast('PDF kunne ikke laves: ' + e.message, 'advarsel'); }
  finally { if (knap) knap.disabled = false; }
}
app.hentPdf = hentPdf;
document.getElementById('knap-pdf').addEventListener('click', (e) => hentPdf(e.currentTarget));

// ---------- Header og navigation ----------

const NAV = [
  { hash: '#/bolig', navn: 'Bolig' },
  { hash: '#/dele', navn: 'Dele' },
  { hash: '#/maalinger', navn: 'Målinger' },
  { hash: '#/oversigt', navn: 'Oversigt' },
];

function aktivSektion() {
  const h0 = location.hash.split('?')[0];
  if (h0.startsWith('#/del/')) return '#/dele';
  return h0 || '#/start';
}

function opdaterHeader() {
  const f = T.hent();
  const titel = document.getElementById('top-titel');
  const topNav = document.getElementById('top-nav');
  const bundNav = document.getElementById('bund-nav');
  const gem = document.getElementById('knap-gem');
  const sekt = aktivSektion();
  const iForsyn = !!f && sekt !== '#/start' && sekt !== '#/opslag';
  titel.textContent = f && iForsyn ? [f.bolig.adresse || 'Uden adresse', f.bolig.aar].filter(Boolean).join(' · ') : '';
  gem.hidden = !f || !iForsyn;
  document.getElementById('knap-pdf').hidden = !f || !iForsyn || !f.bolig.aar;
  tom(topNav); tom(bundNav);
  const punkter = iForsyn ? [...NAV, { hash: '#/opslag', navn: 'Opslag' }] : [{ hash: '#/start', navn: 'Start' }, { hash: '#/opslag', navn: 'Opslag' }];
  for (const p of punkter) {
    topNav.append(h('a', { href: p.hash, 'aria-current': sekt === p.hash ? 'page' : null }, p.navn));
  }
  for (const p of iForsyn ? NAV : []) {
    bundNav.append(h('a', { href: p.hash, 'aria-current': sekt === p.hash ? 'page' : null }, h('span.streg'), p.navn));
  }
  topNav.classList.toggle('aktiv', true);
  bundNav.classList.toggle('aktiv', iForsyn);
}

// ---------- Router ----------

function parseHash() {
  const [sti, qs] = (location.hash || '#/start').slice(1).split('?');
  const dele = sti.split('/').filter(Boolean);
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  return { dele, q };
}

let sidsteRute = '';
function render() {
  if (!app.data) return;
  const { dele, q } = parseHash();
  const rute = dele[0] || 'start';
  const f = T.hent();
  const kraeverForsyn = ['bolig', 'dele', 'del', 'maalinger', 'oversigt'];
  if (kraeverForsyn.includes(rute) && !f) { location.replace('#/start'); return; }
  if (['dele', 'del', 'maalinger', 'oversigt'].includes(rute) && !f.bolig.aar) {
    toast('Angiv først boligens opførelsesår.');
    location.replace('#/bolig'); return;
  }
  const nyRute = location.hash.split('?')[0];
  tom(indhold);
  try {
    switch (rute) {
      case 'start': visStart(indhold, app); break;
      case 'bolig': visBolig(indhold, app); break;
      case 'dele': visDele(indhold, app); break;
      case 'del': visDel(indhold, app, dele[1], dele[2], q); break;
      case 'maalinger': visMaalinger(indhold, app); break;
      case 'oversigt': visOversigt(indhold, app); break;
      case 'opslag': visOpslag(indhold, app, q); break;
      default: location.replace('#/start'); return;
    }
  } catch (e) {
    console.error(e);
    indhold.append(h('div.info-boks.advarsel', 'Der skete en fejl: ' + e.message));
  }
  opdaterHeader();
  if (nyRute !== sidsteRute && !q.tp) { window.scrollTo(0, 0); }
  sidsteRute = nyRute;
}

window.addEventListener('hashchange', render);

// ---------- Opstart ----------

async function start() {
  try {
    app.data = await indlaesData(hentFetch());
    app.motor = opretMotor(app.data);
  } catch (e) {
    console.error(e);
    tom(indhold).append(h('div.info-boks.advarsel',
      h('p', h('strong', 'Reglerne kunne ikke indlæses.')),
      h('p', 'Åbn siden via en webserver (fx GitHub Pages eller "node scripts/serve.mjs"), ikke direkte som fil.'),
      h('p.lille-tekst', String(e.message))));
    return;
  }
  if (T.harKladde()) T.indlaesKladde();
  render();
}
start();

// Service worker (offline). Slået fra på localhost under udvikling, medmindre ?sw=1.
const udvikling = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw=1');
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !udvikling) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker:', e));
  });
}
