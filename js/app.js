import { heute, istDatum, langesDatum, vorText } from './datum.js';
import { alsBedarf, mengenText } from './mengen.js';
import { FILTER, SORTIERUNG, mitVerlauf, waehleAus } from './rezepte.js';
import * as Z from './zustand.js';
import * as speicher from './speicher.js';
import { ausKarten, gleicherZustand, unterschied, vereine, wendeAn } from './abgleich.js';
import { verbinde } from './cloud.js';

const $ = (auswahl) => document.querySelector(auswahl);
const h = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const neueId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const symbol = (pfad) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${pfad}"/></svg>`;
const PLUS = symbol('M12 5v14M5 12h14');
const MINUS = symbol('M5 12h14');
const HAKEN = symbol('M5 13l4.5 4.5L19 7');
const KREUZ = symbol('M6 6l12 12M18 6L6 18');

let rezepte = [];
let zutaten = {};
let art = speicher.hat('gemeinsam') ? 'gemeinsam' : 'lokal';
let zustand = speicher.laden(art);
let cloud = null;       // erst da, wenn Firebase geladen ist
let bereit = false;     // erster gemeinsamer Stand ist angekommen
let wartend = [];       // Änderungen, die davor gemacht wurden
let nutzer = null;
let gesperrt = false;   // angemeldet, aber laut Zugriffsregeln nicht freigegeben
let unterwegs = false;  // noch nicht beim Server angekommen
let suche = { suche: '', filter: [], sortierung: 'laengste' };
let portionen = {}; // im Rezept eingestellt, aber noch nicht geplant

const ansicht = $('#ansicht');
const sichtbar = () => rezepte.filter((r) => !Z.istGeloescht(zustand, r));
const geloeschte = () => rezepte.filter((r) => Z.istGeloescht(zustand, r));
const finde = (id) => mitVerlauf(rezepte, zustand.verlauf, heute()).find((r) => r.id === id);
const portionenVon = (r) => zustand.auswahl[r.id]?.portionen ?? portionen[r.id] ?? r.portionen;

/* ---------- Bausteine ---------- */

function teller(r, klasse = '') {
  const farben = [...new Set(r.zutaten.filter((z) => !zutaten[z.zutat].vorrat).map((z) => zutaten[z.zutat].farbe))];
  const stufen = farben.map((f, i) => `${f} ${(i / farben.length) * 100}% ${((i + 1) / farben.length) * 100}%`);
  return `<div class="teller ${klasse}" aria-hidden="true" style="--farben:conic-gradient(${stufen.join(',') || '#ccc 0 100%'})"></div>`;
}

const neuMarke = (r) => (r.neu ? ' <span class="neu">Neu</span>' : '');
const zuletztText = (r) => (r.zuletzt ? `Zuletzt ${vorText(r.zuletzt, heute())}` : 'Noch nie gekocht');
const eckdaten = (r) => [
  r.zeit && `${r.zeit} Min.`, r.aufwand, { vegan: 'vegan', vegetarisch: 'vegetarisch', fisch: 'mit Fisch', fleisch: 'mit Fleisch' }[r.ernaehrung],
].filter(Boolean).join(' · ');

const portionsWahl = (r, n, kurz) => `<div class="portionen">
  <button class="rund" data-tat="portion" data-id="${r.id}" data-um="-1" aria-label="${h(r.name)}: eine Portion weniger" ${n <= 1 ? 'disabled' : ''}>${MINUS}</button>
  <output>${n} ${kurz ? 'P.' : n === 1 ? 'Portion' : 'Portionen'}</output>
  <button class="rund" data-tat="portion" data-id="${r.id}" data-um="1" aria-label="${h(r.name)}: eine Portion mehr" ${n >= 20 ? 'disabled' : ''}>${PLUS}</button>
</div>`;

const zutatenBlock = (titel, zeilen, faktor) => (zeilen.length ? `<h2>${titel}</h2>
  <ul class="zutaten">${zeilen.map((z) => `<li><b>${z.menge == null ? '' : mengenText(alsBedarf(z, faktor))}</b>
    <span>${h(zutaten[z.zutat].name)}${z.hinweis ? ` <span class="klein">(${h(z.hinweis)})</span>` : ''}</span></li>`).join('')}</ul>` : '');

