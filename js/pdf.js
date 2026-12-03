// PDF-rapport til eget brug. Genereres i browseren med jsPDF (lib/jspdf.umd.min.js).
import { opsummer, kildeTekst, delTilMotor } from './opsummering.js';
import { formatDato } from './regler.js';
import { delAarTekst } from './vis-dele.js';
import { punktTekst } from './vis-del.js';
import { vurderMaalingFor } from './vis-maalinger.js';
import * as T from './tilstand.js';

// Standardskrifterne i PDF (Helvetica) dækker Latin-1. Erstat tegn udenfor.
export function pdfTekst(s) {
  return String(s ?? '')
    .replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/MΩ/g, 'Mohm').replace(/\s?Ω/g, ' ohm')
    .replace(/Δ/g, 'd').replace(/₀/g, '0').replace(/[“”„]/g, '"').replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/ /g, ' ')
    .replace(/[^\u0000-ÿ]/g, '?');
}

const FARVE = { tekst: [22, 25, 26], graa: [106, 113, 116], linje: [217, 221, 221], accent: [15, 94, 110], fejl: [176, 41, 31], vedikke: [138, 83, 0], flade: [238, 240, 240] };
const M = 18; // margin mm
const B = 210 - 2 * M; // indholdsbredde

export async function lavPdf(app, { gem = true } = {}) {
  const jspdf = window.jspdf;
  if (!jspdf?.jsPDF) throw new Error('PDF-biblioteket er ikke indlæst.');
  const { motor, data } = app;
  const f = T.hent();
  const op = opsummer(motor, f, data.kategorier);
  const kat = new Map(data.kategorier.kategorier.map(k => [k.id, k]));
  const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: pdfTekst(`Forsyn ${f.bolig.adresse || ''}`.trim()), creator: 'Forsyn og opslag i elregler' });
  let y = M;

  const farve = (c) => doc.setTextColor(...c);
  const skrift = (stil = 'normal', str = 10) => { doc.setFont('helvetica', stil); doc.setFontSize(str); };
  const linjeH = (str) => str * 0.3528 * 1.35;
  const sideSkift = (behov) => { if (y + behov > 297 - M - 8) { doc.addPage(); y = M; return true; } return false; };

  /** Skriv tekst med ombrydning. */
  function tekst(s, { x = M, bredde = B, stil = 'normal', str = 10, c = FARVE.tekst, efter = 1 } = {}) {
    skrift(stil, str); farve(c);
    const linjer = doc.splitTextToSize(pdfTekst(s), bredde);
    for (const l of linjer) {
      sideSkift(linjeH(str));
      doc.text(l, x, y + linjeH(str) * 0.75);
      y += linjeH(str);
    }
    y += efter;
  }
  function overskrift(s, str = 13) {
    sideSkift(14);
    y += 3;
    tekst(s, { stil: 'bold', str, efter: 1.5 });
    doc.setDrawColor(...FARVE.linje); doc.setLineWidth(0.3); doc.line(M, y, M + B, y); y += 3;
  }
  function kv(etiket, vaerdi) {
    skrift('normal', 10); farve(FARVE.graa); doc.text(pdfTekst(etiket), M, y + 3.5);
    const linjer = doc.splitTextToSize(pdfTekst(vaerdi), B - 42);
    farve(FARVE.tekst);
    linjer.forEach((l, i) => doc.text(l, M + 42, y + 3.5 + i * linjeH(10)));
    y += Math.max(1, linjer.length) * linjeH(10) + 1.2;
  }

  /** Simpel tabel. kolonner: [{navn, bredde, hoejre}] */
  function tabel(kolonner, raekker, { str = 8.5 } = {}) {
    const pad = 1.6;
    const tegnHoved = () => {
      skrift('bold', str); farve(FARVE.graa);
      let x = M;
      for (const k of kolonner) { doc.text(pdfTekst(k.navn), k.hoejre ? x + k.bredde - pad : x + pad, y + 3.5, { align: k.hoejre ? 'right' : 'left' }); x += k.bredde; }
      y += 5.5; doc.setDrawColor(...FARVE.linje); doc.line(M, y, M + B, y); y += 1;
    };
    sideSkift(12); tegnHoved();
    for (const r of raekker) {
      skrift('normal', str);
      const celler = kolonner.map((k, i) => doc.splitTextToSize(pdfTekst(r[i]?.tekst ?? r[i] ?? ''), k.bredde - 2 * pad));
      const hoejde = Math.max(...celler.map(c => c.length)) * linjeH(str) + 2;
      if (sideSkift(hoejde + 2)) tegnHoved();
      let x = M;
      celler.forEach((c, i) => {
        const k = kolonner[i];
        const cf = r[i]?.farve || FARVE.tekst;
        skrift(r[i]?.fed ? 'bold' : 'normal', str); farve(cf);
        c.forEach((l, j) => doc.text(l, k.hoejre ? x + k.bredde - pad : x + pad, y + 3.2 + j * linjeH(str), { align: k.hoejre ? 'right' : 'left' }));
        x += k.bredde;
      });
      y += hoejde;
      doc.setDrawColor(...FARVE.linje); doc.setLineWidth(0.2); doc.line(M, y, M + B, y); y += 0.8;
    }
    y += 2;
  }

  // ---------- Side 1 ----------
  doc.setFillColor(...FARVE.accent); doc.rect(M, y + 1, 3.2, 3.2, 'F');
  skrift('bold', 11); farve(FARVE.tekst); doc.text('Forsyn og opslag i elregler', M + 5.5, y + 4);
  skrift('normal', 8.5); farve(FARVE.graa); doc.text('Kun til eget brug - ikke en elinstallationsrapport', M + B, y + 4, { align: 'right' });
  y += 12;
  tekst(f.bolig.adresse || 'Uden adresse', { stil: 'bold', str: 18, efter: 1 });
  tekst(`Forsyn ${formatDato(new Date().toISOString().slice(0, 10))}`, { c: FARVE.graa, str: 10, efter: 5 });

  kv('Opførelsesår', String(f.bolig.aar) + (f.bolig.maaned ? ` (måned ${f.bolig.maaned})` : ''));
  kv('Boligtype', { parcelhus: 'Parcelhus', raekkehus: 'Rækkehus', etagebolig: 'Etagebolig', fritidshus: 'Fritidshus' }[f.bolig.type] || f.bolig.type);
  kv('Jordingssystem', f.bolig.jording === 'ukendt' ? 'Ukendt' : f.bolig.jording);

  overskrift('Dele og årstal', 11);
  tabel([{ navn: 'Del', bredde: 46 }, { navn: 'Årstal', bredde: 30 }, { navn: 'Regelsæt', bredde: B - 76 }],
    op.dele.map(d => {
      const sets = new Map(); let overgang = false;
      d.rum.forEach(r => { r.res.regelsaet.forEach(s => sets.set(s.id, s)); overgang ||= r.res.overgang; });
      return [{ tekst: d.del.navn, fed: true }, delAarTekst(d.del, f.bolig) + (d.aarAntaget ? ' - år antaget' : ''),
        [...sets.values()].map(s => s.navn).join(' / ') + (overgang ? ' (overgangsperiode - gamle eller nye regler)' : '')];
    }), { str: 9 });

  overskrift('Nøgletal', 11);
  const kategoriRaekker = data.kategorier.kategorier.filter(k => !k.erStatus).map(k => [k.navn, { tekst: String(op.pr_kategori[k.id] || 0), farve: op.pr_kategori[k.id] ? FARVE.fejl : FARVE.tekst }]);
  tabel([{ navn: 'Fejl pr. kategori', bredde: B - 30 }, { navn: 'Antal', bredde: 30, hoejre: true }],
    [...kategoriRaekker, [{ tekst: 'Fejl i alt', fed: true }, { tekst: String(op.taeller.fejl), fed: true }]], { str: 9.5 });
  tabel([{ navn: 'Status', bredde: B - 30 }, { navn: 'Antal', bredde: 30, hoejre: true }],
    [['OK', String(op.taeller.ok)], ['Ved ikke', String(op.taeller.vedikke)], ['Ikke relevant', String(op.taeller.ir)], ['Ubesvaret', String(op.taeller.ubesvaret)]], { str: 9.5 });

  // ---------- Udbedringsliste ----------
  doc.addPage(); y = M;
  overskrift('Udbedringsliste', 15);
  if (!op.fejl.length) tekst('Ingen fejl registreret.', { c: FARVE.graa });
  let nr = 0;
  for (const d of op.dele) {
    const fejl = op.fejl.filter(x => x.del.id === d.del.id);
    if (!fejl.length) continue;
    sideSkift(20);
    y += 2;
    tekst(`${d.del.navn} · ${delAarTekst(d.del, f.bolig)}${d.aarAntaget ? ' · år antaget' : ''}`, { stil: 'bold', str: 11, c: FARVE.accent, efter: 2 });
    for (const x of fejl) {
      nr++;
      const k = kat.get(x.kategori);
      sideSkift(18);
      const startY = y;
      skrift('bold', 10); farve(FARVE.tekst);
      doc.text(String(nr) + '.', M, y + 3.6);
      const indryk = M + 7;
      const bredde = B - 7;
      tekst(x.tjek.spoergsmaal, { x: indryk, bredde: bredde - 46, stil: 'bold', str: 10, efter: 0.5 });
      skrift('bold', 8.5); farve(k?.alvor >= 3 ? FARVE.fejl : FARVE.tekst);
      doc.text(pdfTekst(k?.navn || x.kategori), M + B, startY + 3.6, { align: 'right' });
      tekst(`${x.rum.navn}${x.aarAntaget ? ' · år antaget' : ''}`, { x: indryk, bredde, str: 9, c: FARVE.graa, efter: 0.5 });
      const krav = x.tjek.versioner.length > 1 ? x.tjek.versioner.map(v => v.krav).join(' ELLER ') : x.tjek.versioner[0].krav;
      tekst('Krav: ' + krav, { x: indryk, bredde, str: 9, efter: 0.5 });
      if (x.svar.note) tekst('Note: ' + x.svar.note, { x: indryk, bredde, str: 9, stil: 'italic', efter: 0.5 });
      const kilder = [punktTekst(x.tjek.punkt), ...new Set(x.tjek.versioner.flatMap(v => v.kilder).map(kk => kildeTekst(data.kilder, kk)))].filter(Boolean).join(' · ');
      tekst('Kilde: ' + kilder, { x: indryk, bredde, str: 8, c: FARVE.graa, efter: 1 });
      // Fotos (små)
      const fotos = (x.svar.fotos || []).map(fid => f.fotos[fid]).filter(Boolean);
      if (fotos.length) {
        const fb = 34; let fx = indryk; let rhoejde = 0;
        for (const src of fotos) {
          let w = fb, hgt = fb * 0.75;
          try { const p = doc.getImageProperties(src); hgt = Math.min(fb * 1.2, fb * p.height / p.width); w = hgt * p.width / p.height; } catch { /* brug standard */ }
          if (fx + w > M + B) { fx = indryk; y += rhoejde + 2; rhoejde = 0; }
          if (sideSkift(hgt + 2)) fx = indryk;
          try { doc.addImage(src, 'JPEG', fx, y, w, hgt, undefined, 'FAST'); } catch (e) { console.warn(e); }
          fx += w + 3; rhoejde = Math.max(rhoejde, hgt);
        }
        y += rhoejde + 2;
      }
      doc.setDrawColor(...FARVE.linje); doc.setLineWidth(0.2); doc.line(indryk, y, M + B, y); y += 3;
    }
  }

  // ---------- Målinger ----------
  const maal = f.maalinger.filter(m => String(m.vaerdi ?? '').trim() !== '');
  if (maal.length) {
    sideSkift(30);
    overskrift('Målinger', 13);
    const raekker = maal.map(m => {
      const def = data.maalinger.find(x => x.id === m.type);
      const v = vurderMaalingFor(app, f, m);
      const del = f.dele.find(d => d.id === m.delId);
      const vurd = v.status === 'ok' ? { tekst: 'OK', farve: FARVE.tekst } : v.status === 'ikke-ok' ? { tekst: 'Ikke OK', farve: FARVE.fejl, fed: true }
        : v.status === 'ingen-graense' ? { tekst: 'Ingen grænse fundet', farve: FARVE.graa } : v.status === 'mangler-parameter' ? { tekst: 'Mangler parameter', farve: FARVE.vedikke } : { tekst: 'Ugyldig', farve: FARVE.graa };
      const graense = v.vurderinger.map(z => z.graense.beskrivelse.split(' (')[0] + (z.graenseVaerdi !== undefined && !['min', 'max'].includes(z.graense.graense.type) ? ` [${z.tekst}]` : '')).join(' / ');
      const kilde = v.vurderinger.flatMap(z => z.graense.kilder).map(kk => kildeTekst(data.kilder, kk)).join(' · ');
      return [del?.navn || '', m.sted || '', def?.navn || m.type, `${String(m.vaerdi).replace('.', ',')} ${def?.enhed || ''}`, graense, vurd, kilde];
    });
    tabel([{ navn: 'Del', bredde: 22 }, { navn: 'Sted', bredde: 20 }, { navn: 'Måling', bredde: 28 }, { navn: 'Værdi', bredde: 18 },
      { navn: 'Grænse', bredde: 34 }, { navn: 'Vurdering', bredde: 18 }, { navn: 'Kilde', bredde: B - 140 }], raekker, { str: 7.5 });
  }

  // ---------- Ved ikke ----------
  if (op.vedikke.length) {
    sideSkift(30);
    overskrift('Ved ikke – slå op', 13);
    for (const x of op.vedikke) {
      sideSkift(12);
      tekst(`${x.tjek.spoergsmaal}`, { stil: 'bold', str: 9.5, efter: 0.3 });
      tekst(`${x.del.navn} · ${x.rum.navn}${x.svar.note ? ' · Note: ' + x.svar.note : ''}`, { str: 8.5, c: FARVE.graa, efter: 0.3 });
      tekst('Kilde: ' + [punktTekst(x.tjek.punkt), ...new Set(x.tjek.versioner.flatMap(v => v.kilder).map(kk => kildeTekst(data.kilder, kk)))].filter(Boolean).join(' · '),
        { str: 8, c: FARVE.graa, efter: 2.5 });
    }
  }

  // ---------- Sidefod ----------
  const antal = doc.getNumberOfPages();
  for (let i = 1; i <= antal; i++) {
    doc.setPage(i);
    skrift('normal', 7.5); farve(FARVE.graa);
    doc.setDrawColor(...FARVE.linje); doc.setLineWidth(0.2); doc.line(M, 297 - M + 2, M + B, 297 - M + 2);
    doc.text(pdfTekst(`Forsyn af ${f.bolig.adresse || 'Uden adresse'} · ${formatDato(new Date().toISOString().slice(0, 10))}`), M, 297 - M + 6);
    doc.text(`Side ${i} af ${antal}`, M + B, 297 - M + 6, { align: 'right' });
  }

  const blob = doc.output('blob');
  if (gem) T.hentFil(blob, T.filnavn('pdf'));
  return blob;
}
