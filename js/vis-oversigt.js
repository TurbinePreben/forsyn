import { tilfoejTil, h, ikon, toast } from './dom.js';
import { opsummer, kildeTekst } from './opsummering.js';
import { delAarTekst, fremdrift } from './vis-dele.js';
import { punktTekst } from './vis-del.js';
import { lavPdf } from './pdf.js';

export function visOversigt(rod, app) {
  const { T, motor, data } = app;
  const f = T.hent();
  const op = opsummer(motor, f, data.kategorier);
  const kat = new Map(data.kategorier.kategorier.map(k => [k.id, k]));
  const t = op.taeller;

  const pdfKnap = h('button.knap.primaer', {
    type: 'button', onclick: async () => {
      pdfKnap.disabled = true;
      try { await lavPdf(app); toast('PDF er hentet.'); }
      catch (e) { console.error(e); toast('PDF kunne ikke laves: ' + e.message, 'advarsel'); }
      finally { pdfKnap.disabled = false; }
    },
  }, 'Hent PDF');

  const tal = (v, e, cls, ik) => h('div.tal-kort', h('div.v', { class: cls ? '' : '' }, v), h('div.e', ik ? ikon(ik, 14) : null, e));

  tilfoejTil(rod, 
    h('div.side-hoved',
      h('div', h('h1', 'Oversigt'), h('p.under', `${f.bolig.adresse || 'Uden adresse'} · opført ${f.bolig.aar} · ${f.bolig.jording === 'ukendt' ? 'jordingssystem ukendt' : f.bolig.jording + '-system'}`)),
      pdfKnap),
    h('div.noegletal',
      h('div.tal-kort', h('div.v', { style: { color: 'var(--fejl)' } }, t.fejl), h('div.e', ikon('fejl', 14), 'Fejl')),
      h('div.tal-kort', h('div.v', { style: { color: 'var(--vedikke)' } }, t.vedikke), h('div.e', ikon('vedikke', 14), 'Ved ikke')),
      h('div.tal-kort', h('div.v', { style: { color: 'var(--ok)' } }, t.ok), h('div.e', ikon('ok', 14), 'OK')),
      h('div.tal-kort', h('div.v', t.ir), h('div.e', ikon('ir', 14), 'Ikke relevant')),
      h('div.tal-kort', h('div.v', t.ubesvaret), h('div.e', 'Ubesvaret'))),
    t.fejl ? h('div.knap-raekke', { style: { marginTop: '10px' } },
      data.kategorier.kategorier.filter(k => !k.erStatus).map(k => h('span.maerke' + (k.alvor >= 3 ? '.fejl' : ''), `${k.kort}: ${op.pr_kategori[k.id] || 0}`))) : null,
  );

  // Fejl grupperet pr. del, sorteret efter alvor
  const fejlSekt = h('div.sektion', h('h2', 'Fejl – udbedringsliste'));
  if (!op.fejl.length) tilfoejTil(fejlSekt, h('div.kort.tom-tilstand', 'Ingen fejl registreret.'));
  for (const d of op.dele) {
    const fejl = op.fejl.filter(x => x.del.id === d.del.id);
    if (!fejl.length) continue;
    tilfoejTil(fejlSekt, h('div.kort', { style: { padding: '8px' } },
      h('h3', { style: { padding: '8px 8px 0' } }, `${d.del.navn} · ${delAarTekst(d.del, f.bolig)}`, d.aarAntaget ? h('span.maerke.vedikke', { style: { marginLeft: '8px' } }, 'år antaget') : null),
      fejl.map(x => {
        const k = kat.get(x.kategori);
        return h('a.fund', { href: `#/del/${x.del.id}/${x.rum.id}?tp=${encodeURIComponent(x.tjek.tjekpunkt)}` },
          h('span.maerke.fejl', ikon('fejl', 14), k?.kort || x.kategori),
          h('span.t', x.tjek.spoergsmaal),
          h('span.lille-tekst', x.rum.navn),
          h('span.s', x.svar.note ? h('span', '“' + x.svar.note + '” · ') : null,
            h('span.dempet', [punktTekst(x.tjek.punkt), ...x.tjek.versioner.flatMap(v => v.kilder).slice(0, 2).map(kk => kildeTekst(data.kilder, kk))].filter(Boolean).join(' · ')),
            x.svar.fotos?.length ? h('span.dempet', ` · ${x.svar.fotos.length} foto`) : null));
      })));
  }

  const vedSekt = h('div.sektion', h('h2', 'Ved ikke – skal slås op'));
  if (!op.vedikke.length) tilfoejTil(vedSekt, h('div.kort.tom-tilstand', 'Ingen punkter markeret "Ved ikke".'));
  else tilfoejTil(vedSekt, h('div.kort', { style: { padding: '8px' } }, op.vedikke.map(x => h('a.fund', { href: `#/del/${x.del.id}/${x.rum.id}?tp=${encodeURIComponent(x.tjek.tjekpunkt)}` },
    h('span.maerke.vedikke', ikon('vedikke', 14), 'Ved ikke'),
    h('span.t', x.tjek.spoergsmaal),
    h('span.lille-tekst', `${x.del.navn} · ${x.rum.navn}`),
    x.svar.note ? h('span.s', '“' + x.svar.note + '”') : null))));

  const deleSekt = h('div.sektion', h('h2', 'Fremdrift pr. del'),
    h('div.gitter.to', op.dele.map(d => h('a.kort.del-kort', { href: `#/del/${d.del.id}`, style: { textDecoration: 'none', color: 'inherit' } },
      h('div.linje1', h('span.navn', d.del.navn), h('span.tal', delAarTekst(d.del, f.bolig))),
      fremdrift(d.taeller),
      h('div.meta.tal', `${d.taeller.total - d.taeller.ubesvaret} af ${d.taeller.total} besvaret`,
        d.taeller.fejl ? h('span.maerke.fejl', `${d.taeller.fejl} fejl`) : null)))));

  tilfoejTil(rod, fejlSekt, vedSekt, deleSekt);
}
