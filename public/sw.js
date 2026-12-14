/*
 * Service worker SHAKPOT (V5.14) : notifications « Nouvelle commande disponible » pour le personnel.
 * Rôle limité : recevoir les notifications push et ouvrir la page Commandes quand on les touche.
 * Aucun cache, aucune interception des pages (pas de gestionnaire « fetch ») : le site fonctionne
 * exactement comme avant.
 */

const ORDERS_URL = "/admin/dashboard?tab=orders";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const tag = typeof data.tag === "string" && data.tag ? data.tag : "shakpot-order";
  const title = typeof data.title === "string" && data.title ? data.title : "Nouvelle commande disponible";
  const options = {
    body: typeof data.body === "string" ? data.body : "Ouvrez la page Commandes.",
    // Une notification distincte par commande (5 commandes = 5 notifications)
    tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [400, 150, 400, 150, 800],
    icon: "/app-icon/192-current.png",
    timestamp: Date.now(),
    data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : ORDERS_URL },
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Pages d'administration ouvertes : elles vérifient aussitôt les commandes (sonnerie)
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      windows.forEach((client) => client.postMessage({ type: "shakpot-push", tag }));
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || ORDERS_URL;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Une page d'administration déjà ouverte : on l'affiche sur Commandes
      for (const client of windows) {
        const url = new URL(client.url);
        if (url.origin === self.location.origin && url.pathname.startsWith("/admin/dashboard")) {
          client.postMessage({ type: "shakpot-open-orders" });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })()
  );
});
