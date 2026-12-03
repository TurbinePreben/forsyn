// Regelmotor for Forsyn og opslag i elregler. Ren JavaScript uden DOM, så den kan testes med `node --test`.
// Al viden ligger i data/*.json – motoren afgør kun hvilke regler der gælder hvornår.
//
// Datoer er strenge på formen "YYYY-MM-DD" og sammenlignes leksikografisk.

/** @typedef {{fra:string, til:string}} Interval */

const MIN_DATO = '0000-01-01';
const MAX_DATO = '9999-12-31';

// ---------- Dato-hjælpere ----------

export function pad(n, l = 2) { return String(n).padStart(l, '0'); }

/** Plus/minus dage på en ISO-dato. */
export function plusDage(dato, dage) {
  const d = new Date(dato + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dage);
  return d.toISOString().slice(0, 10);
}

/** I dag som ISO-dato (kan overstyres i tests). */
export function idag() { return new Date().toISOString().slice(0, 10); }

/**
 * Lav et datointerval ud fra årstal og evt. måned.
 * Accepterer også en færdig ISO-dato ("YYYY-MM-DD") eller et tal/streng med år.
 * @returns {Interval}
 */
export function interval(aar, maaned) {
  if (typeof aar === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(aar)) return { fra: aar, til: aar };
  const y = Number(aar);
  if (!Number.isInteger(y) || y < 1800 || y > 2200) throw new Error('Ugyldigt årstal: ' + aar);
  if (maaned) {
    const m = Number(maaned);
    if (!Number.isInteger(m) || m < 1 || m > 12) throw new Error('Ugyldig måned: ' + maaned);
    const sidste = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { fra: `${y}-${pad(m)}-01`, til: `${y}-${pad(m)}-${pad(sidste)}` };
  }
  return { fra: `${y}-01-01`, til: `${y}-12-31` };
}

function overlapper(aFra, aTil, bFra, bTil) {
  return (aFra ?? MIN_DATO) <= (bTil ?? MAX_DATO) && (bFra ?? MIN_DATO) <= (aTil ?? MAX_DATO);
}

function inden(dato, fra, til) {
  return (fra ?? MIN_DATO) <= dato && dato <= (til ?? MAX_DATO);
}

function clamp(dato, fra, til) {
  if (fra && dato < fra) return fra;
  if (til && dato > til) return til;
  return dato;
}

