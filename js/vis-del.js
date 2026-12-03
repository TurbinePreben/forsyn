import { tilfoejTil, h, tom, ikon, bekraeft, toast, id } from './dom.js';
import { formatDato } from './regler.js';
import { delTilMotor, boligTilMotor, kildeTekst, periodeTekst, opsummer } from './opsummering.js';
import { delAarTekst, fremdrift } from './vis-dele.js';

export const STATUS = [
  { id: 'ok', navn: 'OK', kort: 'OK', ikon: 'ok' },
  { id: 'fejl', navn: 'Fejl', kort: 'Fejl', ikon: 'fejl' },
  { id: 'vedikke', navn: 'Ved ikke', kort: 'Ved ikke', ikon: 'vedikke' },
  { id: 'ir', navn: 'Ikke relevant', kort: 'IR', ikon: 'ir' },
];

export function punktTekst(punkt) {
  if (!punkt) return '';
  return /^\d+[a-z]?$/.test(punkt) ? `HB punkt (${punkt})` : punkt;
}

export function betingelseTekst(b) {
  if (!b) return '';
  const dele = [];
  if (b.boligOpfoertFoer) dele.push(`bolig opført før ${formatDato(b.boligOpfoertFoer)}`);
  if (b.boligOpfoertFra) dele.push(`bolig opført fra ${formatDato(b.boligOpfoertFra)}`);
  if (b.boligtyper) dele.push('kun ' + b.boligtyper.join(', '));
  if (b.ikkeBoligtyper) dele.push('ikke ' + b.ikkeBoligtyper.map(x => x === 'fritidshus' ? 'sommerhuse' : x).join(', '));
  return dele.join(', ');
}

function versionLabel(v, app) {
  const p = periodeTekst(v, formatDato);
  const b = betingelseTekst(v.betingelser);
  return [p, b].filter(Boolean).join(' · ');
}

function kilderEl(app, kilder) {
  return h('div.kilde', kilder.map(k => kildeTekst(app.data.kilder, k)).join(' · '));
}