function verbindungsHinweis() {
  if (gesperrt) {
    return `<div class="hinweis"><p><b>${h(nutzer?.email ?? 'Dieses Konto')} hat noch keinen Zugriff.</b> Die Adresse muss in den Firestore-Regeln stehen.</p>
      <div class="reihe"><button class="knopf" data-tat="erneut">Erneut versuchen</button><button class="knopf" data-tat="abmelden">Abmelden</button></div></div>`;
  }
  if (nutzer || art === 'gemeinsam') return '';
  return `<div class="hinweis"><p>Verlauf und Einkaufsliste liegen nur auf diesem Gerät.</p>
    <button class="knopf" data-tat="anmelden">Mit Google anmelden und teilen</button></div>`;
}

/* ---------- Ansichten ---------- */

function gerichteListe() {
  const treffer = waehleAus(mitVerlauf(sichtbar(), zustand.verlauf, heute()), zutaten, suche);
  $('#anzahl').textContent = treffer.length === 1 ? '1 Gericht' : `${treffer.length} Gerichte`;
  $('#treffer').innerHTML = treffer.map((r) => {
    const drauf = !!zustand.auswahl[r.id];
    return `<li>${teller(r)}
      <div><h3><a href="#rezept/${r.id}">${h(r.name)}</a>${neuMarke(r)}</h3>
        <p>${zuletztText(r)}</p><p class="klein">${eckdaten(r)}</p></div>
      <button class="rund" data-tat="planen" data-id="${r.id}" aria-pressed="${drauf}" aria-label="${h(r.name)} auf die Einkaufsliste">${drauf ? HAKEN : PLUS}</button></li>`;
  }).join('') || '<li class="leer">Kein Gericht passt zu dieser Auswahl. Nimm einen Filter heraus oder ändere die Suche.</li>';
}

const geloeschteListe = () => (geloeschte().length ? `<details class="geloescht"><summary>Gelöschte Gerichte (${geloeschte().length})</summary>
  <ul>${geloeschte().map((r) => `<li><a href="#rezept/${r.id}">${h(r.name)}</a>
    <button class="knopf" data-tat="wiederherstellen" data-id="${r.id}" aria-label="${h(r.name)} wiederherstellen">Wiederherstellen</button></li>`).join('')}</ul></details>` : '');

function zeigeGerichte() {
  if (!sichtbar().length) {
    ansicht.innerHTML = `<header><h1>Was kochen wir?</h1></header>
      <div class="inhalt">${verbindungsHinweis()}<p class="leer">Das Kochbuch ist noch leer. Neue Gerichte kommen über Claude dazu: Schick Zutaten und Mengen oder einen Screenshot, dann erscheinen sie hier.</p>${geloeschteListe()}</div>`;
    return;
  }
  ansicht.innerHTML = `<header><h1>Was kochen wir?</h1>
      <div class="suche"><input id="suche" type="search" placeholder="Gericht oder Zutat" aria-label="Gericht oder Zutat suchen" autocomplete="off" value="${h(suche.suche)}"></div></header>
    <div class="inhalt">${verbindungsHinweis()}
      <div class="filter" role="group" aria-label="Filter">${Object.entries(FILTER).map(([id, [name]]) =>
        `<button data-tat="filter" data-id="${id}" aria-pressed="${suche.filter.includes(id)}">${name}</button>`).join('')}</div>
      <div class="sortierung"><span id="anzahl" class="klein"></span>
        <select id="sortierung" aria-label="Sortierung">${Object.entries(SORTIERUNG).map(([id, [name]]) =>
          `<option value="${id}" ${id === suche.sortierung ? 'selected' : ''}>${name}</option>`).join('')}</select></div>
      <ul class="gerichte" id="treffer"></ul>${geloeschteListe()}</div>`;
  gerichteListe();
}

