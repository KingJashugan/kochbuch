import { heute, istDatum, langesDatum, vorText } from './datum.js';
import { EINHEITEN, alsBedarf, mengenText } from './mengen.js';
import { ABTEILUNGEN, ERNAEHRUNG, FILTER, SORTIERUNG, mitVerlauf, waehleAus } from './rezepte.js';
import { baueFassung, findeZutat, mitAnpassungen } from './anpassen.js';
import * as Z from './zustand.js';
import * as speicher from './speicher.js';
import { ausKarten, gleich, gleicherZustand, unterschied, vereine, wendeAn } from './abgleich.js';
import { verbinde } from './cloud.js';
import { anzahl, merke, rueckholung } from './sicherung.js';
import { liesSchluessel, neuerSchluessel, regelText } from './haushalt.js';

const $ = (auswahl) => document.querySelector(auswahl);
const h = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const neueId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const symbol = (pfad) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${pfad}"/></svg>`;
const PLUS = symbol('M12 5v14M5 12h14');
const MINUS = symbol('M5 12h14');
const HAKEN = symbol('M5 13l4.5 4.5L19 7');
const KREUZ = symbol('M6 6l12 12M18 6L6 18');

let rezepte = [];       // wie angezeigt: Datei plus Anpassungen
let zutaten = {};
let datei = { rezepte: [], zutaten: {} }; // wie auf GitHub
let entwurf = null;     // das Formular beim Anpassen
const abgelehnt = {};   // Eingaben, die die Datenbank nicht angenommen hat
const schluessel = speicher.haushalt();
if (!schluessel) behalteAlsLokal(); // Stand aus der Zeit vor dem Haushaltsschlüssel
let art = speicher.hat('gemeinsam') ? 'gemeinsam' : 'lokal';
let zustand = speicher.laden(art);
let cloud = null;       // erst da, wenn Firebase geladen ist
let bereit = false;     // erster gemeinsamer Stand ist angekommen
let wartend = [];       // Änderungen, die davor gemacht wurden
let gesperrt = false;   // Firestore-Regeln lassen den Zugriff nicht zu
let unterwegs = false;  // noch nicht beim Server angekommen
let suche = { suche: '', filter: [], sortierung: 'laengste' };
let portionen = {}; // im Rezept eingestellt, aber noch nicht geplant

const ansicht = $('#ansicht');
function wendeFassungenAn() {
  ({ rezepte, zutaten } = mitAnpassungen(datei.rezepte, datei.zutaten, zustand.angepasst));
}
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

const verbindungsHinweis = () => (gesperrt ? `<div class="hinweis"><p><b>Noch nicht gemeinsam.</b> Firebase lässt den Zugriff nicht zu, vermutlich steht euer Haushaltsschlüssel noch nicht in den Firestore-Regeln. Bis dahin bleibt alles auf diesem Gerät.</p>
  <div class="reihe"><button class="knopf" data-tat="erneut">Erneut versuchen</button>${location.hash === '#haushalt' ? '' : '<a class="knopf" href="#haushalt">Haushalt ansehen</a>'}</div></div>`
  : schluessel ? '' : `<div class="hinweis"><p>Verlauf und Einkaufsliste liegen nur auf diesem Gerät.</p>
  <a class="knopf" href="#haushalt">Gemeinsam nutzen</a></div>`);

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
      ${weg ? '' : `<div class="reihe aktionen"><a class="knopf" href="#bearbeiten/${r.id}">Zutaten anpassen</a>
        ${r.angepasst ? `<button class="knopf" data-tat="original" data-id="${r.id}">Original wiederherstellen</button>` : ''}</div>`}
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
      ${sicherungsListe()}
      ${schluessel ? '<p class="konto"><a class="knopf" href="#haushalt">Haushalt und Link</a></p>' : ''}
      ${art === 'gemeinsam' && !gesperrt ? `<p class="konto klein">Gemeinsamer Stand für euren Haushalt.${unterwegs ? ' Letzte Änderungen werden übertragen, sobald Empfang da ist.' : ''}</p>` : ''}</div>`;
}

function sicherungsListe() {
  const liste = speicher.ladeSicherungen();
  if (!liste.length) return '';
  return `<details class="geloescht"><summary>Sicherungen auf diesem Gerät (${liste.length})</summary>
    <p class="klein">Holt Verlauf, Rezeptanpassungen und gelöschte Gerichte vom gewählten Tag zurück. Neueres bleibt.</p>
    <ul>${liste.map((s) => `<li><span>${langesDatum(s.datum)} <span class="klein">(${anzahl(s)} ${anzahl(s) === 1 ? 'Eintrag' : 'Einträge'})</span></span>
      <button class="knopf" data-tat="rueckholen" data-id="${s.datum}">Zurückholen</button></li>`).join('')}</ul></details>`;
}

const haushaltsLink = () => `${location.origin}${location.pathname}#haushalt=${schluessel}`;

