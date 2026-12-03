// Indlæser alle datafiler. Virker både i browseren (fetch) og i Node (via en 'hent'-funktion).

/**
 * @param {(sti:string)=>Promise<any>} hent  funktion der returnerer parset JSON for en sti relativt til projektroden
 */
export async function indlaesData(hent) {
  const [regelsaetFil, kategorier, deltyper, kilder, graenseFil, index] = await Promise.all([
    hent('data/regelsaet.json'),
    hent('data/kategorier.json'),
    hent('data/deltyper.json'),
    hent('data/kilder.json'),
    hent('data/graensevaerdier.json'),
    hent('data/regler/_index.json'),
  ]);
  const filer = await Promise.all(index.filer.map(f => hent('data/regler/' + f)));
  const regler = [];
  filer.forEach((fil, i) => {
    for (const r of fil.regler) regler.push({ ...r, emne: r.emne || fil.emne, _fil: index.filer[i] });
  });
  return {
    regelsaet: regelsaetFil.regelsaet,
    regler,
    emner: filer.map((f, i) => ({ id: f.emne, navn: f.navn, fil: index.filer[i] })),
    graenser: graenseFil.graenser,
    maalinger: graenseFil.maalinger,
    parametre: graenseFil.parametre,
    kategorier,
    deltyper,
    kilder: kilder.kilder,
  };
}

/** Browser-variant. */
export function hentFetch(base = '') {
  return async (sti) => {
    const r = await fetch(base + sti, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`Kunne ikke hente ${sti} (${r.status})`);
    return r.json();
  };
}