function zeigeRezept(id) {
  const r = finde(id);
  if (!r) {
    ansicht.innerHTML = '<header><h1>Gericht nicht gefunden</h1></header><div class="inhalt"><p class="leer">Dieses Gericht gibt es nicht mehr. <a href="#gerichte">Zu allen Gerichten</a></p></div>';
    return;
  }
  const n = portionenVon(r);
  const weg = Z.istGeloescht(zustand, r);
  const drauf = !!zustand.auswahl[r.id];
  const tage = zustand.verlauf.filter((v) => v.rezept === id).map((v) => v.datum).sort().reverse();
  ansicht.innerHTML = `<header><a class="zurueck" href="#gerichte">Alle Gerichte</a>
      <div class="rezeptkopf"><div><h1>${h(r.name)}</h1><p>${eckdaten(r)}${neuMarke(r)}</p></div>${teller(r, 'gross')}</div></header>
    <div class="inhalt">
      ${weg ? `<p>Dieses Gericht ist gelöscht.</p><button class="knopf voll" data-tat="wiederherstellen" data-id="${r.id}">Wiederherstellen</button>`
    : `<div class="reihe">${portionsWahl(r, n)}
        <button class="knopf ${drauf ? '' : 'voll'}" data-tat="planen" data-id="${r.id}">${drauf ? 'Von der Einkaufsliste nehmen' : 'Auf die Einkaufsliste'}</button></div>`}
      ${zutatenBlock('Extra einkaufen', r.zutaten.filter((z) => !zutaten[z.zutat].vorrat), n / r.portionen)}
      ${zutatenBlock(Z.BASICS, r.zutaten.filter((z) => zutaten[z.zutat].vorrat), n / r.portionen)}
      ${r.schritte?.length ? `<h2>Zubereitung</h2><ol>${r.schritte.map((s) => `<li>${h(s)}</li>`).join('')}</ol>` : ''}
      ${r.quelle ? `<h2>Zubereitung</h2>${r.quelle.url
    ? `<p>Die Kochschritte stehen im Original.</p><a class="knopf" href="${h(r.quelle.url)}" target="_blank" rel="noopener noreferrer">Bei ${h(r.quelle.name)} öffnen</a>`
    : `<p>Die Kochschritte findest du in ${h(r.quelle.name)} unter „${h(r.name)}“.</p>`}` : ''}
      <section class="kochen"><h2>${r.zuletzt ? `Zuletzt gekocht ${vorText(r.zuletzt, heute())}` : 'Noch nie gekocht'}</h2>
        ${tage.length ? `<p class="klein">${r.wieOft}-mal gekocht: ${tage.slice(0, 5).map((t) => langesDatum(t, { day: 'numeric', month: 'numeric', year: 'numeric' })).join(', ')}${tage.length > 5 ? ' …' : ''}</p>` : ''}
        ${weg ? '' : `<form class="reihe" data-form="gekocht" data-id="${r.id}">
          <input type="date" id="datum" name="datum" aria-label="Gekocht am" required max="${heute()}" value="${heute()}">
          <button class="knopf">Als gekocht eintragen</button></form>`}</section>
      ${weg ? '' : `<p class="aktionen"><button class="knopf" data-tat="loeschen" data-id="${r.id}">Gericht löschen</button></p>`}
    </div>`;
}

