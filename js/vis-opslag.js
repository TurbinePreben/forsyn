import { tilfoejTil, h, tom, ikon } from './dom.js';
import { formatDato, interval } from './regler.js';
import { kildeTekst, periodeTekst } from './opsummering.js';
import { punktTekst, betingelseTekst } from './vis-del.js';
import { gyldigtAar } from './vis-bolig.js';

const START_AAR = 1935;

function kilderEl(app, kilder) {
  return h('div.kilde', kilder.map(k => kildeTekst(app.data.kilder, k)).join(' · '));
}

/** Del versionerne af et tjekpunkt op i spor (grupper af rum med de samme versioner). */
function spor(app, versioner) {
  const rumNavne = new Map(app.data.deltyper.rumtyper.map(r => [r.id, r.navn]));
  const pr = new Map();
  for (const v of versioner) for (const r of v.rumTyper) { if (!pr.has(r)) pr.set(r, []); pr.get(r).push(v); }
  const grupper = new Map();
  for (const [r, vs] of pr) {
    const k = vs.map(v => v.id).join('|');
    if (!grupper.has(k)) grupper.set(k, { rum: [], versioner: vs });
    grupper.get(k).rum.push(rumNavne.get(r) || r);
  }
  return [...grupper.values()];
}

/** Lille tidslinje over versionerne. */
function tidslinje(versioner, aar, onVaelg) {
  const slut = new Date().getFullYear() + 1;
  const tilAar = (d, standard) => { if (!d) return standard; const [y, mm, dd] = d.split('-').map(Number); return y + (Date.UTC(y, mm - 1, dd) - Date.UTC(y, 0, 1)) / (365.25 * 864e5); };
  // Betingede versioner (fx boligår) kan overlappe: vis dem i hver sin række.
  const raekker = [];
  for (const v of versioner) {
    const fra = Math.max(START_AAR, tilAar(v.gyldigFra, START_AAR));
    const til = Math.min(slut, v.gyldigTil ? tilAar(v.gyldigTil) + 1 / 365.25 : slut);
    let r = raekker.find(rr => rr.every(x => x.til <= fra + 0.01 || x.fra >= til - 0.01));
    if (!r) { r = []; raekker.push(r); }
    r.push({ v, fra, til });
  }
  const spaend = slut - START_AAR;
  const wrap = h('div.tidslinje');
  const knapper = [];
  for (const r of raekker) {
    r.sort((a, b) => a.fra - b.fra);
    const sporEl = h('div.spor', { style: { marginTop: '4px' } });
    let pos = START_AAR;
    for (const s of r) {
      if (s.fra > pos) tilfoejTil(sporEl, h('span.seg.tom', { style: { width: (100 * (s.fra - pos) / spaend) + '%' }, title: 'Intet krav fundet' }));
      const label = s.v.gyldigFra ? s.v.gyldigFra.slice(0, 4) : '';
      const b = h('button.seg', {
        type: 'button', style: { width: (100 * (s.til - s.fra) / spaend) + '%' },
        title: `${periodeTekst(s.v, formatDato)}${s.v.betingelser ? ' · ' + betingelseTekst(s.v.betingelser) : ''}`,
        'aria-label': `Krav ${periodeTekst(s.v, formatDato)}`,
        onclick: () => { knapper.forEach(k => k.classList.remove('valgt')); b.classList.add('valgt'); onVaelg(s.v); },
      }, (s.til - s.fra) / spaend > 0.07 ? label : '');
      b.dataset.id = s.v.id;
      knapper.push(b);
      tilfoejTil(sporEl, b);
      pos = s.til;
    }
    if (pos < slut) tilfoejTil(sporEl, h('span.seg.tom', { style: { width: (100 * (slut - pos) / spaend) + '%' } }));
    tilfoejTil(wrap, sporEl);
  }
  if (aar) {
    const x = Math.min(100, Math.max(0, 100 * (Number(aar) + 0.5 - START_AAR) / spaend));
    tilfoejTil(wrap, h('span.markoer', { style: { left: `calc(${x}% - 1px)` }, title: String(aar) }));
  }
  tilfoejTil(wrap, h('div.akse', [START_AAR, 1950, 1975, 2000, slut - 1].map(a => h('span', { style: { left: (100 * (a - START_AAR) / spaend) + '%' } }, a))));
  return { el: wrap, knapper };
}