function zeigeHaushalt() {
  ansicht.innerHTML = `<header><h1>Gemeinsam nutzen</h1></header><div class="inhalt">${schluessel ? `
    ${verbindungsHinweis()}
    <p>${art === 'gemeinsam' && !gesperrt ? 'Dieses Gerät ist verbunden.' : 'Dieses Gerät hat einen Schlüssel, ist aber noch nicht verbunden.'}</p>
    <h2>Regeln in Firebase eintragen</h2>
    <p>Einmalig: In der Firebase Console unter Firestore → Rules alles durch diesen Text ersetzen und veröffentlichen.</p>
    <button class="knopf voll" data-tat="regelnKopieren">Regeln kopieren</button>
    <details class="geloescht"><summary>Text anzeigen</summary><pre>${h(regelText(schluessel))}</pre></details>
    <h2>Zweites Handy verbinden</h2>
    <p>Schick diesen Link nur an die Person, mit der du kochst. Wer ihn hat, kann alles lesen und ändern.</p>
    <div class="reihe">${navigator.share ? '<button class="knopf" data-tat="linkTeilen">Link teilen</button>' : ''}
      <button class="knopf" data-tat="linkKopieren">Link kopieren</button></div>
    <p class="aktionen"><button class="knopf" data-tat="haushaltVerlassen">Schlüssel von diesem Gerät entfernen</button></p>` : `
    <h2>Erstes Handy</h2>
    <p>Legt den geheimen Schlüssel für euren Haushalt an.</p>
    <button class="knopf voll" data-tat="haushaltNeu">Neuen Haushalt anlegen</button>
    <h2>Zweites Handy</h2>
    <p>Öffne den Link, den du bekommen hast, oder füge ihn hier ein.</p>
    <form class="eigen" data-form="beitreten"><input name="link" id="link" placeholder="Link einfügen" aria-label="Haushalts-Link" autocomplete="off">
      <button class="knopf">Verbinden</button></form>`}</div>`;
}

/** Ohne Haushalt gehört ein früher gemeinsamer Stand wieder diesem Gerät, damit nichts verloren geht. */
function behalteAlsLokal() {
  if (!speicher.hat('gemeinsam')) return;
  const gemeinsam = speicher.laden('gemeinsam');
  if (speicher.speichern('lokal', wendeAn(gemeinsam, vereine(gemeinsam, speicher.laden('lokal'))))) speicher.vergiss('gemeinsam');
}

/** Schlüssel wechseln heißt neu laden: So hängt keine alte Verbindung mehr dran. */
function wechsleHaushalt(neu) {
  behalteAlsLokal();
  if (!speicher.setzeHaushalt(neu)) return melde('Der Browser erlaubt kein Speichern.');
  location.hash = neu ? '#haushalt' : '#gerichte';
  location.reload();
}

/** Wurde die App über den Haushalts-Link geöffnet, wird der Schlüssel übernommen und aus der Adresse entfernt. */
function uebernimmLink() {
  if (!location.hash.startsWith('#haushalt=')) return false;
  const neu = liesSchluessel(location.hash);
  history.replaceState(null, '', `${location.pathname}${location.search}#haushalt`);
  if (!neu || neu === schluessel) return false;
  if (schluessel && !confirm('Dieses Gerät gehört schon zu einem Haushalt. Zu dem aus dem Link wechseln?')) return false;
  wechsleHaushalt(neu);
  return true;
}