function zeigeEinkauf() {
  const liste = Z.einkaufsliste(zustand, rezepte, zutaten);
  const geplant = rezepte.filter((r) => zustand.auswahl[r.id]);
  const zeile = (attribute, e, menge = '', fuer = '') => `<label><input type="checkbox" ${attribute} ${e.erledigt ? 'checked' : ''}>
    <span><span class="name">${h(e.name ?? e.text)}</span>${fuer}</span><span class="menge">${menge}</span></label>`;
  const gruppen = Z.gruppiere(liste);
  const vorrat = gruppen.at(-1)?.eintraege[0].vorrat ? gruppen.pop() : null;
  const zeigeGruppe = (g, hinweis = '') => `<h2>${h(g.titel)}</h2>${hinweis}<div class="liste">${g.eintraege.map((e) =>
    zeile(`data-haken="${e.id}"`, e, h(e.text), geplant.length > 1 ? `<small>${h(e.fuer.join(', '))}</small>` : '')).join('')}</div>`;
  const leer = !geplant.length && !zustand.eigene.length;
  const offen = Z.exportText(zustand, rezepte, zutaten);

  ansicht.innerHTML = `<header><h1>Einkaufsliste</h1>${leer ? '' : `<p>${statusText(liste)}</p>`}</header>
    <div class="inhalt">${verbindungsHinweis()}
      ${geplant.length ? `<ul class="geplant">${geplant.map((r) =>
        `<li><a href="#rezept/${r.id}">${h(r.name)}</a>${portionsWahl(r, zustand.auswahl[r.id].portionen, true)}</li>`).join('')}</ul>` : ''}
      ${leer ? '<p class="leer">Noch leer. Tippe bei einem Gericht auf das Plus, dann stehen hier alle Zutaten, zusammengefasst und nach Abteilung sortiert.</p><a class="knopf voll" href="#gerichte">Gerichte aussuchen</a>' : `
      <div class="reihe aktionen">${navigator.share ? `<button class="knopf voll" data-tat="teilen" ${offen ? '' : 'disabled'}>Liste teilen</button>` : ''}
        <button class="knopf ${navigator.share ? '' : 'voll'}" data-tat="kopieren" ${offen ? '' : 'disabled'}>Als Text kopieren</button></div>`}
      ${gruppen.map((g) => zeigeGruppe(g)).join('')}
      <h2>Außerdem</h2>
      <div class="liste">${zustand.eigene.map((e) => `<div class="eigenes">${zeile(`data-eigen="${e.id}"`, e)}
        <button class="zart" data-tat="eigenWeg" data-id="${e.id}" aria-label="${h(e.text)} löschen">${KREUZ}</button></div>`).join('')}</div>
      <form class="eigen" data-form="eigen"><input name="text" id="eigen" maxlength="80" placeholder="z. B. Spülmittel" aria-label="Weiterer Eintrag" autocomplete="off">
        <button class="knopf">Hinzufügen</button></form>
      ${vorrat ? zeigeGruppe(vorrat, '<p class="klein">Hake ab, was noch da ist. Der Rest kommt mit auf den Zettel.</p>') : ''}
      ${leer ? '' : '<p class="aktionen"><button class="knopf" data-tat="leeren">Ganze Liste leeren</button></p>'}
    </div>`;
}

function statusText(liste) {
  const offen = offeneAnzahl(liste);
  const basics = liste.filter((e) => e.vorrat && !e.erledigt).length;
  const kaufen = offen ? `${offen === 1 ? 'Noch 1 Sache' : `Noch ${offen} Sachen`} zu kaufen` : 'Alles im Wagen';
  return basics ? `${kaufen}, ${basics} ${basics === 1 ? 'Basic' : 'Basics'} zu prüfen` : kaufen;
}
const offeneAnzahl = (liste) =>
  liste.filter((e) => !e.erledigt && !e.vorrat).length + zustand.eigene.filter((e) => !e.erledigt).length;

function zeigeVerlauf() {
  const eintraege = [...zustand.verlauf].sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0));
  const monate = Map.groupBy ? Map.groupBy(eintraege, (v) => v.datum.slice(0, 7)) : gruppiereMonate(eintraege);
  const bekannt = (id) => rezepte.find((r) => r.id === id)?.name;
  const verschieden = new Set(eintraege.map((v) => v.rezept)).size;
  ansicht.innerHTML = `<header><h1>Verlauf</h1>${eintraege.length ? `<p>${eintraege.length}-mal gekocht, ${verschieden} ${verschieden === 1 ? 'Gericht' : 'verschiedene Gerichte'}</p>` : ''}</header>
    <div class="inhalt">${verbindungsHinweis()}${[...monate].map(([monat, liste]) => `<h2>${langesDatum(`${monat}-01`, { month: 'long', year: 'numeric' })}</h2>
      <ul class="verlauf">${liste.map((v) => `<li><span class="klein">${langesDatum(v.datum, { weekday: 'short', day: 'numeric', month: 'numeric' })}</span>
        ${bekannt(v.rezept) ? `<a href="#rezept/${h(v.rezept)}">${h(bekannt(v.rezept))}</a>` : `<span>${h(v.name ?? 'Gelöschtes Gericht')}</span>`}
        <button class="zart" data-tat="verlaufWeg" data-id="${h(v.id)}" aria-label="Eintrag vom ${langesDatum(v.datum)} löschen">${KREUZ}</button></li>`).join('')}</ul>`).join('')
      || '<p class="leer">Noch nichts eingetragen. Öffne ein Gericht und wähle „Als gekocht eintragen“. Auch ein früheres Datum ist möglich.</p>'}
      ${nutzer && !gesperrt ? `<div class="konto klein"><p>Gemeinsamer Stand, angemeldet als ${h(nutzer.email)}.${unterwegs ? ' Letzte Änderungen werden übertragen, sobald Empfang da ist.' : ''}</p>
        <button class="knopf" data-tat="abmelden">Abmelden</button></div>` : ''}</div>`;
}

