import { tilfoejTil, h, bekraeft, toast } from './dom.js';
import { formatDato } from './regler.js';

export function visStart(rod, app) {
  const { T } = app;
  const kladde = T.kladdeInfo();

  const filInput = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async (e) => {
      const fil = e.target.files?.[0];
      e.target.value = '';
      if (!fil) return;
      if (T.harKladde() && !(await bekraeft('Åbning af filen erstatter den nuværende kladde. Fortsæt?', { ja: 'Åbn fil' }))) return;
      try {
        await T.aabnFil(fil);
        toast('Forsynet er åbnet.');
        app.gaa('#/dele');
      } catch (err) { toast(err.message, 'advarsel'); }
    },
  });

  async function nyt() {
    if (T.harKladde() && !(await bekraeft('Der er allerede en kladde. Et nyt forsyn sletter den. Gem den evt. som fil først.', { ja: 'Start nyt', farlig: true }))) return;
    T.sletKladde();
    T.nytForsyn(app.data.deltyper);
    app.gaa('#/bolig');
  }

  tilfoejTil(rod, 
    h('div.side-hoved', h('div',
      h('h1', 'Forsyn og opslag i elregler'),
      h('p.under', 'Forsyn af boligens elinstallation efter de regler, der gjaldt da hver del blev udført.'))),

    kladde ? h('div.kort', { style: { borderColor: 'var(--accent)' } },
      h('h2', 'Kladde'),
      h('p', h('strong', kladde.adresse || 'Uden adresse'), kladde.aar ? ` · opført ${kladde.aar}` : '',
        h('br'), h('span.lille-tekst', 'Senest ændret ' + (kladde.opdateret ? formatDato(kladde.opdateret.slice(0, 10)) + ' kl. ' + kladde.opdateret.slice(11, 16) : ''))),
      h('div.knap-raekke',
        h('a.knap.primaer', { href: '#/dele' }, 'Fortsæt'),
        kladde.aar ? h('button.knap.sekundaer', { type: 'button', onclick: (e) => app.hentPdf(e.currentTarget) }, 'Hent PDF') : null,
        h('button.knap.sekundaer', { type: 'button', title: 'Gem som JSON-fil, der kan åbnes igen', onclick: () => { T.gemSomFil(); toast('Forsynet er gemt som fil.'); } }, 'Gem som fil'),
        h('button.knap.farlig', {
          type: 'button', onclick: async () => {
            if (await bekraeft('Slet kladden? Det kan ikke fortrydes. Gem den evt. som fil først.', { ja: 'Slet kladde', farlig: true })) {
              T.sletKladde(); toast('Kladden er slettet.'); app.render();
            }
          },
        }, 'Slet kladde'))) : null,

    h('div.start-knapper',
      h('button.start-knap' + (kladde ? '' : '.primaer'), { type: 'button', onclick: nyt },
        h('strong', 'Nyt forsyn'), h('span', 'Bolig, dele med årstal, gennemgang og PDF.')),
      h('button.start-knap', { type: 'button', onclick: () => filInput.click() },
        h('strong', 'Åbn forsyn (fil)'), h('span', 'Fortsæt et forsyn gemt på en anden enhed.')),
      h('a.start-knap', { href: '#/opslag' },
        h('strong', 'Opslag'), h('span', 'Hvad var kravet i et givent år – og gælder det stadig?'))),
    filInput,

    h('div.sektion',
      h('h2', 'Om reglerne'),
      h('div.kort',
        h('p.lille-tekst', 'Hvert krav har en kildehenvisning. Kilderne er Håndbog for elsyn (Erhvervsstyrelsen, juni 2026), BEK 1082/2016, Stærkstrømsbekendtgørelsen afsnit 6 med ændringer, Elektriske installationer 1993 og DS/HD 60364. Kravene er gengivet kort med egne ord – slå op i kilden ved tvivl.'),
        h('p.lille-tekst', { style: { marginBottom: 0 } }, 'Forsyn og opslag i elregler gemmer kun i denne browser. Intet sendes nogen steder hen.'))),
  );
}