/** Tegn et tjekpunkt-kort. */
function tjekKort(app, del, rum, t, onSvar) {
  const { T, data } = app;
  const f = T.hent();
  const kort = h('article.kort.tjek', { id: 'tp-' + t.tjekpunkt });

  function tegn() {
    tom(kort);
    const s = T.svar(del.id, rum.id, t.tjekpunkt) || {};
    kort.className = 'kort tjek' + (s.status ? ' status-' + s.status : '');

    const statusFelt = h('div.status-felt', { role: 'group', 'aria-label': 'Status' },
      STATUS.map(st => h('button', {
        type: 'button', 'data-s': st.id, 'aria-pressed': String(s.status === st.id),
        title: st.navn,
        onclick: () => {
          const ny = s.status === st.id ? null : st.id;
          const ekstra = {};
          if (ny === 'fejl' && !s.kategori) ekstra.kategori = t.standardKategori || data.kategorier.standardKategori;
          T.saetSvar(del.id, rum.id, t.tjekpunkt, { status: ny, ...ekstra });
          tegn(); onSvar();
        },
      }, ikon(st.ikon, 18), h('span.tekst-lang', st.navn), h('span.tekst-kort', st.kort))));

    const versioner = t.versioner;
    const tjekTekster = [...new Set(versioner.map(v => v.tjek))];
    const noter = [...new Set(versioner.map(v => v.noter).filter(Boolean))];

    tilfoejTil(kort, 
      h('div.hoved', h('h3', t.spoergsmaal), h('span.punkt', punktTekst(t.punkt))),
      t.tilbagevirkende ? h('div', { style: { marginTop: '6px' } }, h('span.maerke.accent', 'Gælder uanset installationens alder')) : null,
      versioner.length === 1
        ? h('div', h('p.krav', versioner[0].krav), kilderEl(app, versioner[0].kilder), h('div.kilde', versionLabel(versioner[0], app)))
        : h('div',
          h('p.alt-note', t.aarsag === 'overgang'
            ? 'Overgangsperiode – gamle eller nye regler. OK hvis ét af kravene er opfyldt.'
            : 'Skifteår – kravet ændrede sig i løbet af året. OK hvis ét af kravene er opfyldt (angiv måned for præcis vurdering).'),
          versioner.map(v => h('div.krav-version', h('span.periode', versionLabel(v, app)), v.krav, kilderEl(app, v.kilder)))),
      h('details', h('summary', 'Sådan tjekker du'), h('div.detalje', tjekTekster.map(x => h('p', { style: { margin: '0 0 4px' } }, x)))),
      noter.length ? h('details', h('summary', 'Vis mere'), h('div.detalje', noter.map(n => h('p', n)))) : null,
      statusFelt,
    );

    if (s.status === 'fejl' || s.status === 'vedikke') {
      const detaljer = h('div.fejl-detaljer');
      if (s.status === 'fejl') {
        const kat = s.kategori || t.standardKategori || data.kategorier.standardKategori;
        tilfoejTil(detaljer, h('div.felt', { style: { marginBottom: 0 } },
          h('span.etiket', 'Kategori'),
          h('div.segment.ombryd.kategori', { role: 'group', 'aria-label': 'Kategori' },
            data.kategorier.kategorier.filter(k => !k.erStatus).map(k => h('button', {
              type: 'button', 'aria-pressed': String(k.id === kat), title: k.forklaring,
              onclick: () => { T.saetSvar(del.id, rum.id, t.tjekpunkt, { kategori: k.id }); tegn(); onSvar(); },
            }, k.navn))),
          h('span.hjaelp', t.standardKategori ? 'Foreslået ud fra kilden – kan ændres.' : 'Grundkategori er "Ulovlige elinstallationer". Vælg stød/brand ved alvorlig fare (HB 6.5).')));
      }
      tilfoejTil(detaljer, h('div.felt', { style: { marginBottom: 0 } },
        h('label', { for: 'note-' + t.tjekpunkt }, 'Note ', h('span.dempet', '(valgfri)')),
        h('textarea', {
          id: 'note-' + t.tjekpunkt, rows: 2, value: s.note || '', placeholder: s.status === 'fejl' ? 'Hvad og hvor – fx "Stikkontakt ved vask uden PE"' : 'Hvad skal undersøges?',
          oninput: (e) => { T.saetSvar(del.id, rum.id, t.tjekpunkt, { note: e.target.value }); },
        })));
      if (s.status === 'fejl') {
        const fotos = h('div.fotos');
        for (const fid of s.fotos || []) {
          const src = f.fotos[fid];
          if (!src) continue;
          tilfoejTil(fotos, h('div.foto', h('img', { src, alt: 'Foto af fejl' }),
            h('button', {
              type: 'button', 'aria-label': 'Fjern foto', onclick: async () => {
                if (!(await bekraeft('Fjern foto?', { ja: 'Fjern', farlig: true }))) return;
                T.sletFoto(fid);
                T.saetSvar(del.id, rum.id, t.tjekpunkt, { fotos: (s.fotos || []).filter(x => x !== fid) });
                tegn();
              },
            }, ikon('luk', 16))));
        }
        const input = h('input', {
          type: 'file', accept: 'image/*', capture: 'environment', multiple: true,
          onchange: async (e) => {
            const filer = [...(e.target.files || [])];
            e.target.value = '';
            const nye = [];
            for (const fil of filer) {
              try { nye.push(T.tilfoejFoto(await T.komprimerBillede(fil))); }
              catch (err) { console.error(err); toast('Billedet kunne ikke læses.', 'advarsel'); }
            }
            const aktuel = T.svar(del.id, rum.id, t.tjekpunkt) || {};
            T.saetSvar(del.id, rum.id, t.tjekpunkt, { fotos: [...(aktuel.fotos || []), ...nye] });
            tegn();
          },
        });
        tilfoejTil(fotos, h('label.foto-tilfoej', { title: 'Tilføj foto' }, ikon('kamera', 24), h('span', { class: 'spring' }, 'Tilføj foto'), input));
        tilfoejTil(detaljer, h('div.felt', { style: { marginBottom: 0 } }, h('span.etiket', 'Fotos ', h('span.dempet', '(valgfri)')), fotos));
      }
      tilfoejTil(kort, detaljer);
    }
  }
  tegn();
  return kort;
}