function gruppiereMonate(eintraege) {
  const monate = new Map();
  for (const v of eintraege) {
    const monat = v.datum.slice(0, 7);
    monate.set(monat, [...(monate.get(monat) ?? []), v]);
  }
  return monate;
}

/* ---------- Ablauf ---------- */

let gezeichnet = '';
const seite = () => location.hash.slice(1).split('/');

function zeichne() {
  const [bereich, id] = seite();
  // Nach dem Neuzeichnen soll der Fokus auf demselben Bedienelement bleiben.
  const f = document.activeElement;
  const merke = f && ansicht.contains(f) && (f.id ? `#${f.id}`
    : f.dataset.haken ? `[data-haken="${f.dataset.haken}"]`
    : f.dataset.eigen ? `[data-eigen="${f.dataset.eigen}"]`
    : f.dataset.tat ? `[data-tat="${f.dataset.tat}"]${f.dataset.id ? `[data-id="${f.dataset.id}"]` : ''}${f.dataset.um ? `[data-um="${f.dataset.um}"]` : ''}` : null);

  // Kommt mitten im Tippen eine Änderung vom anderen Handy, darf die Eingabe nicht verschwinden.
  const gleicheSeite = gezeichnet === location.hash;
  gezeichnet = location.hash;
  const eingaben = gleicheSeite ? [...ansicht.querySelectorAll('#eigen,#datum')].map((e) => [e.id, e.value]) : [];
  const auswahl = f?.matches?.('#eigen,#suche') ? [f.selectionStart, f.selectionEnd] : null;
  const aufgeklappt = gleicheSeite && !!ansicht.querySelector('details[open]');

  if (bereich === 'rezept') zeigeRezept(id);
  else if (bereich === 'einkauf') zeigeEinkauf();
  else if (bereich === 'verlauf') zeigeVerlauf();
  else zeigeGerichte();

  for (const [feld, wert] of eingaben) if ($(`#${feld}`)) $(`#${feld}`).value = wert;
  if (aufgeklappt && $('details')) $('details').open = true;
  if (merke) {
    const ziel = ansicht.querySelector(merke);
    ziel?.focus({ preventScroll: true });
    if (auswahl) ziel?.setSelectionRange(...auswahl);
  }
  const aktiv = bereich === 'einkauf' || bereich === 'verlauf' ? bereich : 'gerichte';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${aktiv}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const offen = offeneAnzahl(Z.einkaufsliste(zustand, rezepte, zutaten));
  $('#offen').textContent = offen;
  $('#offen').hidden = !offen;
}

let uhr;
function melde(text, rueckgaengig) {
  clearTimeout(uhr);
  $('#meldung').innerHTML = `<div><span>${h(text)}</span>${rueckgaengig ? '<button>Rückgängig</button>' : ''}</div>`;
  if (rueckgaengig) $('#meldung button').onclick = () => { $('#meldung').innerHTML = ''; rueckgaengig(); };
  uhr = setTimeout(() => { $('#meldung').innerHTML = ''; }, 6000);
}

function uebernimm(aenderungen) {
  zustand = wendeAn(zustand, aenderungen);
  const gespeichert = speicher.speichern(art, zustand);
  if (art === 'gemeinsam' && aenderungen.length) {
    if (bereit) uebertrage(aenderungen);
    else wartend.push(...aenderungen);
  }
  zeichne();
  if (!gespeichert) melde('Der Browser erlaubt kein Speichern. Änderungen gehen beim Schließen verloren.');
  return gespeichert;
}

