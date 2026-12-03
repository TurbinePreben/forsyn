import { tilfoejTil, h, tom, ikon, id, bekraeft } from './dom.js';
import { delTilMotor } from './opsummering.js';
import { kildeTekst } from './opsummering.js';
import { delAarTekst } from './vis-dele.js';

const PARAM_FELTER = {
  rcd_stroem: [{ k: 'IdN_mA', navn: 'IΔn', enhed: 'mA', std: 30 }],
  jordmodstand: [{ k: 'IdN_mA', navn: 'IΔn', enhed: 'mA', std: 30 }],
  zs: [{ k: 'Ia_A', navn: 'I_a', enhed: 'A', std: '' , hjaelp: 'Strøm der giver udløsning inden for krævet tid – aflæs sikringens karakteristik.' }, { k: 'U0_V', navn: 'U₀', enhed: 'V', std: 230 }],
  ik: [{ k: 'Ia_A', navn: 'I_a', enhed: 'A', std: '', hjaelp: 'Strøm der giver udløsning inden for krævet tid – aflæs sikringens karakteristik.' }],
};

/** Parametre til motoren (konverterer mA → A). */
export function maalingParams(m) {
  const p = { ...(m.params || {}) };
  if (p.IdN_mA !== undefined && p.IdN_mA !== '') p.IdN_A = Number(String(p.IdN_mA).replace(',', '.')) / 1000;
  return p;
}

export function vurderMaalingFor(app, f, m) {
  const del = f.dele.find(d => d.id === m.delId) || f.dele[0];
  const md = delTilMotor(del, f.bolig);
  const aar = md.aar ?? f.bolig.aar;
  return app.motor.vurderMaaling(m.type, m.vaerdi, aar, f.bolig.jording, maalingParams(m), { maaned: md.maaned, projektFoer: md.projektFoer });
}

export function resultatMaerke(v) {
  if (v.status === 'ok') return h('span.maerke.ok', ikon('ok', 14), 'OK');
  if (v.status === 'ikke-ok') return h('span.maerke.fejl', ikon('fejl', 14), 'Ikke OK');
  if (v.status === 'ingen-graense') return h('span.maerke.ir', 'Ingen grænse fundet');
  if (v.status === 'mangler-parameter') return h('span.maerke.vedikke', 'Mangler parameter');
  return null;
}

