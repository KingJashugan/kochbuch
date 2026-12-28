// Datumsangaben sind überall Text im Format JJJJ-MM-TT und meinen den lokalen Kalendertag.

export function heute(jetzt = new Date()) {
  const zwei = (n) => String(n).padStart(2, '0');
  return `${jetzt.getFullYear()}-${zwei(jetzt.getMonth() + 1)}-${zwei(jetzt.getDate())}`;
}

export function istDatum(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [j, m, t] = text.split('-').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t));
  return d.getUTCFullYear() === j && d.getUTCMonth() === m - 1 && d.getUTCDate() === t;
}

const alsTag = (text) => {
  const [j, m, t] = text.split('-').map(Number);
  return Date.UTC(j, m - 1, t) / 86400000;
};

export const tageZwischen = (von, bis) => alsTag(bis) - alsTag(von);

export function vorText(datum, bezug) {
  const tage = tageZwischen(datum, bezug);
  if (tage <= 0) return 'heute';
  if (tage === 1) return 'gestern';
  if (tage < 60) return `vor ${tage} Tagen`;
  if (tage < 730) return `vor ${Math.floor(tage / 30.44)} Monaten`;
  return `vor ${Math.floor(tage / 365.25)} Jahren`;
}

export function langesDatum(datum, optionen = { weekday: 'short', day: 'numeric', month: 'long' }) {
  const [j, m, t] = datum.split('-').map(Number);
  return new Intl.DateTimeFormat('de-DE', optionen).format(new Date(j, m - 1, t));
}