function aendere(neu, text) {
  // Rückgängig nimmt nur die eigene Änderung zurück, nicht was inzwischen vom anderen Handy kam.
  const zurueck = unterschied(neu, zustand);
  if (uebernimm(unterschied(zustand, neu)) && text) melde(text, () => uebernimm(zurueck));
}

/* ---------- Gemeinsamer Stand ---------- */

function uebertrage(aenderungen) {
  return cloud.schreibe(aenderungen).then(() => true, (fehler) => {
    beiFehler(fehler.code);
    return false;
  });
}

function beiFehler(code) {
  bereit = false;
  if (code === 'permission-denied') gesperrt = true;
  else melde(`Der gemeinsame Stand ist gerade nicht erreichbar (${code}).`);
  zeichne();
}

function beiAnmeldung(neuerNutzer) {
  nutzer = neuerNutzer;
  gesperrt = false;
  if (!nutzer && art === 'gemeinsam') {
    speicher.vergiss('gemeinsam');
    [art, bereit, wartend] = ['lokal', false, []];
    zustand = speicher.laden('lokal');
  }
  zeichne();
}

function beiStand(karten, info) {
  const vorher = zustand;
  const wechsel = art !== 'gemeinsam' || !bereit || gesperrt
    || (unterwegs !== info.unterwegs && seite()[0] === 'verlauf'); // nur dort steht der Übertragungshinweis
  [art, bereit, gesperrt, unterwegs] = ['gemeinsam', true, false, info.unterwegs];
  const nachholen = wartend;
  wartend = [];
  zustand = wendeAn(ausKarten(karten), nachholen);
  speicher.speichern('gemeinsam', zustand);
  if (wechsel || !gleicherZustand(vorher, zustand)) zeichne();
  if (nachholen.length) uebertrage(nachholen);
  if (info.vomServer && speicher.hat('lokal')) nimmLokalesMit();
}

/** Einmalig nach dem ersten Anmelden: was schon auf dem Gerät lag, wandert in den gemeinsamen Stand. */
let nimmtMit = false;
async function nimmLokalesMit() {
  if (nimmtMit) return;
  nimmtMit = true;
  const dazu = vereine(zustand, speicher.laden('lokal'));
  let angekommen = true;
  if (dazu.length) {
    zustand = wendeAn(zustand, dazu);
    speicher.speichern('gemeinsam', zustand);
    zeichne();
    angekommen = await uebertrage(dazu);
  }
  if (angekommen) speicher.vergiss('lokal');
  nimmtMit = false;
}

const ANMELDEFEHLER = {
  'auth/popup-blocked': 'Der Browser hat das Anmeldefenster blockiert. Bitte Pop-ups für diese Seite erlauben.',
  'auth/network-request-failed': 'Keine Verbindung. Bitte später noch einmal anmelden.',
};

async function kopiere(text) {
  try {
    await navigator.clipboard.writeText(text);
    melde('Einkaufsliste kopiert');
  } catch {
    melde('Kopieren hat nicht geklappt. Bitte die Liste teilen oder abfotografieren.');
  }
}