function maalingKort(app, f, m, gentegnListe) {
  const { T, data } = app;
  const kort = h('div.kort.maaling');
  const resultat = h('div');

  function opdaterResultat() {
    tom(resultat);
    const v = vurderMaalingFor(app, f, m);
    if (v.status === 'ugyldig') { tilfoejTil(resultat, h('span.lille-tekst.dempet', 'Indtast en værdi for at få en vurdering.')); return; }
    const maal = data.maalinger.find(x => x.id === m.type);
    tilfoejTil(resultat, h('div.resultat', resultatMaerke(v),
      v.overgang && v.vurderinger.length > 1 ? h('span.lille-tekst', 'Overgangsperiode: OK hvis én grænse er opfyldt') : null));
    for (const x of v.vurderinger) {
      tilfoejTil(resultat, h('div.kilde', { style: { fontSize: '.82rem' } },
        h('strong', { style: { color: 'var(--tekst-2)' } }, x.graense.beskrivelse),
        x.graenseVaerdi !== undefined ? ` (grænse ${x.tekst})` : '',
        x.ok === null ? ' – udfyld parameter' : '',
        ' · ', x.graense.kilder.map(k => kildeTekst(data.kilder, k)).join(' · ')));
    }
    if (v.status === 'ingen-graense') tilfoejTil(resultat, h('div.kilde', 'Ingen grænseværdi fundet i kilderne for delens periode og jordingssystem. Se docs/huller.md.'));
    if (maal?.jording && f.bolig.jording !== 'ukendt' && !maal.jording.includes(f.bolig.jording)) {
      tilfoejTil(resultat, h('div.kilde', `Målingen hører til ${maal.jording.join('/')}-systemer; boligen er angivet som ${f.bolig.jording}.`));
    }
  }

  const paramHolder = h('div.felt-raekke');
  function tegnParams() {
    tom(paramHolder);
    m.params ??= {};
    for (const p of PARAM_FELTER[m.type] || []) {
      if (m.params[p.k] === undefined) m.params[p.k] = p.std;
      const fid = `p-${m.id}-${p.k}`;
      tilfoejTil(paramHolder, h('div.felt', { style: { marginBottom: 0 } },
        h('label', { for: fid }, `${p.navn} (${p.enhed})`),
        h('input', { id: fid, type: 'text', inputmode: 'decimal', value: m.params[p.k] ?? '', oninput: (e) => { m.params[p.k] = e.target.value; T.aendret(); opdaterResultat(); } }),
        p.hjaelp ? h('span.hjaelp', p.hjaelp) : null));
    }
  }

  const maal = () => data.maalinger.find(x => x.id === m.type);
  const enhed = h('span.lille-tekst', maal()?.enhed || '');
  tilfoejTil(kort, 
    h('div.felt-raekke',
      h('div.felt', { style: { marginBottom: 0 } }, h('label', { for: 'md-' + m.id }, 'Del'),
        h('select', { id: 'md-' + m.id, onchange: (e) => { m.delId = e.target.value; T.aendret(); opdaterResultat(); } },
          f.dele.map(d => h('option', { value: d.id, selected: d.id === m.delId }, `${d.navn} (${delAarTekst(d, f.bolig)})`)))),
      h('div.felt', { style: { marginBottom: 0 } }, h('label', { for: 'ms-' + m.id }, 'Gruppe / sted'),
        h('input', { id: 'ms-' + m.id, type: 'text', value: m.sted || '', placeholder: 'fx Gruppe 3 eller Samlet', oninput: (e) => { m.sted = e.target.value; T.aendret(); } }))),
    h('div.felt-raekke',
      h('div.felt', { style: { marginBottom: 0 } }, h('label', { for: 'mt-' + m.id }, 'Måling'),
        h('select', {
          id: 'mt-' + m.id, onchange: (e) => { m.type = e.target.value; enhed.textContent = maal()?.enhed || ''; T.aendret(); tegnParams(); opdaterResultat(); },
        }, data.maalinger.map(x => h('option', { value: x.id, selected: x.id === m.type }, x.navn)))),
      h('div.felt', { style: { marginBottom: 0 } }, h('label', { for: 'mv-' + m.id }, 'Værdi ', enhed),
        h('input', { id: 'mv-' + m.id, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: m.vaerdi ?? '', oninput: (e) => { m.vaerdi = e.target.value; T.aendret(); opdaterResultat(); } }))),
    paramHolder,
    resultat,
    h('div.knap-raekke.hoejre', h('button.knap.lille.diskret', {
      type: 'button', onclick: async () => {
        if (!(await bekraeft('Slet målingen?', { ja: 'Slet', farlig: true }))) return;
        f.maalinger = f.maalinger.filter(x => x.id !== m.id); T.aendret({ straks: true }); gentegnListe();
      },
    }, ikon('slet', 16), 'Slet')),
  );
  tegnParams();
  opdaterResultat();
  return kort;
}

export function visMaalinger(rod, app) {
  const { T } = app;
  const f = T.hent();
  const liste = h('div');
  function tegn() {
    tom(liste);
    if (!f.maalinger.length) tilfoejTil(liste, h('div.tom-tilstand', 'Ingen målinger endnu. Målinger er helt valgfrie.'));
    for (const m of f.maalinger) tilfoejTil(liste, maalingKort(app, f, m, tegn));
  }
  tilfoejTil(rod, 
    h('div.side-hoved',
      h('div', h('h1', 'Målinger'), h('p.under', 'Valgfrit. Hver værdi vurderes straks mod grænsen for delens periode.')),
      h('button.knap.primaer', {
        type: 'button', onclick: () => {
          const sidste = f.maalinger[f.maalinger.length - 1];
          f.maalinger.push({ id: id(), delId: sidste?.delId || f.dele[0].id, sted: '', type: sidste?.type || 'isolation', vaerdi: '', params: {} });
          T.aendret(); tegn();
          liste.lastElementChild?.querySelector('input[inputmode="decimal"]')?.focus();
        },
      }, ikon('plus', 18), 'Tilføj måling')),
    h('div.info-boks', { style: { marginBottom: '12px' } },
      `Jordingssystem: ${f.bolig.jording === 'ukendt' ? 'ukendt (alle grænser vises)' : f.bolig.jording}. Komma og punktum accepteres som decimaltegn.`),
    liste,
  );
  tegn();
}