export function visOpslag(rod, app, q) {
  const { motor, data } = app;
  const emneNavne = new Map(data.emner.map(e => [e.id, e.navn]));
  // Tjekpunkter grupperet pr. emne
  const tjekpunkter = new Map();
  for (const r of data.regler) {
    if (!tjekpunkter.has(r.tjekpunkt)) tjekpunkter.set(r.tjekpunkt, { id: r.tjekpunkt, emne: r.emne, versioner: [] });
    tjekpunkter.get(r.tjekpunkt).versioner.push(r);
  }

  const tilstand = {
    aar: q.aar && gyldigtAar(q.aar) ? Number(q.aar) : '',
    emne: q.emne || '',
    soeg: q.q || '',
    boligAar: q.bolig && gyldigtAar(q.bolig) ? Number(q.bolig) : '',
  };

  const resultat = h('div');
  const opdaterUrl = () => {
    const p = new URLSearchParams();
    if (tilstand.aar) p.set('aar', tilstand.aar);
    if (tilstand.emne) p.set('emne', tilstand.emne);
    if (tilstand.soeg) p.set('q', tilstand.soeg);
    if (tilstand.boligAar) p.set('bolig', tilstand.boligAar);
    history.replaceState(null, '', '#/opslag' + (p.toString() ? '?' + p : ''));
  };

  function tegn() {
    tom(resultat);
    opdaterUrl();
    const aar = tilstand.aar;
    if (aar) {
      const sets = motor.gaeldendeRegelsaet(aar);
      tilfoejTil(resultat, h('div.info-boks' + (sets.length > 1 ? '.accent' : ''), { style: { marginBottom: '12px' } },
        h('strong', `Regelsæt i ${aar}: `),
        sets.length ? sets.map(s => s.navn + (s.praecision === 'aar' ? ' (kun årstal kendt)' : '')).join(' / ') : 'intet fundet',
        sets.length > 1 ? h('span', ' – overgangsperiode, gamle eller nye regler.') : null,
        h('div.kilde', sets.map(s => kildeTekst(data.kilder, s.kilde)).join(' · '))));
    }
    const s = tilstand.soeg.trim().toLowerCase();
    let liste = [...tjekpunkter.values()];
    if (tilstand.emne) liste = liste.filter(t => t.emne === tilstand.emne);
    if (s) liste = liste.filter(t => t.versioner.some(v => [v.spoergsmaal, v.krav, v.tjek, v.noter, v.punkt].join(' ').toLowerCase().includes(s)));
    if (!tilstand.emne && !s) {
      tilfoejTil(resultat, h('div.tom-tilstand', 'Vælg et emne eller søg efter fx "stikkontakt", "PE", "dåse" eller "RCD".'));
      return;
    }
    if (!liste.length) { tilfoejTil(resultat, h('div.tom-tilstand', 'Intet fundet.')); return; }
    const vd = aar ? motor.vurderingsdatoer(interval(aar)) : null;
    const boligIv = tilstand.boligAar ? interval(tilstand.boligAar) : null;
    const betOk = (v) => {
      const b = v.betingelser; if (!b || !boligIv) return true;
      if (b.boligOpfoertFoer && !(boligIv.fra < b.boligOpfoertFoer)) return false;
      if (b.boligOpfoertFra && !(boligIv.til >= b.boligOpfoertFra)) return false;
      return true;
    };
    const iDag = motor.iDag;
    const inden = (d, v) => (v.gyldigFra || '0000') <= d && d <= (v.gyldigTil || '9999');

    for (const t of liste.slice(0, 40)) {
      for (const sp of spor(app, t.versioner)) {
        const vs = sp.versioner.filter(betOk);
        const nyeste = vs[vs.length - 1] || sp.versioner[sp.versioner.length - 1];
        const kort = h('article.kort.tjek');
        const valgt = h('div');
        const visVersion = (v) => {
          tom(valgt);
          tilfoejTil(valgt, h('div.krav-version', h('span.periode', periodeTekst(v, formatDato) + (v.betingelser ? ' · ' + betingelseTekst(v.betingelser) : '') + (v.tilbagevirkende ? ' · gælder uanset alder' : '')), v.krav, kilderEl(app, v.kilder)));
        };
        tilfoejTil(kort, h('div.hoved', h('h3', nyeste.spoergsmaal), h('span.punkt', punktTekst(nyeste.punkt))),
          h('div.lille-tekst', `${emneNavne.get(t.emne) || t.emne} · ${sp.rum.join(', ')}`));

        if (aar) {
          const dengang = vs.filter(v => !v.tilbagevirkende && vd.datoer.some(d => inden(d, v)));
          const tilbage = vs.filter(v => v.tilbagevirkende && inden(iDag, v) && (v.gyldigFra || '') > `${aar}-12-31`);
          const nu = vs.filter(v => inden(iDag, v));
          tilfoejTil(kort, h('p.alt-note', { style: { color: 'var(--tekst)' } }, `Krav i ${aar}`));
          if (!dengang.length) tilfoejTil(kort, h('p.lille-tekst', 'Intet krav fundet i kilderne for dette år.'));
          else {
            if (dengang.length > 1) tilfoejTil(kort, h('p.lille-tekst', 'Flere versioner gjaldt (overgang, skifteår eller afhængigt af boligens opførelsesår). OK hvis ét af kravene er opfyldt.'));
            dengang.forEach(v => tilfoejTil(kort, h('div.krav-version', h('span.periode', periodeTekst(v, formatDato) + (v.betingelser ? ' · ' + betingelseTekst(v.betingelser) : '')), v.krav, kilderEl(app, v.kilder))));
          }
          const lovligNu = tilbage.length
            ? h('div.info-boks.advarsel', { style: { marginTop: '10px' } }, h('strong', 'Stadig lovligt i dag? Ikke nødvendigvis. '),
              'Senere krav gælder uanset alder: ', tilbage.map(v => `${v.krav} (fra ${formatDato(v.gyldigFra)})`).join(' '),
              kilderEl(app, tilbage.flatMap(v => v.kilder)))
            : dengang.length ? h('div.info-boks', { style: { marginTop: '10px' } }, h('strong', 'Stadig lovligt i dag: Ja, '),
              'hvis det opfyldte kravet dengang. Installationer vurderes efter reglerne på udførelsestidspunktet.',
              h('div.kilde', 'BEK 1082/2016, § 25, s. 3 · Håndbog for elsyn, 6.4, s. 25')) : null;
          if (lovligNu) tilfoejTil(kort, lovligNu);
          const nuIkkeDengang = nu.filter(v => !dengang.includes(v) && !v.tilbagevirkende);
          if (nuIkkeDengang.length) tilfoejTil(kort, h('details', h('summary', 'Nugældende krav'),
            h('div.detalje', nuIkkeDengang.map(v => h('div', v.krav, kilderEl(app, v.kilder))),
              h('p.lille-tekst', { style: { marginTop: '6px' } }, 'Er nugældende krav mildere, er det kun en fejl, hvis både dette og kravet dengang er overtrådt (HB 8.1, s. 29).'))));
        }

        const tl = tidslinje(vs, aar, visVersion);
        tilfoejTil(kort, h('div', { style: { marginTop: '12px' } }, h('div.lille-tekst', 'Tidslinje – tryk på et felt for at se kravet'), tl.el), valgt);
        const start = aar ? (vs.find(v => vd.datoer.some(d => inden(d, v)) && !v.tilbagevirkende) || nyeste) : nyeste;
        const k0 = tl.knapper.find(k => k.dataset.id === start.id);
        if (k0) { k0.classList.add('valgt'); visVersion(start); }
        tilfoejTil(resultat, kort);
      }
    }
    if (liste.length > 40) tilfoejTil(resultat, h('p.lille-tekst', `Viser 40 af ${liste.length}. Afgræns med emne eller søgning.`));
  }

  const aarInput = h('input#ops-aar', {
    type: 'text', inputmode: 'numeric', placeholder: 'fx 1978', value: tilstand.aar, autocomplete: 'off',
    oninput: (e) => { const v = e.target.value.trim(); e.target.setAttribute('aria-invalid', String(!!v && !gyldigtAar(v))); tilstand.aar = gyldigtAar(v) ? Number(v) : ''; tegn(); },
  });
  const boligInput = h('input#ops-bolig', {
    type: 'text', inputmode: 'numeric', placeholder: 'valgfri', value: tilstand.boligAar, autocomplete: 'off',
    oninput: (e) => { const v = e.target.value.trim(); tilstand.boligAar = gyldigtAar(v) ? Number(v) : ''; tegn(); },
  });
  const emneValg = h('select#ops-emne', { onchange: (e) => { tilstand.emne = e.target.value; tegn(); } },
    h('option', { value: '' }, 'Alle emner'),
    data.emner.map(e => h('option', { value: e.id, selected: e.id === tilstand.emne }, e.navn)));
  const soeg = h('input#ops-soeg', { type: 'search', placeholder: 'Søg, fx "jordet stikkontakt"', value: tilstand.soeg, oninput: (e) => { tilstand.soeg = e.target.value; tegn(); } });

  tilfoejTil(rod, 
    h('div.side-hoved', h('div', h('h1', 'Opslag'), h('p.under', 'Hvilket krav gjaldt et givent år – og er det stadig lovligt i dag?'))),
    h('div.kort',
      h('div.felt-raekke',
        h('div.felt', h('label', { for: 'ops-aar' }, 'Årstal'), aarInput),
        h('div.felt', h('label', { for: 'ops-bolig' }, 'Boligens opførelsesår'), boligInput)),
      h('div.felt', h('label', { for: 'ops-emne' }, 'Emne'), emneValg),
      h('div.felt', { style: { marginBottom: 0 } }, h('label', { for: 'ops-soeg' }, 'Fritekst'), soeg)),
    h('div', { style: { marginTop: '16px' } }, resultat),
  );
  tegn();
}
