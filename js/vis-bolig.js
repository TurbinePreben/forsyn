import { tilfoejTil, h, tom } from './dom.js';

export const BOLIGTYPER = [
  { id: 'parcelhus', navn: 'Parcelhus' },
  { id: 'raekkehus', navn: 'Rækkehus' },
  { id: 'etagebolig', navn: 'Etagebolig' },
  { id: 'fritidshus', navn: 'Fritidshus' },
];
export const MAANEDER = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];

export function segment(valg, aktiv, vaelg, { label, ombryd } = {}) {
  const el = h('div.segment' + (ombryd ? '.ombryd' : ''), { role: 'group', 'aria-label': label });
  const tegn = (akt) => {
    tom(el);
    for (const v of valg) {
      tilfoejTil(el, h('button', {
        type: 'button', 'aria-pressed': String(v.id === akt),
        onclick: () => { vaelg(v.id); tegn(v.id); },
      }, v.navn));
    }
  };
  tegn(aktiv);
  return el;
}

export function regelsaetInfo(app, aar, maaned, projektFoer) {
  const { motor } = app;
  if (!aar) return null;
  let sets;
  try { sets = motor.gaeldendeRegelsaet(aarInterval(aar, maaned), { projektFoer }); } catch { return null; }
  if (!sets.length) return h('div.info-boks', 'Intet regelsæt fundet i kilderne for dette år.');
  return h('div.info-boks' + (sets.length > 1 ? '.accent' : ''),
    sets.length > 1 ? h('strong', 'Overgangsperiode – gamle eller nye regler. ') : null,
    sets.length > 1 ? 'Begge regelsæt måtte bruges: ' : 'Regelsæt: ',
    sets.map(s => s.navn + (s.forlaenget ? ' (forlænget for påbegyndte projekter)' : '') + (s.praecision === 'aar' ? ' (kun årstal kendt)' : '')).join(' / '),
    '.');
}

function aarInterval(aar, maaned) {
  const y = Number(aar);
  if (maaned) {
    const m = String(maaned).padStart(2, '0');
    const sidste = new Date(Date.UTC(y, Number(maaned), 0)).getUTCDate();
    return { fra: `${y}-${m}-01`, til: `${y}-${m}-${sidste}` };
  }
  return { fra: `${y}-01-01`, til: `${y}-12-31` };
}

export function gyldigtAar(v) {
  const y = Number(v);
  return Number.isInteger(y) && y >= 1880 && y <= new Date().getFullYear() + 1;
}

export function visBolig(rod, app) {
  const { T } = app;
  const f = T.hent();
  const b = f.bolig;

  const info = h('div');
  const opdaterInfo = () => { tom(info); const i = regelsaetInfo(app, gyldigtAar(b.aar) ? b.aar : null, b.maaned); if (i) tilfoejTil(info, i); };

  const aarInput = h('input#aar', {
    type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'fx 1962', value: b.aar ?? '', required: true,
    'aria-describedby': 'aar-hjaelp',
    oninput: (e) => {
      const v = e.target.value.trim();
      const ok = gyldigtAar(v);
      e.target.setAttribute('aria-invalid', String(!!v && !ok));
      b.aar = ok ? Number(v) : null;
      T.aendret(); opdaterInfo(); videre.disabled = !b.aar;
    },
  });
  const videre = h('a.knap.primaer', { href: '#/dele', onclick: (e) => { if (!b.aar) { e.preventDefault(); aarInput.focus(); } } }, 'Videre til dele');
  videre.disabled = !b.aar;

  tilfoejTil(rod, 
    h('div.side-hoved', h('div', h('h1', 'Bolig'), h('p.under', 'Opførelsesåret er udgangspunktet for alle dele, der ikke har eget årstal.'))),
    h('div.kort',
      h('div.felt', h('label', { for: 'adr' }, 'Adresse ', h('span.dempet', '(valgfri)')),
        h('input#adr', { type: 'text', autocomplete: 'street-address', value: b.adresse || '', oninput: (e) => { b.adresse = e.target.value; T.aendret(); app.opdaterHeader(); } })),
      h('div.felt', h('span.etiket', 'Boligtype'),
        segment(BOLIGTYPER, b.type, (v) => { b.type = v; T.aendret(); }, { label: 'Boligtype', ombryd: true })),
      h('div.felt-raekke',
        h('div.felt', h('label', { for: 'aar' }, 'Opførelsesår'), aarInput,
          h('span.hjaelp#aar-hjaelp', 'Fx fra BBR. Er BBR åbenlyst forkert, skøn årstallet (HB 8.1).')),
        h('div.felt', h('label', { for: 'maaned' }, 'Måned ', h('span.dempet', '(valgfri)')),
          h('select#maaned', { onchange: (e) => { b.maaned = e.target.value ? Number(e.target.value) : null; T.aendret(); opdaterInfo(); } },
            h('option', { value: '' }, 'Ukendt'),
            MAANEDER.map((m, i) => h('option', { value: i + 1, selected: b.maaned === i + 1 }, m))),
          h('span.hjaelp', 'Kun relevant hvis et krav skiftede i løbet af året.'))),
      h('div.felt', h('span.etiket', 'Jordingssystem'),
        segment([{ id: 'TT', navn: 'TT' }, { id: 'TN', navn: 'TN' }, { id: 'ukendt', navn: 'Ukendt' }], b.jording || 'ukendt',
          (v) => { b.jording = v; T.aendret(); }, { label: 'Jordingssystem' }),
        h('span.hjaelp', 'Bruges til at vælge grænseværdier for målinger (jordmodstand i TT, Zs i TN).')),
      info,
    ),
    h('div.knap-raekke.hoejre', { style: { marginTop: '16px' } }, videre),
  );
  opdaterInfo();
}
