self.onpush = (e) =>
  e.waitUntil(
    self.registration.showNotification("GateBasket", {
      body: "Your circle has an update.",
    }),
  );
self.onnotificationclick = (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
};
