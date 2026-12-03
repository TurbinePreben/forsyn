// Tilstand for det aktuelle forsyn + autosave i localStorage + gem/åbn som fil.
import { id, toast } from './dom.js';

const NOEGLE = 'forsyn.kladde';
const FOTO_PREFIX = 'forsyn.foto.';
export const FORMAT_VERSION = 1;

/** @type {any} */
let forsyn = null;
const lyttere = new Set();
let gemTimer = null;
let advaretFuld = false;

export function hent() { return forsyn; }
/** Sæt forsynet direkte (bruges af scripts/tests, gemmer ikke). */
export function saet(f) { forsyn = normaliser(f); }
export function lyt(fn) { lyttere.add(fn); return () => lyttere.delete(fn); }

function udsend() { lyttere.forEach(fn => { try { fn(forsyn); } catch (e) { console.error(e); } }); }

/** Kald efter enhver ændring. Gemmer forsinket. */
export function aendret({ straks = false } = {}) {
  if (!forsyn) return;
  forsyn.opdateret = new Date().toISOString();
  clearTimeout(gemTimer);
  if (straks) gemKladde(); else gemTimer = setTimeout(gemKladde, 350);
  udsend();
}

export function nytForsyn(deltyper) {
  const hovedhus = deltyper.deltyper.find(d => d.id === 'hovedhus');
  forsyn = {
    app: 'forsyn', version: FORMAT_VERSION, id: id(),
    oprettet: new Date().toISOString(), opdateret: new Date().toISOString(),
    bolig: { adresse: '', type: 'parcelhus', aar: null, maaned: null, jording: 'ukendt' },
    dele: [{
      id: 'hovedhus', type: 'hovedhus', navn: 'Hovedhus', aar: null, maaned: null, foelgerBolig: true,
      projektFoer: false, rum: lavRum(hovedhus.standardRum, deltyper),
    }],
    svar: {}, fotos: {}, maalinger: [],
  };
  aendret({ straks: true });
  return forsyn;
}

export function lavRum(typer, deltyper) {
  const navne = new Map(deltyper.rumtyper.map(r => [r.id, r.navn]));
  return typer.map(t => ({ id: id(), type: t, navn: navne.get(t) || t }));
}

// ---------- Svar ----------

export function svar(delId, rumId, tjekpunkt) {
  return forsyn?.svar?.[delId]?.[rumId]?.[tjekpunkt] || null;
}
export function saetSvar(delId, rumId, tjekpunkt, data) {
  forsyn.svar[delId] ??= {};
  forsyn.svar[delId][rumId] ??= {};
  const gammel = forsyn.svar[delId][rumId][tjekpunkt] || {};
  const ny = { ...gammel, ...data };
  if (!ny.status && !ny.note && !(ny.fotos && ny.fotos.length)) delete forsyn.svar[delId][rumId][tjekpunkt];
  else forsyn.svar[delId][rumId][tjekpunkt] = ny;
  aendret();
}

// ---------- Fotos ----------

/** Komprimér billede til max 1600 px og JPEG 0,7. Returnerer data-URL. */
export async function komprimerBillede(fil, maks = 1600, kvalitet = 0.7) {
  const url = URL.createObjectURL(fil);
  try {
    const img = await new Promise((ok, fejl) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fejl; i.src = url; });
    const skala = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * skala), hgt = Math.round(img.naturalHeight * skala);
    const c = document.createElement('canvas');
    c.width = w; c.height = hgt;
    c.getContext('2d').drawImage(img, 0, 0, w, hgt);
    return c.toDataURL('image/jpeg', kvalitet);
  } finally { URL.revokeObjectURL(url); }
}

export function tilfoejFoto(dataUrl) {
  const fid = id();
  forsyn.fotos[fid] = dataUrl;
  try { localStorage.setItem(FOTO_PREFIX + fid, dataUrl); }
  catch (e) { lagerFuldt(e); }
  return fid;
}
export function sletFoto(fid) {
  delete forsyn.fotos[fid];
  try { localStorage.removeItem(FOTO_PREFIX + fid); } catch { /* ignorer */ }
}

