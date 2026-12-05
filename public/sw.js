// ─────────────────────────────────────────────────────────────────────────────
// Service worker de LockedIn.
// Un service worker est un petit script que le navigateur garde en arrière-plan,
// même quand l'app est fermée. Il sert ici à :
//   1. rendre l'app installable (PWA) ;
//   2. recevoir les notifications push (étape 8) ;
//   3. ouvrir la bonne page quand on touche une notification.
// On ne met PAS les pages en cache : les données doivent toujours être fraîches.
// ─────────────────────────────────────────────────────────────────────────────

self.addEventListener("install", () => {
  // Active immédiatement la nouvelle version du service worker.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Réception d'une notification push envoyée par le serveur.
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "LockedIn", body: event.data.text() };
  }
  const title = payload.title || "LockedIn";
  // On affiche TOUJOURS une notification : sur iPhone, un push reçu sans notification
  // visible peut faire supprimer l'abonnement. Les fins de bloc utilisent la même étiquette
  // que l'alarme de l'app ouverte (« lockedin-timer ») : l'une remplace l'autre, pas de doublon.
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      icon: "/pwa-icon/192",
      badge: "/pwa-icon/192",
      tag: payload.tag, // même tag = remplace la notification précédente
      data: { url: payload.url || "/" },
      vibrate: [200, 100, 200],
    }),
  );
});

// Clic sur une notification : on ramène l'app au premier plan sur la bonne page.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.navigate(url);
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});
