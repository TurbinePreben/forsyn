// Samler tjekpunkter og svar for hele forsynet. Ren logik (ingen DOM) – bruges af oversigt og PDF.

export function delTilMotor(del, bolig) {
  return {
    type: del.type,
    aar: del.foelgerBolig ? bolig.aar : del.aar,
    maaned: del.foelgerBolig ? bolig.maaned : del.maaned,
    projektFoer: !!del.projektFoer,
    tavle: del.tavle,
  };
}

export function boligTilMotor(bolig) {
  return { aar: bolig.aar, maaned: bolig.maaned, type: bolig.type };
}

/** Tjekpunkter for ét rum (med cache pr. kald). */
export function tjekForRum(motor, forsyn, del, rum) {
  if (!forsyn.bolig?.aar) return null;
  return motor.reglerForRum(rum.type, delTilMotor(del, forsyn.bolig), boligTilMotor(forsyn.bolig));
}

/** Kategoriens alvor (højere = mere alvorlig). */
export function alvor(kategorier, kat) {
  return kategorier.kategorier.find(k => k.id === kat)?.alvor ?? 0;
}

/**
 * Opsummering af hele forsynet.
 * @returns {{ dele:Array, taeller:{ok,fejl,vedikke,ir,ubesvaret,total}, fejl:Array, vedikke:Array, pr_kategori:Object }}
 */
export function opsummer(motor, forsyn, kategorier) {
  const taeller = { ok: 0, fejl: 0, vedikke: 0, ir: 0, ubesvaret: 0, total: 0 };
  const fejl = [];
  const vedikke = [];
  const pr_kategori = {};
  const dele = [];
  if (!forsyn?.bolig?.aar) return { dele, taeller, fejl, vedikke, pr_kategori };
  for (const del of forsyn.dele) {
    const delT = { ok: 0, fejl: 0, vedikke: 0, ir: 0, ubesvaret: 0, total: 0 };
    const rumListe = [];
    let aarAntaget = false;
    for (const rum of del.rum) {
      const res = tjekForRum(motor, forsyn, del, rum);
      if (!res) continue;
      aarAntaget ||= res.aarAntaget;
      const rumT = { ok: 0, fejl: 0, vedikke: 0, ir: 0, ubesvaret: 0, total: 0 };
      for (const t of res.tjekpunkter) {
        const s = forsyn.svar?.[del.id]?.[rum.id]?.[t.tjekpunkt];
        const st = s?.status || 'ubesvaret';
        for (const c of [taeller, delT, rumT]) { c[st]++; c.total++; }
        const post = { del, rum, tjek: t, svar: s, aarAntaget: res.aarAntaget, regelsaet: res.regelsaet };
        if (st === 'fejl') {
          const kat = s.kategori || kategorier.standardKategori;
          post.kategori = kat;
          post.alvor = alvor(kategorier, kat);
          fejl.push(post);
          pr_kategori[kat] = (pr_kategori[kat] || 0) + 1;
        } else if (st === 'vedikke') vedikke.push(post);
      }
      rumListe.push({ rum, res, taeller: rumT });
    }
    dele.push({ del, rum: rumListe, taeller: delT, aarAntaget });
  }
  const delIndex = new Map(forsyn.dele.map((d, i) => [d.id, i]));
  fejl.sort((a, b) => (b.alvor - a.alvor) || (delIndex.get(a.del.id) - delIndex.get(b.del.id)));
  return { dele, taeller, fejl, vedikke, pr_kategori };
}

export function kildeTekst(kilderKatalog, k) {
  const doc = kilderKatalog.find(x => x.id === k.dokument);
  return `${doc ? doc.kort : k.dokument}, ${k.henvisning}, s. ${k.side}`;
}

export function periodeTekst(v, formatDato) {
  const fra = v.gyldigFra ? (v.praecision === 'aar' ? v.gyldigFra.slice(0, 4) : formatDato(v.gyldigFra)) : null;
  const til = v.gyldigTil ? formatDato(v.gyldigTil) : null;
  if (fra && til) return `${fra} – ${til}`;
  if (fra) return `fra ${fra}`;
  if (til) return `til ${til}`;
  return 'alle årgange';
}