export function visDel(rod, app, delId, rumId, q) {
  const { T, motor, data } = app;
  const f = T.hent();
  const del = f.dele.find(d => d.id === delId);
  if (!del) { app.gaa('#/dele'); return; }
  if (!del.rum.length) {
    // del uden rum: vis kun rumstyring
  }
  const rum = del.rum.find(r => r.id === rumId) || del.rum[0];
  const dt = data.deltyper.deltyper.find(x => x.id === del.type);
  const rumNavne = new Map(data.deltyper.rumtyper.map(r => [r.id, r.navn]));

  const venstre = h('aside.venstre', { 'aria-label': 'Dele og rum' });
  const hoejre = h('div.hoejre');
  tilfoejTil(rod, h('div.to-kol', venstre, hoejre));

  function tegnVenstre() {
    tom(venstre);
    const op = opsummer(motor, f, data.kategorier);
    const liste = h('ul.nav-liste');
    for (const d of op.dele) {
      tilfoejTil(liste, h('li', h('div.nav-del-titel', `${d.del.navn} · ${delAarTekst(d.del, f.bolig)}`),
        h('ul.nav-liste.under-liste', d.rum.map(r => h('li', h('a', {
          href: `#/del/${d.del.id}/${r.rum.id}`, 'aria-current': String(d.del.id === del.id && rum && r.rum.id === rum.id),
        }, h('span', r.rum.navn), h('span.tal', r.taeller.fejl ? `${r.taeller.fejl} fejl · ` : '', `${r.taeller.total - r.taeller.ubesvaret}/${r.taeller.total}`)))))));
    }
    tilfoejTil(venstre, h('div.kort.tæt', liste, h('div', { style: { padding: '8px 4px 2px' } }, h('a.knap.lille.diskret.fuld', { href: '#/dele' }, 'Alle dele'))));
  }

  // --- Højre: del-hoved ---
  const res = rum ? motor.reglerForRum(rum.type, delTilMotor(del, f.bolig), boligTilMotor(f.bolig)) : null;
  const fremdriftHolder = h('div');
  function opdaterFremdrift() {
    const op = opsummer(motor, f, data.kategorier);
    const d = op.dele.find(x => x.del.id === del.id);
    const r = d?.rum.find(x => x.rum.id === rum?.id);
    tom(fremdriftHolder);
    if (r) tilfoejTil(fremdriftHolder, fremdrift(r.taeller), h('div.lille-tekst.tal', { style: { marginTop: '4px' } }, `${rum.navn}: ${r.taeller.total - r.taeller.ubesvaret} af ${r.taeller.total} besvaret`));
    tegnVenstre();
    tegnFaner();
  }

  const faner = h('nav.rum-faner', { 'aria-label': 'Rum' });
  function tegnFaner() {
    tom(faner);
    const op = opsummer(motor, f, data.kategorier);
    const d = op.dele.find(x => x.del.id === del.id);
    for (const r of del.rum) {
      const rt = d?.rum.find(x => x.rum.id === r.id)?.taeller;
      tilfoejTil(faner, h('a.rum-fane', { href: `#/del/${del.id}/${r.id}`, 'aria-current': String(rum && r.id === rum.id) },
        r.navn, rt ? h('span.tal', { style: { opacity: .75 } }, `${rt.total - rt.ubesvaret}/${rt.total}`) : null));
    }
  }

  const sets = res?.regelsaet || [];
  tilfoejTil(hoejre, 
    h('div.side-hoved',
      h('div',
        h('h1', del.navn || dt?.navn),
        h('p.under.tal', `Udført ${delAarTekst(del, f.bolig)}`, sets.length ? ' · ' + sets.map(s => s.navn).join(' / ') : '')),
      h('a.knap.lille.diskret', { href: '#/dele' }, ikon('tilbage', 16), 'Dele')),
    res?.aarAntaget ? h('div.info-boks.advarsel', { style: { marginBottom: '12px' } }, 'År antaget: delens årstal er ukendt, så boligens opførelsesår er brugt. Fund markeres "år antaget".') : null,
    res?.overgang ? h('div.info-boks.accent', { style: { marginBottom: '12px' } },
      h('strong', 'Overgangsperiode – gamle eller nye regler. '),
      'Delen er udført i en periode hvor ', sets.map(s => s.navn).join(' og '), ' begge måtte bruges. Et tjekpunkt er OK, hvis det opfylder ét af regelsættene.') : null,
    (res?.noter || []).filter(n => !n.includes('år antaget')).map(n => h('div.info-boks', { style: { marginBottom: '12px' } }, n)),
    faner,
  );

  // --- Rumstyring ---
  const rumStyring = h('details.kort.tæt', { style: { marginBottom: '12px' } },
    h('summary', { style: { cursor: 'pointer', minHeight: '36px', display: 'flex', alignItems: 'center' } }, 'Rum i denne del'),
    h('div', { style: { marginTop: '8px' } },
      h('p.lille-tekst', 'Tilføj rum der findes i delen, eller fjern dem der ikke gør. Tjekpunkterne følger rumtypen (Håndbogens rapportopdeling).'),
      (() => {
        const valg = h('select', { 'aria-label': 'Rumtype' }, data.deltyper.rumtyper.map(r => h('option', { value: r.id }, r.navn)));
        const navn = h('input', { type: 'text', placeholder: 'Navn (valgfri), fx "Soveværelse 1"', 'aria-label': 'Rummets navn' });
        return h('div.gitter', { style: { gap: '8px' } }, valg, navn,
          h('button.knap.sekundaer', {
            type: 'button', onclick: () => {
              const nyt = { id: id(), type: valg.value, navn: navn.value.trim() || rumNavne.get(valg.value) };
              del.rum.push(nyt); T.aendret({ straks: true });
              app.gaa(`#/del/${del.id}/${nyt.id}`);
            },
          }, ikon('plus', 18), 'Tilføj rum'));
      })(),
      rum ? h('div.knap-raekke', { style: { marginTop: '10px' } },
        h('button.knap.lille.diskret', {
          type: 'button', onclick: () => {
            const n = window.prompt('Nyt navn på rummet', rum.navn);
            if (n && n.trim()) { rum.navn = n.trim(); T.aendret(); app.render(); }
          },
        }, 'Omdøb "' + rum.navn + '"'),
        h('button.knap.lille.farlig', {
          type: 'button', onclick: async () => {
            if (!(await bekraeft(`Fjern rummet "${rum.navn}" og dets svar?`, { ja: 'Fjern rum', farlig: true }))) return;
            del.rum = del.rum.filter(r => r.id !== rum.id);
            if (f.svar[del.id]) delete f.svar[del.id][rum.id];
            T.aendret({ straks: true });
            app.gaa(`#/del/${del.id}`);
          },
        }, 'Fjern rum')) : null));

  if (!rum) {
    tilfoejTil(hoejre, h('div.tom-tilstand', 'Delen har ingen rum. Tilføj et rum nedenfor.'), rumStyring);
    tegnVenstre();
    return;
  }

  tilfoejTil(hoejre, h('div.side-hoved', { style: { marginBottom: '8px' } },
    h('div', { style: { flex: '1' } }, h('h2', { style: { margin: 0 } }, rum.navn), h('div', { style: { marginTop: '8px' } }, fremdriftHolder))));

  const liste = h('div');
  if (!res.tjekpunkter.length) {
    tilfoejTil(liste, h('div.tom-tilstand', 'Ingen krav fundet i kilderne for denne rumtype og dette årstal.'));
  }
  for (const t of res.tjekpunkter) tilfoejTil(liste, tjekKort(app, del, rum, t, opdaterFremdrift));
  tilfoejTil(hoejre, liste);

  // Forrige/næste rum
  const idx = del.rum.findIndex(r => r.id === rum.id);
  const forrige = del.rum[idx - 1], naeste = del.rum[idx + 1];
  const delIdx = f.dele.findIndex(d => d.id === del.id);
  const naesteDel = f.dele[delIdx + 1];
  tilfoejTil(hoejre, h('div.knap-raekke', { style: { justifyContent: 'space-between', marginTop: '16px' } },
    forrige ? h('a.knap.sekundaer', { href: `#/del/${del.id}/${forrige.id}` }, ikon('tilbage', 18), forrige.navn) : h('span'),
    naeste ? h('a.knap.primaer', { href: `#/del/${del.id}/${naeste.id}` }, naeste.navn, ikon('pil', 18))
      : naesteDel ? h('a.knap.primaer', { href: `#/del/${naesteDel.id}` }, naesteDel.navn, ikon('pil', 18))
        : h('a.knap.primaer', { href: '#/maalinger' }, 'Målinger', ikon('pil', 18))));
  tilfoejTil(hoejre, h('div', { style: { marginTop: '20px' } }, rumStyring));

  opdaterFremdrift();

  if (q?.tp) {
    requestAnimationFrame(() => {
      const el = document.getElementById('tp-' + q.tp);
      if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('markeret'); setTimeout(() => el.classList.remove('markeret'), 1600); }
    });
  }
}