// ---------- localStorage ----------

function lagerFuldt(e) {
  console.warn('localStorage:', e);
  if (!advaretFuld) {
    toast('Browserens lager er fuldt. Gem forsynet som fil, så intet går tabt.', 'advarsel');
    advaretFuld = true;
  }
}

function gemKladde() {
  if (!forsyn) return;
  try {
    const { fotos, ...uden } = forsyn;
    uden.fotoIds = Object.keys(fotos || {});
    localStorage.setItem(NOEGLE, JSON.stringify(uden));
    advaretFuld = false;
  } catch (e) { lagerFuldt(e); }
}

export function harKladde() {
  try { return !!localStorage.getItem(NOEGLE); } catch { return false; }
}

export function kladdeInfo() {
  try {
    const raa = localStorage.getItem(NOEGLE);
    if (!raa) return null;
    const k = JSON.parse(raa);
    return { adresse: k.bolig?.adresse, aar: k.bolig?.aar, opdateret: k.opdateret };
  } catch { return null; }
}

export function indlaesKladde() {
  try {
    const raa = localStorage.getItem(NOEGLE);
    if (!raa) return null;
    const k = JSON.parse(raa);
    if (k.app !== 'forsyn') return null;
    k.fotos = {};
    for (const fid of k.fotoIds || []) {
      const d = localStorage.getItem(FOTO_PREFIX + fid);
      if (d) k.fotos[fid] = d;
    }
    delete k.fotoIds;
    forsyn = normaliser(k);
    udsend();
    return forsyn;
  } catch (e) {
    console.error(e);
    toast('Kladden kunne ikke læses.', 'advarsel');
    return null;
  }
}

export function sletKladde() {
  try {
    const fjern = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k === NOEGLE || k.startsWith(FOTO_PREFIX)) fjern.push(k);
    }
    fjern.forEach(k => localStorage.removeItem(k));
  } catch (e) { console.warn(e); }
  forsyn = null;
  udsend();
}

function normaliser(k) {
  k.svar ??= {}; k.fotos ??= {}; k.maalinger ??= []; k.dele ??= [];
  k.bolig ??= { adresse: '', type: 'parcelhus', aar: null, jording: 'ukendt' };
  return k;
}

// ---------- Fil ----------

export function filnavn(ext) {
  const a = (forsyn?.bolig?.adresse || '').trim().replace(/[\\/:*?"<>|]+/g, '').slice(0, 60);
  const dato = new Date().toISOString().slice(0, 10);
  return `Forsyn ${a || dato}.${ext}`;
}

export function hentFil(blob, navn) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = navn; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function gemSomFil() {
  if (!forsyn) return;
  const data = JSON.stringify({ ...forsyn, gemt: new Date().toISOString() });
  hentFil(new Blob([data], { type: 'application/json' }), filnavn('json'));
}

/** Læs en forsyn-fil. Erstatter den aktuelle kladde. */
export async function aabnFil(fil) {
  const tekst = await fil.text();
  let k;
  try { k = JSON.parse(tekst); } catch { throw new Error('Filen er ikke gyldig JSON.'); }
  if (k.app !== 'forsyn' || !k.bolig || !Array.isArray(k.dele)) throw new Error('Filen er ikke et forsyn.');
  if (k.version > FORMAT_VERSION) throw new Error('Filen er lavet med en nyere version af Forsyn og opslag i elregler.');
  sletKladde();
  forsyn = normaliser(k);
  delete forsyn.gemt;
  for (const [fid, d] of Object.entries(forsyn.fotos)) {
    try { localStorage.setItem(FOTO_PREFIX + fid, d); } catch (e) { lagerFuldt(e); break; }
  }
  aendret({ straks: true });
  return forsyn;
}
