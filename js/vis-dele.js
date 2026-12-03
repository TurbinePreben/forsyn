import { tilfoejTil, h, tom, bekraeft, toast, id, ikon } from './dom.js';
import { segment, MAANEDER, gyldigtAar, regelsaetInfo } from './vis-bolig.js';
import { opsummer } from './opsummering.js';

export function fremdrift(t) {
  const tot = t.total || 1;
  const pct = (n) => (100 * n / tot).toFixed(2) + '%';
  return h('div.fremdrift', { role: 'img', 'aria-label': `${t.total - t.ubesvaret} af ${t.total} besvaret` },
    h('span.f-ok', { style: { width: pct(t.ok) } }),
    h('span.f-fejl', { style: { width: pct(t.fejl) } }),
    h('span.f-vedikke', { style: { width: pct(t.vedikke) } }),
    h('span.f-ir', { style: { width: pct(t.ir) } }));
}

export function delAarTekst(del, bolig) {
  if (del.foelgerBolig) return String(bolig.aar ?? '–');
  if (del.aar == null) return `ukendt (antaget ${bolig.aar})`;
  return String(del.aar) + (del.maaned ? ` (${MAANEDER[del.maaned - 1]})` : '');
}

/** Formular til at oprette eller rette en del. */
export function delFormular(app, eksisterende, faerdig) {
  const { T, data } = app;
  const f = T.hent();
  const typer = data.deltyper.deltyper.filter(d => d.id !== 'hovedhus' || eksisterende?.type === 'hovedhus');
  const d = eksisterende
    ? structuredClone(eksisterende)
    : { id: id(), type: 'tilbygning', navn: '', aar: null, maaned: null, projektFoer: false, rum: [] };
  d.tavle ??= { aendring: 'ny', oprindeligtAar: null };
  let ukendt = !eksisterende ? false : d.aar == null && !d.foelgerBolig;

  const projektBoks = h('div');
  const tavleBoks = h('div');
  const info = h('div');
  const aarInput = h('input#del-aar', {
    type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'fx 1998', value: d.aar ?? '', disabled: ukendt || d.foelgerBolig,
    oninput: (e) => { const v = e.target.value.trim(); e.target.setAttribute('aria-invalid', String(!!v && !gyldigtAar(v))); d.aar = gyldigtAar(v) ? Number(v) : null; opdater(); },
  });
  const navnInput = h('input#del-navn', { type: 'text', value: d.navn || '', placeholder: 'Navn (valgfri)', oninput: (e) => { d.navn = e.target.value; } });

  function effektivtAar() { return d.foelgerBolig ? f.bolig.aar : (d.aar ?? (ukendt ? f.bolig.aar : null)); }

  function opdater() {
    tom(projektBoks); tom(tavleBoks); tom(info);
    const y = effektivtAar();
    if (y && !d.foelgerBolig && (y === 2019 || y === 2020)) {
      tilfoejTil(projektBoks, h('label.check', h('input', { type: 'checkbox', checked: !!d.projektFoer, onchange: (e) => { d.projektFoer = e.target.checked; opdater(); } }),
        h('span', 'Færdigprojekteret eller påbegyndt før 1. juli 2019 efter afsnit 6', h('br'), h('span.lille-tekst', 'Må så færdiggøres efter afsnit 6 til og med 30.6.2020 (BEK 1082 § 88, stk. 2).'))));
    } else if (y && !d.foelgerBolig && y === 2003) {
      tilfoejTil(projektBoks, h('label.check', h('input', { type: 'checkbox', checked: !!d.projektFoer, onchange: (e) => { d.projektFoer = e.target.checked; opdater(); } }),
        h('span', 'Færdigprojekteret før 1. januar 2003 efter 1993-reglerne', h('br'), h('span.lille-tekst', 'Må så færdiggøres efter 1993-reglerne frem til 1.1.2004 (afsnit 6, indledning).'))));
    } else d.projektFoer = d.foelgerBolig ? d.projektFoer : false;
    if (d.type === 'tavle') {
      tilfoejTil(tavleBoks, 
        h('div.felt', h('span.etiket', 'Hvad er der gjort ved tavlen?'),
          segment(data.deltyper.tavleAendring.map(t => ({ id: t.id, navn: t.navn })), d.tavle.aendring,
            (v) => { d.tavle.aendring = v; opdater(); }, { label: 'Tavleændring', ombryd: true }),
          h('span.hjaelp', (data.deltyper.tavleAendring.find(t => t.id === d.tavle.aendring)?.vurderesEfter
            ? 'Vurderes efter ' + data.deltyper.tavleAendring.find(t => t.id === d.tavle.aendring).vurderesEfter + ' (BEK 1082 § 68).' : ''))),
        d.tavle.aendring === 'inden' ? h('div.felt', h('label', { for: 'tavle-opr' }, 'Tavlens oprindelige år'),
          h('input#tavle-opr', { type: 'text', inputmode: 'numeric', value: d.tavle.oprindeligtAar ?? '', placeholder: `fx ${f.bolig.aar}`,
            oninput: (e) => { const v = e.target.value.trim(); d.tavle.oprindeligtAar = gyldigtAar(v) ? Number(v) : null; } })) : null);
    }
    const i = y ? regelsaetInfo(app, y, d.foelgerBolig ? f.bolig.maaned : d.maaned, d.projektFoer) : null;
    if (i) tilfoejTil(info, i);
  }

  const typeVaelger = h('select#del-type', {
    disabled: d.type === 'hovedhus',
    onchange: (e) => { d.type = e.target.value; opdater(); },
  }, typer.map(t => h('option', { value: t.id, selected: t.id === d.type }, t.navn)));

  const formular = h('form.kort', {
    onsubmit: (e) => {
      e.preventDefault();
      if (!d.foelgerBolig && !ukendt && !d.aar) { aarInput.setAttribute('aria-invalid', 'true'); aarInput.focus(); toast('Angiv årstal eller vælg "Ukendt".'); return; }
      if (ukendt) { d.aar = null; d.maaned = null; }
      const dt = data.deltyper.deltyper.find(x => x.id === d.type);
      if (!d.navn?.trim()) d.navn = dt.navn;
      if (!eksisterende) {
        d.rum = T.lavRum(dt.standardRum, data.deltyper);
        f.dele.push(d);
      } else {
        const idx = f.dele.findIndex(x => x.id === d.id);
        f.dele[idx] = d;
      }
      T.aendret({ straks: true });
      faerdig(d);
    },
  },
    h('h2', eksisterende ? 'Ret del' : 'Ny del'),
    h('div.felt', h('label', { for: 'del-type' }, 'Type'), typeVaelger),
    h('div.felt', h('label', { for: 'del-navn' }, 'Navn ', h('span.dempet', '(valgfri)')), navnInput,
      h('span.hjaelp', 'Fx "Tilbygning mod have" eller "Carport".')),
    d.foelgerBolig ? h('p.lille-tekst', `Hovedhuset følger boligens opførelsesår (${f.bolig.aar}). Ret det under Bolig.`) :
      h('div.felt-raekke',
        h('div.felt', h('label', { for: 'del-aar' }, 'Årstal for udførelse'), aarInput,
          h('label.check', h('input', { type: 'checkbox', checked: ukendt, onchange: (e) => { ukendt = e.target.checked; aarInput.disabled = ukendt; opdater(); } }),
            h('span', 'Ukendt – brug boligens år (markeres "år antaget")'))),
        h('div.felt', h('label', { for: 'del-maaned' }, 'Måned ', h('span.dempet', '(valgfri)')),
          h('select#del-maaned', { onchange: (e) => { d.maaned = e.target.value ? Number(e.target.value) : null; opdater(); } },
            h('option', { value: '' }, 'Ukendt'),
            MAANEDER.map((m, i) => h('option', { value: i + 1, selected: d.maaned === i + 1 }, m))))),
    projektBoks, tavleBoks, info,
    h('div.knap-raekke.hoejre', { style: { marginTop: '12px' } },
      h('button.knap.diskret', { type: 'button', onclick: () => faerdig(null) }, 'Annullér'),
      h('button.knap.primaer', { type: 'submit' }, eksisterende ? 'Gem' : 'Tilføj del')),
  );
  opdater();
  return formular;
}