function gruppiereMonate(eintraege) {
  const monate = new Map();
  for (const v of eintraege) {
    const monat = v.datum.slice(0, 7);
    monate.set(monat, [...(monate.get(monat) ?? []), v]);
  }
  return monate;
}

/* ---------- Anpassen ---------- */

const ART = { vegan: 'vegan', vegetarisch: 'vegetarisch', fisch: 'mit Fisch', fleisch: 'mit Fleisch' };
const leereZeile = () => ({ name: '', menge: '', einheit: 'g', abteilung: 'Sonstiges', vorrat: false, hinweis: '' });
const auswahlListe = (werte, gewaehlt, texte = {}) => werte.map((w) =>
  `<option value="${h(w)}" ${w === gewaehlt ? 'selected' : ''}>${h(texte[w] ?? w)}</option>`).join('');

function entwurfAus(r) {
  return {
    id: r.id, ernaehrung: r.ernaehrung, geaendert: false,
    zeilen: r.zutaten.map((z) => ({
      ...leereZeile(), name: zutaten[z.zutat].name, hinweis: z.hinweis ?? '',
      menge: z.menge == null ? '' : String(Math.round(z.menge * 100) / 100).replace('.', ','),
      einheit: z.einheit ?? '',
    })),
  };
}

function zeigeBearbeiten(id) {
  const r = finde(id);
  if (!r) return zeigeRezept(id);
  if (abgelehnt[id]) { entwurf = abgelehnt[id]; delete abgelehnt[id]; }
  if (entwurf?.id !== id || !entwurf.geaendert) entwurf = entwurfAus(r);
  ansicht.innerHTML = `<header><a class="zurueck" href="#rezept/${r.id}">Abbrechen</a><h1>${h(r.name)}</h1>
      <p>Mengen für ${r.portionen} ${r.portionen === 1 ? 'Portion' : 'Portionen'}</p></header>
    <div class="inhalt"><form data-form="rezept" data-id="${r.id}" novalidate>
      <ul class="bearbeiten">${entwurf.zeilen.map((z, i) => `<li data-i="${i}">
        <input data-feld="name" list="zutatenliste" value="${h(z.name)}" placeholder="Zutat" aria-label="Zutat ${i + 1}" maxlength="60" autocomplete="off">
        <button type="button" class="zart" data-tat="zeileWeg" data-i="${i}" aria-label="${h(z.name || `Zeile ${i + 1}`)} entfernen">${KREUZ}</button>
        <input data-feld="menge" value="${h(z.menge)}" inputmode="decimal" placeholder="Menge" aria-label="Menge ${i + 1}" autocomplete="off">
        <select data-feld="einheit" aria-label="Einheit ${i + 1}"><option value="">nach Geschmack</option>${auswahlListe(EINHEITEN, z.einheit)}</select>
        <div class="neuzutat" ${!z.name.trim() || findeZutat(z.name, zutaten) ? 'hidden' : ''}>
          <select data-feld="abteilung" aria-label="Abteilung der neuen Zutat ${i + 1}">${auswahlListe(ABTEILUNGEN, z.abteilung)}</select>
          <label><input type="checkbox" data-feld="vorrat" ${z.vorrat ? 'checked' : ''}> Basic</label></div></li>`).join('')}</ul>
      <datalist id="zutatenliste">${Object.values(zutaten).map((z) => `<option value="${h(z.name)}">`).join('')}</datalist>
      <p><button type="button" class="knopf" data-tat="zeileDazu">Zutat hinzufügen</button></p>
      <p><label>Art des Gerichts <select data-feld="ernaehrung">${auswahlListe(ERNAEHRUNG, entwurf.ernaehrung, ART)}</select></label></p>
      <p class="reihe aktionen"><button class="knopf voll">Speichern</button></p>
    </form></div>`;
}

