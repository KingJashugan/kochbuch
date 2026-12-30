// Zuerst das Netz, damit neue Rezepte sofort erscheinen. Ohne Empfang (Supermarkt) der letzte Stand.
const SPEICHER = 'kochbuch-dateien-v1';
const DATEIEN = [
  './', 'css/style.css', 'fonts/gabarito.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png',
  'js/abgleich.js', 'js/anpassen.js', 'js/app.js', 'js/cloud.js', 'js/datum.js', 'js/firebase-config.js', 'js/haushalt.js', 'js/mengen.js', 'js/rezepte.js', 'js/sicherung.js', 'js/speicher.js', 'js/zustand.js',
  'vendor/firebase.js', 'daten/rezepte.json', 'daten/zutaten.json',
];
const WARTEZEIT = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n.startsWith('kochbuch-') && n !== SPEICHER).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const netz = fetch(e.request.url, { cache: 'no-cache' }).then(async (antwort) => {
    if (antwort.ok) await (await caches.open(SPEICHER)).put(e.request, antwort.clone());
    return antwort;
  });
  e.waitUntil(netz.catch(() => {}));
  e.respondWith((async () => {
    const gespeichert = await caches.match(e.request, { ignoreSearch: true });
    if (!gespeichert) return netz;
    const frist = new Promise((fertig) => setTimeout(fertig, WARTEZEIT, gespeichert));
    return Promise.race([netz.then((a) => (a.ok ? a : gespeichert), () => gespeichert), frist]);
  })());
});