export function visDele(rod, app) {
  const { T, motor, data } = app;
  const f = T.hent();
  const op = opsummer(motor, f, data.kategorier);
  const formHolder = h('div');
  const liste = h('div.del-liste');

  function tegnListe() {
    tom(liste);
    const op2 = opsummer(motor, f, data.kategorier);
    for (const d of op2.dele) {
      const del = d.del;
      const dt = data.deltyper.deltyper.find(x => x.id === del.type);
      const t = d.taeller;
      const sets = new Map();
      d.rum.forEach(r => r.res.regelsaet.forEach(s => sets.set(s.id, s)));
      const overgang = d.rum.some(r => r.res.overgang);
      tilfoejTil(liste, h('div.kort.del-kort',
        h('a.daekkende', { href: `#/del/${del.id}` },
          h('div.linje1', h('span.navn', del.navn || dt?.navn), h('span.aar.tal', delAarTekst(del, f.bolig))),
          h('div.meta',
            del.navn && del.navn !== dt?.navn ? h('span', dt?.navn) : null,
            d.aarAntaget ? h('span.maerke.vedikke', 'år antaget') : null,
            overgang ? h('span.maerke.accent', 'Overgangsperiode') : null,
            del.type === 'tavle' && del.tavle ? h('span', data.deltyper.tavleAendring.find(x => x.id === del.tavle.aendring)?.navn) : null,
          ),
          h('div.meta', [...sets.values()].map(s => s.navn).join(' / ')),
          h('div', { style: { marginTop: '10px' } }, fremdrift(t)),
          h('div.meta.tal', `${t.total - t.ubesvaret} af ${t.total} besvaret`, t.fejl ? h('span.maerke.fejl', `${t.fejl} fejl`) : null, t.vedikke ? h('span.maerke.vedikke', `${t.vedikke} ved ikke`) : null)),
        h('div.knap-raekke',
          h('a.knap.lille.sekundaer', { href: `#/del/${del.id}` }, 'Gennemgå', ikon('pil', 16)),
          h('button.knap.lille.diskret', { type: 'button', onclick: () => visFormular(del) }, 'Ret'),
          del.type !== 'hovedhus' ? h('button.knap.lille.diskret', {
            type: 'button', onclick: async () => {
              if (!(await bekraeft(`Slet "${del.navn}" med alle svar?`, { ja: 'Slet del', farlig: true }))) return;
              f.dele = f.dele.filter(x => x.id !== del.id);
              delete f.svar[del.id];
              f.maalinger = f.maalinger.filter(m => m.delId !== del.id);
              T.aendret({ straks: true });
              tegnListe();
            },
          }, 'Slet') : null)));
    }
  }

  function visFormular(eks) {
    tom(formHolder);
    tilfoejKnap.hidden = true;
    tilfoejTil(formHolder, delFormular(app, eks, (d) => {
      tom(formHolder); tilfoejKnap.hidden = false; tegnListe();
      if (d && !eks) toast(`"${d.navn}" er tilføjet.`);
    }));
    formHolder.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formHolder.querySelector('select, input')?.focus();
  }

  const tilfoejKnap = h('button.knap.primaer', { type: 'button', onclick: () => visFormular(null) }, ikon('plus', 18), 'Tilføj del');

  tilfoejTil(rod, 
    h('div.side-hoved',
      h('div', h('h1', 'Dele af installationen'),
        h('p.under', 'Hver del vurderes efter sit eget årstal. Tilføj tilbygninger, ny tavle, renoveret bad m.m.')),
      tilfoejKnap),
    formHolder,
    liste,
    op.taeller.total ? null : null,
  );
  tegnListe();
}