function speichereFassung(id) {
  const { fassung, fehler } = baueFassung(entwurf.zeilen, entwurf.ernaehrung, zutaten, datei.zutaten);
  if (fehler) return melde(fehler);
  const vorlage = datei.rezepte.find((r) => r.id === id);
  const wieVorlage = gleich(fassung.zutaten, vorlage.zutaten) && fassung.ernaehrung === vorlage.ernaehrung;
  const neu = wieVorlage ? Z.setzeZurueck(zustand, id) : Z.passeAn(zustand, id, fassung);
  gemerkt[id] = { ...entwurf, geaendert: true };
  entwurf = null;
  location.hash = `#rezept/${id}`;
  aendere(neu, 'Rezept gespeichert');
}
const gemerkt = {};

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
  wendeFassungenAn();
  // Beim Anpassen darf eine Änderung vom anderen Handy das Formular nicht neu aufbauen.
  if (bereich === 'bearbeiten' && gleicheSeite && entwurf?.geaendert && $('[data-form=rezept]')) return zeigeZaehler();
  if (bereich !== 'bearbeiten') entwurf = null;
  gezeichnet = location.hash;
  const eingaben = gleicheSeite ? [...ansicht.querySelectorAll('#eigen,#datum,#link')].map((e) => [e.id, e.value]) : [];
  const auswahl = f?.matches?.('#eigen,#suche') ? [f.selectionStart, f.selectionEnd] : null;
  const aufgeklappt = gleicheSeite && !!ansicht.querySelector('details[open]');

  if (bereich === 'rezept') zeigeRezept(id);
  else if (bereich === 'bearbeiten') zeigeBearbeiten(id);
  else if (bereich === 'einkauf') zeigeEinkauf();
  else if (bereich === 'verlauf') zeigeVerlauf();
  else if (bereich === 'haushalt') zeigeHaushalt();
  else zeigeGerichte();

  for (const [feld, wert] of eingaben) if ($(`#${feld}`)) $(`#${feld}`).value = wert;
  if (aufgeklappt && $('details')) $('details').open = true;
  if (merke) {
    const ziel = ansicht.querySelector(merke);
    ziel?.focus({ preventScroll: true });
    if (auswahl) ziel?.setSelectionRange(...auswahl);
  }
  const aktiv = bereich === 'haushalt' ? 'verlauf' : bereich === 'einkauf' || bereich === 'verlauf' ? bereich : 'gerichte';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${aktiv}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  zeigeZaehler();
}

function zeigeZaehler() {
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
  const rezeptTeil = aenderungen.filter((a) => a.bereich === 'angepasst');
  const rest = aenderungen.filter((a) => a.bereich !== 'angepasst');
  const sende = (teil, beiNein) => (teil.length ? cloud.schreibe(teil).then(() => true, (fehler) => {
    beiNein(fehler.code, teil);
    return false;
  }) : Promise.resolve(true));
  return Promise.all([sende(rest, beiFehler), sende(rezeptTeil, rezeptAbgelehnt)]).then((ok) => ok.every(Boolean));
}

function rezeptAbgelehnt(code, teil) {
  if (code !== 'permission-denied') return beiFehler(code);
  for (const { id } of teil) if (gemerkt[id]) abgelehnt[id] = gemerkt[id];
  melde('Nicht gespeichert: In Firebase fehlen die neuen Regeln. Deine Eingaben bleiben im Formular.');
}

function beiFehler(code) {
  bereit = false;
  if (code === 'permission-denied') gesperrt = true;
  else melde(`Der gemeinsame Stand ist gerade nicht erreichbar (${code}).`);
  zeichne();
}

function beiStand(karten, info) {
  const vorher = zustand;
  const wechsel = art !== 'gemeinsam' || !bereit || gesperrt
    || (unterwegs !== info.unterwegs && seite()[0] === 'verlauf'); // nur dort steht der Übertragungshinweis
  [art, bereit, gesperrt, unterwegs] = ['gemeinsam', true, false, info.unterwegs];
  const nachholen = wartend;
  wartend = [];
  zustand = wendeAn(Z.bereinige(ausKarten(karten)), nachholen);
  speicher.speichern('gemeinsam', zustand);
  if (info.vomServer) speicher.speichereSicherungen(merke(speicher.ladeSicherungen(), zustand, heute()));
  if (wechsel || !gleicherZustand(vorher, zustand)) zeichne();
  if (nachholen.length) uebertrage(nachholen);
  if (info.vomServer && speicher.hat('lokal')) nimmLokalesMit();
}

/** Einmalig beim ersten Verbinden: was schon auf dem Gerät lag, wandert in den gemeinsamen Stand. */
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