export function formatDato(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${Number(d)}.${Number(m)}.${y}`;
}

// ---------- Motor ----------

/**
 * Opret en regelmotor ud fra data.
 * @param {object} data { regelsaet, regler, graenser, maalinger, kategorier, deltyper, kilder }
 *   - regelsaet: array (data/regelsaet.json .regelsaet)
 *   - regler: flad array af alle regelversioner (alle filer i data/regler/)
 *   - graenser / maalinger / parametre: fra data/graensevaerdier.json
 *   - kategorier: data/kategorier.json (hele objektet)
 *   - deltyper: data/deltyper.json (hele objektet)
 * @param {object} [opt] { idag: "YYYY-MM-DD" } – til tests
 */
export function opretMotor(data, opt = {}) {
  const regelsaet = [...(data.regelsaet || [])].sort((a, b) => (a.gyldigFra || '').localeCompare(b.gyldigFra || ''));
  const regler = data.regler || [];
  const graenser = data.graenser || [];
  const maalinger = data.maalinger || [];
  const iDag = opt.idag || idag();
  const rsById = new Map(regelsaet.map(r => [r.id, r]));
  const deltyper = data.deltyper?.deltyper || [];
  const deltypeById = new Map(deltyper.map(d => [d.id, d]));

  // Rækkefølge for tjekpunkter = første forekomst i data.
  const tjekOrden = new Map();
  regler.forEach((r, i) => { if (!tjekOrden.has(r.tjekpunkt)) tjekOrden.set(r.tjekpunkt, i); });

  /**
   * Regelsæt der lovligt måtte bruges på en dato eller i et interval.
   * @param {string|number|Interval} dato  ISO-dato, år, eller {fra,til}
   * @param {{projektFoer?:boolean}} [o]  projektFoer: delen var færdigprojekteret/påbegyndt før skæringsdatoen
   * @returns {Array<object>} regelsæt (med feltet 'forlaenget' sat hvis kun gyldigt via forlængelse)
   */
  function gaeldendeRegelsaet(dato, o = {}) {
    const iv = typeof dato === 'object' && dato ? dato : interval(dato);
    const ud = [];
    for (const r of regelsaet) {
      if (overlapper(r.gyldigFra, r.gyldigTil, iv.fra, iv.til)) {
        ud.push({ ...r, forlaenget: false });
      } else if (o.projektFoer && r.forlaengelse && r.gyldigTil &&
        overlapper(plusDage(r.gyldigTil, 1), r.forlaengelse.til, iv.fra, iv.til)) {
        ud.push({ ...r, forlaenget: true });
      }
    }
    return ud;
  }

  /** Datoer hvor Håndbogens krav skal aflæses for en enkelt dag (én pr. gældende regelsæt). */
  function vurderingsdatoerDag(dag, o) {
    const sets = gaeldendeRegelsaet({ fra: dag, til: dag }, o);
    if (!sets.length) return { datoer: [dag], sets };
    const datoer = new Set();
    for (const r of sets) {
      const kf = r.kravFra ?? r.gyldigFra;
      const kt = r.kravTil ?? r.gyldigTil;
      datoer.add(clamp(dag, kf, kt));
    }
    return { datoer: [...datoer], sets };
  }

  // Alle datoer hvor noget skifter (regelversioner og regelsæt) – bruges når kun årstallet kendes.
  const skifteDatoer = (() => {
    const s = new Set();
    for (const r of regler) {
      if (r.gyldigFra) s.add(r.gyldigFra);
      if (r.gyldigTil) s.add(plusDage(r.gyldigTil, 1));
    }
    for (const r of regelsaet) {
      for (const k of [r.gyldigFra, r.kravFra]) if (k) s.add(k);
      for (const k of [r.gyldigTil, r.kravTil, r.forlaengelse?.til]) if (k) s.add(plusDage(k, 1));
    }
    return [...s].sort();
  })();

  /**
   * Vurderingsdatoer for et interval: alle dage hvor reglerne kan være forskellige.
   * @returns {{datoer:string[], sets:object[], overgang:boolean, skifteaar:boolean}}
   */
  function vurderingsdatoer(iv, o = {}) {
    const kandidater = new Set([iv.fra, iv.til]);
    for (const d of skifteDatoer) if (d > iv.fra && d <= iv.til) kandidater.add(d);
    const datoer = new Set();
    const setIds = new Map();
    let overgang = false;
    for (const k of kandidater) {
      const r = vurderingsdatoerDag(k, o);
      r.datoer.forEach(d => datoer.add(d));
      r.sets.forEach(s => setIds.set(s.id, s));
      if (r.sets.length > 1) overgang = true;
    }
    return { datoer: [...datoer].sort(), sets: [...setIds.values()], overgang, skifteaar: kandidater.size > 2 };
  }

  function betingelserOk(r, ctx) {
    const b = r.betingelser;
    if (!b) return true;
    const bolig = ctx.boligInterval;
    if (b.boligOpfoertFoer && bolig && !(bolig.fra < b.boligOpfoertFoer)) return false;
    if (b.boligOpfoertFra && bolig && !(bolig.til >= b.boligOpfoertFra)) return false;
    if (b.boligtyper && ctx.boligtype && !b.boligtyper.includes(ctx.boligtype)) return false;
    if (b.ikkeBoligtyper && ctx.boligtype && b.ikkeBoligtyper.includes(ctx.boligtype)) return false;
    return true;
  }

  function passerRum(r, rumType, delType) {
    if (!r.rumTyper?.includes(rumType)) return false;
    if (r.delTyper && delType && !r.delTyper.includes(delType)) return false;
    return true;
  }

  /**
   * Find den dato/det interval en del (og evt. et rum i den) skal vurderes efter.
   * @param {object} del  { type, aar, maaned, projektFoer, tavle:{aendring, oprindeligtAar} }
   * @param {object} bolig { aar, maaned }
   * @param {string} [rumType]
   */
  function delInterval(del, bolig, rumType) {
    const noter = [];
    let aar = del?.aar;
    let maaned = del?.maaned;
    let aarAntaget = false;
    if (aar === null || aar === undefined || aar === '' || aar === 'ukendt') {
      aar = bolig.aar; maaned = bolig.maaned; aarAntaget = true;
      noter.push('Årstal ukendt – boligens opførelsesår er brugt (år antaget).');
    }
    let iv = interval(aar, maaned);
    if (del?.type === 'tavle' && rumType === 'tavle' && del.tavle?.aendring === 'inden') {
      if (iv.fra >= '2017-07-01' && del.tavle.oprindeligtAar) {
        iv = interval(del.tavle.oprindeligtAar);
        noter.push(`Tavlen er ændret inden for eksisterende kapsling: vurderes efter tavlens oprindelige år (${del.tavle.oprindeligtAar}), BEK 1082 § 68, stk. 1.`);
      } else if (iv.fra >= '2017-07-01') {
        noter.push('Tavlen er ændret inden for eksisterende kapsling: angiv tavlens oprindelige år (BEK 1082 § 68, stk. 1). Indtil da bruges ændringsåret.');
      } else {
        noter.push('Ændring inden for kapsling før 1.7.2017: BEK 1082 § 68 gjaldt ikke endnu; ændringen vurderes efter ændringsåret (HB 6.4: udført eller omlagt).');
      }
    } else if (del?.type === 'tavle' && rumType === 'tavle' && del.tavle?.aendring === 'uden') {
      noter.push('Udvidet uden for eksisterende kapsling: betragtes som ny tavle (BEK 1082 § 68, stk. 2).');
    } else if (del?.type === 'tavle' && rumType === 'tavle' && del.tavle?.aendring === 'flyttet') {
      noter.push('Flyttet tavle: skal opfylde reglerne på flytningstidspunktet (BEK 1082 § 68, stk. 3).');
    }
    return { iv, aarAntaget, noter };
  }

  /**
   * Relevante tjekpunkter for ét rum i en del.
   * @returns {{tjekpunkter:Array, regelsaet:Array, overgang:boolean, aarAntaget:boolean, noter:string[], interval:Interval}}
   */
  function reglerForRum(rumType, del, bolig, o = {}) {
    const { iv, aarAntaget, noter } = delInterval(del, bolig, rumType);
    const vd = vurderingsdatoer(iv, { projektFoer: !!del?.projektFoer });
    const ctx = {
      boligInterval: bolig?.aar ? interval(bolig.aar, bolig.maaned) : null,
      boligtype: bolig?.type,
    };
    const dagIdag = o.idag || iDag;
    const grupper = new Map();
    const tilfoej = (r, kilde) => {
      let g = grupper.get(r.tjekpunkt);
      if (!g) { g = { tjekpunkt: r.tjekpunkt, versioner: new Map(), kilder: new Set() }; grupper.set(r.tjekpunkt, g); }
      g.versioner.set(r.id, r);
      g.kilder.add(kilde);
    };
    for (const r of regler) {
      if (!passerRum(r, rumType, del?.type) || !betingelserOk(r, ctx)) continue;
      if (r.tilbagevirkende) {
        if (inden(dagIdag, r.gyldigFra, r.gyldigTil)) tilfoej(r, 'tilbagevirkende');
        continue;
      }
      if (vd.datoer.some(d => inden(d, r.gyldigFra, r.gyldigTil))) tilfoej(r, 'udfoerelse');
    }
    const tjekpunkter = [];
    for (const g of grupper.values()) {
      const versioner = [...g.versioner.values()].sort((a, b) => (a.gyldigFra || '').localeCompare(b.gyldigFra || ''));
      const tilbagevirkende = versioner.some(v => v.tilbagevirkende);
      // Nugældende krav (HB 8.1: kun fejl hvis både nugældende og tidligere krav er overtrådt)
      let nugaeldende = null;
      if (!tilbagevirkende) {
        nugaeldende = regler.find(r => r.tjekpunkt === g.tjekpunkt && !r.tilbagevirkende &&
          passerRum(r, rumType, del?.type) && betingelserOk(r, ctx) && inden(dagIdag, r.gyldigFra, r.gyldigTil)) || null;
        if (nugaeldende && versioner.some(v => v.id === nugaeldende.id)) nugaeldende = null;
      }
      const alternativ = versioner.length > 1;
      const nyeste = versioner[versioner.length - 1];
      tjekpunkter.push({
        tjekpunkt: g.tjekpunkt,
        punkt: nyeste.punkt,
        emne: nyeste.emne,
        spoergsmaal: nyeste.spoergsmaal,
        versioner,
        alternativ,
        aarsag: alternativ ? (vd.overgang ? 'overgang' : 'skifteaar') : null,
        nugaeldende,
        tilbagevirkende,
        standardKategori: versioner.find(v => v.standardKategori)?.standardKategori || null,
        noegle: g.tjekpunkt,
      });
    }
    tjekpunkter.sort((a, b) => (tjekOrden.get(a.tjekpunkt) ?? 0) - (tjekOrden.get(b.tjekpunkt) ?? 0));
    return { tjekpunkter, regelsaet: vd.sets, overgang: vd.overgang, aarAntaget, noter, interval: iv, vurderingsdatoer: vd.datoer };
  }

  /**
   * Relevante regler for en deltype og et år (alle deltypens standardrum).
   * @param {string} delType
   * @param {number|string} aar  år eller "ukendt"
   * @param {object} [o] { bolig:{aar,type}, maaned, projektFoer, tavle, rum:[rumTyper] }
   * @returns {{rum:Array<{rumType, ...reglerForRum}>, regelsaet:Array, overgang:boolean, aarAntaget:boolean}}
   */
  function reglerForDel(delType, aar, o = {}) {
    const dt = deltypeById.get(delType);
    if (!dt) throw new Error('Ukendt deltype: ' + delType);
    const bolig = o.bolig || { aar: aar === 'ukendt' || aar == null ? o.boligAar : aar };
    const del = { type: delType, aar, maaned: o.maaned, projektFoer: o.projektFoer, tavle: o.tavle };
    const rumTyper = o.rum || dt.standardRum;
    const rum = rumTyper.map(rt => ({ rumType: rt, ...reglerForRum(rt, del, bolig, o) }));
    const sets = new Map();
    rum.forEach(r => r.regelsaet.forEach(s => sets.set(s.id, s)));
    return {
      rum,
      regelsaet: [...sets.values()],
      overgang: rum.some(r => r.overgang),
      aarAntaget: rum.some(r => r.aarAntaget),
      tjekpunkter: rum.flatMap(r => r.tjekpunkter),
    };
  }

  /** Alle versioner af et tjekpunkt, sorteret – til tidslinjen i Opslag. */
  function tidslinje(tjekpunkt) {
    return regler.filter(r => r.tjekpunkt === tjekpunkt)
      .sort((a, b) => (a.gyldigFra || '').localeCompare(b.gyldigFra || ''));
  }

  /** Tilbagevirkende krav der er trådt i kraft efter en dato (påvirker om noget 'stadig er lovligt'). */
  function tilbagevirkendeEfter(dato, rumTyper) {
    return regler.filter(r => r.tilbagevirkende && (r.gyldigFra || MIN_DATO) > dato &&
      inden(iDag, r.gyldigFra, r.gyldigTil) && (!rumTyper || r.rumTyper.some(t => rumTyper.includes(t))));
  }

  /**
   * Opslag: krav for et tjekpunkt på et givet år (uden at starte et forsyn).
   */
  function opslag(tjekpunkt, aar, o = {}) {
    const iv = interval(aar, o.maaned);
    const vd = vurderingsdatoer(iv, o);
    const alle = tidslinje(tjekpunkt);
    const ctx = { boligInterval: o.boligAar ? interval(o.boligAar) : null, boligtype: o.boligtype };
    const dengang = alle.filter(r => !r.tilbagevirkende && betingelserOk(r, ctx) && vd.datoer.some(d => inden(d, r.gyldigFra, r.gyldigTil)));
    const nu = alle.filter(r => betingelserOk(r, ctx) && inden(iDag, r.gyldigFra, r.gyldigTil));
    const tilbage = alle.filter(r => r.tilbagevirkende && inden(iDag, r.gyldigFra, r.gyldigTil) && (r.gyldigFra || MIN_DATO) > iv.fra);
    return { dengang, nu, tilbagevirkende: tilbage, regelsaet: vd.sets, overgang: vd.overgang, tidslinje: alle };
  }

  // ---------- Målinger ----------

  function tal(v) {
    if (v === null || v === undefined) return NaN;
    if (typeof v === 'number') return v;
    const s = String(v).trim().replace(/\s/g, '').replace(',', '.');
    if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return NaN;
    return Number(s);
  }

  function beregnGraense(g, params) {
    const p = (x) => typeof x === 'number' ? x : tal(params?.[x]);
    switch (g.type) {
      case 'min': return { vaerdi: g.vaerdi, ok: (v) => v >= g.vaerdi, tegn: '≥' };
      case 'max': return { vaerdi: g.vaerdi, ok: (v) => v <= g.vaerdi, tegn: '≤' };
      case 'maxParam': { const x = p(g.param); return Number.isFinite(x) && x > 0 ? { vaerdi: x, ok: (v) => v <= x, tegn: '≤' } : null; }
      case 'minParam': { const x = p(g.param); return Number.isFinite(x) && x > 0 ? { vaerdi: x, ok: (v) => v >= x, tegn: '≥' } : null; }
      case 'maxBroek': {
        const t = p(g.taeller), n = p(g.naevner);
        if (!Number.isFinite(t) || !Number.isFinite(n) || n <= 0) return null;
        const x = t / n;
        return { vaerdi: x, ok: (v) => v <= x, tegn: '≤' };
      }
      default: return null;
    }
  }

  /**
   * Vurdér en måling mod grænseværdien for den relevante periode.
   * @param {string} type  målingstype (fx 'isolation')
   * @param {number|string} vaerdi
   * @param {number|string} aar  delens år (eller ISO-dato)
   * @param {'TT'|'TN'|'ukendt'} jordingssystem
   * @param {object} [params] fx { IdN_A: 0.03, IdN_mA: 30, Ia_A: 80, U0_V: 230 }
   * @param {object} [o] { projektFoer, maaned }
   * @returns {{status:'ok'|'ikke-ok'|'ingen-graense'|'ugyldig'|'mangler-parameter', vurderinger:Array, tekst:string}}
   */
  function vurderMaaling(type, vaerdi, aar, jordingssystem, params = {}, o = {}) {
    const m = maalinger.find(x => x.id === type);
    if (!m) return { status: 'ugyldig', vurderinger: [], tekst: 'Ukendt målingstype' };
    const v = tal(vaerdi);
    if (!Number.isFinite(v) || v < 0) return { status: 'ugyldig', vurderinger: [], tekst: 'Ingen gyldig værdi' };
    let iv;
    try { iv = typeof aar === 'object' && aar ? aar : interval(aar, o.maaned); } catch { return { status: 'ugyldig', vurderinger: [], tekst: 'Ugyldigt årstal' }; }
    const setIds = new Set(gaeldendeRegelsaet(iv, o).map(s => s.id));
    const relevante = graenser.filter(g => g.maaling === type &&
      (!g.jording || !jordingssystem || jordingssystem === 'ukendt' || g.jording.includes(jordingssystem)) &&
      (g.regelsaet ? setIds.has(g.regelsaet) : true) &&
      overlapper(g.gyldigFra, g.gyldigTil, iv.fra, iv.til));
    if (!relevante.length) return { status: 'ingen-graense', vurderinger: [], tekst: 'Ingen grænse fundet for perioden' };
    const vurderinger = relevante.map(g => {
      const b = beregnGraense(g.graense, params);
      if (!b) return { graense: g, ok: null, tekst: g.beskrivelse + ' – mangler parameter' };
      const ok = b.ok(v);
      return { graense: g, ok, graenseVaerdi: b.vaerdi, tekst: `${b.tegn} ${rund(b.vaerdi)} ${m.enhed}`, kilder: g.kilder };
    });
    const evalueret = vurderinger.filter(x => x.ok !== null);
    let status;
    if (!evalueret.length) status = 'mangler-parameter';
    else if (evalueret.some(x => x.ok)) status = 'ok';
    else status = 'ikke-ok';
    const tekst = status === 'ok' ? 'OK' : status === 'ikke-ok' ? 'Ikke OK' : 'Mangler parameter';
    return { status, vurderinger, tekst, overgang: setIds.size > 1 };
  }

  function rund(x) {
    if (Math.abs(x) >= 100) return String(Math.round(x));
    return String(Math.round(x * 100) / 100).replace('.', ',');
  }

  return {
    gaeldendeRegelsaet, reglerForDel, reglerForRum, vurderMaaling, tidslinje, opslag,
    tilbagevirkendeEfter, delInterval, vurderingsdatoer,
    regelsaetById: (id) => rsById.get(id),
    get regler() { return regler; },
    get iDag() { return iDag; },
  };
}