const taten = {
  async anmelden() {
    if (!cloud) return melde('Die Anmeldung lädt noch. Bitte gleich noch einmal tippen.');
    try {
      await cloud.anmelden();
    } catch ({ code }) {
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      melde(ANMELDEFEHLER[code] ?? `Die Anmeldung hat nicht geklappt (${code}).`);
    }
  },
  erneut() {
    gesperrt = false;
    zeichne();
    cloud.hoereZu();
  },
  async abmelden() {
    if (!navigator.onLine) return melde('Abmelden geht nur mit Verbindung, damit nichts verloren geht.');
    await cloud.abmelden({ warten: !gesperrt });
    location.reload();
  },
  filter({ id }) {
    suche.filter = suche.filter.includes(id) ? suche.filter.filter((f) => f !== id) : [...suche.filter, id];
    zeichne();
  },
  planen({ id }) {
    const r = finde(id);
    if (zustand.auswahl[id]) aendere(Z.nimmVonListe(zustand, id), `${r.name} von der Einkaufsliste genommen`);
    else aendere(Z.setzePortionen(zustand, id, portionenVon(r), heute()), `${r.name} steht auf der Einkaufsliste`);
  },
  portion({ id, um }) {
    const n = Math.min(20, Math.max(1, portionenVon(finde(id)) + Number(um)));
    portionen[id] = n;
    if (zustand.auswahl[id]) aendere(Z.setzePortionen(zustand, id, n, heute()));
    else zeichne();
  },
  loeschen({ id }) {
    const { name } = finde(id);
    location.hash = '#gerichte';
    aendere(Z.loescheRezept(zustand, id, heute()), `${name} gelöscht`);
  },
  wiederherstellen({ id }) {
    aendere(Z.stelleWiederHer(zustand, id), `${finde(id).name} ist wieder da`);
  },
  eigenWeg: ({ id }) => aendere(Z.loescheEigenen(zustand, id), 'Eintrag gelöscht'),
  verlaufWeg: ({ id }) => aendere(Z.loescheVerlauf(zustand, id), 'Eintrag gelöscht'),
  leeren: () => aendere(Z.leereListe(zustand), 'Einkaufsliste geleert'),
  kopieren: () => kopiere(Z.exportText(zustand, rezepte, zutaten)),
  async teilen() {
    const text = Z.exportText(zustand, rezepte, zutaten);
    try {
      await navigator.share({ text });
    } catch (fehler) {
      if (fehler.name !== 'AbortError') await kopiere(text); // Abbrechen ist kein Fehler
    }
  },
};

ansicht.addEventListener('click', (e) => {
  const knopf = e.target.closest('[data-tat]');
  if (knopf) taten[knopf.dataset.tat](knopf.dataset);
});

ansicht.addEventListener('input', (e) => {
  if (e.target.id !== 'suche') return;
  suche.suche = e.target.value;
  gerichteListe();
});

ansicht.addEventListener('change', (e) => {
  const { haken, eigen } = e.target.dataset;
  if (e.target.id === 'sortierung') { suche.sortierung = e.target.value; gerichteListe(); }
  if (haken) aendere(Z.hakeAb(zustand, Z.einkaufsliste(zustand, rezepte, zutaten).find((x) => x.id === haken)));
  if (eigen) aendere(Z.hakeEigenenAb(zustand, eigen));
});

ansicht.addEventListener('submit', (e) => {
  e.preventDefault();
  const daten = new FormData(e.target);
  if (e.target.dataset.form === 'eigen') {
    e.target.reset(); // sonst stellt zeichne() den eben abgeschickten Text wieder her
    aendere(Z.ergaenze(zustand, daten.get('text'), neueId()));
    $('#eigen').focus();
    return;
  }
  const r = finde(e.target.dataset.id);
  const datum = daten.get('datum');
  if (!istDatum(datum) || datum > heute()) return;
  const neu = Z.gekocht(zustand, r, datum, neueId());
  if (neu === zustand) melde(`${r.name} ist für diesen Tag schon eingetragen`);
  else aendere(neu, `${r.name} eingetragen`);
});

addEventListener('hashchange', () => { zeichne(); scrollTo(0, 0); ansicht.focus({ preventScroll: true }); });
speicher.beiAenderung(() => {
  if (art !== 'lokal') return;
  zustand = speicher.laden('lokal');
  if (geladen) zeichne();
});

// Bleibt die App über Nacht offen, müssen "heute" und "vor x Tagen" neu gerechnet werden.
let geladen = false;
let gezeichnetAm = heute();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && geladen && gezeichnetAm !== heute()) { gezeichnetAm = heute(); zeichne(); }
});

async function start() {
  try {
    const lies = async (datei) => {
      const antwort = await fetch(`daten/${datei}`);
      if (!antwort.ok) throw new Error(`${datei}: ${antwort.status}`);
      return antwort.json();
    };
    [rezepte, zutaten] = await Promise.all([lies('rezepte.json'), lies('zutaten.json')]);
    geladen = true;
    zeichne();
  } catch (fehler) {
    console.error(fehler);
    ansicht.innerHTML = '<header><h1>Kochbuch</h1></header><div class="inhalt"><p class="leer">Die Rezepte konnten nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.</p></div>';
  }
  if (geladen) {
    verbinde({ beiAnmeldung, beiStand, beiFehler }).then((c) => { cloud = c; }, console.error);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
}
start();