async function kopiere(text, erfolg = 'Einkaufsliste kopiert') {
  try {
    await navigator.clipboard.writeText(text);
    melde(erfolg);
  } catch {
    melde('Kopieren hat nicht geklappt.');
  }
}

const taten = {
  erneut() {
    gesperrt = false;
    zeichne();
    cloud?.hoereZu();
  },
  zeileDazu() {
    entwurf.zeilen.push(leereZeile());
    entwurf.geaendert = true;
    zeigeBearbeiten(entwurf.id);
    ansicht.querySelector('.bearbeiten li:last-child [data-feld=name]').focus();
  },
  zeileWeg({ i }) {
    entwurf.zeilen.splice(Number(i), 1);
    entwurf.geaendert = true;
    zeigeBearbeiten(entwurf.id);
  },
  rueckholen({ id }) {
    const sicherung = speicher.ladeSicherungen().find((s) => s.datum === id);
    const dazu = sicherung ? rueckholung(zustand, sicherung) : [];
    if (!dazu.length) return melde('Es fehlt nichts aus dieser Sicherung.');
    aendere(wendeAn(zustand, dazu), 'Sicherung zurückgeholt');
  },
  haushaltNeu: () => wechsleHaushalt(neuerSchluessel()),
  haushaltVerlassen() {
    if (confirm('Schlüssel entfernen? Zum Wiederverbinden brauchst du den Link vom anderen Handy.')) wechsleHaushalt(null);
  },
  regelnKopieren: () => kopiere(regelText(schluessel), 'Regeln kopiert'),
  linkKopieren: () => kopiere(haushaltsLink(), 'Link kopiert'),
  async linkTeilen() {
    try {
      await navigator.share({ url: haushaltsLink() });
    } catch (fehler) {
      if (fehler.name !== 'AbortError') await kopiere(haushaltsLink(), 'Link kopiert');
    }
  },
  original: ({ id }) => aendere(Z.setzeZurueck(zustand, id), 'Original wiederhergestellt'),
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
  const { feld } = e.target.dataset;
  if (feld && entwurf) {
    const zeile = e.target.closest('[data-i]');
    const ziel = zeile ? entwurf.zeilen[zeile.dataset.i] : entwurf;
    ziel[feld] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    entwurf.geaendert = true;
    if (feld === 'name') zeile.querySelector('.neuzutat').hidden = !e.target.value.trim() || !!findeZutat(e.target.value, zutaten);
    return;
  }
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
  if (e.target.dataset.form === 'rezept') return speichereFassung(e.target.dataset.id);
  if (e.target.dataset.form === 'beitreten') {
    const neu = liesSchluessel(new FormData(e.target).get('link'));
    return neu ? wechsleHaushalt(neu) : melde('Das ist kein gültiger Haushalts-Link.');
  }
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

addEventListener('hashchange', () => { if (uebernimmLink()) return; zeichne(); scrollTo(0, 0); ansicht.focus({ preventScroll: true }); });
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
  // Fremde Seiten dürfen die App nicht in einem Rahmen verstecken und so Klicks abfangen.
  if (window.top !== window.self) {
    ansicht.textContent = 'Bitte öffne das Kochbuch direkt.';
    return;
  }
  if (uebernimmLink()) return;
  try {
    const lies = async (datei) => {
      const antwort = await fetch(`daten/${datei}`);
      if (!antwort.ok) throw new Error(`${datei}: ${antwort.status}`);
      return antwort.json();
    };
    [datei.rezepte, datei.zutaten] = await Promise.all([lies('rezepte.json'), lies('zutaten.json')]);
    wendeFassungenAn();
    geladen = true;
    zeichne();
  } catch (fehler) {
    console.error(fehler);
    ansicht.innerHTML = '<header><h1>Kochbuch</h1></header><div class="inhalt"><p class="leer">Die Rezepte konnten nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.</p></div>';
  }
  if (geladen) {
    verbinde({ schluessel, beiStand, beiFehler }).then((c) => {
      cloud = c;
      c?.hoereZu(); // erst jetzt, denn beiStand schreibt eventuell sofort über cloud
    }, console.error);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
}
start();
